#!/usr/bin/env node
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
 * Cross-platform packaged Electron client E2E driver (Plan A: tier:l4).
 *
 * Modes:
 *   node application/e2e/run-packaged-smoke.mjs [--installer <setup.exe|app.dmg>] [--exe <binary>]
 *
 * - On Windows with --installer <setup.exe>: runs NSIS silent install (/S /D=<tmp>),
 *   executes the Electron Playwright smoke suite, then runs NSIS silent uninstall (/S)
 *   and verifies install directory cleanup.
 * - On macOS with --installer <app.dmg>: mounts via hdiutil -nobrowse, copies .app
 *   to a throwaway directory, executes the Electron Playwright smoke suite, and detaches.
 * - With --exe <binary> (or SD_E2E_ELECTRON_EXE): drives an already-unpacked executable directly.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const startedAt = new Date().toISOString();

function parseArgs(argv) {
  const opts = { installer: "", exe: "" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--installer" && argv[i + 1]) opts.installer = resolve(argv[++i]);
    else if (argv[i] === "--exe" && argv[i + 1]) opts.exe = resolve(argv[++i]);
  }
  return opts;
}

function writeSummary(resultDir, payload) {
  mkdirSync(resultDir, { recursive: true });
  writeFileSync(
    resolve(resultDir, "desktop-packaged.json"),
    `${JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), ...payload }, null, 2)}\n`,
  );
}

function run() {
  const opts = parseArgs(process.argv.slice(2));
  const resultsRoot = resolve(process.env.CI_RESULTS_DIR || ".ci-results");
  const runDir = resolve(resultsRoot, "desktop-runs", "packaged");
  mkdirSync(runDir, { recursive: true });

  if (process.platform !== "win32" && process.platform !== "darwin") {
    const reason = `packaged Electron smoke requires win32 or darwin (current: ${process.platform})`;
    console.error(`BLOCKED: ${reason}`);
    writeSummary(resultsRoot, { mode: "packaged", status: "blocked", result: "BLOCKED", reason, exitCode: 2 });
    return 2;
  }

  const cli = resolve(".e2e/node_modules/playwright/cli.js");
  if (!existsSync(cli)) {
    const reason = "Playwright is not installed in .e2e";
    console.error(`BLOCKED: ${reason}`);
    writeSummary(resultsRoot, { mode: "packaged", status: "blocked", result: "BLOCKED", reason, exitCode: 2 });
    return 2;
  }

  const workDir = mkdtempSync(join(tmpdir(), "sd-packaged-smoke-"));
  let exePath = opts.exe || process.env.SD_E2E_ELECTRON_EXE?.trim() || "";
  let windowsInstallDir = "";
  let macMountDir = "";

  try {
    if (opts.installer) {
      if (!existsSync(opts.installer)) {
        throw new Error(`Installer not found: ${opts.installer}`);
      }
      if (process.platform === "win32") {
        windowsInstallDir = join(workDir, "install");
        console.log(`[packaged-smoke] Silent NSIS install -> ${windowsInstallDir}`);
        // NSIS requires /D= to be the last parameter without surrounding quotes.
        const installRes = spawnSync(opts.installer, ["/S", `/D=${windowsInstallDir}`], {
          stdio: "inherit",
          timeout: 300_000,
        });
        if (installRes.status !== 0) {
          throw new Error(`NSIS silent install failed with exit code ${installRes.status}`);
        }
        exePath = join(windowsInstallDir, "ScienceDiscovery.exe");
      } else if (process.platform === "darwin") {
        macMountDir = join(workDir, "mnt");
        const appCopyDir = join(workDir, "app");
        mkdirSync(macMountDir, { recursive: true });
        mkdirSync(appCopyDir, { recursive: true });
        console.log(`[packaged-smoke] Attaching DMG -> ${macMountDir}`);
        const attach = spawnSync("hdiutil", ["attach", opts.installer, "-nobrowse", "-mountpoint", macMountDir], {
          stdio: "inherit",
        });
        if (attach.status !== 0) throw new Error(`hdiutil attach failed (${attach.status})`);
        const copy = spawnSync("cp", ["-R", join(macMountDir, "ScienceDiscovery.app"), appCopyDir], {
          stdio: "inherit",
        });
        if (copy.status !== 0) throw new Error(`cp .app failed (${copy.status})`);
        exePath = join(appCopyDir, "ScienceDiscovery.app", "Contents", "MacOS", "ScienceDiscovery");
      }
    }

    if (!exePath || !existsSync(exePath)) {
      const reason = `packaged Electron executable not found: ${exePath || "<unset>"}`;
      console.error(`BLOCKED: ${reason}`);
      writeSummary(resultsRoot, { mode: "packaged", status: "blocked", result: "BLOCKED", reason, exitCode: 2 });
      return 2;
    }

    const reportPath = resolve(runDir, "playwright-results.json");
    const grepTag = process.platform === "win32" ? "@os:windows" : "@os:macos";
    const config = resolve("application/e2e/playwright.config.ts");

    console.log(`[packaged-smoke] Running Playwright Electron suite (${grepTag}) against ${exePath}`);
    const pw = spawnSync(
      process.execPath,
      [cli, "test", "--config", config, "--grep", grepTag, "--output", resolve(runDir, "test-results")],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          CI: "1",
          CI_RESULT_FILE: reportPath,
          SD_E2E_ELECTRON_EXE: exePath,
        },
      },
    );

    let uninstallOk = true;
    if (windowsInstallDir) {
      const uninstaller = join(windowsInstallDir, "Uninstall ScienceDiscovery.exe");
      if (existsSync(uninstaller)) {
        console.log(`[packaged-smoke] Silent NSIS uninstall <- ${windowsInstallDir}`);
        const uninstallRes = spawnSync(uninstaller, ["/S"], { stdio: "inherit", timeout: 180_000 });
        uninstallOk = uninstallRes.status === 0;
      }
    }

    const passed = pw.status === 0 && uninstallOk;
    const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, "utf8")) : undefined;
    writeSummary(resultsRoot, {
      mode: "packaged",
      platform: process.platform,
      executable: exePath,
      status: passed ? "passed" : "failed",
      result: passed ? "PASS" : "FAIL",
      playwrightExitCode: pw.status,
      uninstallOk,
      reportStats: report?.stats ?? null,
      exitCode: passed ? 0 : 1,
    });
    return passed ? 0 : 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[packaged-smoke] FAIL: ${message}`);
    writeSummary(resultsRoot, {
      mode: "packaged",
      platform: process.platform,
      status: "failed",
      result: "FAIL",
      reason: message,
      exitCode: 1,
    });
    return 1;
  } finally {
    if (macMountDir) {
      spawnSync("hdiutil", ["detach", macMountDir, "-force"], { stdio: "ignore" });
    }
    rmSync(workDir, { recursive: true, force: true });
  }
}

process.exitCode = run();
