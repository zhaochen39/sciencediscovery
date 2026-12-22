// Copyright (C) 2026 Huawei Technologies Co., Ltd
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createServer, request as forwardRequest } from 'node:http';

/** A loopback provider which executes a finite script and records the actual wire. */
export async function contextProvider() {
  const requests = [];
  const errors = [];
  let respond;
  const server = createServer(async (request, response) => {
    try {
      assert.ok(request.url.endsWith('/chat/completions'), `Unexpected model route ${request.url}`);
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      requests.push(body);
      assert.ok(requests.length <= 12, 'Model invocation limit exceeded');
      assert.ok(respond, 'No model script installed');
      const answer = respond(body, requests.length - 1);
      if (answer.error) {
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { code: 'context_length_exceeded', message: answer.error } }));
        return;
      }
      const calls = (answer.calls ?? []).map((call, index) => ({
        id: call.id ?? `context-call-${requests.length}-${index}`,
        type: 'function',
        function: { name: call.name, arguments: JSON.stringify(call.args ?? {}) },
      }));
      const content = answer.text ?? '';
      const finish = calls.length ? 'tool_calls' : 'stop';
      // Synthetic usage is evidence of propagation only, not a real tokenizer.
      const usage = { prompt_tokens: Math.ceil(JSON.stringify(body).length / 3), completion_tokens: 20,
        total_tokens: Math.ceil(JSON.stringify(body).length / 3) + 20 };
      if (!body.stream) {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ id: `context-response-${requests.length}`, object: 'chat.completion',
          choices: [{ index: 0, message: { role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}) }, finish_reason: finish }], usage }));
        return;
      }
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = value => response.write(`data: ${JSON.stringify(value)}\n\n`);
      send({ id: `context-response-${requests.length}`, choices: [{ index: 0, delta: { role: 'assistant',
        ...(calls.length ? { tool_calls: calls.map((call, index) => ({ index, ...call })) } : { content }) } }] });
      send({ choices: [{ index: 0, delta: {}, finish_reason: finish }], usage });
      response.end('data: [DONE]\n\n');
    } catch (error) {
      errors.push(error.stack ?? String(error));
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: { message: `Context fixture assertion failed: ${error.message}` } }));
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}/v1`, requests, errors,
    script(callback) { respond = callback; requests.length = 0; errors.length = 0; },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}

export function assertResearchContext(body, { task, evidence }) {
  const history = JSON.stringify(body.messages);
  assert.ok(history.includes(task), 'The current user goal or constraints disappeared');
  assert.ok(history.includes(evidence), 'The file-only evidence disappeared');
  const calls = new Set();
  for (const message of body.messages) {
    for (const call of message.tool_calls ?? []) calls.add(call.id);
    if (message.role === 'tool') {
      assert.ok(calls.delete(message.tool_call_id), `Orphaned tool result ${message.tool_call_id}`);
    }
  }
  assert.equal(calls.size, 0, 'Tool calls lost their paired results');
}

/** Observe host submissions and tool receipts while forwarding every byte to the real server. */
export async function contextHostProxy(upstream) {
  const submissions = [];
  const receipts = [];
  const errors = [];
  const server = createServer((request, response) => {
    const chunks = [];
    const forward = forwardRequest(new URL(request.url, upstream), {
      method: request.method, headers: { ...request.headers, host: new URL(upstream).host },
    }, incoming => {
      response.writeHead(incoming.statusCode, incoming.headers);
      incoming.pipe(response);
    });
    request.on('data', chunk => chunks.push(chunk));
    request.on('end', () => {
      if (request.method !== 'POST' || chunks.length === 0) return;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (request.url === '/v1/host-executions') submissions.push(body);
        if (typeof body.content === 'string') receipts.push({ path: request.url, ...body });
      } catch (error) { errors.push(error.message); }
    });
    forward.on('error', error => {
      errors.push(error.message);
      if (!response.headersSent) response.writeHead(502);
      response.end('Hyperbot observer could not reach upstream');
    });
    request.pipe(forward);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`, submissions, receipts, errors,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}
