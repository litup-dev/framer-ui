"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Map,
  CustomOverlayMap,
  MapMarker,
  MarkerClusterer,
} from "react-kakao-maps-sdk";
import useKakaoLoader from "@/lib/kakao-map-loader";

import { Club } from "@/app/feature/club/types";
import {
  getClubByIdOptions,
  getClubMapOptions,
} from "@/app/feature/club/query-options";

import ClubInfoCard from "@/app/feature/club/components/club-info-card";
import ClubMapChip from "@/app/feature/club/components/club-map-chip";

const DEFAULT_CENTER = { lat: 37.557, lng: 126.924 };
// 클럽을 선택했을 때 지도 확대 레벨 (숫자가 작을수록 확대)
const FOCUS_LEVEL = 3;
// 이 레벨 이상으로 축소하면 마커를 클러스터로 묶음 (미만이면 클럽 칩으로 표시)
const CLUSTER_MIN_LEVEL = 5;
// 카카오 지도 기본 확대 레벨 (Map 에 level 을 주지 않았을 때)
const DEFAULT_LEVEL = 3;
// 칩은 화면 밖으로 이 비율만큼 여유를 두고 그린다
const CHIP_VIEWPORT_PADDING = 0.1;
// 클러스터러는 화면 밖으로 이 px 만큼 여유를 둔 영역의 마커만 묶는다 (카카오 기본값 60).
// 클러스터링 레벨에서는 칩도 이 여유를 넘지 않는 범위만 그려야 묶이지 않은 클럽을 정확히 가려낼 수 있다
const CLUSTER_GRID_SIZE = 60;
const CHIP_Z_INDEX = 5;
const SELECTED_CHIP_Z_INDEX = 10;

// 지도 이동 애니메이션 시간(ms)
const PAN_DURATION = 1200;

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// 카카오 panTo 는 이동 거리가 화면보다 길면 애니메이션 없이 바로 점프하므로
// 중심 좌표를 직접 보간해서 거리와 상관없이 부드럽게 이동한다.
// level 을 주면 먼저 확대/축소 애니메이션이 끝난 뒤 이동한다. 반환값은 취소 함수
const moveMapTo = (
  map: kakao.maps.Map,
  lat: number,
  lng: number,
  level?: number,
) => {
  let frame = 0;
  let idleHandler: (() => void) | null = null;

  const glide = () => {
    const from = map.getCenter();
    const fromLat = from.getLat();
    const fromLng = from.getLng();
    const startedAt = performance.now();

    const step = (now: number) => {
      const t = Math.min((now - startedAt) / PAN_DURATION, 1);
      const eased = easeInOutCubic(t);
      map.setCenter(
        new kakao.maps.LatLng(
          fromLat + (lat - fromLat) * eased,
          fromLng + (lng - fromLng) * eased,
        ),
      );
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  if (level !== undefined && map.getLevel() !== level) {
    const handler = () => {
      kakao.maps.event.removeListener(map, "idle", handler);
      idleHandler = null;
      glide();
    };
    idleHandler = handler;
    kakao.maps.event.addListener(map, "idle", handler);
    map.setLevel(level, { animate: true });
  } else {
    glide();
  }

  return () => {
    cancelAnimationFrame(frame);
    if (idleHandler) kakao.maps.event.removeListener(map, "idle", idleHandler);
  };
};

interface Viewport {
  level: number;
  // 지도 영역의 화면 크기(px). 클러스터 격자 여유를 비율로 환산하는 데 쓴다
  width: number;
  height: number;
  south: number;
  west: number;
  north: number;
  east: number;
}
// 바깥 원은 검정 22%, 그 위에 안쪽 원이 검정 21%로 한 번 더 겹친 이중 원
// (겹친 영역은 약 38%). 안쪽 경계는 1px 그라데이션으로 안티앨리어싱 처리
const CLUSTER_OUTER_ALPHA = 0.22;
const CLUSTER_INNER_ALPHA = 1 - (1 - CLUSTER_OUTER_ALPHA) * (1 - 0.21);

// 선택한 클럽이 묶인 클러스터는 같은 이중 원을 프라이머리 색(#FF491A)으로 표시한다.
// 클러스터 DOM 은 카카오가 만들므로 CSS 변수만 덮어쓰고, 해제할 때는 변수만 지운다
const CLUSTER_HIGHLIGHT_VARS = {
  "--cluster-rgb": "255, 73, 26",
  "--cluster-outer-alpha": "0.3",
  "--cluster-inner-alpha": "0.9",
} as const;
// 카카오 클러스터러 기본값. 이 개수 미만은 클러스터가 아니라 개별 마커로 보인다
const CLUSTER_MIN_SIZE = 2;
const SAME_POSITION_EPSILON = 1e-7;

const isSameSet = (a: Set<number>, b: Set<number>) =>
  a.size === b.size && [...a].every((value) => b.has(value));

const buildClusterStyle = (
  outer: number,
  inner: number,
  fontSize: number,
): React.CSSProperties => {
  const edge = inner / 2;
  return {
    width: `${outer}px`,
    height: `${outer}px`,
    lineHeight: `${outer}px`,
    textAlign: "center",
    borderRadius: "50%",
    background: `radial-gradient(circle closest-side, rgba(var(--cluster-rgb, 0, 0, 0), var(--cluster-inner-alpha, ${CLUSTER_INNER_ALPHA})) ${edge - 0.5}px, rgba(var(--cluster-rgb, 0, 0, 0), var(--cluster-outer-alpha, ${CLUSTER_OUTER_ALPHA})) ${edge + 0.5}px)`,
    color: "#fff",
    fontFamily: "var(--font-pretendard), var(--font-suit), sans-serif",
    fontSize: `${fontSize}px`,
    fontWeight: 500,
    cursor: "pointer",
  };
};

// [바깥 원 지름, 안쪽 원 지름, 숫자 크기] px
const CLUSTER_SMALL = buildClusterStyle(70, 50, 20);
const CLUSTER_MEDIUM = buildClusterStyle(80, 57, 24);
const CLUSTER_LARGE = buildClusterStyle(90, 64, 28);

// 구간 기준(calculator)은 카카오 기본값(10/100/1000/10000)에 맡기므로
// 구간 5개에 맞춰 가장 큰 스타일을 이어서 사용
const CLUSTER_STYLES = [
  CLUSTER_SMALL,
  CLUSTER_MEDIUM,
  CLUSTER_LARGE,
  CLUSTER_LARGE,
  CLUSTER_LARGE,
];

interface KakaoMapProps {
  club: Club | null;
  clubs?: Club[];
  placeInfo?: {
    lat: number;
    lng: number;
  };
  onSelectClub?: (club: Club) => void;
}

const KakaoMap = ({ club, clubs, placeInfo, onSelectClub }: KakaoMapProps) => {
  useKakaoLoader();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [map, setMap] = useState<kakao.maps.Map>();
  const [viewport, setViewport] = useState<Viewport | null>(null);
  // 선택한 클럽이 클러스터에 묶여 있는지 (묶여 있으면 칩 대신 클러스터를 강조)
  const [selectedClustered, setSelectedClustered] = useState(false);
  // 클러스터에 묶인 클럽. 클러스터링 레벨에서는 여기에 없는 클럽을 칩으로 그린다
  const [clusteredIds, setClusteredIds] = useState<Set<number>>(
    () => new Set(),
  );

  const { data: mapData } = useQuery(getClubMapOptions());

  // 클러스터러가 돌려주는 카카오 마커로 클럽을 찾기 위한 매핑.
  // 좌표로 비교하면 카카오가 돌려주는 값과 미세하게 달라 어긋나는 클럽이 생기므로
  // 마커가 만들어질 때 클럽 id 를 직접 연결해 둔다
  const markerIdsRef = useRef(new WeakMap<kakao.maps.Marker, number>());

  const firstClub = clubs && clubs.length > 0 ? clubs[0] : null;
  const displayClub = club ?? firstClub;
  const firstLat = firstClub?.latitude;
  const firstLng = firstClub?.longitude;

  // 지도 중심은 최초 한 번만 지정하고 이후 이동은 아래 effect에서 처리
  const initialCenter = useRef(
    displayClub?.latitude && displayClub?.longitude
      ? { lat: displayClub.latitude, lng: displayClub.longitude }
      : DEFAULT_CENTER,
  ).current;

  // 선택한 클럽으로 이동
  useEffect(() => {
    if (!map || !club?.latitude || !club?.longitude) return;
    return moveMapTo(map, club.latitude, club.longitude, FOCUS_LEVEL);
  }, [map, club]);

  // 선택한 클럽이 없으면 목록의 첫 번째 클럽이 지도 기준
  useEffect(() => {
    if (!map || club || !firstLat || !firstLng) return;
    return moveMapTo(map, firstLat, firstLng);
  }, [map, club, firstClub?.id, firstLat, firstLng]);

  const syncViewport = useCallback((target: kakao.maps.Map) => {
    const bounds = target.getBounds();
    const southWest = bounds.getSouthWest();
    const northEast = bounds.getNorthEast();
    const node = target.getNode();
    setViewport({
      level: target.getLevel(),
      width: node.clientWidth,
      height: node.clientHeight,
      south: southWest.getLat(),
      west: southWest.getLng(),
      north: northEast.getLat(),
      east: northEast.getLng(),
    });
  }, []);

  const handleCreate = useCallback(
    (target: kakao.maps.Map) => {
      setMap(target);
      syncViewport(target);
    },
    [syncViewport],
  );

  const isClustered = (viewport?.level ?? DEFAULT_LEVEL) >= CLUSTER_MIN_LEVEL;

  // 클러스터링 이벤트 핸들러에서 최신 선택 위치를 읽기 위한 ref
  const selectedPositionRef = useRef<{ lat: number; lng: number } | null>(null);
  // 선택 상태는 사용자가 실제로 고른 club 기준 (첫 번째 클럽으로 이동만 한 경우는 미선택)
  const selectedLat = club?.latitude;
  const selectedLng = club?.longitude;
  const clustererRef = useRef<kakao.maps.MarkerClusterer | null>(null);
  useEffect(() => {
    selectedPositionRef.current =
      selectedLat && selectedLng ? { lat: selectedLat, lng: selectedLng } : null;
    // 선택이 바뀌면 클러스터를 다시 그려서 강조 대상을 갱신한다
    clustererRef.current?.redraw();
  }, [selectedLat, selectedLng]);

  // 클러스터링이 끝날 때마다 선택한 클럽이 묶인 클러스터만 프라이머리 색으로 바꾼다
  const handleClustered = useCallback(
    (_: kakao.maps.MarkerClusterer, clusters: kakao.maps.Cluster[]) => {
      const selected = selectedPositionRef.current;
      let found = false;
      const clustered = new Set<number>();

      // 카카오는 clustered 이벤트에 CLUSTER_MIN_SIZE 이상 묶인 클러스터만 넘겨준다.
      // 혼자 남은 마커는 목록에 없으므로, 묶인 클럽을 모아 두고 나머지를 칩으로 그린다
      clusters.forEach((cluster) => {
        (cluster.getMarkers() as kakao.maps.Marker[]).forEach((marker) => {
          const id = markerIdsRef.current.get(marker);
          if (id !== undefined) clustered.add(id);
        });

        const content = cluster.getClusterMarker().getContent();
        if (!(content instanceof HTMLElement)) return;

        Object.keys(CLUSTER_HIGHLIGHT_VARS).forEach((name) =>
          content.style.removeProperty(name),
        );

        if (!selected || cluster.getSize() < CLUSTER_MIN_SIZE) return;
        const containsSelected = (cluster.getMarkers() as kakao.maps.Marker[]).some(
          (marker) => {
            const position = marker.getPosition();
            return (
              Math.abs(position.getLat() - selected.lat) < SAME_POSITION_EPSILON &&
              Math.abs(position.getLng() - selected.lng) < SAME_POSITION_EPSILON
            );
          },
        );
        if (!containsSelected) return;

        Object.entries(CLUSTER_HIGHLIGHT_VARS).forEach(([name, value]) =>
          content.style.setProperty(name, value),
        );
        found = true;
      });

      setSelectedClustered(found);
      setClusteredIds((prev) => (isSameSet(prev, clustered) ? prev : clustered));
    },
    [],
  );

  // 확대해서 클러스터링이 풀리면 칩이 다시 보이도록 상태를 되돌린다
  useEffect(() => {
    if (!isClustered) setSelectedClustered(false);
  }, [isClustered]);

  const clusterClubs = mapData?.data ?? [];
  const hideSelectedChip = isClustered && selectedClustered;

  const markerClubs = useMemo(
    () => (mapData?.data ?? []).filter((item) => item.id !== club?.id),
    [mapData, club?.id],
  );

  // 선택한 클럽 칩에 오늘 공연 여부를 표시하기 위한 조회용
  const selectedHasTodayPerform = useMemo(
    () =>
      (mapData?.data ?? []).find((item) => item.id === club?.id)
        ?.hasTodayPerform ?? false,
    [mapData, club?.id],
  );

  // 클러스터로 묶이지 않은 클럽은 전부 칩으로 그린다.
  // 클러스터링하지 않는 확대 레벨에서는 화면 안의 모든 클럽,
  // 클러스터링 레벨에서는 묶이지 않고 혼자 남은 클럽만 해당
  const chipClubs = useMemo(() => {
    if (!viewport) return [];
    const clusterLevel = viewport.level >= CLUSTER_MIN_LEVEL;
    const candidates = clusterLevel
      ? markerClubs.filter((item) => !clusteredIds.has(item.id))
      : markerClubs;
    // 클러스터러가 다루는 영역(화면 + 격자 여유) 밖의 클럽은 묶였는지 알 수 없으므로
    // 클러스터링 레벨에서는 여유를 격자 크기 이내로 제한한다
    const padX = clusterLevel
      ? Math.min(CHIP_VIEWPORT_PADDING, CLUSTER_GRID_SIZE / (viewport.width || Infinity))
      : CHIP_VIEWPORT_PADDING;
    const padY = clusterLevel
      ? Math.min(CHIP_VIEWPORT_PADDING, CLUSTER_GRID_SIZE / (viewport.height || Infinity))
      : CHIP_VIEWPORT_PADDING;
    const latPad = (viewport.north - viewport.south) * padY;
    const lngPad = (viewport.east - viewport.west) * padX;
    return candidates.filter(
      (item) =>
        item.latitude >= viewport.south - latPad &&
        item.latitude <= viewport.north + latPad &&
        item.longitude >= viewport.west - lngPad &&
        item.longitude <= viewport.east + lngPad,
    );
  }, [markerClubs, clusteredIds, viewport]);

  const handleMarkerClick = useCallback(
    async (id: number) => {
      if (!onSelectClub) return;
      try {
        const detail = await queryClient.fetchQuery({
          ...getClubByIdOptions(String(id)),
          staleTime: 60 * 1000,
        });
        onSelectClub({
          ...detail.data,
          description: detail.data.description ?? "",
        });
      } catch {
        // 상세 조회에 실패하면 기존 선택 상태를 유지
      }
    },
    [onSelectClub, queryClient],
  );

  return (
    <div className="w-full h-full relative">
      <Map
        center={initialCenter}
        className="w-full h-full"
        onCreate={handleCreate}
        onIdle={syncViewport}
      >
        <MarkerClusterer
          averageCenter
          gridSize={CLUSTER_GRID_SIZE}
          minLevel={CLUSTER_MIN_LEVEL}
          styles={CLUSTER_STYLES}
          onCreate={(target) => {
            clustererRef.current = target;
          }}
          onClustered={handleClustered}
          onClusterclick={(_, cluster) =>
            map?.setLevel(Math.max(map.getLevel() - 1, 1), {
              anchor: cluster.getCenter(),
            })
          }
        >
          {/* 마커는 클러스터 개수 집계용이라 투명하게 둔다.
              혼자 남은 클럽은 핀 대신 칩이 보이고, 클릭도 칩이 처리한다 */}
          {isClustered &&
            clusterClubs.map((item) => (
              <MapMarker
                key={item.id}
                position={{ lat: item.latitude, lng: item.longitude }}
                opacity={0}
                clickable={false}
                onCreate={(marker) => markerIdsRef.current.set(marker, item.id)}
              />
            ))}
        </MarkerClusterer>
        {chipClubs.map((item) => (
          <CustomOverlayMap
            key={item.id}
            position={{ lat: item.latitude, lng: item.longitude }}
            yAnchor={1}
            zIndex={CHIP_Z_INDEX}
            clickable
          >
            <ClubMapChip
              name={item.name ?? ""}
              hasTodayPerform={item.hasTodayPerform}
              onClick={() => handleMarkerClick(item.id)}
            />
          </CustomOverlayMap>
        ))}
        {club?.latitude && club?.longitude && !hideSelectedChip && (
          <CustomOverlayMap
            position={{
              lat: club.latitude,
              lng: club.longitude,
            }}
            yAnchor={1}
            zIndex={SELECTED_CHIP_Z_INDEX}
            clickable
          >
            <ClubMapChip
              name={club.name}
              hasTodayPerform={selectedHasTodayPerform}
              selected
              onClick={() => router.push(`/club/${club.id}`)}
            />
          </CustomOverlayMap>
        )}
      </Map>
      {!placeInfo && (club || (clubs && clubs.length > 0)) && (
        <div className="absolute inset-x-0 bottom-4 z-20 lg:hidden">
          <ClubInfoCard club={club || clubs![0]} />
        </div>
      )}
    </div>
  );
};

export default KakaoMap;
