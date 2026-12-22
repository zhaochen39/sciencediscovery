// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTest } from '../test/support/tagged/compat.mjs';
import { route, gate } from './tier-policy.mjs';
import { assertResearchContext, contextProvider } from '../test/helpers/hyperbot-context-provider.mjs';

const { test } = createTest(import.meta.url, {
  tags: ['category:ut', 'os:linux', 'os:windows', 'os:macos', 'arch:amd64', 'arch:arm64', 'model:mock'],
});

test('context gate selects every code PR and queue candidate including shared gateway and Hyperbot pins', () => {
  for (const path of [
    'services/api/src/agent-run/hyperbot-agent.ts',
    'services/api/src/agent-run/jiuwenswarm-model-gateway.ts',
    'config/hyperbot/extension.mjs', 'vendor/hyperbot/sdk/index.ts',
    '.ci/hyperbot-revision.mjs', 'application/scripts/lib/bundle-hyperbot.mjs',
    'test/helpers/hyperbot-context-provider.mjs',
  ]) for (const event of ['pull_request', 'merge_group']) {
    assert.equal(route(event, 'pr', 'hyperbot', [path]).hyperbot_context, true, `${event} ${path}`);
  }
  assert.equal(route('pull_request', 'pr', 'hyperbot', ['docs/en/guide.md']).hyperbot_context, false);
  assert.equal(route('workflow_dispatch', 'package').hyperbot_context, false);
  for (const result of ['failure', 'skipped', 'cancelled', undefined]) {
    const problems = gate('pr', {
      policy: { result: 'success', outputs: { hyperbot_context: 'true' } },
      'hyperbot-context': { result },
    });
    assert.ok(problems.some(problem => problem.startsWith('hyperbot-context:')));
  }
});

test('context assertions reject a lost goal, lost evidence and an orphaned tool receipt', () => {
  const expected = { task: 'Summarize three findings with verified evidence only.', evidence: 'EVIDENCE-ONLY-IN-FILE' };
  const body = { messages: [
    { role: 'user', content: expected.task },
    { role: 'assistant', content: '', tool_calls: [{ id: 'read', function: { name: 'read_file' } }] },
    { role: 'tool', tool_call_id: 'read', content: expected.evidence },
  ] };
  assert.doesNotThrow(() => assertResearchContext(body, expected));
  const missingEvidence = structuredClone(body);
  missingEvidence.messages[2].content = 'tool output was discarded';
  assert.throws(() => assertResearchContext(missingEvidence, expected), /evidence disappeared/);
  const missingGoal = structuredClone(body);
  missingGoal.messages[0].content = 'Summarize anything';
  assert.throws(() => assertResearchContext(missingGoal, expected), /goal or constraints disappeared/);
  const orphan = structuredClone(body);
  orphan.messages.splice(1, 1);
  assert.throws(() => assertResearchContext(orphan, expected), /Orphaned tool result/);
});

test('local provider records script assertion failures instead of returning a successful answer', async t => {
  const provider = await contextProvider();
  t.after(() => provider.close());
  provider.script(() => { throw new Error('Missing tool follow-up'); });
  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST', body: JSON.stringify({ messages: [], stream: true }),
  });
  assert.equal(response.status, 400);
  assert.equal(provider.requests.length, 1);
  assert.match(provider.errors[0], /Missing tool follow-up/);
});

test('workflow uses a pinned real Worker, a local model and mandatory evidence without browser credentials', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const job = workflow.split(/\r?\n  hyperbot-context:\r?\n/u)[1].split(/\r?\n  ut:/u)[0];
  assert.match(job, /\.ci\/hyperbot-revision\.mjs/u);
  assert.match(job, /\.ci\/provision-hyperbot-e2e\.sh/u);
  assert.match(job, /node test\/api\/hyperbot-context-budget-journey\.mjs/u);
  assert.match(job, /if-no-files-found: error/u);
  assert.doesNotMatch(job, /secrets\.|playwright|Chromium/u);
});
