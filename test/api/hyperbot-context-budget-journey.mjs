// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
/** E2E-META
 * Purpose: preserve research goals and evidence through Hyperbot tool-result pressure (#2660).
 * Steps: 1. Start real API and pinned Hyperbot. Enable all skills, execute files tools, inspect model wire.
 * Environment: Linux, built workspace and prepared SCIENCE_E2E_HYPERBOT_HOME / SCIENCE_E2E_HYPERBOT_PYTHON.
 * Type: mocked
 * LLM: deterministic loopback OpenAI-compatible provider
 * WebSearch: none
 * PaperSources: none
 * MCP: none
 * OtherExternal: none after dependency installation
 * Credentials: generated loopback tokens
 * CostSideEffects: temporary owned API, Hyperbot database and workspace files
 * Run: node test/api/hyperbot-context-budget-journey.mjs
 * Negative controls: --fault=no-followup or --fault=missing-evidence must exit nonzero.
 */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { lookupModelCatalog } from '../../packages/schema/dist/index.js';
import { hyperbotConfigFromEnv } from '../../services/api/dist/agent-run/hyperbot-agent.js';
import { contextProvider, contextHostProxy, assertResearchContext } from '../helpers/hyperbot-context-provider.mjs';
import { prepareHyperbotRuntime } from '../helpers/hyperbot-runtime.mjs';

const root = resolve('.tmp', `hyperbot-context-budget-${randomUUID()}`);
const reportDir = resolve(process.env.CI_RESULTS_DIR || '.ci-results', 'hyperbot-context-budget');
const dataDir = join(root, 'data');
const token = randomUUID();
const evidence = `EVIDENCE-${randomUUID()}`;
const task = 'Read notes.md and list workspace files. Summarize three findings using only verified evidence.';
const skillNames = Array.from({ length: 21 }, (_, index) => `ctx-fixture-${String(index + 1).padStart(2, '0')}`);
const fault = process.argv.find(argument => argument.startsWith('--fault='))?.slice('--fault='.length);
assert.ok(fault === undefined || ['no-followup', 'missing-evidence'].includes(fault), 'Unknown negative control');
const report = { sha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), outcome: 'FAIL', cases: [] };
let api, hyperbot, runtime, provider, observer, origin;
let logs = '';
await mkdir(reportDir, { recursive: true });
try {
  provider = await contextProvider();
  runtime = await prepareHyperbotRuntime(join(root, 'hyperbot'), { tools: true, dataDir });
  assert.equal(hyperbotConfigFromEnv(runtime.env)?.mode, 'gateway');
  observer = await contextHostProxy(runtime.env.SCIENCE_AGENT_HYPERBOT_URL);
  api = spawn(process.execPath, ['services/api/dist/server.js'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH,
      SCIENCE_AGENT_PORT: '0', SCIENCE_AGENT_HOST: '127.0.0.1',
      SCIENCE_AGENT_DATA_DIR: dataDir, SCIENCE_AGENT_WEB_DIR: 'apps/desktop/dist',
      SCIENCE_AGENT_AUTH_TOKEN: token, SCIENCE_AGENT_RUNNER_URL: 'http://127.0.0.1:1',
      SCIENCE_AGENT_MODEL_CATALOG_PATH: join(root, 'absent-catalog.json'),
      SCIENTIFIC_ENVS: '0', SCIENCE_AGENT_NPU_BROKER: '0',
      SCIENCE_AGENT_MEMORY_GRAPH_URL: 'http://127.0.0.1:1', SCIENCE_AGENT_EVOLVE_URL: 'http://127.0.0.1:1',
      ...runtime.env, SCIENCE_AGENT_HYPERBOT_URL: observer.url,
    },
  });
  api.on('error', error => { logs += error.stack; });
  for (const stream of [api.stdout, api.stderr]) stream.on('data', chunk => {
    logs += chunk.toString();
    origin ??= logs.match(/listening on (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
  });
  await until(() => {
    assert.ok(api.exitCode === null, `API exited during startup\n${logs}`);
    return origin;
  }, 120_000);
  await installSkills();
  hyperbot = await runtime.start(origin, { url: provider.baseUrl, token, model: 'context-fixture' });
  await hyperbot.checkWorker();
  const baseline = await runCase('default-window');
  const fixedTokens = Math.ceil(JSON.stringify(baseline.requests[0]).length / 3);
  const constrainedWindow = Math.ceil((fixedTokens + 900) / 0.8 / 0.75);
  await runCase('small-window', { contextWindow: constrainedWindow });
  await runCase('paged-skill');
  await runCase('required-prefix-overflow', { contextWindow: 128 });
  await runCase('provider-overflow');
  assert.deepEqual(observer.errors, []);
  assert.equal(report.cases.length, 5, 'Every planned case must execute');
  report.outcome = 'PASS';
} catch (error) {
  report.error = error.stack ?? String(error);
  process.exitCode = 1;
} finally {
  const cleanup = await Promise.allSettled([stopApi(), hyperbot?.close(), provider?.close(), observer?.close()]);
  for (const result of cleanup) if (result.status === 'rejected') {
    report.cleanupError = String(result.reason);
    report.outcome = 'FAIL';
    process.exitCode = 1;
  }
  const secrets = [token, ...Object.entries(runtime?.env ?? {}).filter(([key]) => /TOKEN/u.test(key)).map(([, value]) => value)];
  const redact = text => secrets.filter(Boolean).reduce((value, secret) => value.replaceAll(secret, '[synthetic-token]'), text);
  await writeFile(join(reportDir, 'report.json'), redact(JSON.stringify(report, null, 2)));
  await writeFile(join(reportDir, 'api.log'), redact(logs));
  await rm(root, { recursive: true, force: true });
  console.log(`Hyperbot context-budget E2E ${report.outcome}. Evidence: ${reportDir}`);
  if (report.error) console.error(report.error);
}

async function installSkills() {
  for (const name of skillNames) await request('/api/skills', {
    name, description: `Research evidence and ASCII/JSON context fixture ${name}.`,
    instructions: name === skillNames[0]
      ? `${'Read-only synthetic scientific guidance. Preserve verified evidence and user constraints.\n'.repeat(400)}\n${evidence}\n`
      : 'Preserve verified research evidence and user constraints.',
  });
  const catalog = await request('/api/jiuwenswarm/skills');
  assert.equal(catalog.backend, 'hyperbot', 'The real API must select Hyperbot');
  await request('/api/jiuwenswarm/skills-batch', {
    enabled: true, targets: catalog.skills.map(({ name }) => ({ name })),
  }, 'PUT');
  const enabled = await request('/api/jiuwenswarm/skills');
  for (const name of skillNames) assert.ok(enabled.skills.some(skill => skill.name === name && skill.enabled), `Skill ${name} was not enabled`);
  report.enabledSkillCount = enabled.skills.length;
}

async function runCase(name, { contextWindow } = {}) {
  const result = { name, status: 'FAIL', contextWindow, requests: [], events: [], submissions: [], receipts: [] };
  report.cases.push(result);
  const modelName = `unlisted-context-${randomUUID()}`;
  assert.equal(lookupModelCatalog(modelName), undefined, 'Fixture model must miss the catalog');
  const model = await request('/api/models', {
    name, model: modelName, baseUrl: provider.baseUrl, apiProtocol: 'openai-chat-completions',
    apiVariant: 'openai', apiToken: token, proxyPolicy: 'none',
    ...(contextWindow ? { facts: { contextWindow } } : {}),
  });
  const project = await request('/api/projects', { name });
  const session = await request(`/api/projects/${project.id}/sessions`, {
    title: name, modelId: model.id, approvalMode: 'always_allow',
    settingsOverrides: { skillSelectionMode: 'all', semanticReviewEnabled: false, enabledConnectorIds: [] },
  });
  assert.ok(skillNames.every(id => session.enabledSkillIds.includes(id)), 'Session did not select all fixture skills');
  const workspace = join(dataDir, 'projects', project.id, 'sessions', session.id, 'workspace');
  await mkdir(workspace, { recursive: true });
  await writeFile(join(workspace, 'notes.md'), fault === 'missing-evidence' ? 'Evidence lost by negative control\n' : `Verified evidence ${evidence}\n`);
  await Promise.all(Array.from({ length: 140 }, (_, index) => writeFile(
    join(workspace, `source-${String(index).padStart(3, '0')}-${'record'.repeat(12)}.txt`), 'Synthetic source\n')));
  const start = observer.submissions.length;
  const receiptStart = observer.receipts.length;
  let taskCalls = 0;
  const remainingSkillParts = [];
  const readParts = new Set();
  const caseTask = name === 'paged-skill' ? `Read Skill ${skillNames[0]} completely. ${task}` : task;
  provider.script(body => {
    if (!body.tools?.length) {
      const text = JSON.stringify(body.messages);
      return { text: `${caseTask}\n${text.includes(evidence) ? evidence : 'No file evidence yet.'}` };
    }
    taskCalls += 1;
    if (fault === 'no-followup') return { text: 'Three verified findings. The negative control intentionally skipped tools.' };
    if (taskCalls === 1) return { calls: name === 'paged-skill'
      ? [{ name: 'read_skill', args: { name: skillNames[0] } }]
      : [{ id: 'context-read', name: 'read_file', args: { path: 'notes.md' } }, { id: 'context-list', name: 'list_files' }] };
    if (name === 'provider-overflow') return { error: 'context_length_exceeded: synthetic provider input exceeds context window' };
    if (name === 'paged-skill') {
      const latest = body.messages.filter(message => message.role === 'tool').at(-1);
      const text = typeof latest?.content === 'string' ? latest.content : JSON.stringify(latest?.content);
      const receipt = parseReceipt(text);
      if (receipt?.next_offset != null) return { calls: [{ name: 'read_tool_result', args: { result_id: receipt.result_id, offset: receipt.next_offset } }] };
      for (const [path] of text.matchAll(/references\/part-\d+\.md/gu)) {
        if (!readParts.has(path)) { readParts.add(path); remainingSkillParts.push(path); }
      }
      if (remainingSkillParts.length) return { calls: [{ name: 'read_skill', args: { name: skillNames[0], path: remainingSkillParts.shift() } }] };
    }
    assertResearchContext(body, { task: caseTask, evidence });
    return { text: `Three verified findings from the supplied material, supported by ${evidence}. The directory was inspected. No unverified claims added.` };
  });
  try {
    const response = await fetch(`${origin}/api/sessions/${session.id}/messages`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ content: caseTask }), signal: AbortSignal.timeout(120_000),
    });
    assert.equal(response.status, 200);
    const stream = await response.text();
    result.events = stream.split('\n').filter(line => line.startsWith('data: ')).flatMap(line => {
      try { return [JSON.parse(line.slice(6))]; } catch { return []; }
    });
    const runId = result.events.find(event => event.type === 'run.queued')?.run.id;
    assert.ok(runId, 'Missing run identity');
    const persisted = await request(`/api/sessions/${session.id}/runs/${runId}/events`);
    result.persistedEventTypes = persisted.map(record => (record.event ?? record).type);
    result.submissions = observer.submissions.slice(start);
    result.receipts = observer.receipts.slice(receiptStart);
    result.requests = [...provider.requests];
    assert.deepEqual(provider.errors, []);
    assert.equal(result.submissions.length, 1, 'Worker must receive exactly one host submission');
    const submission = result.submissions[0];
    assert.ok(submission.modelRoute && submission.model, 'Execution must use the model gateway');
    const expectedWindow = contextWindow ? contextWindow - Math.floor(contextWindow / 4) : 98_304;
    assert.equal(submission.context.windowTokens, expectedWindow, 'Input window was not forwarded correctly');
    assert.ok(submission.input.length < 64_000 && submission.context.protectedInstructions.length < 96_000);
    assert.ok(Buffer.byteLength(JSON.stringify(submission)) < 2 * 1024 * 1024, 'Submission hit the transport limit');
    result.toolResultLimits = submission.toolResultLimits;
    result.receiptBytes = result.receipts.map(receipt => Buffer.byteLength(receipt.content));
    if (name === 'default-window' || name === 'small-window') {
      const listing = result.receipts.find(receipt => receipt.content.includes('source-139-'));
      assert.ok(listing, 'The real directory listing must contain the seeded file set');
      const bytes = Buffer.byteLength(listing.content);
      assert.ok(bytes > 12_000, 'Directory fixture became too small to exercise the regression');
      assert.ok(bytes < submission.toolResultLimits.inlineLimit && bytes < submission.toolResultLimits.hostInlineLimit,
        'Ordinary result paging hid the intended context-window pressure');
    }
    if (name === 'provider-overflow' || name === 'required-prefix-overflow') {
      assert.match(stream, /"type":"run.failed"/u);
      assert.doesNotMatch(stream, /"type":"run.completed"/u);
      const failure = result.events.find(event => event.type === 'run.failed');
      assert.match(JSON.stringify(failure), /context|window|input|capacity/iu);
      if (name === 'provider-overflow') assert.ok(taskCalls >= 2 && taskCalls <= 6, 'Provider overflow must be exercised and retries bounded');
      else {
        assert.ok(taskCalls <= 1, 'An unfit window must stop before the next task-model request');
        assert.match(failure.error, /agent_context_unfit|context.*(?:limit|window|capacity|fit)/iu);
      }
      assert.ok(JSON.stringify(await request(`/api/sessions/${session.id}`)).includes(caseTask));
    } else {
      assert.match(stream, /"type":"run.completed"/u, stream.slice(-5000));
      assert.doesNotMatch(stream, /"type":"run.failed"/u);
      assert.ok(taskCalls >= 2, 'No model request after tool execution');
      const completed = result.events.filter(event => event.type === 'tool.completed').map(event => event.trace);
      if (name !== 'paged-skill') for (const tool of ['read_file', 'list_files']) {
        assert.ok(completed.some(trace => trace.name === tool && trace.status === 'completed'), `Actual ${tool} handler did not complete`);
      }
      if (name === 'small-window') assert.match(JSON.stringify(result.requests), /Hyperbot tool result middle pruned|Hyperbot offloaded the remainder/u,
        'Constrained fixture did not exercise tool-result window pressure');
      if (name === 'paged-skill') {
        assert.ok(taskCalls >= 3, 'Large Skill did not exercise page retrieval');
        assert.match(JSON.stringify(result.requests), /read_tool_result|references\/part-\d+\.md/u);
      }
      assert.ok(result.events.some(event => event.type === 'model.input'), 'Missing gateway model.input evidence');
      assert.ok(result.events.some(event => event.type === 'agent.record' && event.name === 'model.completed'), 'Missing persisted model trajectory evidence');
      assert.ok(result.persistedEventTypes.includes('model.input'), 'Model input observation was not persisted');
      assert.ok(result.persistedEventTypes.includes('run.completed'), 'Terminal success was not persisted');
    }
    result.status = 'PASS';
    console.log(`${name} PASS (${taskCalls} task model calls)`);
    return result;
  } finally {
    result.requests = [...provider.requests];
    result.fixtureErrors = [...provider.errors];
  }
}

function parseReceipt(text) {
  try { return JSON.parse(text); } catch { return undefined; }
}

async function request(path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(`${origin}${path}`, { method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  const text = await response.text();
  assert.ok(response.ok, `${path} HTTP ${response.status}: ${text}`);
  return JSON.parse(text);
}

async function until(check, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Timed out waiting for an owned process');
}

async function stopApi() {
  if (!api || api.exitCode !== null || api.signalCode !== null) return;
  api.kill('SIGTERM');
  await until(() => api.exitCode !== null || api.signalCode !== null, 15_000).catch(async () => {
    api.kill('SIGKILL');
    await until(() => api.exitCode !== null || api.signalCode !== null, 5_000);
  });
}
