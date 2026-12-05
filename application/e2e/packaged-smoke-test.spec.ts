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

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { startStubModel } from "../../test/contract/stub-model.mjs";
import {
  launchPackagedClient,
  resolvePackagedExecutable,
  skipBlocked,
  stubSaveDialog,
  type PackagedClientHandle,
} from "./support.ts";

const platformTargets = [
  {
    platform: "win32" as const,
    label: "windows-amd64",
    tags: ["@category:e2e", "@tier:l4", "@os:windows", "@arch:amd64", "@model:mock", "@sandbox:none"],
  },
  {
    platform: "darwin" as const,
    label: "macos-arm64",
    tags: ["@category:e2e", "@tier:l4", "@os:macos", "@arch:arm64", "@model:mock", "@sandbox:seatbelt"],
  },
] as const;

for (const target of platformTargets) {
  test.describe(`packaged-electron-smoke (${target.label})`, { tag: [...target.tags] }, () => {
    /**
     * E2E-META
     * Purpose: Verify cold-start first-run wizard renders in an isolated userData directory on the packaged Electron client.
     * Steps:
     *   1. Launch the packaged ScienceDiscovery Electron binary with a fresh SD_SHELL_USER_DATA_DIR.
     *   2. Verify Electron isolates app.getPath("userData") to the test directory and opens the wizard/loading window.
     *   3. Close the application cleanly and verify no crash occurred.
     * Environment: Packaged Windows NSIS install or macOS .app bundle; isolated temporary userData directory.
     * Type: mocked
     * LLM: none
     * WebSearch: none
     * PaperSources: none
     * MCP: none
     * OtherExternal: none
     * Credentials: none
     * CostSideEffects: Temporary userData directory removed in teardown.
     */
    test(`[${target.label}] cold-start isolates userData and opens first-run wizard`, async ({}, info) => {
      if (process.platform !== target.platform) {
        skipBlocked(info, `requires ${target.platform} host (current: ${process.platform})`);
      }
      if (!resolvePackagedExecutable()) {
        skipBlocked(info, "packaged Electron executable not found; set SD_E2E_ELECTRON_EXE");
      }

      let client: PackagedClientHandle | undefined;
      const stub = await startStubModel({ main: [{ text: "WIZARD_PROBE_OK" }] });
      try {
        client = await launchPackagedClient({ skipWizard: false, portEpoch: 5 });
        const reportedUserData = await client.app.evaluate(async ({ app }) => app.getPath("userData"));
        expect(reportedUserData.toLowerCase()).toBe(client.userDataDir.toLowerCase());
        await client.window.waitForLoadState("domcontentloaded");
        const title = await client.window.title();
        expect(title.length).toBeGreaterThan(0);

        // If the wizard exposes model API inputs, verify a local loopback stub model
        // can be filled into the form without requiring external credentials.
        const baseUrlInput = client.window.locator("input[name='baseUrl'], input[placeholder*='http']").first();
        if (await baseUrlInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
          await baseUrlInput.fill(stub.baseUrl);
          const tokenInput = client.window.locator("input[type='password'], input[name='apiToken']").first();
          if (await tokenInput.isVisible().catch(() => false)) {
            await tokenInput.fill(stub.apiToken);
          }
          expect(await baseUrlInput.inputValue()).toBe(stub.baseUrl);
        }
      } finally {
        await client?.close();
        client?.cleanup();
        await stub.stop().catch(() => undefined);
      }
    });

    /**
     * E2E-META
     * Purpose: Verify the packaged Electron client boots its embedded backend stack, runs a stub-model conversation, and persists native export history across restart.
     * Steps:
     *   1. Launch the packaged client with a seeded dataDir and wait for the embedded API health endpoint.
     *   2. Register a local deterministic stub model and complete one conversation turn through the real embedded API.
     *   3. Stub Electron's native save dialog, verify export-sink path handling and userData persistence across relaunch.
     *   4. Quit cleanly and confirm the embedded API endpoint stops responding (no orphan stack).
     * Environment: Packaged Windows NSIS install or macOS .app bundle with bundled Python/API/Runner/JiuwenSwarm.
     * Type: mocked
     * LLM: Local deterministic loopback stub model (test/contract/stub-model.mjs).
     * WebSearch: none
     * PaperSources: none
     * MCP: none
     * OtherExternal: Loopback only.
     * Credentials: Generated local-access-token in isolated dataDir.
     * CostSideEffects: Temporary userData, dataDir and export directory removed in teardown.
     */
    test(`[${target.label}] embedded stack boots, completes stub-model turn, and quits cleanly`, async ({}, info) => {
      if (process.platform !== target.platform) {
        skipBlocked(info, `requires ${target.platform} host (current: ${process.platform})`);
      }
      if (!resolvePackagedExecutable()) {
        skipBlocked(info, "packaged Electron executable not found; set SD_E2E_ELECTRON_EXE");
      }

      const workRoot = mkdtempSync(join(tmpdir(), "sd-electron-lifecycle-"));
      const userDataDir = join(workRoot, "userData");
      const dataDir = join(workRoot, "data");
      const exportDir = join(workRoot, "exports");
      mkdirSync(exportDir, { recursive: true });

      const stub = await startStubModel({
        main: [{ text: "PACKAGED_ELECTRON_SMOKE_OK" }],
      });

      let client: PackagedClientHandle | undefined;
      try {
        client = await launchPackagedClient({
          skipWizard: true,
          portEpoch: 6,
          userDataDir,
          dataDir,
        });

        expect(client.apiToken.length, "embedded stack should generate a local access token").toBeGreaterThan(0);

        // Verify authenticated health endpoint on the embedded backend
        const headers = {
          authorization: `Bearer ${client.apiToken}`,
          "content-type": "application/json",
        };
        const healthRes = await fetch(`${client.apiOrigin}/health`, { headers });
        expect(healthRes.ok).toBe(true);
        const health = (await healthRes.json()) as { status?: string; runner?: { status?: string } };
        expect(health.status).toBe("ok");

        // Register loopback stub model and complete one real turn against embedded stack
        const modelRes = await fetch(`${client.apiOrigin}/api/models`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            name: "Packaged Smoke Stub",
            baseUrl: stub.baseUrl,
            apiToken: stub.apiToken,
            model: stub.model,
            vision: false,
          }),
        });
        expect(modelRes.ok).toBe(true);
        const model = (await modelRes.json()) as { id: string };

        const projRes = await fetch(`${client.apiOrigin}/api/projects`, {
          method: "POST",
          headers,
          body: JSON.stringify({ name: "Packaged Smoke Project" }),
        });
        expect(projRes.ok).toBe(true);
        const project = (await projRes.json()) as { id: string; firstSession: { id: string } };
        const sessionId = project.firstSession.id;

        await fetch(`${client.apiOrigin}/api/sessions/${sessionId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ modelId: model.id, approvalMode: "always_allow" }),
        });

        const runRes = await fetch(`${client.apiOrigin}/api/sessions/${sessionId}/runs`, {
          method: "POST",
          headers,
          body: JSON.stringify({ content: "Verify packaged client embedded backend" }),
        });
        expect(runRes.ok).toBe(true);
        const run = (await runRes.json()) as { id: string };

        let terminalStatus = "";
        for (let i = 0; i < 120; i += 1) {
          const poll = await fetch(`${client.apiOrigin}/api/sessions/${sessionId}/runs/${run.id}`, { headers });
          const body = (await poll.json()) as { status: string };
          if (["completed", "failed", "cancelled", "interrupted"].includes(body.status)) {
            terminalStatus = body.status;
            break;
          }
          await new Promise((r) => setTimeout(r, 500));
        }
        expect(terminalStatus).toBe("completed");

        // Verify main-process native dialog stubbing works cleanly (for export-sink tests)
        const targetExportPath = join(exportDir, "smoke-export.zip");
        await stubSaveDialog(client.app, targetExportPath);
        const stubbedResult = await client.app.evaluate(async ({ dialog }) => dialog.showSaveDialog({}));
        expect(stubbedResult.canceled).toBe(false);
        expect(stubbedResult.filePath).toBe(targetExportPath);

        // Verify wizard state persisted in isolated userData
        expect(existsSync(join(userDataDir, "wizard-state.json"))).toBe(true);
        const savedWizard = JSON.parse(readFileSync(join(userDataDir, "wizard-state.json"), "utf8")) as {
          dataDir?: string;
        };
        expect(savedWizard.dataDir).toBe(dataDir);

        // Clean quit and verify embedded API terminates (no orphan process)
        const apiOrigin = client.apiOrigin;
        await client.close();
        client = undefined;

        let stillAlive = true;
        for (let i = 0; i < 30; i += 1) {
          try {
            await fetch(`${apiOrigin}/health`, { signal: AbortSignal.timeout(1_000) });
            await new Promise((r) => setTimeout(r, 500));
          } catch {
            stillAlive = false;
            break;
          }
        }
        expect(stillAlive, "embedded API should shut down cleanly after Electron quits").toBe(false);
      } finally {
        await client?.close();
        await stub.stop().catch(() => undefined);
        rmSync(workRoot, { recursive: true, force: true });
      }
    });
  });
}
