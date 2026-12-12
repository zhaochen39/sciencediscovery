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
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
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
    join(dataDir, "secrets", "auth-token"),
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
  healthUrl: string,
  timeoutMs: number,
): Promise<{ status?: string; liveness?: string }> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "no response";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(3_000) });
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
  throw new Error(`Embedded backend at ${healthUrl} did not become healthy within ${timeoutMs}ms: ${lastError}`);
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

  const portEpoch = options.portEpoch ?? 5;
  const publicPort = 4310 + portEpoch;
  const legacyPort = 4410 + portEpoch;
  const apiOrigin = `http://127.0.0.1:${publicPort}`;
  const healthEndpoint = `http://127.0.0.1:${legacyPort}/api/health`;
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

  const slowMo = Number(process.env.SD_E2E_SLOW_MO || "0");
  const app = await electron.launch({
    executablePath,
    args: [`--user-data-dir=${userDataDir}`],
    env,
    timeout: 60_000,
    ...(Number.isFinite(slowMo) && slowMo > 0 ? { slowMo } : {}),
  });

  const window = await app.firstWindow({ timeout: 60_000 });
  if (options.skipWizard) {
    await waitForEmbeddedHealth(healthEndpoint, startupTimeoutMs);
  }

  const apiToken = readTokenFromDataDir(dataDir);
  if (options.skipWizard) {
    // Wait until JiuwenSwarm behind the adapter is ready (not returning 502)
    // before handing control to tests that immediately submit a chat turn.
    const agentDeadline = Date.now() + Math.min(startupTimeoutMs, 120_000);
    while (Date.now() < agentDeadline) {
      try {
        const res = await fetch(`${apiOrigin}/agent/skills`, {
          headers: apiToken ? { authorization: `Bearer ${apiToken}` } : undefined,
          signal: AbortSignal.timeout(3_000),
        });
        if (res.ok) break;
      } catch {
        /* still warming up */
      }
      await new Promise((r) => setTimeout(r, 1_500));
    }
  }

  return {
    app,
    window,
    userDataDir,
    dataDir,
    apiOrigin,
    apiToken,
    async close() {
      // sd-shell intercepts window.close() to hide to tray unless quitConfirmed
      // is true; strip close listeners before calling app.quit() so will-quit
      // still fires and tears down the embedded backend tree cleanly.
      await app.evaluate(async ({ BrowserWindow, app: electronApp }) => {
        for (const w of BrowserWindow.getAllWindows()) {
          w.removeAllListeners("close");
        }
        electronApp.quit();
      }).catch(() => undefined);
      const exited = await Promise.race([
        app.close().then(() => true).catch(() => true),
        new Promise<boolean>((r) => setTimeout(() => r(false), 15_000)),
      ]);
      if (!exited) {
        try {
          app.process().kill();
        } catch {
          /* already exited */
        }
      }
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

export interface LocalOpenAiStub {
  baseUrl: string;
  model: string;
  apiToken: string;
  stop(): Promise<void>;
}

/**
 * Lightweight local OpenAI-compatible mock server that properly handles BOTH:
 * - non-streaming `POST /v1/chat/completions` (`stream: false` / omitted), used
 *   by the Desktop onboarding "测试并继续" (`POST /api/models/:id/test`) probe,
 * - streaming `POST /v1/chat/completions` (`stream: true`), used by JiuwenSwarm
 *   conversation turns, and
 * - `GET /v1/models` for model discovery.
 */
export async function startLocalOpenAiStub(options: {
  replyText?: string;
  model?: string;
  apiToken?: string;
} = {}): Promise<LocalOpenAiStub> {
  const replyText = options.replyText ?? "PACKAGED_ELECTRON_SMOKE_OK";
  const model = options.model ?? "packaged-smoke-model";
  const apiToken = options.apiToken ?? "packaged-smoke-stub-token";
  let seq = 0;

  const server: Server = createServer((req, res) => {
    const url = req.url ?? "/";
    if (req.method === "GET" && url.endsWith("/models")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ object: "list", data: [{ id: model, object: "model" }] }));
      return;
    }
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(Buffer.from(c)));
    req.on("end", () => {
      let body: { stream?: boolean; model?: string } = {};
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      } catch {
        body = {};
      }
      seq += 1;
      const id = `chatcmpl-packaged-smoke-${seq}`;
      const created = Math.floor(Date.now() / 1000);
      const activeModel = body.model || model;
      if (body.stream) {
        res.writeHead(200, { "cache-control": "no-cache", "content-type": "text/event-stream" });
        res.write(
          `data: ${JSON.stringify({
            id,
            object: "chat.completion.chunk",
            created,
            model: activeModel,
            choices: [{ index: 0, delta: { role: "assistant", content: replyText }, finish_reason: null }],
          })}\n\n`,
        );
        res.write(
          `data: ${JSON.stringify({
            id,
            object: "chat.completion.chunk",
            created,
            model: activeModel,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
            usage: { prompt_tokens: 10, completion_tokens: 6, total_tokens: 16 },
          })}\n\n`,
        );
        res.end("data: [DONE]\n\n");
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id,
          object: "chat.completion",
          created,
          model: activeModel,
          choices: [{ index: 0, message: { role: "assistant", content: replyText }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 6, total_tokens: 16 },
        }),
      );
    });
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", () => resolveListen());
  });
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}/v1`,
    model,
    apiToken,
    stop: () =>
      new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
      }),
  };
}

export interface RealLlmCredentials {
  baseUrl: string;
  model: string;
  token: string;
}

export function requireRealLlmCredentials(info: TestInfo): RealLlmCredentials {
  const missing: string[] = [];
  if (process.env.CI_ALLOW_REAL !== "1" && process.env.E2E_REAL !== "1") {
    missing.push("CI_ALLOW_REAL=1");
  }
  const baseUrl = process.env.E2E_LLM_BASE_URL?.trim() ?? "";
  const model = process.env.E2E_LLM_MODEL?.trim() ?? "";
  const token = process.env.E2E_LLM_TOKEN?.trim() ?? "";
  if (!baseUrl) missing.push("E2E_LLM_BASE_URL");
  if (!model) missing.push("E2E_LLM_MODEL");
  if (!token) missing.push("E2E_LLM_TOKEN");
  if (missing.length) {
    skipBlocked(info, `requires ${missing.join(", ")}`);
  }
  return { baseUrl, model, token };
}

/**
 * Complete the real first-run Desktop UI model configuration flow from scratch
 * (no POST /api/models shortcut):
 *   1. If the sign-in step ("账号登录") is shown, click "暂不登录，配置自定义模型".
 *   2. Fill 基础URL, API key, and model ID on "自定义模型配置".
 *   3. Click "测试并继续" and wait for "✓ 基础检查通过".
 *   4. Click "保存并进入工作台" and wait for ".app-shell" ("科研会话").
 */
export async function configureModelThroughFirstRunUi(
  win: Page,
  creds: RealLlmCredentials,
): Promise<void> {
  const skipSignIn = win.getByRole("button", { name: "暂不登录，配置自定义模型" });
  const customHeading = win.getByRole("heading", { name: "自定义模型配置" });
  const appShell = win.locator(".app-shell");

  // Wait until either the onboarding gate or app shell renders
  await Promise.race([
    skipSignIn.waitFor({ state: "visible", timeout: 30_000 }).catch(() => undefined),
    customHeading.waitFor({ state: "visible", timeout: 30_000 }).catch(() => undefined),
    appShell.waitFor({ state: "visible", timeout: 30_000 }).catch(() => undefined),
  ]);

  if (await skipSignIn.isVisible().catch(() => false)) {
    await skipSignIn.click();
  }

  await customHeading.waitFor({ state: "visible", timeout: 20_000 });
  await win.getByLabel("基础URL").fill(creds.baseUrl);
  await win.getByPlaceholder("请输入 API key").fill(creds.token);
  await win.getByPlaceholder("例如 deepseek-chat").fill(creds.model);

  await win.getByRole("button", { name: "测试并继续" }).click();

  // Wait for either the explicit "保存并进入工作台"/"进入工作台" confirmation button
  // (current source) or direct transition into ".app-shell" (earlier packaged builds).
  const finish = win.getByRole("button", { name: /保存并进入工作台|进入工作台|开始使用/u }).first();
  await Promise.race([
    finish.waitFor({ state: "visible", timeout: 60_000 }).catch(() => undefined),
    appShell.waitFor({ state: "visible", timeout: 60_000 }).catch(() => undefined),
  ]);
  if (await finish.isVisible().catch(() => false)) {
    await finish.click();
  }

  await appShell.waitFor({ state: "visible", timeout: 30_000 });
  await win.getByText("科研会话", { exact: true }).waitFor({ state: "visible", timeout: 20_000 });
}

/**
 * Ensure the specified model profile is selected in the Desktop composer's
 * model picker inside the live Electron window.
 */
export async function ensureModelSelectedInWindow(win: Page, modelDisplayName: string): Promise<void> {
  const modelPicker = win.getByRole("button", { name: /选择模型/u }).first();
  if (!(await modelPicker.isVisible({ timeout: 5_000 }).catch(() => false))) return;
  const pickerText = (await modelPicker.textContent()) ?? "";
  if (pickerText.includes(modelDisplayName)) return;
  await modelPicker.click();
  const option = win
    .getByRole("menuitem", { name: new RegExp(modelDisplayName, "u") })
    .or(win.getByRole("option", { name: new RegExp(modelDisplayName, "u") }))
    .or(win.getByRole("button", { name: new RegExp(modelDisplayName, "u") }))
    .first();
  if (await option.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await option.click();
  } else {
    await win.keyboard.press("Escape");
  }
}
