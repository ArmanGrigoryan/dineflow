import "dotenv/config";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { testTimeout: 30000, fileParallelism: false, exclude: ["e2e/**", "node_modules/**"] },
});
