// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
/** Actual CLI-launched memory sidecar, HTTP requests and restart/disk input.
 * SCIENCE_ST_MEMORY_PYTHON must name a prepared memory service interpreter.
 */
import assert from 'node:assert/strict';
import { prepareResearchPython } from '../test/api/research-python-runtime.mjs';
import { execFile } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createTest } from '../test/support/tagged/compat.mjs';
const { test, before } = createTest(import.meta.url, { tags: ['category:st', 'tier:l2', 'os:linux', 'arch:amd64', 'arch:arm64', 'model:none', 'sandbox:none', 'status:reviewed'] });
const execute = promisify(execFile);
let python;
before(async () => { python = await prepareResearchPython('memory-graph', process.env.SCIENCE_ST_MEMORY_PYTHON, ['test'], []); }, { timeout: 300000 });
for (const [id, purpose] of Object.entries({
  'R2-BPY-014': 'repair torn UTF8 journal through a real process restart and append',
  'R2-BPY-015': 'unavailable selected Neo4j never pollutes local history',
  'R2-BPY-016': 'real query cap returns 503 while authenticated ping remains healthy',
  'R2-DPY-003': 'terminal-first metadata persists immediately and after restart',
})) {
  test(`${id} ${purpose}`, { timeout: 120_000 }, async () => {
    let result;
    try { result = await execute(python, [fileURLToPath(new URL('../test/api/memory-durability-journey.py', import.meta.url)), '--case', id], { timeout: 110_000, maxBuffer: 512 * 1024 }); }
    catch (error) { result = error; }
    const report = result.stdout?.trim() ? JSON.parse(result.stdout.trim()) : { id, status: 'BLOCKED', error: result.message, steps: [] };
    if (process.env.SCIENCE_ST_JOURNEY_REPORT) appendFileSync(process.env.SCIENCE_ST_JOURNEY_REPORT, JSON.stringify(report) + '\n');
    assert.equal(report.status, 'PASS', JSON.stringify(report, null, 2));
    assert.ok(report.steps.length > 1);
  });
}
