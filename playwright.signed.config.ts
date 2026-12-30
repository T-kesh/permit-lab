import { defineConfig } from "@playwright/test";
import base from "./playwright.config.ts";

const baseURL = "http://127.0.0.1:4175";
export default defineConfig({
  ...base,
  testDir: "./tests/playground",
  outputDir: "./test-results/playground",
  timeout: 90000,
  expect: { timeout: 22000 },
  use: { ...base.use, baseURL },
  webServer: {
    command: "node tests/playground/serve.mjs",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
