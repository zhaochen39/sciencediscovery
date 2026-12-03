import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
import { tmpdir } from "node:os";

const evidence = process.env.ROUND2_EVIDENCE_DIR || resolve(tmpdir(), "sd-round2-client-electron");
export default defineConfig({
  testDir: ".",
  testMatch: "round2-system-*.spec.ts",
  workers: 1,
  fullyParallel: false,
  projects: [{ name: "round2-system-chromium" }],
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 12_000 },
  outputDir: resolve(evidence, "artifacts"),
  reporter: [["list"], ["json", { outputFile: process.env.CI_RESULT_FILE || resolve(evidence, "playwright.json") }]],
  use: { headless: true, actionTimeout: 15_000, viewport: { width: 1440, height: 1000 }, trace: "retain-on-failure", screenshot: "only-on-failure" },
});
