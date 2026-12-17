import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// 테스트에서도 @/* 경로 별칭(src/*)을 쓸 수 있게 한다.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // server-only는 테스트(서버 환경)에서 그냥 통과시킨다.
    server: { deps: { inline: ["server-only"] } },
  },
});
