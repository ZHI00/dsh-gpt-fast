import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import * as plugin from './index.js';
import { createModelSettings } from './model-settings.js';

const modules = process.env.DSH_ASAR_NODE_MODULES;

test('已安装 DSH Responses 适配器更换地址后继续注入 Fast', { skip: !modules && 'Set DSH_ASAR_NODE_MODULES and run under Electron Node' }, async (t) => {
  const load = (path) => import(pathToFileURL(join(modules, path)).href);
  const { PiAiAdapter } = await load('@deepseek-ai/dsh-llm-pi-ai/lib/index.js');
  const { Context } = await load('@deepseek-ai/cordis/lib/index.js');
  const { LlmRuntime } = await load('@deepseek-ai/dsh-llm/lib/index.js');
  const { CommandRuntime } = await load('@deepseek-ai/dsh-commands/lib/index.js');
  const { openAIResponsesApi } = await load('@earendil-works/pi-ai/dist/api/openai-responses.lazy.js');
  const api = openAIResponsesApi();
  const model = { id: 'test-model', name: 'Test', api: 'openai-responses', provider: 'test-provider', baseUrl: 'https://test.invalid/v1', reasoning: false, input: ['text'], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 32000, maxTokens: 512 };
  function profileAt(baseUrl) {
    const piProvider = { id: model.provider, name: 'Test', auth: { apiKey: { resolve: async ({ credential }) => ({ auth: { apiKey: credential.key } }) } }, getModels: () => [{ ...model, baseUrl }], stream: (...x) => api.stream(...x), streamSimple: (...x) => api.streamSimple(...x) };
    const profile = { piProvider, modelErrors: new Map(), configuredMaxTokens: new Map(), streamIdleTimeoutMs: 10000 };
    return new Map([[model.provider, profile]]);
  }
  const newBaseUrl = 'https://new-relay.invalid/openai/v1';
  let profiles = profileAt(model.baseUrl);
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.method, 'POST');
    requests.push([String(url), JSON.parse(init.body).service_tier ?? null]);
    const item = { id: 'item_test', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'ok', annotations: [] }] };
    const events = [
      { type: 'response.created', response: { id: 'resp_test' } },
      { type: 'response.output_item.added', output_index: 0, item: { id: 'item_test', type: 'message', role: 'assistant', status: 'in_progress', content: [] } },
      { type: 'response.output_text.delta', output_index: 0, content_index: 0, item_id: 'item_test', delta: 'ok' },
      { type: 'response.output_item.done', output_index: 0, item },
      { type: 'response.completed', response: { id: 'resp_test', status: 'completed', output: [item], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } }
    ];
    return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  };
  const fakeFetch = globalThis.fetch;
  const ctx = new Context();
  const profileDir = mkdtempSync(join(tmpdir(), 'dsh-gpt-fast-integration-'));
  createModelSettings(profileDir, [model.id]).save({ models: [], keywords: ['MODEL'] });
  ctx.provide('profileContext', { dir: profileDir });
  new LlmRuntime(ctx);
  new CommandRuntime(ctx);
  const adapter = new PiAiAdapter({
    profiles: () => profiles,
    resolveApiKey: async () => 'synthetic-only',
    auth: {},
    prepareHeaders: (request, headers) => ctx.waterfall('llm-pi-ai/request-headers', request, headers, () => headers)
  });
  ctx.llm.registerAdapter([model.provider], adapter);
  const config = { provider: model.provider, models: [model.id], baseURL: 'https://stale-relay.invalid/v1' };
  let fiber = ctx.plugin(plugin, config);
  await fiber;
  t.after(async () => { await fiber.dispose(); globalThis.fetch = originalFetch; rmSync(profileDir, { recursive: true, force: true }); });
  const agent = { session: { append() {} } };
  const command = async (action) => {
    const result = await ctx.commands.execute(agent, `/gpt-fast ${action}`, [], new AbortController().signal);
    assert.equal(result?.result.kind, 'success');
  };
  const options = { provider: model.provider, model: model.id, messages: [{ role: 'user', content: [{ type: 'text', text: 'test' }] }] };
  async function run() {
    const chunks = [];
    for await (const chunk of ctx.llm.stream(options)) chunks.push(chunk);
    assert.equal(chunks.find((chunk) => chunk.type === 'text-delta')?.text, 'ok');
    assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason?.kind, 'stop');
  }
  await run();
  await command('off');
  await run();
  await command('on');
  profiles = profileAt(newBaseUrl);
  await run();
  await command('off');
  await run();
  assert.deepEqual(requests, [
    [`${model.baseUrl}/responses`, 'priority'],
    [`${model.baseUrl}/responses`, null],
    [`${newBaseUrl}/responses`, 'priority'],
    [`${newBaseUrl}/responses`, null]
  ]);
  await fiber.dispose();
  assert.equal(globalThis.fetch, fakeFetch);
  fiber = ctx.plugin(plugin, config);
  await fiber;
  await run();
  assert.deepEqual(requests.at(-1), [`${newBaseUrl}/responses`, 'priority']);
});
