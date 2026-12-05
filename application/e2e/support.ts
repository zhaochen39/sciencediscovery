// Copyright (C) 2026-2026 Huawei Technologies Co., Ltd
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

/**
 * Shared harness for driving the packaged ScienceDiscovery Electron client
 * (Windows NSIS install or macOS .app bundle) via Playwright's `_electron`.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { _electron as electron, type ElectronApplication, type Page, type TestInfo } from "@playwright/test";

export interface PackagedClientHandle {
  app: ElectronApplication;
  window: Page;
  userDataDir: string;
  dataDir: string;
  apiOrigin: string;
  apiToken: string;
  close(): Promise<void>;
  cleanup(): void;
}

export function resolvePackagedExecutable(): string | null {
  const explicit = process.env.SD_E2E_ELECTRON_EXE?.trim();
  if (explicit) return existsSync(explicit) ? explicit : null;
  if (process.platform === "win32") {
    const candidates = [
      resolve("application/release/win-unpacked/ScienceDiscovery.exe"),
      join(process.env.LOCALAPPDATA ?? "", "Programs", "ScienceDiscovery", "ScienceDiscovery.exe"),
    ];
    return candidates.find((p) => p && existsSync(p)) ?? null;
  }
  if (process.platform === "darwin") {
    const candidates = [
      resolve("application/release/mac-arm64/ScienceDiscovery.app/Contents/MacOS/ScienceDiscovery"),
      resolve("application/release/mac/ScienceDiscovery.app/Contents/MacOS/ScienceDiscovery"),
      "/Applications/ScienceDiscovery.app/Contents/MacOS/ScienceDiscovery",
    ];
    return candidates.find((p) => existsSync(p)) ?? null;
  }
  return null;
}

export function skipBlocked(info: TestInfo, reason: string): never {
  info.annotations.push({ type: "BLOCKED", description: reason });
  info.skip(true, reason);
  throw new Error(reason);
}

/**
 * Seed wizard-state.json so cold-start smoke can either test the wizard itself
 * (`skipWizard: false`) or jump straight into embedded-backend startup (`skipWizard: true`).
 */
function seedWizardState(userDataDir: string, dataDir: string): void {
  mkdirSync(userDataDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(
    join(userDataDir, "wizard-state.json"),
    JSON.stringify({ step: "done", dataDir, completedAt: new Date().toISOString() }, null, 2),
    "utf8",
  );
}

function readTokenFromDataDir(dataDir: string): string {
  const candidates = [
    join(dataDir, "local-access-token"),
    join(dataDir, "api-token"),
    join(dataDir, "token"),
  ];
  for (const file of candidates) {
    if (existsSync(file)) {
      const value = readFileSync(file, "utf8").trim();
      if (value) return value;
    }
  }
  return process.env.SD_SHELL_TOKEN?.trim() ?? "";
}

async function waitForEmbeddedHealth(
  origin: string,
  timeoutMs: number,
): Promise<{ status?: string; liveness?: string }> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "no response";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(3_000) });
      if (res.ok) {
        const body = (await res.json()) as { status?: string; liveness?: string };
        if (body.status === "ok" || body.liveness === "ok") return body;
        lastError = JSON.stringify(body);
      } else {
        lastError = `HTTP ${res.status}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((r) => setTimeout(r, 1_500));
  }
  throw new Error(`Embedded backend at ${origin}/health did not become healthy within ${timeoutMs}ms: ${lastError}`);
}

export async function launchPackagedClient(options: {
  skipWizard?: boolean;
  portEpoch?: number;
  startupTimeoutMs?: number;
  userDataDir?: string;
  dataDir?: string;
} = {}): Promise<PackagedClientHandle> {
  const executablePath = resolvePackagedExecutable();
  if (!executablePath) {
    throw new Error("BLOCKED: packaged Electron executable not found (set SD_E2E_ELECTRON_EXE)");
  }

  const ownedRoot = options.userDataDir ? null : mkdtempSync(join(tmpdir(), "sd-electron-e2e-"));
  const userDataDir = options.userDataDir ?? join(ownedRoot!, "userData");
  const dataDir = options.dataDir ?? join(ownedRoot!, "data");
  mkdirSync(userDataDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });

  if (options.skipWizard) {
    seedWizardState(userDataDir, dataDir);
  }

  const portEpoch = options.portEpoch ?? 4;
  const apiPort = 4310 + portEpoch * 10;
  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  const startupTimeoutMs = options.startupTimeoutMs ?? 180_000;

  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith("ELECTRON_")) {
      env[key] = value;
    }
  }
  env.SD_SHELL_USER_DATA_DIR = userDataDir;
  env.SD_SHELL_PORT_EPOCH = String(portEpoch);
  env.SD_SHELL_STARTUP_TIMEOUT_MS = String(startupTimeoutMs);
  env.SCIENCE_AGENT_ACCOUNTS_URL = "";
  env.SCIENCE_AGENT_SKILL_HUB_URL = "";

  const app = await electron.launch({
    executablePath,
    env,
    timeout: 60_000,
  });

  const window = await app.firstWindow({ timeout: 60_000 });
  if (options.skipWizard) {
    await waitForEmbeddedHealth(apiOrigin, startupTimeoutMs);
  }

  const apiToken = readTokenFromDataDir(dataDir);

  return {
    app,
    window,
    userDataDir,
    dataDir,
    apiOrigin,
    apiToken,
    async close() {
      await app.evaluate(async ({ app: electronApp }) => {
        electronApp.quit();
      }).catch(() => undefined);
      await app.close().catch(() => undefined);
    },
    cleanup() {
      if (ownedRoot) {
        rmSync(ownedRoot, { recursive: true, force: true });
      }
    },
  };
}

/**
 * Stub Electron's native save dialog in the main process so E2E tests can
 * exercise `export-sink.ts` and `export-history.ts` without blocking on OS UI.
 */
export async function stubSaveDialog(
  app: ElectronApplication,
  targetFilePath: string,
): Promise<void> {
  await app.evaluate(async ({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, targetFilePath);
}
