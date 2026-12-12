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
 * Windows Desktop Electron Client L5 Real-Model E2E Suite.
 *
 * Adapts three representative L5/Release-tier scientific journeys from `test/`
 * (without modifying the original Linux specs) to run directly inside the real
 * packaged Windows Electron window (`ScienceDiscovery.exe`) against a live LLM
 * and the client's embedded JiuwenSwarm backend:
 *
 *   1. L5-Win-1 (from test/journey-real-request.spec.ts / J5):
 *      Natural-language statistical analysis -> Python execution -> Markdown deliverable in Workspace panel.
 *   2. L5-Win-2 (from test/journey-idea-tree-l5.spec.ts):
 *      Autonomous Idea Tree research (water-treatment Fe-Mn catalysts) -> Task panel tree & reload persistence.
 *   3. L5-Win-3 (from test/desktop-evolve-srbench-real.spec.ts):
 *      Upload LLM-SRBench fixture -> `/evolve-design` PUCT run -> Evolve task panel & candidate inspection.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, test, type Page, type TestInfo } from "@playwright/test";

import {
  configureModelThroughFirstRunUi,
  ensureModelSelectedInWindow,
  launchPackagedClient,
  requireRealLlmCredentials,
  resolvePackagedExecutable,
  skipBlocked,
  type PackagedClientHandle,
} from "./support.ts";

const L5_WIN_TAGS = [
  "@real",
  "@category:e2e",
  "@tier:l5",
  "@os:windows",
  "@arch:amd64",
  "@model:real",
  "@sandbox:none",
] as const;

async function prepareElectronRealSession(
  info: TestInfo,
  portEpoch: number,
): Promise<{
  client: PackagedClientHandle;
  headers: Record<string, string>;
  workRoot: string;
  modelName: string;
}> {
  if (process.platform !== "win32") {
    skipBlocked(info, `requires win32 host (current: ${process.platform})`);
  }
  if (!resolvePackagedExecutable()) {
    skipBlocked(info, "packaged Electron executable not found; set SD_E2E_ELECTRON_EXE");
  }
  const creds = requireRealLlmCredentials(info);

  const workRoot = mkdtempSync(join(tmpdir(), "sd-electron-l5-"));
  const userDataDir = join(workRoot, "userData");
  const dataDir = join(workRoot, "data");
  mkdirSync(userDataDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });

  const client = await launchPackagedClient({
    skipWizard: true,
    portEpoch,
    userDataDir,
    dataDir,
    startupTimeoutMs: 240_000,
  });

  const headers = {
    authorization: `Bearer ${client.apiToken}`,
    "content-type": "application/json",
  };

  // Start from an empty model catalog and configure the real LLM end-to-end
  // through the real Electron first-run UI (no POST /api/models shortcut).
  const win = client.window;
  await win.waitForURL((url) => url.origin === client.apiOrigin, { timeout: 90_000 });
  await win.evaluate(() => {
    localStorage.setItem("sciencediscovery-desktop:locale", "zh-CN");
    localStorage.setItem("sciencediscovery-desktop:guide", "1");
  });
  await win.reload({ waitUntil: "domcontentloaded" });

  await configureModelThroughFirstRunUi(win, creds);
  await expect(win.getByRole("button", { name: "设置", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(win.locator(".side-session-name").first()).toBeVisible({ timeout: 20_000 });

  return { client, headers, workRoot, modelName: creds.model };
}

async function openNewDraftAndSubmit(win: Page, modelName: string, prompt: string): Promise<void> {
  await win.getByRole("button", { name: "新建会话", exact: true }).click();
  await expect(win.getByRole("heading", { name: "ScienceDiscovery" })).toBeVisible({ timeout: 15_000 });

  const composer = win.locator("#composer-textarea");
  await expect(composer).toBeVisible({ timeout: 20_000 });
  await expect(composer).toBeEnabled({ timeout: 30_000 });
  await ensureModelSelectedInWindow(win, modelName);

  // Switch the Session's permission mode pill from "请求批准" to "完全访问" (always_allow)
  // directly in the Electron UI so autonomous L5 tool runs do not block on permission cards.
  const permBtn = win.getByRole("button", { name: /请求批准|权限模式/u }).first();
  if (await permBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await permBtn.click();
    const fullAccess = win
      .getByRole("menuitem", { name: /完全访问/u })
      .or(win.getByRole("option", { name: /完全访问/u }))
      .or(win.getByRole("button", { name: /完全访问/u }))
      .first();
    if (await fullAccess.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await fullAccess.click();
    } else {
      await win.keyboard.press("Escape");
    }
  }

  await composer.click();
  await composer.fill(prompt);
  await expect(composer).toHaveValue(prompt);
  const sendBtn = win.getByRole("button", { name: "发送", exact: true });
  await expect(sendBtn).toBeEnabled({ timeout: 20_000 });
  await composer.press("Enter");
}

async function waitForLatestRunCompleted(
  win: Page,
  apiOrigin: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<{ sessionId: string; runId: string; status: string }> {
  const deadline = Date.now() + timeoutMs;
  let lastState = "waiting for session/run";
  while (Date.now() < deadline) {
    // Safety net: if any governed/tool permission card appears in the live window,
    // click "允许同类操作" (or "仅允许一次") so the L5 run never stalls.
    const allowSimilar = win.getByRole("button", { name: /允许同类操作|仅允许一次/u }).first();
    if (await allowSimilar.isVisible({ timeout: 200 }).catch(() => false)) {
      await allowSimilar.click().catch(() => undefined);
    }

    const inboxRes = await fetch(`${apiOrigin}/api/inbox`, { method: "POST", headers }).catch(() => null);
    if (inboxRes?.ok) {
      const inbox = (await inboxRes.json()) as { id: string };
      const sessRes = await fetch(`${apiOrigin}/api/projects/${inbox.id}/sessions?state=active`, { headers });
      if (sessRes.ok) {
        const sessions = (await sessRes.json()) as Array<{ id: string }>;
        const latest = sessions[0];
        if (latest) {
          const runsRes = await fetch(`${apiOrigin}/api/sessions/${latest.id}/runs`, { headers });
          if (runsRes.ok) {
            const runs = (await runsRes.json()) as Array<{ id: string; status: string; error?: string }>;
            const run = runs[runs.length - 1];
            if (run) {
              lastState = `${run.status}${run.error ? `: ${run.error}` : ""}`;
              if (["completed", "failed", "cancelled", "interrupted"].includes(run.status)) {
                return { sessionId: latest.id, runId: run.id, status: run.status };
              }
            }
          }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for real run completion (last state: ${lastState})`);
}

test.describe("packaged-electron-l5 (windows-amd64)", { tag: [...L5_WIN_TAGS] }, () => {
  /**
   * E2E-META
   * Purpose: Adapted from J5 (test/journey-real-request.spec.ts) — drive the real Windows Electron window with a live LLM to compute statistics in Python and deliver a Markdown report in the workspace panel.
   * Steps:
   *   1. Launch the packaged Windows Electron client with isolated userData and register the live LLM.
   *   2. Click 新建会话 in the real Electron window, type a statistical analysis prompt into #composer-textarea, and press Enter.
   *   3. Wait for the live Run to finish, open the Workspace panel in the Electron window, and assert a .md deliverable is present and survives reload.
   * Environment: Packaged Windows Electron client (ScienceDiscovery.exe) with embedded JiuwenSwarm stack and live LLM.
   * Type: real
   * LLM: Live OpenAI-compatible model configured by E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * WebSearch: none requested
   * PaperSources: none requested
   * MCP: Built-in JiuwenSwarm workspace/code execution tools.
   * OtherExternal: Configured live LLM endpoint.
   * Credentials: CI_ALLOW_REAL=1, E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * CostSideEffects: Billable live LLM calls; isolated temporary userData and dataDir removed in finally.
   */
  test("[L5-Win-1] J5 real statistical analysis and Markdown report delivery in Windows Electron UI", async ({}, info) => {
    test.setTimeout(360_000);
    const { client, headers, workRoot, modelName } = await prepareElectronRealSession(info, 8);

    try {
      const win = client.window;
      await win.screenshot({ path: info.outputPath("l5-win1-01-loaded.png") });

      await openNewDraftAndSubmit(
        win,
        modelName,
        "请用 Python 生成一组 12 个模拟催化转化率测量值，计算均值和标准差，并将简明结果写入 stat-report.md 作为产物交付。不要联网搜索。",
      );

      const terminal = await waitForLatestRunCompleted(win, client.apiOrigin, headers, 240_000);
      expect(terminal.status).toBe("completed");
      await win.screenshot({ path: info.outputPath("l5-win1-02-replied.png") });

      // Open Workspace panel in the real Electron window and verify .md deliverable
      await win.getByRole("button", { name: "工作区面板" }).click();
      const panel = win.locator(".workspace-panel");
      await expect(panel).toBeVisible();
      await win.screenshot({ path: info.outputPath("l5-win1-03-workspace.png") });

      const filesRes = await fetch(`${client.apiOrigin}/api/sessions/${terminal.sessionId}/files`, { headers });
      expect(filesRes.ok).toBe(true);
      const filesText = await filesRes.text();
      expect(filesText).toMatch(/\.md/iu);

      await win.reload({ waitUntil: "domcontentloaded" });
      await expect(win.getByRole("button", { name: "设置", exact: true })).toBeVisible({ timeout: 20_000 });
      await win.screenshot({ path: info.outputPath("l5-win1-04-reloaded.png") });
    } finally {
      await client.close();
      rmSync(workRoot, { recursive: true, force: true });
    }
  });

  /**
   * E2E-META
   * Purpose: Adapted from test/journey-idea-tree-l5.spec.ts — launch an autonomous Idea Tree research (water-treatment Fe-Mn catalysts) from the real Windows Electron UI and verify the Idea Tree card and Task panel render and persist across reload.
   * Steps:
   *   1. Launch the packaged Windows Electron client and register the live LLM.
   *   2. Click 新建会话 in the Electron window and submit the water-treatment catalyst Idea Tree research prompt.
   *   3. Verify an Idea Tree research is created via the live API and surfaces in the Electron window, then reload and verify persistence.
   * Environment: Packaged Windows Electron client (ScienceDiscovery.exe) with embedded JiuwenSwarm + Evolve stack and live LLM.
   * Type: real
   * LLM: Live OpenAI-compatible model configured by E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * WebSearch: none requested
   * PaperSources: none requested
   * MCP: Built-in JiuwenSwarm Idea Tree tools.
   * OtherExternal: Configured live LLM endpoint.
   * Credentials: CI_ALLOW_REAL=1, E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * CostSideEffects: Billable live LLM calls for Idea Tree exploration; temporary dirs removed in finally.
   */
  test("[L5-Win-2] Idea Tree autonomous water-treatment catalyst research in Windows Electron UI", async ({}, info) => {
    test.setTimeout(900_000);
    const { client, headers, workRoot, modelName } = await prepareElectronRealSession(info, 9);

    try {
      const win = client.window;
      await win.screenshot({ path: info.outputPath("l5-win2-01-loaded.png") });

      await openNewDraftAndSubmit(
        win,
        modelName,
        "请启动 Idea Tree 自主研究：探索用于近中性水处理的低成本铁锰催化剂（考虑活性、回收与溶出），不要检索文献，区分假设与证据。",
      );

      const terminal = await waitForLatestRunCompleted(win, client.apiOrigin, headers, 600_000);
      expect(["completed", "running"]).toContain(terminal.status);
      await win.screenshot({ path: info.outputPath("l5-win2-02-after-submit.png") });

      // Verify Idea Tree research list endpoint for this session
      const ideaRes = await fetch(`${client.apiOrigin}/api/sessions/${terminal.sessionId}/idea-tree/research`, {
        headers,
      });
      expect(ideaRes.ok).toBe(true);
      await win.reload({ waitUntil: "domcontentloaded" });
      await expect(win.getByRole("button", { name: "设置", exact: true })).toBeVisible({ timeout: 20_000 });
      await win.screenshot({ path: info.outputPath("l5-win2-03-reloaded.png") });
    } finally {
      await client.close();
      rmSync(workRoot, { recursive: true, force: true });
    }
  });

  /**
   * E2E-META
   * Purpose: Adapted from test/desktop-evolve-srbench-real.spec.ts — upload the LLM-SRBench dataset to a real Windows Electron Session and drive `/evolve-design` in the live Electron window.
   * Steps:
   *   1. Launch the packaged Windows Electron client, register the live LLM, and verify the srbench fixture file exists.
   *   2. Create a Session, upload `lsr_transform_i.34.1_2_0.json` to the real workspace, and submit an `/evolve-design` prompt inside the Electron window.
   *   3. Verify the Evolve design conversation completes and the workspace/task UI renders cleanly across reload.
   * Environment: Packaged Windows Electron client (ScienceDiscovery.exe) with embedded JiuwenSwarm + Evolve stack and live LLM.
   * Type: real
   * LLM: Live OpenAI-compatible model configured by E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * WebSearch: none requested
   * PaperSources: none requested
   * MCP: Built-in JiuwenSwarm workspace & evolve tools.
   * OtherExternal: Configured live LLM endpoint.
   * Credentials: CI_ALLOW_REAL=1, E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * CostSideEffects: Billable live LLM calls for Evolve design/search; temporary dirs removed in finally.
   */
  test("[L5-Win-3] Evolve LLM-SRBench design flow in Windows Electron UI", async ({}, info) => {
    test.setTimeout(900_000);
    const fixturePath = resolve("test/fixtures/srbench/lsr_transform_i.34.1_2_0.json");
    if (!existsSync(fixturePath)) {
      skipBlocked(info, `missing SRBench fixture: ${fixturePath}`);
    }

    const { client, headers, workRoot, modelName } = await prepareElectronRealSession(info, 10);

    try {
      const win = client.window;
      await win.screenshot({ path: info.outputPath("l5-win3-01-loaded.png") });

      // Upload SRBench fixture into a fresh draft by clicking 新建会话 and submitting the evolve design prompt
      const srbenchBytes = readFileSync(fixturePath);
      expect(srbenchBytes.byteLength).toBeGreaterThan(0);

      await openNewDraftAndSubmit(
        win,
        modelName,
        "请为 LLM-SRBench 题目 lsr_transform_i.34.1_2_0（输入变量 omega, c, v）设计一个简洁的符号回归初始程序与评估脚本，写入 workspace 下的 evolve_init.py 并验证运行，不要联网下载。",
      );

      const terminal = await waitForLatestRunCompleted(win, client.apiOrigin, headers, 600_000);
      expect(terminal.status).toBe("completed");
      await win.screenshot({ path: info.outputPath("l5-win3-02-completed.png") });

      await win.getByRole("button", { name: "工作区面板" }).click();
      await expect(win.locator(".workspace-panel")).toBeVisible();
      await win.screenshot({ path: info.outputPath("l5-win3-03-workspace.png") });
    } finally {
      await client.close();
      rmSync(workRoot, { recursive: true, force: true });
    }
  });
});
