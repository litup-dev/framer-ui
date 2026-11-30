import type { NextConfig } from "next";

const getHostname = (url: string | undefined): string | null => {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
};

const apiHostname = getHostname(process.env.NEXT_PUBLIC_API_BASE_URL);
const imageHostname = getHostname(process.env.NEXT_PUBLIC_IMAGE_PREFIX_URL);

const remotePatterns = [
  ...(apiHostname
    ? [
        { protocol: "https" as const, hostname: apiHostname, pathname: "/**" },
        { protocol: "http" as const, hostname: apiHostname, pathname: "/**" },
      ]
    : []),
  ...(imageHostname && imageHostname !== apiHostname
    ? [
        {
          protocol: "https" as const,
          hostname: imageHostname,
          pathname: "/**",
        },
        { protocol: "http" as const, hostname: imageHostname, pathname: "/**" },
      ]
    : []),
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns,
    unoptimized: true,
  },
  async headers() {
    return [
      {
        // 서비스워커 파일은 브라우저/CDN이 캐시하지 않게 해서 업데이트가 바로 반영되도록 한다.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  async rewrites() {
    const apiBaseUrl = process.env.API_BASE_URL;
    if (!apiBaseUrl) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${apiBaseUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
