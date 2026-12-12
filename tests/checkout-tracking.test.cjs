'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const script = html.match(/<script id="upgrade-popup-js">([\s\S]*?)<\/script>/)[1];
const origin = 'https://soscrochet.vercel.app';
const expected = {
  utm_source: 'FB', utm_medium: 'cpc', utm_campaign: 'TESTE_CAMPANHA|111',
  utm_content: 'TESTE_CONJUNTO|222', utm_term: 'TESTE_ANUNCIO|333',
  src: 'TESTE_CAMPANHA|TESTE_CONJUNTO|TESTE_ANUNCIO', sck: '333', xcod: '333'
};
const query = '?' + new URLSearchParams(expected);
const storageKey = 'sos-crochet:checkout-tracking:v1';

function element(href) {
  const attrs = href ? { href } : {};
  return {
    attrs, handlers: {}, captureHandlers: [], hidden: true,
    classList: { add() {}, remove() {} },
    get href() { return attrs.href; }, set href(value) { attrs.href = value; },
    getAttribute(name) { return attrs[name] ?? null; },
    setAttribute(name, value) { attrs[name] = value; },
    removeAttribute(name) { delete attrs[name]; },
    addEventListener(type, handler) { (this.handlers[type] ||= []).push(handler); },
    focus() {},
    contains(target) { return target === this; },
    click(type = 'click') {
      const event = { target: this, preventDefault() { this.defaultPrevented = true; } };
      if (type === 'click') for (const handler of this.captureHandlers) handler(event);
      for (const handler of this.handlers[type] || []) handler(event);
      return event;
    }
  };
}
function baseHref(className) {
  const match = html.match(new RegExp('<a class="' + className + '" href="([^"]+)"'));
  assert(match, className);
  return match[1].replaceAll('&amp;', '&');
}
function page(search = query, storage = new Map(), options = {}) {
  const basic = element(baseHref('plan-button basic-button botao-checkout'));
  const premium = element(baseHref('plan-button premium-button botao-checkout'));
  const promo = element(baseHref('downsell-cta'));
  const decline = element(baseHref('downsell-decline'));
  if (options.premiumHref) premium.href = options.premiumHref;
  const unrelated = element('https://example.com/?off=keep');
  const close = element(), modal = element(), overlay = element();
  overlay.querySelector = selector => ({
    '.downsell-modal': modal, '.downsell-close': close,
    '.downsell-cta': promo, '.downsell-decline': decline
  })[selector];
  const location = { href: origin + '/' + search, search };
  const context = {
    URL, URLSearchParams,
    window: {
      location,
      sessionStorage: {
        getItem(key) { if (options.blocked) throw new Error('blocked'); return storage.get(key) ?? null; },
        setItem(key, value) { if (options.blocked) throw new Error('blocked'); storage.set(key, value); }
      }
    },
    document: {
      addEventListener(type, handler, capture) {
        if (type === 'click' && capture) {
          for (const el of [basic, premium, promo, decline]) el.captureHandlers.push(handler);
        }
      },
      querySelector: selector => selector === '.basic-button.botao-checkout' ? basic : null,
      querySelectorAll: () => [basic, premium, promo, decline, unrelated],
      getElementById: id => id === 'downsell-overlay' ? overlay : null,
      documentElement: element(), body: element()
    }
  };
  vm.runInNewContext(script, context);
  return { basic, premium, promo, decline, unrelated, overlay, location, storage };
}
function assertTracking(link, values = expected) {
  const url = new URL(link.href);
  assert.equal(url.hostname, 'pay.hotmart.com');
  assert.equal(url.searchParams.get('checkoutMode'), '10');
  for (const [key, value] of Object.entries(values)) {
    assert.equal(url.searchParams.get(key), value, key);
    assert.equal(url.searchParams.getAll(key).length, 1, key + ' duplicado');
  }
  return url;
}

test('os quatro links recebem os oito parâmetros na carga e em todos os caminhos de compra', () => {
  const p = page();
  for (const link of [p.basic, p.premium, p.promo, p.decline]) assertTracking(link);
  assert.equal(p.basic.click().defaultPrevented, true);
  assert.equal(p.overlay.hidden, false);
  const promo = assertTracking(p.promo);
  assert.equal(promo.searchParams.get('off'), 'gmbhtqas');
  p.promo.click();
  p.decline.click();
  const basic = assertTracking(p.decline);
  assert.equal(basic.pathname, '/K108895507F');
  assert.equal(basic.searchParams.has('off'), false);
  p.premium.click();
  const premium = assertTracking(p.premium);
  assert.equal(premium.pathname, '/F108891261E');
  assert.equal(premium.searchParams.get('off'), 'e9t3l8tx');
  assert.equal(p.unrelated.href, 'https://example.com/?off=keep');
});

test('protege a abertura do popup de interceptadores de checkout na fase de captura', () => {
  const p = page();
  const intercepted = [];
  // O tracker defer é carregado depois e ignora eventos já prevenidos.
  for (const el of [p.basic, p.premium, p.promo, p.decline]) {
    el.captureHandlers.push(event => {
      if (!event.defaultPrevented) intercepted.push(el);
    });
  }
  p.basic.click();
  assert.equal(p.overlay.hidden, false);
  assert.equal(intercepted.length, 0);
  p.promo.click();
  p.decline.click();
  p.premium.click();
  assert.deepEqual(intercepted, [p.promo, p.decline, p.premium]);
});

test('a atribuição é salva antes do clique e recuperada ao recarregar sem query', () => {
  const storage = new Map();
  page(query, storage);
  assert.deepEqual(JSON.parse(storage.get(storageKey)), expected);
  const reload = page('', storage);
  reload.basic.click();
  for (const link of [reload.basic, reload.premium, reload.promo, reload.decline]) assertTracking(link);
  const unrelatedQuery = page('?section=plans', storage);
  assertTracking(unrelatedQuery.premium);
  assert.equal(new URL(page('', new Map()).premium.href).searchParams.has('src'), false);
});

test('nova campanha substitui a atribuição anterior sem misturar parâmetros', () => {
  const storage = new Map();
  page(query, storage);
  const fresh = page('?utm_source=IG&sck=444&xcod=444', storage);
  fresh.basic.click();
  for (const link of [fresh.basic, fresh.premium, fresh.promo, fresh.decline]) {
    const url = assertTracking(link, { utm_source: 'IG', sck: '444', xcod: '444' });
    assert.equal(url.searchParams.has('utm_campaign'), false);
    assert.equal(url.searchParams.has('src'), false);
  }
});

test('deduplica parâmetros, normaliza maiúsculas e preserva off e checkoutMode', () => {
  const p = page(query + '&utm_source=IG&UTM_SOURCE=FB&xcod=old&xcod=333&off=evil&checkoutMode=evil&token=secret', new Map(), {
    premiumHref: 'https://pay.hotmart.com/F108891261E?off=e9t3l8tx&checkoutMode=10&utm_source=old&UTM_SOURCE=older&xcod=old&xcod=older'
  });
  for (let i = 0; i < 3; i++) p.premium.click();
  const url = assertTracking(p.premium);
  assert.equal(url.searchParams.get('off'), 'e9t3l8tx');
  assert.equal(url.searchParams.getAll('off').length, 1);
  assert.equal(url.searchParams.getAll('checkoutMode').length, 1);
  assert.equal(url.searchParams.has('UTM_SOURCE'), false);
  assert.equal(url.searchParams.has('token'), false);
});

test('codifica separadores, acentos, espaços, ampersand e sinal de mais sem alterar o valor', () => {
  const value = 'CAMPAÑA ação | A&B + 50%';
  const p = page('?' + new URLSearchParams({ ...expected, utm_campaign: value, utm_extra: 'extra|value' }));
  const url = assertTracking(p.premium, { ...expected, utm_campaign: value, utm_extra: 'extra|value' });
  assert(url.href.includes('%7C'));
  assert(url.href.includes('%26'));
  assert(url.href.includes('%2B'));
  assert(!url.href.includes('%257C'));
});

test('storage bloqueado ou corrompido não quebra os links, popup ou atribuição em memória', () => {
  const blocked = page(query, new Map(), { blocked: true });
  blocked.location.search = '';
  blocked.location.href = origin + '/';
  blocked.basic.click();
  assertTracking(blocked.promo);
  assertTracking(blocked.decline);
  for (const invalid of ['{broken', '["not an object"]', '{"off":"evil","xcod":42}']) {
    const p = page('', new Map([[storageKey, invalid]]));
    p.basic.click();
    assert.equal(new URL(p.promo.href).searchParams.get('off'), 'gmbhtqas');
    assert.equal(new URL(p.premium.href).searchParams.get('checkoutMode'), '10');
  }
});

test('atualiza a atribuição no clique e no clique auxiliar sem query completa no endereço', () => {
  const p = page();
  p.location.search = '?src=NOVO%7CGRUPO%7CANUNCIO&sck=555&xcod=555';
  p.location.href = origin + '/' + p.location.search;
  p.premium.click('auxclick');
  assertTracking(p.premium, { src: 'NOVO|GRUPO|ANUNCIO', sck: '555', xcod: '555' });
  p.basic.click();
  assertTracking(p.decline, { src: 'NOVO|GRUPO|ANUNCIO', sck: '555', xcod: '555' });
});
