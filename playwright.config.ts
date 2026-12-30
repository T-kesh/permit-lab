import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";
const channel = existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
  ? "chrome"
  : existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
    ? "msedge"
    : undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results/studio",
  workers: 1,
  forbidOnly: true,
  timeout: 45000,
  expect: { timeout: 7000 },
  use: {
    baseURL,
    browserName: "chromium",
    channel,
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/studio.mjs --serve",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 90000,
  },
});
