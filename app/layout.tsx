import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import ReactQueryProvider from "@/providers/react-query-provider";

import { CommonModal } from "@/components/shared/common-modal";
import { ReportModal } from "@/components/shared/report-modal";
import localFont from "next/font/local";
import { Suspense } from "react";
import Script from "next/script";
import { ClarityInit } from "@/components/shared/clarity";
import { ServiceWorkerRegister } from "@/components/shared/service-worker-register";
import { APPLE_STARTUP_IMAGES } from "./splash-images";

const suit = localFont({
  src: "./fonts/SUIT-Variable.woff2",
  display: "swap",
  weight: "45 920",
  variable: "--font-suit",
});

const pretendard = localFont({
  src: "./fonts/PretendardVariable.woff2",
  display: "swap",
  weight: "45 920",
  variable: "--font-pretendard",
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = "https://litup.kr";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "릿업(LITUP) - 밴드 공연 정보 플랫폼",
  description:
    "릿업(LITUP)은 전국 밴드 공연 정보를 한 곳에서 확인할 수 있는 플랫폼입니다. 흩어진 라이브 클럽 공연 일정과 밴드 정보를 릿업에서 만나보세요.",
  // 구글은 keywords 메타를 순위에 쓰지 않지만 네이버/다음 등은 참고하므로 표기 변형을 넣어둔다.
  keywords: ["릿업", "릳업", "LITUP", "litup", "밴드 공연", "라이브 클럽", "인디 밴드", "공연 정보"],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "릿업 LITUP",
    locale: "ko_KR",
    title: "릿업(LITUP) - 밴드 공연 정보 플랫폼",
    description: "전국 밴드 공연 정보를 한 곳에서. 릿업(LITUP)",
  },
  applicationName: "LITUP",
  appleWebApp: {
    capable: true,
    title: "LITUP",
    statusBarStyle: "default",
    // startupImage 는 여기에 두지 않는다. 사파리(아이폰) 요청에서는 metadata 가 <body>로 스트리밍되어
    // iOS 가 읽지 못하므로 아래 RootLayout 의 <head>에 직접 명시한다.
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${suit.variable} ${pretendard.variable}`}>
      <head>
        {/* Next 15 스트리밍 메타데이터는 manifest 링크를 <body>로 내보내는데, 크롬은 <head>의
            링크만 인식해서 PWA 설치가 안 된다. 그래서 head에 직접 명시한다. */}
        <link rel="manifest" href="/manifest.webmanifest" />
        {/* iOS 홈 화면 웹앱: 같은 이유로 head 에 직접 명시. 시작 화면이 없으면 실행 직후 빈/검정 화면이 뜬다. */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        {APPLE_STARTUP_IMAGES.map((img) => (
          <link
            key={img.url}
            rel="apple-touch-startup-image"
            href={img.url}
            media={img.media}
          />
        ))}
        <script
          src="https://developers.kakao.com/sdk/js/kakao.js"
          async
        ></script>
        {/* 검색 결과에 표시되는 사이트 이름을 "릿업"으로 알려주는 구조화 데이터.
            alternateName에 한글/오타 표기를 넣어 "릿업", "릳업" 검색과 연결한다. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "릿업",
              alternateName: ["LITUP", "릿업", "릳업", "litup.kr"],
              url: SITE_URL,
            }),
          }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Suspense fallback={null}>
          <ReactQueryProvider>
            {children}
            <CommonModal />
            <ReportModal />
          </ReactQueryProvider>
          <ServiceWorkerRegister />
        </Suspense>
        {/* Vercel Production 배포(main)에서만 활성화. Preview(develop)/로컬은 VERCEL_ENV가
            없거나 'production'이 아니라서 자동으로 비활성화된다. */}
        {process.env.VERCEL_ENV === "production" && <Analytics />}
        {/* Cloudflare Web Analytics. litup.kr은 프록시(주황 구름)가 꺼진 Vercel 직결이라
            자동 삽입이 안 되어 스니펫을 직접 넣는다. Vercel Production에서만 로드. */}
        {process.env.VERCEL_ENV === "production" && (
          <Script
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon='{"token": "0a271ac55baf4ab68e57af545f314f3a"}'
            strategy="afterInteractive"
          />
        )}
        {/* Microsoft Clarity(히트맵/세션 녹화). Vercel Production에서만 로드. */}
        {process.env.VERCEL_ENV === "production" && <ClarityInit />}
      </body>
    </html>
  );
}
