import { validSettings } from './model-settings.js';

const MAX_BODY = 16384;
const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

function respond(status, data) {
  return Response.json(data, { status, headers });
}

export function createStatusHandler(status) {
  return () => respond(200, status());
}

function jsonHandler(handle, maxBody = MAX_BODY) {
  return async (request) => {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return respond(415, { error: 'Expected JSON' });
    const contentLength = request.headers.get('content-length');
    if (contentLength && Number(contentLength) > maxBody) return respond(413, { error: 'Request body too large' });
    if (!request.body) return respond(400, { error: 'Expected JSON body' });
    const reader = request.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBody) return respond(413, { error: 'Request body too large' });
        chunks.push(value);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return respond(400, { error: 'Invalid JSON' }); }
      return await handle(body);
    } finally {
      reader.releaseLock();
    }
  };
}

export function createEnabledHandler(status, setEnabled) {
  return jsonHandler((body) => {
    if (!body || Array.isArray(body) || typeof body !== 'object' || Object.keys(body).length !== 1 || typeof body.enabled !== 'boolean') return respond(400, { error: 'Expected enabled boolean' });
    if (!setEnabled(body.enabled)) return respond(503, status());
    return respond(200, status());
  }, 1024);
}

export function createModelsHandler(status, save) {
  return jsonHandler((body) => {
    if (!validSettings(body)) return respond(400, { error: 'Expected models and keywords arrays' });
    try { save(body); } catch { return respond(500, { error: 'Could not save model settings' }); }
    return respond(200, status());
  });
}

export function createCatalogHandler(listModels) {
  return async () => {
    try { return respond(200, { models: await listModels() }); }
    catch { return respond(503, { error: 'Could not load model catalog' }); }
  };
}
