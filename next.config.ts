import type { NextConfig } from "next";

// 직원 화면·직원 API는 주소에 비밀 값이 들어 있으므로, 다른 사이트로 주소가 넘어가지 않게(Referer),
// 브라우저·중간 서버에 저장되지 않게(Cache-Control), 검색에 잡히지 않게(X-Robots-Tag) 한다.
const STAFF_HEADERS = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/staff/:path*", headers: STAFF_HEADERS },
      { source: "/api/staff/:path*", headers: STAFF_HEADERS },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
