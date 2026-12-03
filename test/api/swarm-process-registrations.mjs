// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { prepareResearchPython } from './research-python-runtime.mjs';
export function registerSwarmProcessJourneys({test,before},group='transport') {
const groups={transport:['R2-SVC-001','R2-SVC-002','R2-SVC-003'],generation:['R2-SVC-005','R2-CPY-014','R2-CPY-013'],skills:['R2-CPY-015','R2-CPY-019']};
assert.ok(groups[group]);
const execute=promisify(execFile);let python;
before(async()=>{python=await prepareResearchPython('adapter',process.env.SCIENCE_ST_ADAPTER_PYTHON,['test']);},{timeout:300000});
for(const [id,purpose] of Object.entries({
  'R2-SVC-001':'actual TCP bridge failures retry only before dispatch and preserve the next task',
  'R2-SVC-002':'lost actual HTTP approval response retries one downstream delivery and preserves run ownership',
  'R2-SVC-003':'actual WebSocket reconnect ignores stale control completion and preserves output ownership',
  'R2-SVC-005':'actual concurrent Swarm tasks isolate model credentials and tool schemas',
  'R2-CPY-014':'actual output lease survives reconnect and reports task completion during a transport gap',
  'R2-CPY-019':'actual SDK builtin collision revision and toggle reach the next skill task',
  'R2-CPY-015':'fresh actual SDK first tasks and diagnosed warmup failure recover through lazy initialization',
  'R2-CPY-013':'actual paused Swarm task keeps its binding after sibling schema generation',
})) if(groups[group].includes(id)) test(`${id} ${purpose}`,{timeout:360000},async()=>{
  let output;try{output=await execute(python,[fileURLToPath(new URL('./swarm-process-journey.py',import.meta.url)),'--case',id],{timeout:350000,maxBuffer:2*1024*1024});}catch(error){output=error;}
  const report=output.stdout?.trim()?JSON.parse(output.stdout.trim()):{id,status:'BLOCKED',error:output.message};
  if(process.env.SCIENCE_ST_JOURNEY_REPORT)appendFileSync(process.env.SCIENCE_ST_JOURNEY_REPORT,JSON.stringify(report)+'\n');
  assert.equal(report.status,'PASS',JSON.stringify(report,null,2));
});

}
