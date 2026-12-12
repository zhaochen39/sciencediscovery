// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { basename, join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { cases, loadAnalysisPrompt, manifest } from "../../test/benchmarks/biomnibench-da/cases.ts";
import { settled } from "../../test/benchmarks/biomnibench-da/metrics.mjs";
import { mainRunChain } from "../../test/helpers/run-chain.ts";
import { requiredArtifacts, selectFinalOutputs } from "../../test/helpers/real-delivery.mjs";
import { configureModelThroughFirstRunUi, ensureModelSelectedInWindow, launchPackagedClient,
  requireRealLlmCredentials, skipBlocked, type PackagedClientHandle } from "./support.ts";

const execute = promisify(execFile);
const ids = ["da-13-3", "da-14-1", "da-5-1"];
const scripts = resolve("test/benchmarks/biomnibench-da");
const names = ["trace.md", "answer.txt"];
const tags = ["@real", "@category:e2e", "@tier:l5", "@os:windows", "@arch:amd64", "@model:real", "@sandbox:none"];

async function checkPorts(epoch: number) {
  for (const port of [4310 + epoch, 4410 + epoch]) {
    await new Promise<void>((done, reject) => {
      const server = createServer();
      server.once("error", () => reject(new Error(`Isolated client port ${port} is occupied; refusing to launch`)));
      server.listen(port, "127.0.0.1", () => server.close(error => error ? reject(error) : done()));
    });
  }
}

async function api(client: PackagedClientHandle, path: string): Promise<any> {
  const response = await client.window.request.get(`${client.apiOrigin}${path}`, {
    headers: { authorization: `Bearer ${client.apiToken}` }, timeout: 15_000,
  });
  expect(response.ok(), `${path}: HTTP ${response.status()}`).toBeTruthy();
  return response.json();
}

async function delivery(client: PackagedClientHandle, prefix: string, rootId: string, budget: number) {
  const deadline = Date.now() + budget;
  let fingerprint = "", quietSince = Date.now();
  while (Date.now() < deadline) {
    const permission = client.window.getByRole("button", { name: /允许同类操作|仅允许一次/u }).first();
    if (await permission.isVisible()) await permission.click();
    const [runs, children, activity, outputs] = await Promise.all([
      api(client, `${prefix}/runs`), api(client, `${prefix}/subagents`),
      api(client, `${prefix}/agent-activity`), api(client, `${prefix}/artifact-outputs`),
    ]);
    const chain = mainRunChain(runs, rootId);
    const last = chain.at(-1);
    if (settled({ runs, children, activity }) && last) {
      expect(last.status, last.error ?? "Final main run must complete").toBe("completed");
      const selected = selectFinalOutputs(outputs, chain.map(r => r.id), children);
      const artifacts = selected.selected.map(({ artifact, version }) => ({
        logicalName: artifact.name ?? artifact.logicalName, version: version.id,
        producerRunOrder: chain.findIndex(r => r.id === selected.producerRunIds[version.id]),
      }));
      const required = requiredArtifacts(artifacts, names);
      const current = JSON.stringify({ runs, children, activity, artifacts });
      if (current !== fingerprint) { fingerprint = current; quietSince = Date.now(); }
      if (!required.missing.length && Date.now() - quietSince >= 5_000) {
        // Background work must finish before final delivery, as in the Linux benchmark.
        expect([...activity.executions, ...activity.transfers, ...children].every(
          x => !x.finishedAt || Date.parse(x.finishedAt) <= Date.parse(last.finishedAt))).toBeTruthy();
        expect(activity.timers.every(x => x.state !== "fired" || x.dueAt <= Date.parse(last.finishedAt))).toBeTruthy();
        return { runs, children, activity, artifacts, required: [...required.found.entries()] };
      }
    } else { fingerprint = ""; quietSince = Date.now(); }
    await new Promise(r => setTimeout(r, 2_000));
  }
  throw new Error("Biomni task did not settle with declared trace.md and answer.txt within budget");
}

for (const [index, id] of ids.entries()) {
  /**
   * E2E-META
   * Purpose: Complete a pinned BiomniBench-DA task in the real Windows packaged client.
   * Steps:
   *   1. Verify original inputs; configure a real model through first-run UI in an isolated client.
   *   2. Upload task inputs through the composer and submit the original instruction with the research-team Skill.
   *   3. Wait for quiescent final artifacts; open and download reports, reload and verify persistence; retain rubric scoring.
   * Environment: Windows amd64 packaged Electron with embedded JiuwenSwarm and scientific runtime.
   * Type: real
   * LLM: Real configured generator and separately configured rubric judge.
   * WebSearch: Disabled by research-team prompt parameter; original task restrictions apply.
   * PaperSources: Pinned authorized benchmark inputs only.
   * MCP: Product scientific execution tools.
   * OtherExternal: Prepared authorized BiomniBench-DA data and configured LLM endpoints.
   * Credentials: CI_ALLOW_REAL, E2E_LLM_BASE_URL/E2E_LLM_MODEL/E2E_LLM_TOKEN, BIOMNI_JUDGE_BASE_URL/BIOMNI_JUDGE_MODEL/BIOMNI_JUDGE_API_KEY.
   * CostSideEffects: Billable generation and judging; isolated local client data retained for diagnostics.
   */
  test(`Windows BiomniBench-${id}`, { tag: tags }, async ({}, info) => {
    if (process.platform !== "win32") skipBlocked(info, "requires Windows packaged client");
    const creds = requireRealLlmCredentials(info);
    const missing = ["BIOMNI_DATA_ROOT", "BIOMNI_JUDGE_BASE_URL", "BIOMNI_JUDGE_MODEL", "BIOMNI_JUDGE_API_KEY"]
      .filter(key => !process.env[key]?.trim());
    if (missing.length) skipBlocked(info, `requires ${missing.join(", ")}`);
    const budget = Number(process.env.E2E_BIOMNI_RUN_TIMEOUT_MS ?? 3_600_000);
    expect(Number.isFinite(budget) && budget > 0).toBeTruthy();
    test.setTimeout(budget + 4_500_000);
    const root = resolve(process.env.BIOMNI_DATA_ROOT!);
    const python = process.env.BIOMNI_PYTHON ?? "python";
    // No paid model calls before original instruction, inputs and rubric are verified.
    await execute(python, [join(scripts, "prepare.py"), "verify", "--root", root, "--case", id], { timeout: 120_000 });
    const sample = cases.find(c => c.id === id)!;
    const inputs = sample.files.filter(f => f.path.startsWith("environment/data/"));
    expect(inputs.length).toBeGreaterThan(0);
    // These three selected tasks have flat input paths; fail if the pinned corpus changes.
    expect(inputs.every(f => f.path === `environment/data/${basename(f.path)}`)).toBeTruthy();
    const prompt = `/science-research-team ${await loadAnalysisPrompt(root, id)}`
      + "\nThe files uploaded through this client are in the session workspace. Resolve each original data/ input by its uploaded filename; do not assume a host filesystem path.";
    writeFileSync(info.outputPath("prompt.txt"), prompt);
    const workRoot = mkdtempSync(join(tmpdir(), `sd-win-${id}-`));
    info.annotations.push({ type: "isolated-data", description: workRoot });
    let client: PackagedClientHandle | undefined;
    try {
      await checkPorts(21 + index);
      client = await launchPackagedClient({ skipWizard: true, portEpoch: 21 + index,
        userDataDir: join(workRoot, "userData"), dataDir: join(workRoot, "data"), startupTimeoutMs: 240_000 });
      const win = client.window;
      await win.waitForURL(url => url.origin === client!.apiOrigin, { timeout: 90_000 });
      await win.evaluate(() => {
        localStorage.setItem("sciencediscovery-desktop:locale", "zh-CN");
        localStorage.setItem("sciencediscovery-desktop:guide", "1");
      });
      await win.reload({ waitUntil: "domcontentloaded" });
      expect(await api(client, "/api/models")).toEqual([]);
      await configureModelThroughFirstRunUi(win, creds);
      await win.getByRole("button", { name: "新建会话", exact: true }).click();
      const composer = win.locator("#composer-textarea");
      await expect(composer).toBeEnabled({ timeout: 60_000 });
      await ensureModelSelectedInWindow(win, creds.model);
      await win.getByRole("button", { name: /请求批准|权限模式/u }).first().click();
      await win.getByRole("menuitem", { name: /完全访问/u })
        .or(win.getByRole("option", { name: /完全访问/u }))
        .or(win.getByRole("button", { name: /完全访问/u })).first().click();
      await win.locator(".composer-file-input").setInputFiles(inputs.map(f => join(root, id, f.path)));
      for (const input of inputs) await expect(win.getByText(basename(input.path), { exact: true }).first()).toBeVisible();
      await composer.fill(prompt);
      await expect(win.getByRole("button", { name: "发送", exact: true })).toBeEnabled({ timeout: 60_000 });
      const responsePromise = win.waitForResponse(r => r.request().method() === "POST"
        && /\/api\/sessions\/[^/]+\/runs$/.test(new URL(r.url()).pathname), { timeout: 60_000 });
      await win.getByRole("button", { name: "发送", exact: true }).click();
      const response = await responsePromise;
      expect(response.status()).toBe(201);
      const initial = await response.json();
      expect(initial.settingsSnapshot.enabledSkillIds).toContain("science-research-team");
      const prefix = new URL(response.url()).pathname.replace(/\/runs$/, "");
      const result = await delivery(client, prefix, initial.id, budget);
      const records: any[] = [];
      for (const run of result.runs) {
        records.push(...await api(client, `${prefix}/runs/${run.id}/events`));
        for (const child of result.children) {
          records.push(...await api(client, `${prefix}/runs/${run.id}/streams/${encodeURIComponent(`subagent-${child.id}`)}/events`));
        }
      }
      expect(records.some(r => r.event.type === "run.history.truncated")).toBeFalsy();
      expect(records.some(r => r.event.type === "tool.completed"
        || (r.event.type === "subagent.step" && r.event.step?.kind === "tool")),
      "A real analysis must contain recorded tool execution").toBeTruthy();
      expect(result.activity.executions.length, "Scientific analysis must execute code").toBeGreaterThan(0);
      writeFileSync(info.outputPath("research-evidence.json"), JSON.stringify({ caseId: id, revision: manifest.revision, ...result, records }, null, 2));
      for (const [name, artifact] of result.required) {
        const content = await win.request.get(`${client.apiOrigin}${prefix}/artifact-versions/${encodeURIComponent(artifact.version)}/content`, {
          headers: { authorization: `Bearer ${client.apiToken}` },
        });
        expect(content.ok()).toBeTruthy();
        const bytes = await content.body();
        expect(bytes.toString("utf8").trim().length).toBeGreaterThan(0);
        writeFileSync(info.outputPath(name), bytes);
      }
      await win.getByRole("button", { name: "工作区面板" }).click();
      const panel = win.locator(".workspace-panel");
      for (const name of names) {
        await panel.locator(".panel-list-row").filter({ hasText: name }).first().click();
        await expect(panel.locator(".doc-body")).not.toBeEmpty();
        const downloadPromise = win.waitForEvent("download");
        await panel.getByRole("button", { name: /下载/u }).click();
        const downloaded = await downloadPromise;
        const destination = info.outputPath(`download-${name}`);
        await downloaded.saveAs(destination);
        expect(readFileSync(destination).equals(readFileSync(info.outputPath(name)))).toBeTruthy();
      }
      await win.screenshot({ path: info.outputPath("delivery.png") });
      await win.reload({ waitUntil: "domcontentloaded" });
      await expect(win.locator(".app-shell")).toBeVisible();
      const persisted = await api(client, `${prefix}/artifact-outputs`);
      for (const [, artifact] of result.required) expect(persisted.some(o => o.version.id === artifact.version)).toBeTruthy();
      if (!(await panel.isVisible())) await win.getByRole("button", { name: "工作区面板" }).click();
      for (const name of names) {
        await panel.locator(".panel-list-row").filter({ hasText: name }).first().click();
        await expect(panel.locator(".doc-body")).not.toBeEmpty();
        await expect(panel.locator(".doc-body .doc-placeholder")).toHaveCount(0);
      }
      await win.screenshot({ path: info.outputPath("reloaded.png") });
      await execute(python, [join(scripts, "judge.py"), "--case", id, "--rubric", join(root, id, "tests/rubric.txt"),
        "--trace", info.outputPath("trace.md"), "--answer", info.outputPath("answer.txt"),
        "--output", info.outputPath("quality-scorecard.json")], { timeout: 3_900_000 });
      const score = JSON.parse(readFileSync(info.outputPath("quality-scorecard.json"), "utf8"));
      expect(score.status).toBe("scored");
      expect(Number.isFinite(score.score)).toBeTruthy();
      // Scores are retained, not a client gate: da-13-3 has documented judge variance.
    } finally {
      if (client) await client.close();
      // Retain only this test's isolated directory for failure diagnosis; never touch epoch 0.
      await info.attach("isolated-client.json", { body: JSON.stringify({ workRoot }), contentType: "application/json" });
    }
  });
}
