// 자동 점검(vitest) 설정: 코드에서 쓰는 "@/..." 경로를 프로젝트 폴더로 연결한다
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
});
