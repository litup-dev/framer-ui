import type { MetadataRoute } from "next";

const SITE_URL = "https://litup.kr";

// 정적 공개 페이지만 포함한다. 공연/클럽 상세 페이지는 API에서 ID 목록을 받아 추가할 수 있다.
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/all-performances`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/club`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/community`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/notice`, lastModified: now, changeFrequency: "weekly", priority: 0.4 },
  ];
}
