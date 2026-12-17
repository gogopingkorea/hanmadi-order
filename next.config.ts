import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// 모든 페이지 공통 보안 헤더 (배포 후 보안 점검 A3)
// - CSP: 이 앱 주소에서 온 스크립트·스타일·글꼴·요청만 허용, 다른 사이트에 끼워 넣기(frame) 금지.
//   Next.js가 넣는 인라인 스크립트 때문에 'unsafe-inline'이 필요하다(nonce 방식은 모든 페이지를 매번 새로 만들게 되어 쓰지 않음).
//   개발 중에는 React 디버깅용 'unsafe-eval'만 더한다.
// - upgrade-insecure-requests는 넣지 않는다: 매장 와이파이로 휴대폰 시험(http)할 때 깨지고, Vercel은 HSTS로 이미 https만 쓴다.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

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
      // 같은 이름의 헤더는 뒤에 오는 것이 이긴다: 공통 헤더 먼저, 직원 전용(Referrer-Policy: no-referrer)을 나중에
      { source: "/:path*", headers: SECURITY_HEADERS },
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
