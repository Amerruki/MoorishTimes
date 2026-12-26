var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var vm = require('node:vm');

var SOURCE = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
var ORIGIN = 'https://moorishtimes.com';
var CDN = 'https://cdn.prod.website-files.com/a/';

function makeCaches() {
  var stores = new Map();
  var key = function (r) { return new URL(typeof r === 'string' ? r : r.url, ORIGIN).href; };
  function open(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    var m = stores.get(name);
    return {
      put: async function (r, res) { m.set(key(r), await res.clone().arrayBuffer().then(function (b) { return { b: b, h: res.headers }; })); },
      match: async function (r) { var e = m.get(key(r)); return e && new Response(e.b, { headers: e.h }); },
      delete: async function (r) { return m.delete(key(r)); },
      keys: async function () { return [...m.keys()].map(function (u) { return { url: u }; }); },
    };
  }
  return {
    stores: stores,
    open: async function (name) { return open(name); },
    keys: async function () { return [...stores.keys()]; },
    delete: async function (name) { return stores.delete(name); },
    match: async function (r, o) {
      var names = o && o.cacheName ? [o.cacheName] : [...stores.keys()];
      for (var n of names) {
        if (!stores.has(n)) continue;
        var hit = await open(n).match(r);
        if (hit) return hit;
      }
    },
  };
}

function boot(network, windows) {
  var listeners = {};
  var caches = makeCaches();
  var opened = [];
  var self = {
    location: { origin: ORIGIN },
    addEventListener: function (type, fn) { listeners[type] = fn; },
    skipWaiting: function () {},
    clients: {
      claim: async function () {},
      matchAll: async function () { return windows || []; },
      openWindow: async function (u) { opened.push(u); },
    },
  };
  var context = {
    self: self, caches: caches, navigator: {}, URL: URL, Response: Response, setTimeout: setTimeout, console: console,
    indexedDB: { open: function () { var r = {}; setImmediate(function () { r.onerror(); }); return r; } },
    fetch: async function (request) {
      var address = new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;
      var res = await network(address);
      if (!res) throw new TypeError('offline');
      if (!res.url) Object.defineProperty(res, 'url', { value: address });
      return res;
    },
  };
  vm.runInNewContext(SOURCE, context);
  return {
    caches: caches,
    opened: opened,
    context: context,
    fire: async function (type, event) {
      var waits = [];
      var answer;
      event.waitUntil = function (p) { waits.push(p); };
      event.respondWith = function (p) { answer = p; };
      listeners[type](event);
      var res = await answer;
      await Promise.all(waits);
      return res;
    },
    ask: async function (data) {
      var out;
      await this.fire('message', { data: data, ports: [{ postMessage: function (v) { out = v; } }] });
      return out;
    },
    visit: function (p) { return this.fire('fetch', { request: { url: ORIGIN + p, mode: 'navigate', method: 'GET' } }); },
  };
}

var html = function (body) { return new Response(body, { headers: { 'content-type': 'text/html' } }); };
var PAGE = '<html><head><link rel="preload" as="image" href="' + CDN + 'p.webp"/><link href="' + CDN + 'site.css" rel="stylesheet" integrity="x"/>' +
  '<link rel="stylesheet" href="/pwa/native/print.css" media="print"><link rel="stylesheet" href="' + CDN + 'wide.css" media="(min-width:900px)">' +
  '<script>bad()</script></head><body><div style="background-image:url(&quot;' + CDN + 'hero%2520x.webp&quot;)" class="hero-image"></div>' +
  '<article class="page-content"><script type="text/x">t</script><p>Texte</p><img src="' + CDN + 'one.webp" srcset="' + CDN + 'one-500.webp 500w" sizes="50vw" alt="a">' +
  '<img src="https://elsewhere.example/x.png"></article></body></html>';

function site(offline) {
  return async function (address) {
    if (offline.now) return null;
    if (address === ORIGIN + '/articles/un') return html(PAGE);
    if (address.indexOf('/app-api/v1/articles') !== -1) {
      return new Response(JSON.stringify({ items: [
        { slug: 'un', slugEn: 'one', titleFr: 'Un', titleEn: 'One' },
        { slug: 'deux', slugEn: null, titleFr: 'Deux <b>', titleEn: '' },
      ] }));
    }
    if (address === ORIGIN + '/articles/deux') return offline.partial ? new Response('no', { status: 503 }) : html(PAGE);
    if (address.indexOf(CDN) === 0) return new Response('file ' + address);
    return new Response('other', { status: 404 });
  };
}

test('a saved piece opens without a network, with its pictures and without its scripts', async function () {
  var offline = {};
  var sw = boot(site(offline));
  assert.deepEqual({ ...(await sw.ask({ type: 'MT_SAVE', path: '/articles/un' })) }, { ok: true });
  offline.now = true;
  var text = await (await sw.visit('/articles/un?utm_source=x')).text();
  assert.match(text, /Texte/);
  assert.doesNotMatch(text, /bad\(\)|text\/x|srcset|preload|integrity/);
  assert.equal(text.split('<script').length, 2);
  assert.match(text, /<script>[^<]*mt-look[^<]*<\/script><\/head>/);
  var kept = [...text.matchAll(/\/pwa\/kept\?u=[^"&)]+/g)].map(function (m) { return m[0]; });
  assert.equal(kept.length, 4);
  assert.doesNotMatch(text, /print\.css/);
  assert.match(text, /wide\.css" media="\(min-width:900px\)"/);
  for (var k of kept) {
    var file = await sw.fire('fetch', { request: { url: ORIGIN + k, mode: 'no-cors', method: 'GET' } });
    assert.match(await file.text(), /^file https:\/\/cdn/);
  }
  assert.match(text, /hero%252520x/);
});

test('the live page wins while the network answers, and a server fault shows the copy', async function () {
  var status = 200;
  var sw = boot(async function (address) {
    if (address === ORIGIN + '/articles/un') return new Response(PAGE.replace('Texte', status === 200 ? 'Frais' : 'x'), { status: status, headers: { 'content-type': 'text/html' } });
    return new Response('f');
  });
  await sw.ask({ type: 'MT_SAVE', path: '/articles/un' });
  assert.match(await (await sw.visit('/articles/un')).text(), /<script>bad/);
  status = 503;
  assert.match(await (await sw.visit('/articles/un')).text(), /Copie hors ligne/);
  assert.equal((await sw.visit('/articles/autre')).status, 200);
});

test('a page that fails or moved is never kept, and only a piece can be asked for', async function () {
  var sw = boot(async function (address) {
    if (address.endsWith('/articles/moved')) {
      var res = html(PAGE);
      Object.defineProperty(res, 'url', { value: ORIGIN + '/articles' });
      return res;
    }
    return new Response('gone', { status: 404 });
  });
  assert.equal((await sw.ask({ type: 'MT_SAVE', path: '/articles/moved' })).ok, false);
  assert.equal((await sw.ask({ type: 'MT_SAVE', path: '/articles/gone' })).ok, false);
  assert.equal(await sw.ask({ type: 'MT_SAVE', path: '//evil.example/articles/x' }), undefined);
  assert.equal([...sw.caches.stores.keys()].length, 0);
});

test('the kept address answers for the picture hosts only', async function () {
  var asked = [];
  var sw = boot(async function (address) { asked.push(address); return new Response('x'); });
  var res = await sw.fire('fetch', { request: { url: ORIGIN + '/pwa/kept?u=' + encodeURIComponent('https://evil.example/x'), mode: 'no-cors', method: 'GET' } });
  assert.equal(res.type, 'error');
  assert.deepEqual(asked, []);
});

test('the latest articles are kept per language, listed on the offline page and escaped', async function () {
  var offline = {};
  var sw = boot(site(offline));
  await sw.fire('periodicsync', { tag: 'mt-edition-fr' });
  var list = await sw.ask({ type: 'MT_EDITION_LIST', locale: 'fr' });
  assert.deepEqual([...list.items].map(function (i) { return i.url; }), ['/articles/un', '/articles/deux']);
  assert.deepEqual([...(await sw.ask({ type: 'MT_EDITION_LIST', locale: 'en' })).items], []);
  offline.now = true;
  var page = await (await sw.visit('/')).text();
  assert.match(page, /hors ligne/);
  assert.match(page, /Deux &lt;b&gt;/);
  assert.match(await (await sw.visit('/en/news')).text(), /You are offline/);
  assert.match(await (await sw.visit('/pwa/go/saved?lang=en')).text(), /You are offline/);
  assert.match(await (await sw.visit('/pwa/go/saved')).text(), /hors ligne/);
});

test('an edition that is missing an article is tried again within the hour', async function () {
  var sw = boot(site({ partial: true }));
  await sw.fire('periodicsync', { tag: 'mt-edition-fr' });
  var edition = await (await sw.caches.match('/pwa/edition-fr')).json();
  assert.equal(edition.items.length, 1);
  assert.ok(Date.now() - edition.at > 10 * 60 * 60 * 1000);
});

test('an update keeps what the reader saved and clears the old shell', async function () {
  var sw = boot(async function () { return null; });
  for (var name of ['moorish-shell-v3', 'moorish-shell-v4', 'moorish-saved:/articles/un', 'moorish-edition', 'moorish-edition:/articles/un', 'other']) await sw.caches.open(name).then(function (c) { return c.put('/x', new Response('x')); });
  await sw.fire('activate', {});
  assert.deepEqual((await sw.caches.keys()).sort(), ['moorish-edition', 'moorish-edition:/articles/un', 'moorish-saved:/articles/un', 'moorish-shell-v4', 'other']);
});

test('a tapped alert opens beside what the reader has open, or focuses the piece', async function () {
  var focused = 0;
  var tab = function (u) { return { url: ORIGIN + u, focus: async function () { focused++; } }; };
  var tap = function (sw) { return sw.fire('notificationclick', { notification: { close: function () {}, data: { url: ORIGIN + '/news/x' } } }); };
  var elsewhere = boot(async function () {}, [tab('/articles/un')]);
  await tap(elsewhere);
  assert.deepEqual(elsewhere.opened, [ORIGIN + '/news/x']);
  var there = boot(async function () {}, [tab('/news/x?utm=1')]);
  await tap(there);
  assert.deepEqual(there.opened, []);
  assert.equal(focused, 1);
});

test('a picture named with a parenthesis is kept too', async function () {
  var sw = boot(async function (address) {
    return address.endsWith('/articles/un') ? html(PAGE.replace('<p>Texte</p>', '<div style="--gallery-picture:url(&quot;' + CDN + 'a(1).webp&quot;)"></div>')) : new Response('f');
  });
  await sw.ask({ type: 'MT_SAVE', path: '/articles/un' });
  assert.ok(await sw.caches.match(CDN + 'a(1).webp'));
});

test('a save whose styles fail leaves nothing behind, and keeps the copy it had', async function () {
  var broken = true;
  var sw = boot(async function (address) {
    if (address.endsWith('/articles/un')) return html(broken === 'later' ? PAGE.replace('site.css', 'new.css') : PAGE);
    return broken && address.endsWith('.css') ? new Response('no', { status: 503 }) : new Response('f');
  });
  assert.equal((await sw.ask({ type: 'MT_SAVE', path: '/articles/un' })).ok, false);
  assert.deepEqual(await sw.caches.keys(), []);
  broken = false;
  assert.equal((await sw.ask({ type: 'MT_SAVE', path: '/articles/un' })).ok, true);
  broken = 'later';
  assert.equal((await sw.ask({ type: 'MT_SAVE', path: '/articles/un' })).ok, false);
  assert.ok(await sw.caches.match('/articles/un'));
});

test('two languages refreshed at once keep every article of both', async function () {
  var sw = boot(async function (address) {
    if (address.indexOf('/app-api/') !== -1) return new Response(JSON.stringify({ items: [{ slug: 'a', slugEn: 'b', titleFr: 'A', titleEn: 'B' }] }));
    return /\/articles\/[ab]$/.test(address) ? html(PAGE) : new Response('f');
  });
  await Promise.all([sw.ask({ type: 'MT_EDITION', locale: 'fr' }), sw.ask({ type: 'MT_EDITION', locale: 'en' })]);
  assert.ok(await sw.caches.match('/articles/a'));
  assert.ok(await sw.caches.match('/en/articles/b'));
});

test('nothing is fetched ahead on mobile data', async function () {
  var asked = 0;
  var sw = boot(async function () { asked++; });
  sw.context.navigator.connection = { type: 'cellular' };
  await sw.ask({ type: 'MT_EDITION', locale: 'fr' });
  assert.equal(asked, 0);
});

test('keeping a piece keeps the fonts, and a font that cannot be had does not stop it', async function () {
  var offline = {};
  var refused = 0;
  var sw = boot(async function (address) {
    if (offline.now) return null;
    if (!/\.woff2$/.test(address)) return site(offline)(address);
    if (/baloo/.test(address)) { refused++; return null; }
    return new Response('font');
  });
  assert.deepEqual({ ...(await sw.ask({ type: 'MT_SAVE', path: '/articles/un' })) }, { ok: true });
  assert.equal(refused, 1);
  offline.now = true;
  var page = await (await sw.visit('/about')).text();
  var fonts = [...page.matchAll(/url\("([^"]+\.woff2)"\)/g)].map(function (m) { return m[1]; });
  assert.equal(fonts.length, 2);
  for (var address of fonts) {
    var file = await sw.fire('fetch', { request: { url: address, mode: 'cors', method: 'GET' } });
    assert.equal(await file.text(), 'font');
  }
});

test('the reader\'s light or dark choice holds offline, and automatic follows the device', async function () {
  var sw = boot(site({ now: true }));
  var text = await (await sw.visit('/about')).text();
  assert.ok(text.indexOf('id="mt-night"') < text.indexOf('mt-look'));
  var script = /<script>([^]*?)<\/script>/.exec(text)[1];
  function open(choice, night) {
    var root = { attributes: {}, style: {}, setAttribute: function (k, v) { this.attributes[k] = v; } };
    var sheet = {};
    vm.runInNewContext(script, {
      document: { documentElement: root, getElementById: function () { return sheet; } },
      matchMedia: function () { return { matches: night, addEventListener: function () {} }; },
      localStorage: { getItem: function () { if (choice === 'refused') throw new Error('refused'); return choice; } },
      addEventListener: function () {},
    });
    return [root.attributes['data-theme'], sheet.media, root.style.colorScheme];
  }
  var device = 'screen and (prefers-color-scheme:dark)';
  assert.deepEqual(open('dark', false), ['dark', 'screen', 'dark']);
  assert.deepEqual(open('light', true), ['light', 'not all', 'only light']);
  assert.deepEqual(open(null, true), ['dark', device, '']);
  assert.deepEqual(open(null, false), ['light', device, '']);
  assert.deepEqual(open('refused', true), ['dark', device, '']);
});

test('the icon counts each announced piece once, and starts again when an alert is opened', async function () {
  var windows = [];
  var sw = boot(async function () {}, windows);
  var shown = [];
  sw.context.navigator.setAppBadge = async function (n) { shown.push(n); };
  sw.context.navigator.clearAppBadge = async function () { shown.push('clear'); };
  var alerts = 0;
  sw.context.self.registration = { showNotification: async function () { alerts++; } };
  var push = function (url) { return sw.fire('push', { data: { json: function () { return { title: 'x', url: url }; } } }); };
  await Promise.all([push('/articles/un'), push('/news/deux')]);
  await push(ORIGIN + '/articles/un?utm_source=x');
  assert.deepEqual(shown, [1, 2, 2]);
  await sw.fire('activate', {});
  await push('/news/trois');
  assert.equal(shown.at(-1), 3);
  await sw.fire('notificationclick', { notification: { close: function () {}, data: { url: '/news/trois' } } });
  await push('/news/quatre');
  assert.deepEqual(shown.slice(-2), ['clear', 1]);
  windows.push({ url: ORIGIN + '/', visibilityState: 'visible' });
  await push('/news/cinq');
  assert.equal(shown.length, 6);
  assert.equal(alerts, 6);
});

test('an alert still shows where the icon cannot carry a number', async function () {
  var sw = boot(async function () {});
  var alerts = 0;
  sw.context.self.registration = { showNotification: async function () { alerts++; } };
  await sw.fire('push', { data: null });
  sw.context.navigator.setAppBadge = async function () { throw new Error('refused'); };
  await sw.fire('push', { data: null });
  assert.equal(alerts, 2);
});
