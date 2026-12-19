'use strict';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const handler = require('../api/meta-pageview.js');

const origin = 'https://soscrochet.vercel.app';
const customOrigin = 'https://miaccesovip.com';
const envKeys = ['META_CAPI_ACCESS_TOKEN', 'META_CAPI_TEST_EVENT_CODE', 'VERCEL_ENV'];
let savedEnv;
beforeEach(() => {
  savedEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  process.env.META_CAPI_ACCESS_TOKEN = 'test-only-token';
  process.env.VERCEL_ENV = 'production';
  delete process.env.META_CAPI_TEST_EVENT_CODE;
});
afterEach(() => {
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function request(siteOrigin = origin) {
  return {
    method: 'POST',
    headers: {
      origin: siteOrigin, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin',
      'x-vercel-forwarded-for': '203.0.113.10', 'user-agent': 'Test browser'
    },
    body: { eventId: 'pv_' + randomUUID(), eventTime: Math.floor(Date.now() / 1000), pageUrl: siteOrigin + '/' }
  };
}
function response() {
  return {
    headers: {}, statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; }
  };
}
function browser(siteOrigin = origin) {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const script = html.match(/<script id="meta-pixel-pageview">([\s\S]*?)<\/script>/)[1];
  const requests = [], timers = [], listeners = {};
  const context = {
    crypto: { randomUUID }, URL, Date, Math,
    location: { origin: siteOrigin, href: siteOrigin + '/?fbclid=real-click-id&utm_source=facebook#plans' },
    document: {
      createElement: () => ({}),
      getElementsByTagName: () => [{ parentNode: { insertBefore() {} } }]
    },
    fetch: (url, options) => { requests.push({ url, options }); return Promise.resolve({ ok: true }); },
    setTimeout: callback => timers.push(callback),
    addEventListener: (name, callback) => { listeners[name] = callback; }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(script, context);
  return { context, requests, timers, listeners, script };
}

test('uma visita compartilha o ID entre Pixel e API, inclusive ao sair antes do timer', async t => {
  const b = browser();
  const queued = b.context.fbq.queue.map(args => Array.from(args));
  assert.deepEqual(queued[0], ['set', 'autoConfig', false, '1485843849540360']);
  const pixel = queued.filter(args => args[0] === 'track');
  assert.equal(pixel.length, 1);
  assert.equal(pixel[0][1], 'PageView');
  b.listeners.pagehide();
  b.timers[0]();
  vm.runInContext(b.script, b.context);
  assert.equal(b.requests.length, 1);
  assert.equal(b.context.fbq.queue.filter(args => args[0] === 'track').length, 1);
  assert.equal(b.requests[0].url, '/api/meta-pageview');
  assert.equal(b.requests[0].options.keepalive, true);
  const req = request();
  req.body = JSON.parse(b.requests[0].options.body);
  let upstream;
  t.mock.method(global, 'fetch', async (url, options) => {
    upstream = { url, options, payload: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ events_received: 1 }) };
  });
  const res = response();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  const event = upstream.payload.data[0];
  assert.equal(event.event_id, pixel[0][3].eventID);
  assert.equal(event.event_name, pixel[0][1]);
  assert.equal(event.action_source, 'website');
  assert.equal(event.event_source_url, origin + '/');
  assert.match(event.user_data.fbc, /^fb\.1\.\d{13}\.real-click-id$/);
  assert.equal(event.user_data.client_ip_address, '203.0.113.10');
  assert.equal(event.user_data.client_user_agent, 'Test browser');
  assert.equal(upstream.url, 'https://graph.facebook.com/v25.0/1485843849540360/events');
  assert.equal(upstream.options.headers.Authorization, 'Bearer test-only-token');
  assert(!JSON.stringify(res).includes('test-only-token'));
  const next = browser();
  assert.notEqual(next.context.fbq.queue[2][3].eventID, event.event_id);
});

test('o domínio personalizado envia PageView pelo Pixel e pela API com o mesmo ID', async t => {
  const b = browser(customOrigin);
  b.timers[0]();
  assert.equal(b.requests.length, 1);
  assert.equal(b.requests[0].url, '/api/meta-pageview');
  const pixel = Array.from(b.context.fbq.queue.find(args => args[0] === 'track'));
  const req = request(customOrigin), res = response();
  req.body = JSON.parse(b.requests[0].options.body);
  const fetch = t.mock.method(global, 'fetch', async (url, options) => {
    const [event] = JSON.parse(options.body).data;
    assert.equal(event.event_name, pixel[1]);
    assert.equal(event.event_id, pixel[3].eventID);
    assert.equal(event.event_source_url, customOrigin + '/');
    return { ok: true, json: async () => ({ events_received: 1 }) };
  });
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(fetch.mock.callCount(), 1);
});

test('preserva cookies válidos e nunca aceita evento, pixel ou destino escolhidos pelo cliente', async t => {
  const req = request(), res = response();
  process.env.META_CAPI_TEST_EVENT_CODE = 'TEST_CODE';
  req.headers.cookie = '_fbp=fb.1.1730000000000.123456; _fbc=fb.1.1730000000000.cookie-click';
  Object.assign(req.body, { event_name: 'Purchase', pixel_id: 'other', url: 'https://example.com', fbclid: 'another-click' });
  req.body.pageUrl += '?email=private@example.com#secret';
  req.body = JSON.stringify(req.body);
  let payload;
  t.mock.method(global, 'fetch', async (url, options) => {
    payload = JSON.parse(options.body);
    assert.equal(new URL(url).hostname, 'graph.facebook.com');
    return { ok: true, json: async () => ({ events_received: 1 }) };
  });
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(payload.data[0].event_name, 'PageView');
  assert.equal(payload.data[0].user_data.fbp, 'fb.1.1730000000000.123456');
  assert.equal(payload.data[0].user_data.fbc, 'fb.1.1730000000000.cookie-click');
  assert.equal(payload.test_event_code, 'TEST_CODE');
  assert(!JSON.stringify(payload).includes('private@example.com'));
});

test('rejeita requisições inválidas sem contatar a Meta', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => { throw new Error('must not call'); });
  const cases = [
    [405, r => { r.method = 'GET'; }],
    [403, r => { r.headers.origin = 'https://other.example'; }],
    [403, r => { delete r.headers.origin; }],
    [403, r => { r.headers['sec-fetch-site'] = 'cross-site'; }],
    [415, r => { r.headers['content-type'] = 'text/plain'; }],
    [400, r => { r.body = '{broken'; }],
    [400, r => { r.body = null; }],
    [413, r => { r.body.extra = 'x'.repeat(5000); }],
    [400, r => { r.body.pageUrl = 'https://other.example/'; }],
    [400, r => { r.body.pageUrl = customOrigin + '/'; }],
    [400, r => { r.body.pageUrl = origin + '/api/meta-pageview'; }],
    [400, r => { r.body.eventId = 'invalid'; }],
    [400, r => { r.body.eventTime -= 700; }],
    [400, r => { r.body.eventTime += 700; }],
    [400, r => { r.headers['x-vercel-forwarded-for'] = 'not-an-ip'; }],
    [400, r => { delete r.headers['user-agent']; }]
  ];
  for (const [status, change] of cases) {
    const req = request(), res = response();
    change(req);
    await handler(req, res);
    assert.equal(res.statusCode, status);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('sem token e em Preview não envia eventos de servidor', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => { throw new Error('must not call'); });
  delete process.env.META_CAPI_ACCESS_TOKEN;
  const unavailable = response();
  await handler(request(), unavailable);
  assert.equal(unavailable.statusCode, 503);
  process.env.META_CAPI_ACCESS_TOKEN = 'test-only-token';
  process.env.VERCEL_ENV = 'preview';
  const preview = response();
  await handler(request(), preview);
  assert.equal(preview.statusCode, 204);
  assert.equal(fetch.mock.callCount(), 0);
});

test('erros da Meta não expõem token ou detalhes recebidos ao visitante', async t => {
  const log = t.mock.method(console, 'error', () => {});
  t.mock.method(global, 'fetch', async () => ({
    ok: false, status: 400,
    json: async () => ({ error: { code: 190, message: 'private upstream message test-only-token' } })
  }));
  const res = response();
  await handler(request(), res);
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, { error: 'upstream_rejected' });
  assert(!JSON.stringify(log.mock.calls).includes('test-only-token'));
});

test('falha de rede tem resposta controlada', async t => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(global, 'fetch', async () => { throw new Error('network'); });
  const res = response();
  await handler(request(), res);
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, { error: 'upstream_unavailable' });
});
