import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // 테스트에서도 @/* 경로 별칭(src/*)을 쓸 수 있게 한다.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // server-only는 테스트(서버 환경)에서 빈 모듈로 바꿔 그냥 통과시킨다.
      // (Next.js 서버 빌드가 쓰는 것과 같은 empty.js)
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
});
