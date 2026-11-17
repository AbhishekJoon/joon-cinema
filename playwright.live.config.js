import { defineConfig } from "@playwright/test";
import config from "./playwright.config.js";
export default defineConfig({
  ...config,
  testMatch: "**/*.live.js",
  testIgnore: [],
  timeout: 60000,
  outputDir: ".verification/live-results",
  use: { ...config.use, trace: "off" },
});
