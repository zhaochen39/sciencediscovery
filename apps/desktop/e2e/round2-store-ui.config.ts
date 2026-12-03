import { defineConfig } from "@playwright/test";
import system from "./round2-system.config.js";
export default defineConfig({ ...system,
  testMatch: "round2-store-ui.evidence.ts", timeout: 300_000,
  projects: [{ name: "round2-store-desktop-chromium" }],
});
