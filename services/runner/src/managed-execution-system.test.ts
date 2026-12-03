// Copyright (C) 2026-2026 Huawei Technologies Co., Ltd
// Licensed under the Apache License, Version 2.0 (the "License");

import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { ExecutionLogPage, ManagedExecution, RunnerHealth, RunnerExecutionCapability, ShellExecutionResult } from "@sciencediscovery/schema";
import { createTest } from "../../../test/support/tagged/compat.mjs";
import { executionOwner, observe, runnerProcess, systemEpoch } from "../../../test/helpers/runner-process.js";

const { test } = createTest(import.meta.url, { tags: ["category:st", "os:linux", "arch:amd64", "arch:arm64", "sandbox:bubblewrap", "model:mock"] });

test("R2C-RUN-001 identical concurrent HTTP submissions execute one process and one workspace commit", { timeout: 90_000 }, async t => {
  const runner = await runnerProcess(t);
  const code = "printf 'one\\n' >> exactly-once.txt; sleep .2; cat exactly-once.txt";
  const responses = await Promise.all(Array.from({ length: 6 }, () => runner.submit("identical", code)));
  assert.equal(responses.filter(response => response.status === 202).length, 1);
  for (const response of responses) assert.ok([200, 202].includes(response.status), await response.text());
  const final = await runner.terminal("identical");
  assert.equal(final.state, "completed", JSON.stringify(final));
  assert.equal(final.result?.exitCode, 0);
  assert.equal(final.result?.stdout, "one\n");
  assert.ok(final.version?.digest);
  assert.equal(await readFile(resolve(runner.workspace, "exactly-once.txt"), "utf8"), "one\n");
  const replay = await runner.submit("identical", code);
  assert.equal(replay.status, 200);
  assert.deepEqual((await replay.json() as ManagedExecution).version, final.version);
  assert.equal(await readFile(resolve(runner.workspace, "exactly-once.txt"), "utf8"), "one\n");
});

test("R2C-RUN-002 queued HTTP cancellation never starts the command and releases the later writer", { timeout: 90_000 }, async t => {
  const runner = await runnerProcess(t);
  assert.equal((await runner.submit("owner", "echo started > ready; while [ ! -e release ]; do sleep .05; done")).status, 202);
  await observe(() => runner.get("owner"), value => value.state === "running", "first writer running");
  assert.equal((await runner.submit("never", "echo wrong > forbidden.txt")).status, 202);
  assert.equal((await runner.get("never")).state, "queued");
  const owner = new URLSearchParams(executionOwner);
  assert.equal((await runner.request(`/shell-executions/never/cancel?${owner}`, "POST", {})).status, 202);
  const cancelled = await runner.terminal("never");
  assert.equal(cancelled.state, "cancelled");
  assert.equal(cancelled.startedAt, undefined);
  assert.equal(cancelled.evidence?.terminationReason, "not_started");
  assert.equal((await runner.submit("after", "echo allowed > after.txt")).status, 202);
  await writeFile(resolve(runner.workspace, "release"), "");
  assert.equal((await runner.terminal("owner")).state, "completed");
  assert.equal((await runner.terminal("after")).state, "completed");
  await assert.rejects(stat(resolve(runner.workspace, "forbidden.txt")), { code: "ENOENT" });
  assert.equal(await readFile(resolve(runner.workspace, "after.txt"), "utf8"), "allowed\n");
});

test("R2C-RUN-004 SIGKILL of a real sandbox writer restores unknown and fences its workspace without replay", { timeout: 90_000 }, async t => {
  const runner = await runnerProcess(t);
  assert.equal((await runner.submit("crashed-writer", "echo entered >> history; sleep 60; echo late >> history")).status, 202);
  await observe(async () => readFile(resolve(runner.workspace, "history"), "utf8").catch(() => ""), value => value === "entered\n", "actual sandbox writer entered");
  await runner.stop("SIGKILL");
  const restarted = await runnerProcess(t, {}, runner.root);
  const unknown = await restarted.get("crashed-writer");
  assert.equal(unknown.state, "unknown");
  assert.equal(unknown.finishedAt, undefined);
  assert.equal(unknown.version, undefined);
  const replay = await restarted.submit("crashed-writer", "echo entered >> history; sleep 60; echo late >> history", { permissionEpoch: runner.permissionEpoch });
  assert.ok([200, 202].includes(replay.status));
  const denied = await restarted.submit("new-writer", "echo forbidden > forbidden");
  assert.equal(denied.status, 409, await denied.text());
  const other = resolve(runner.root, "projects", "other", "sessions", "safe", "workspace");
  await mkdir(other, { recursive: true });
  assert.equal((await restarted.submit("safe-writer", "echo safe > result", { workspaceRoot: other })).status, 202);
  assert.equal((await restarted.terminal("safe-writer")).state, "completed");
  assert.equal(await readFile(resolve(runner.workspace, "history"), "utf8"), "entered\n");
  await assert.rejects(stat(resolve(runner.workspace, "forbidden")), { code: "ENOENT" });
});

test("R2C-RUN-006 noisy Unicode child completes while retained HTTP logs remain bounded and survive restart", { timeout: 90_000 }, async t => {
  const runner = await runnerProcess(t);
  const code = "python3 -c \"import sys; print('训练🙂'*10000); print('错误🙂'*10000,file=sys.stderr)\"; echo finished > finished";
  assert.equal((await runner.submit("unicode", code, { maxOutputBytes: 8193 })).status, 202);
  const final = await runner.terminal("unicode");
  assert.equal(final.state, "completed", JSON.stringify(final));
  assert.equal(final.logTruncated, true);
  assert.equal(await readFile(resolve(runner.workspace, "finished"), "utf8"), "finished\n");
  const owner = new URLSearchParams(executionOwner);
  const page = await (await runner.request(`/shell-executions/unicode/logs?${owner}&after=0&limit=1`)).json() as ExecutionLogPage;
  assert.ok(page.chunks.length > 0);
  const logs = await (await runner.request(`/shell-executions/unicode/logs?${owner}`)).json() as ExecutionLogPage;
  const text = logs.chunks.map(chunk => chunk.text).join("");
  assert.ok(Buffer.byteLength(text) <= 8193);
  assert.ok(!text.includes("\uFFFD"));
  await runner.stop();
  const restarted = await runnerProcess(t, {}, runner.root);
  const retained = await (await restarted.request(`/shell-executions/unicode/logs?${owner}`)).json() as ExecutionLogPage;
  assert.deepEqual(retained.chunks, logs.chunks);
  assert.equal((await restarted.get("unicode")).state, "completed");
});

test("R2C-RUN-005 actual CAS filesystem commit failure records failed and poisons only its affected workspace", { timeout: 90_000 }, async t => {
  const runner = await runnerProcess(t);
  assert.equal((await runner.submit("storage-failure", "echo started > entered; while [ ! -e release ]; do sleep .05; done; echo changed > artifact")).status, 202);
  await observe(() => readFile(resolve(runner.workspace, "entered"), "utf8").catch(() => ""), value => value === "started\n", "sandbox writer reached hold");
  const blobs = resolve(runner.root, "versioning", "data", "blobs", "sha256"), saved = `${blobs}.owned-backup`;
  await rename(blobs, saved);
  try {
    // A real invalid filesystem component, after command admission and before CAS publication.
    await writeFile(blobs, "owned CAS storage fault");
    await writeFile(resolve(runner.workspace, "release"), "");
    const final = await runner.terminal("storage-failure");
    assert.equal(final.result?.exitCode, 0, JSON.stringify(final));
    assert.equal(final.state, "failed");
    assert.match(final.error ?? "", /workspace version commit failed/iu);
    assert.equal(final.version, undefined);
    assert.equal(final.evidence?.workspaceVersionDigest, undefined);
    assert.equal(await readFile(resolve(runner.workspace, "artifact"), "utf8"), "changed\n");
  } finally { await rm(blobs, { force: true }); await rename(saved, blobs); }
  const refused = await runner.submit("poisoned-next", "echo forbidden > forbidden");
  assert.equal(refused.status, 409, await refused.text());
  await assert.rejects(stat(resolve(runner.workspace, "forbidden")), { code: "ENOENT" });
  const other = resolve(runner.root, "projects", "other-storage", "sessions", "safe", "workspace");
  await mkdir(other, { recursive: true });
  assert.equal((await runner.submit("storage-safe", "echo safe > result", { workspaceRoot: other })).status, 202);
  assert.equal((await runner.terminal("storage-safe")).state, "completed");
});

test("R2C-RUN-007 repaired real bwrap path refreshes readiness and executes in the same Runner instance", { timeout: 90_000 }, async t => {
  const temporary = await runnerProcess(t);
  await temporary.stop();
  const binary = resolve(temporary.root, "repaired-bwrap");
  const runner = await runnerProcess(t, { bwrapPath: binary }, temporary.root);
  const before = await (await runner.request("/health")).json() as RunnerHealth;
  assert.ok(before.execution);
  assert.equal(before.execution.ready, false);
  const rejected = await runner.request("/execute-shell", "POST", { ...executionOwner, executionId: "before-repair", code: "echo bad > forbidden", workspaceRoot: runner.workspace, permissionEpoch: systemEpoch() });
  assert.equal(rejected.status, 503);
  await copyFile("/usr/bin/bwrap", binary);
  const refreshed = await (await runner.request("/execution-capability", "POST", {})).json() as RunnerExecutionCapability;
  assert.equal(refreshed.ready, true, JSON.stringify(refreshed));
  assert.equal(refreshed.instanceId, before.execution.instanceId);
  assert.equal((await runner.submit("repaired", "echo isolated > repaired")).status, 202);
  assert.equal((await runner.terminal("repaired")).state, "completed");
  assert.equal(await readFile(resolve(runner.workspace, "repaired"), "utf8"), "isolated\n");
  await assert.rejects(stat(resolve(runner.workspace, "forbidden")), { code: "ENOENT" });
});

test("R2C-RUN-008 inconsistent epoch snapshot degrades actual execution to no network with zero target connections", { timeout: 90_000 }, async t => {
  const runner = await runnerProcess(t);
  let targetConnections = 0;
  const target = createServer((_request, response) => { targetConnections++; response.end("must not be reachable"); });
  await new Promise<void>(done => target.listen(0, "127.0.0.1", done));
  t.after(() => new Promise<void>(done => target.close(() => done())));
  const port = (target.address() as AddressInfo).port;
  const response = await runner.request("/execute-shell", "POST", { ...executionOwner, executionId: "mismatch", workspaceRoot: runner.workspace,
    code: `echo attempted > attempted; curl --max-time 1 http://127.0.0.1:${port}/`, permissionEpoch: systemEpoch({ networkPolicy: "none", networkAccess: { mode: "open", allowPrivateNetwork: true, allowedDomains: [], egressProxyPolicy: "none", revision: "inconsistent-open" } }) });
  assert.equal(response.status, 200);
  const result = await response.json() as ShellExecutionResult;
  assert.notEqual(result.exitCode, 0);
  assert.equal(result.sandbox, "bubblewrap");
  assert.equal(result.networkPolicy, "none");
  assert.equal(result.networkAccessRevision, "none");
  assert.equal(await readFile(resolve(runner.workspace, "attempted"), "utf8"), "attempted\n");
  assert.equal(targetConnections, 0);
});
