import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.spec.js",
  testIgnore: "**/*.live.js",
  timeout: 30000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8011",
    channel: "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/server.mjs",
    url: "http://127.0.0.1:8011",
    env: { PORT: "8011" },
    reuseExistingServer: false,
  },
});
