// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { prepareResearchPython } from './research-python-runtime.mjs';
import { execFile } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
export function registerEvolveProcessJourneys({test,before},group='protocol') {
const groups={protocol:['R2-BPY-008','R2-BPY-010'],research:['R2-DPY-001','R2-DPY-002']};
assert.ok(groups[group]);
const execute = promisify(execFile);
let python;
before(async () => { python = await prepareResearchPython('evolve', process.env.SCIENCE_ST_EVOLVE_PYTHON, ['test', 'candidates'], []); }, { timeout: 300000 });
for (const [id, purpose] of Object.entries({
  'R2-BPY-008': 'real PUCT HTTP stream rejects a duplicate identity and releases it after completion',
  'R2-BPY-010': 'real PUCT HTTP budget and user stops preserve the first cause and held-out branch',
  'R2-DPY-001': 'research pause and end survive an actual killed service and startup recovery',
  'R2-DPY-002': 'actual research SSE subscribers and reconnect converge through independent revisions',
})) if(groups[group].includes(id)) test(`${id} ${purpose}`, { timeout: 360000 }, async () => {
  let output;
  try { output = await execute(python, [fileURLToPath(new URL('./evolve-process-journey.py', import.meta.url)), '--case', id], { timeout: 350000, maxBuffer: 1024 * 1024 }); }
  catch (error) { output = error; }
  const report = output.stdout?.trim() ? JSON.parse(output.stdout.trim()) : { id, status: 'BLOCKED', error: output.message };
  if (process.env.SCIENCE_ST_JOURNEY_REPORT) appendFileSync(process.env.SCIENCE_ST_JOURNEY_REPORT, JSON.stringify(report) + '\n');
  assert.equal(report.status, 'PASS', JSON.stringify(report, null, 2));
});

}
