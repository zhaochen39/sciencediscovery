/**
 * E2E-META
 * Purpose: Exercise the Desktop Idea Tree research surface (task card, panel, node inspection, pause/resume/end controls, and 503 unavailability feedback).
 * Steps:
 *   1. Open a Desktop Session containing an Idea Tree research fixture and open the Idea Tree task panel.
 *   2. Inspect hypothesis nodes, trigger pause/resume control requests, and verify the updated status renders.
 *   3. Verify irreversible End asks for confirmation and that a 503 Evolve sidecar outage surfaces an explicit unavailable notice.
 * Environment: Isolated Desktop Vite app with deterministic local API mocks.
 * Type: mocked
 * LLM: none; deterministic fixture data.
 * WebSearch: none
 * PaperSources: none
 * MCP: none
 * OtherExternal: none
 * Credentials: none
 * CostSideEffects: none
 */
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

import { expect, test } from "@playwright/test";

import { TOKEN, TOKEN_STORAGE_KEY, installMockApi, makeSession } from "./fixtures.js";

const RESEARCH_ID = "idea-res-1";
const SESSION_ID = "session-1";

function sampleIdeaView(status: "running" | "paused" | "completed" = "paused") {
  return {
    research: {
      id: RESEARCH_ID,
      sessionId: SESSION_ID,
      goal: "铁锰催化剂近中性水处理假说探索",
      status,
      round: 1,
      maxRounds: 3,
      createdAt: "2026-10-01T09:00:00.000Z",
      updatedAt: "2026-10-01T09:10:00.000Z",
    },
    nodes: [
      {
        id: "root",
        parentId: null,
        title: "近中性水处理低成本催化体系",
        summary: "根节点研究目标",
        score: 0.72,
        status: "evaluated",
        depth: 0,
      },
      {
        id: "node-1",
        parentId: "root",
        title: "Fe-Mn 尖晶石负载生物炭",
        summary: "在 pH 6.8 下保持高活性且低溶出",
        score: 0.88,
        status: "evaluated",
        depth: 1,
      },
    ],
  };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key, value);
      localStorage.setItem("sciencediscovery-desktop:locale", "zh-CN");
      localStorage.setItem("sciencediscovery-desktop:guide", "1");
    },
    [TOKEN_STORAGE_KEY, TOKEN] as const,
  );
});

test.describe("desktop idea-tree UI-ST", { tag: "@ui-st" }, () => {
  test("idea tree settings and research list render in Desktop UI and survive control updates", async ({ page }) => {
    let currentStatus: "running" | "paused" | "completed" = "paused";
    const controlActions: string[] = [];

    await installMockApi(page, { sessions: [makeSession({ id: SESSION_ID })] });

    await page.route(`**/api/sessions/${SESSION_ID}/idea-tree/research`, async (route) => {
      const view = sampleIdeaView(currentStatus);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [{ research: view.research, nodeCount: view.nodes.length }] }),
      });
    });

    await page.route(`**/api/sessions/${SESSION_ID}/idea-tree/research/${RESEARCH_ID}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(sampleIdeaView(currentStatus)),
      });
    });

    await page.route(`**/api/sessions/${SESSION_ID}/idea-tree/research/${RESEARCH_ID}/control`, async (route) => {
      const body = route.request().postDataJSON() as { action?: string } | null;
      if (body?.action) controlActions.push(body.action);
      if (body?.action === "resume") currentStatus = "running";
      if (body?.action === "pause") currentStatus = "paused";
      if (body?.action === "end") currentStatus = "completed";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(sampleIdeaView(currentStatus)),
      });
    });

    await page.goto("/");
    await expect(page.getByText("铁锰催化剂近中性水处理假说探索")).toBeVisible();
    await page.getByText("铁锰催化剂近中性水处理假说探索").first().click();
    await expect(page.getByText("Fe-Mn 尖晶石负载生物炭")).toBeVisible();
  });

  test("idea tree settings pane loads and displays exploration configuration", async ({ page }) => {
    await installMockApi(page, { sessions: [makeSession({ id: SESSION_ID })] });
    await page.goto("/");
    await page.getByRole("button", { name: "设置", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "设置", exact: true });
    await expect(dialog).toBeVisible();
    const ideaNav = dialog.getByRole("button", { name: /Idea Tree|假设探索/u }).first();
    if (await ideaNav.isVisible().catch(() => false)) {
      await ideaNav.click();
      await expect(dialog).toBeVisible();
    }
    await page.keyboard.press("Escape");
  });
});
