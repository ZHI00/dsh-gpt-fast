import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apply } from './index.js';
import { createModelSettings } from './model-settings.js';

test('插件命令、认证路由和请求处理中间件共享全局状态', async (t) => {
  let command;
  let middleware;
  let requestHeaders;
  const routes = new Map();
  const cleanups = [];
  const calls = [];
  const originalFetch = globalThis.fetch;
  const profileDir = mkdtempSync(join(tmpdir(), 'dsh-gpt-fast-test-'));
  globalThis.fetch = async (...args) => { calls.push(args); return new Response('synthetic'); };
  const scope = {
    profileContext: { dir: profileDir },
    llm: { async listModels(provider) { assert.equal(provider, 'provider-test'); return [{ id: 'gpt-test', name: 'GPT Test' }, { id: 'gpt-other', name: 'Other' }]; } },
    commands: { register(value) { command = value; return () => {}; } },
    connection: { fetch: { register(value) { routes.set(value.path, value); return () => {}; } } },
    on(event, fn, options) {
      assert.deepEqual(options, { global: true });
      if (event === 'llm/stream') middleware = fn;
      else {
        assert.equal(event, 'llm-pi-ai/request-headers');
        requestHeaders = fn;
      }
      return () => {};
    },
    effect(fn) { cleanups.push(fn()); }
  };
  const ctx = { inject(_names, fn) { fn(scope); } };
  apply(ctx, { provider: 'provider-test', models: ['gpt-test'] });
  t.after(() => { for (const cleanup of cleanups.reverse()) cleanup?.(); globalThis.fetch = originalFetch; rmSync(profileDir, { recursive: true, force: true }); });
  const get = routes.get('/api/dsh-gpt-fast/status');
  const set = routes.get('/api/dsh-gpt-fast/enabled');
  assert.deepEqual(get.methods, ['GET']);
  assert.deepEqual(set.methods, ['POST']);
  assert.equal(set.requestBody, 'streaming');
  const request = (body, type = 'application/json') => new Request('http://localhost/api/dsh-gpt-fast/enabled', { method: 'POST', headers: { 'content-type': type }, body });
  const makeCall = async (model = 'gpt-test', provider = 'provider-test') => {
    const options = { provider, model };
    const stream = middleware(options, () => (async function* () {
      const baseURL = 'https://example.invalid/v1';
      const headers = new Headers();
      assert.equal(requestHeaders({ ...options, baseURL }, headers, () => headers), headers);
      yield await fetch(`${baseURL}/responses`, { method: 'POST', body: JSON.stringify({ model }) });
    })());
    for await (const _ of stream) { /* consume synthetic response */ }
  };
  assert.match(command.handler({ rawInput: 'status' }).text, /已开启/);
  assert.equal((await (await get.fetch()).json()).enabled, true);
  await makeCall();
  assert.equal(JSON.parse(calls.at(-1)[1].body).service_tier, 'priority');
  assert.equal((await (await get.fetch()).json()).injections, 1);
  assert.equal((await set.fetch(request('{"enabled":false}'))).status, 200);
  assert.match(command.handler({ rawInput: 'status' }).text, /已关闭/);
  await makeCall();
  assert.equal(JSON.parse(calls.at(-1)[1].body).service_tier, undefined);
  assert.equal((await set.fetch(request('{"enabled":true}'))).status, 200);
  const catalog = routes.get('/api/dsh-gpt-fast/catalog');
  assert.equal((await (await catalog.fetch()).json()).models.length, 2);
  const models = routes.get('/api/dsh-gpt-fast/models');
  const modelRequest = (value) => new Request('http://localhost/api/dsh-gpt-fast/models', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
  assert.equal((await models.fetch(modelRequest({ models: ['gpt-other'], keywords: ['TERRA'] }))).status, 200);
  await makeCall('gpt-test');
  assert.equal(JSON.parse(calls.at(-1)[1].body).service_tier, undefined);
  await makeCall('gpt-other');
  assert.equal(JSON.parse(calls.at(-1)[1].body).service_tier, 'priority');
  await makeCall('gpt-6.1-terra');
  assert.equal(JSON.parse(calls.at(-1)[1].body).service_tier, 'priority');
  await makeCall('gpt-6.1-terra', 'another-provider');
  assert.equal(JSON.parse(calls.at(-1)[1].body).service_tier, undefined);
  assert.equal((await models.fetch(modelRequest({ models: [], keywords: [''] }))).status, 400);
  assert.match(command.handler({ rawInput: 'off' }).text, /已关闭/);
  assert.equal((await (await get.fetch()).json()).enabled, false);
  assert.equal((await set.fetch(request('{"enabled":"true"}'))).status, 400);
  assert.equal((await set.fetch(request('{"enabled":true,"extra":1}'))).status, 400);
  assert.equal((await set.fetch(request('broken'))).status, 400);
  assert.equal((await set.fetch(request('x'.repeat(1025)))).status, 413);
  assert.equal((await set.fetch(request('{"enabled":true}', 'text/plain'))).status, 415);
  assert.equal(command.handler({ rawInput: 'other' }).kind, 'error');
});

test('模型规则按配置档保存并在重新加载时恢复', (t) => {
  const profileDir = mkdtempSync(join(tmpdir(), 'dsh-gpt-fast-test-'));
  t.after(() => rmSync(profileDir, { recursive: true, force: true }));
  const first = createModelSettings(profileDir, ['gpt-test']);
  assert.deepEqual(first.get(), { models: ['gpt-test'], keywords: [] });
  first.save({ models: [], keywords: ['terra'] });
  assert.deepEqual(createModelSettings(profileDir, ['gpt-test']).get(), { models: [], keywords: ['terra'] });
});

test('配置缺失时无法启用 Fast', async () => {
  const routes = new Map();
  const scope = { effect(fn) { fn(); }, commands: { register() { return () => {}; } }, connection: { fetch: { register(value) { routes.set(value.path, value); return () => {}; } } } };
  apply({ inject(_names, fn) { fn(scope); } }, {});
  const result = await routes.get('/api/dsh-gpt-fast/enabled').fetch(new Request('http://localhost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"enabled":true}' }));
  assert.equal(result.status, 503);
  const { ready, enabled } = await result.json();
  assert.equal(ready, false);
  assert.equal(enabled, false);
});
