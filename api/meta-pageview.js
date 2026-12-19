'use strict';

const { isIP } = require('node:net');

const PIXEL_ID = '1485843849540360';
const SITE_ORIGINS = new Set([
  'https://miaccesovip.com',
  'https://soscrochet.vercel.app'
]);
const GRAPH_VERSION = 'v25.0';
const MAX_BODY_BYTES = 4096;

function cookieValue(header, name) {
  const entry = header.split(';').find(value => value.trim().startsWith(name + '='));
  if (!entry) return undefined;
  try {
    return decodeURIComponent(entry.trim().slice(name.length + 1));
  } catch {
    return undefined;
  }
}

function metaCookie(value) {
  return typeof value === 'string' && /^fb\.\d+\.\d{13}\.[A-Za-z0-9_.-]{1,500}$/.test(value)
    ? value : undefined;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const origin = req.headers.origin;
  if (!SITE_ORIGINS.has(origin) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
    return res.status(403).json({ error: 'origin_not_allowed' });
  }
  if ((req.headers['content-type'] || '').split(';')[0].trim() !== 'application/json') {
    return res.status(415).json({ error: 'json_required' });
  }

  let body;
  try {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (!raw || Buffer.byteLength(raw) > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'body_too_large' });
    }
    body = JSON.parse(raw);
  } catch {
    return res.status(400).json({ error: 'invalid_json' });
  }

  let pageUrl;
  const now = Math.floor(Date.now() / 1000);
  try {
    pageUrl = new URL(body.pageUrl);
    if (pageUrl.origin !== origin || pageUrl.username || pageUrl.password ||
        !['/', '/index.html'].includes(pageUrl.pathname) ||
        !/^pv_[A-Za-z0-9_-]{16,100}$/.test(body.eventId) ||
        !Number.isInteger(body.eventTime) || Math.abs(now - body.eventTime) > 600) {
      throw new Error('invalid_event');
    }
  } catch {
    return res.status(400).json({ error: 'invalid_event' });
  }

  // Preview deployments must not send production events, even if a token is present.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
    return res.status(204).end();
  }
  const token = process.env.META_CAPI_ACCESS_TOKEN;
  if (!token) return res.status(503).json({ error: 'not_configured' });

  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '')
    .split(',')[0].trim();
  const userAgent = req.headers['user-agent'];
  if (!isIP(ip) || typeof userAgent !== 'string' || !userAgent || userAgent.length > 2048) {
    return res.status(400).json({ error: 'invalid_client' });
  }
  const cookies = typeof req.headers.cookie === 'string' ? req.headers.cookie : '';
  const userData = { client_ip_address: ip, client_user_agent: userAgent };
  const fbp = metaCookie(cookieValue(cookies, '_fbp'));
  let fbc = metaCookie(cookieValue(cookies, '_fbc'));
  if (!fbc && typeof body.fbclid === 'string' && /^[A-Za-z0-9_-]{1,500}$/.test(body.fbclid)) {
    fbc = 'fb.1.' + (body.eventTime * 1000) + '.' + body.fbclid;
  }
  if (fbp) userData.fbp = fbp;
  if (fbc) userData.fbc = fbc;

  // Fixed event, pixel and destination: this endpoint cannot send checkout or purchase.
  // Query strings and fragments are excluded so arbitrary URL values aren't forwarded.
  const payload = { data: [{
    event_name: 'PageView',
    event_time: body.eventTime,
    event_id: body.eventId,
    action_source: 'website',
    event_source_url: pageUrl.origin + pageUrl.pathname,
    user_data: userData
  }] };
  if (process.env.META_CAPI_TEST_EVENT_CODE) {
    payload.test_event_code = process.env.META_CAPI_TEST_EVENT_CODE;
  }

  try {
    const response = await fetch('https://graph.facebook.com/' + GRAPH_VERSION + '/' + PIXEL_ID + '/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000)
    });
    const result = await response.json();
    if (!response.ok || result.events_received !== 1) {
      // Never log the token, URL, cookies, event payload or Meta error message.
      console.error('Meta PageView rejected', response.status, result.error?.code || 'unknown');
      return res.status(502).json({ error: 'upstream_rejected' });
    }
    return res.status(200).json({ ok: true });
  } catch {
    console.error('Meta PageView request failed');
    return res.status(502).json({ error: 'upstream_unavailable' });
  }
};
