import "dotenv/config";
import { defineConfig } from "@playwright/test";

const remote = process.env.BASE_URL; // e.g. BASE_URL=https://your-deployment.vercel.app npx playwright test

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  use: { baseURL: remote ?? "http://localhost:3111", trace: "retain-on-failure" },
  webServer: remote ? undefined : { command: "npx next start -p 3111", url: "http://localhost:3111/en", reuseExistingServer: true, timeout: 60_000 },
});
