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
    self: self, caches: caches, navigator: { onLine: false }, URL: URL, Response: Response, setTimeout: setTimeout, console: console,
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

test('a piece whose files come from the site\'s own address is kept with them', async function () {
  var own = ORIGIN + '/media/cdn/a/';
  var offline = {};
  var sw = boot(async function (address) {
    if (offline.now) return null;
    if (address.indexOf(own) === 0) return new Response('file ' + address);
    return address === ORIGIN + '/articles/un' ? html(PAGE.split(CDN).join(own).replace('hero%2520x', 'hero~2520x')) : new Response('other', { status: 404 });
  });
  assert.deepEqual({ ...(await sw.ask({ type: 'MT_SAVE', path: '/articles/un' })) }, { ok: true });
  offline.now = true;
  var text = await (await sw.visit('/articles/un')).text();
  var kept = [...text.matchAll(/\/pwa\/kept\?u=[^"&)]+/g)].map(function (m) { return m[0]; });
  assert.equal(kept.length, 4);
  for (var k of kept) assert.match(await (await sw.fire('fetch', { request: { url: ORIGIN + k, mode: 'no-cors', method: 'GET' } })).text(), /^file https:\/\/moorishtimes\.com\/media\/cdn\//);
});

test('a font named at Webflow\'s address comes from the site\'s own, or from a copy kept before', async function () {
  var webflow = 'https://cdn.prod.website-files.com/603218b0b7c47aa6470d49b0/fonts/';
  var asked = [];
  var sw = boot(async function (address) { asked.push(address); return new Response('font'); });
  await sw.caches.open('moorish-shell-v4').then(function (c) { return c.put(webflow + 'old.woff2', new Response('kept')); });
  var font = async function (address) { return (await sw.fire('fetch', { request: { url: address, mode: 'cors', method: 'GET' } })).text(); };
  assert.equal(await font(webflow + 'old.woff2'), 'kept');
  assert.equal(await font(webflow + 'new.woff2'), 'font');
  assert.deepEqual(asked, [ORIGIN + '/media/cdn/603218b0b7c47aa6470d49b0/fonts/new.woff2']);
  var down = boot(async function (address) { return address.indexOf(ORIGIN) === 0 ? new Response('no', { status: 404 }) : new Response('theirs'); });
  assert.equal(await (await down.fire('fetch', { request: { url: webflow + 'new.woff2', mode: 'cors', method: 'GET' } })).text(), 'theirs');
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

test('a page whose connection drops is asked for again, and the offline page is never taken for the page itself', async function () {
  var drops = 1;
  var sw = boot(async function () { return drops-- > 0 ? null : html('the page'); });
  sw.context.navigator.onLine = true;
  assert.equal(await (await sw.visit('/en/atlas')).text(), 'the page');
  drops = 9;
  sw.context.navigator.onLine = false;
  var offline = await sw.visit('/en/atlas');
  assert.equal(offline.status, 503);
  assert.equal(drops, 8);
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

test('the reader\'s light or dark choice holds offline, and automatic follows the device, then the clock', async function () {
  var sw = boot(site({ now: true }));
  var text = await (await sw.visit('/about')).text();
  assert.ok(text.indexOf('id="mt-night"') < text.indexOf('mt-look'));
  var script = /<script>([^]*?)<\/script>/.exec(text)[1];
  function open(choice, night, hour) {
    var root = { attributes: {}, style: {}, setAttribute: function (k, v) { this.attributes[k] = v; } };
    var sheet = {};
    vm.runInNewContext(script, {
      Date: function () { return { getHours: function () { return hour === undefined ? 12 : hour; }, getMinutes: function () { return 45; } }; },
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
  assert.deepEqual(open(null, false, 19), ['light', device, '']);
  assert.deepEqual(open(null, false, 20), ['dark', 'screen', 'dark']);
  assert.deepEqual(open(null, false, 5), ['dark', 'screen', 'dark']);
  assert.deepEqual(open('light', false, 23), ['light', 'not all', 'only light']);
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

test('an alert carries the cover and its two buttons, and only for a piece', async function () {
  var sw = boot(async function () {});
  var shown = [];
  sw.context.self.registration = { showNotification: async function (title, options) { shown.push(options); } };
  var push = function (data) { return sw.fire('push', { data: { json: function () { return data; } } }); };
  await push({ title: 'x', url: ORIGIN + '/en/articles/un', locale: 'en', image: CDN + 'c.webp' });
  await push({ title: 'x', url: '/', image: 'javascript:1' });
  assert.equal(shown[0].image, CDN + 'c.webp');
  assert.deepEqual([...shown[0].actions].map(function (a) { return a.title; }), ['Read', 'Save']);
  assert.equal(shown[1].image, undefined);
  assert.equal(shown[1].actions, undefined);
});

test('a piece kept from an alert is listed by the system, and leaves with it', async function () {
  var sw = boot(site({}));
  sw.context.indexedDB = store();
  var shown = [];
  var listed = {};
  sw.context.self.registration = {
    showNotification: async function (title, options) { shown.push(options.body); },
    index: { add: async function (item) { listed[item.id] = item; }, delete: async function (id) { delete listed[id]; } },
  };
  var keep = function (url) {
    return sw.fire('notificationclick', { action: 'keep', notification: { title: 'x', tag: 't', data: { url: ORIGIN + url, locale: 'fr' }, close: function () {} } });
  };
  await keep('/articles/un');
  await keep('/articles/absent');
  assert.match(shown[0], /^Gard/);
  assert.match(shown[1], /^Impossible/);
  assert.deepEqual(sw.opened, []);
  assert.deepEqual(Object.keys(listed), ['/articles/un']);
  assert.deepEqual(Object.keys(sw.context.indexedDB.rows), ['/articles/un']);
  await sw.fire('contentdelete', { id: '/articles/un' });
  assert.equal((await sw.caches.keys()).indexOf('moorish-saved:/articles/un'), -1);
  assert.deepEqual(Object.keys(sw.context.indexedDB.rows), []);
});

function store() {
  var rows = {};
  return {
    rows: rows,
    open: function () {
      var request = {};
      setImmediate(function () {
        request.result = {
          close: function () {},
          transaction: function () {
            var work = {
              objectStore: function () {
                return {
                  put: function (row) { rows[row.url] = JSON.parse(JSON.stringify(row)); },
                  delete: function (url) { delete rows[url]; },
                  getAll: function () { var q = {}; setImmediate(function () { q.result = Object.keys(rows).map(function (k) { return rows[k]; }); q.onsuccess(); }); return q; },
                  get: function (url) { var q = {}; setImmediate(function () { q.result = rows[url]; q.onsuccess(); }); return q; },
                };
              },
            };
            setTimeout(function () { if (work.oncomplete) work.oncomplete(); }, 5);
            return work;
          },
        };
        request.onsuccess();
      });
      return request;
    },
  };
}

test('a subject downloads in the background and is put together at the end, by hand elsewhere', async function () {
  var asked = [];
  var answer = site({});
  var sw = boot(async function (address) { asked.push(address); return answer(address); });
  sw.context.indexedDB = store();
  sw.context.indexedDB.rows['/articles/deux'] = { url: '/articles/deux', title: 'Deux', savedAt: 5 };
  sw.context.indexedDB.rows['/articles/vieux'] = { url: '/articles/vieux', title: 'Vieux', savedAt: 1, subject: '/tags/x' };
  await sw.caches.open('moorish-saved:/articles/vieux');
  var plan = await sw.ask({ type: 'MT_SUBJECT', subject: '/tags/x', background: true, paths: ['/articles/un', '/articles/deux', '/articles/absent', 'https://evil.example/', 7] });
  assert.equal(plan.id, 'mt-subject:/tags/x');
  assert.equal(plan.files.length, 4);
  assert.deepEqual((await sw.caches.keys()), ['moorish-saved:/articles/vieux', 'moorish-pending']);
  asked.length = 0;
  await sw.fire('backgroundfetchsuccess', { registration: { id: plan.id, match: async function (u) {
    return u.indexOf('one.webp') === -1 ? { responseReady: Promise.resolve(new Response('bg')) } : undefined;
  } } });
  assert.deepEqual(asked.filter(function (u) { return u.indexOf(CDN) === 0; }), [CDN + 'one.webp', CDN + 'one.webp']);
  assert.equal(await (await sw.caches.match(CDN + 'site.css')).text(), 'bg');
  assert.equal(sw.context.indexedDB.rows['/articles/un'].subject, '/tags/x');
  assert.equal(sw.context.indexedDB.rows['/articles/deux'].subject, undefined);
  assert.equal(sw.context.indexedDB.rows['/articles/deux'].savedAt, 5);
  assert.equal(sw.context.indexedDB.rows['/articles/vieux'], undefined);
  assert.equal((await sw.caches.keys()).indexOf('moorish-saved:/articles/vieux'), -1);
  assert.equal(await sw.caches.match('/pwa/pending?id=mt-subject%3A%2Ftags%2Fx'), undefined);

  var plain = boot(site({}));
  plain.context.indexedDB = store();
  assert.deepEqual({ ...(await plain.ask({ type: 'MT_SUBJECT', subject: '/tags/x', paths: ['/articles/un', '/articles/deux'] })) }, { ok: true });
  assert.equal(Object.keys(plain.context.indexedDB.rows).length, 2);
  assert.equal(await plain.ask({ type: 'MT_SUBJECT', subject: '/cat/x', paths: ['/articles/un'] }), undefined);
});

test('a subject that ran out of room leaves nothing behind, and the next try keeps it whole', async function () {
  var sw = boot(site({}));
  sw.context.indexedDB = store();
  var full = true;
  var open = sw.caches.open;
  sw.caches.open = async function (name) {
    var cache = await open(name);
    var put = cache.put;
    cache.put = async function (r, res) {
      if (full && name.indexOf('moorish-saved:') === 0 && String(r).indexOf('/articles/') === 0) throw new Error('QuotaExceededError');
      return put(r, res);
    };
    return cache;
  };
  var want = { type: 'MT_SUBJECT', subject: '/tags/x', paths: ['/articles/un', '/articles/deux'] };
  assert.notEqual(((await sw.ask(want)) || {}).ok, true);
  assert.deepEqual((await sw.caches.keys()).filter(function (k) { return k.indexOf('moorish-saved:') === 0; }), []);
  full = false;
  assert.equal((await sw.ask(want)).ok, true);
  assert.equal(Object.keys(sw.context.indexedDB.rows).length, 2);
  delete sw.context.indexedDB.rows['/articles/un'];
  assert.equal((await sw.ask(want)).ok, true);
  assert.ok(sw.context.indexedDB.rows['/articles/un']);
});

test('an update sweeps a saved piece whose page never arrived', async function () {
  var sw = boot(site({}));
  await (await sw.caches.open('moorish-saved:/articles/a')).put(CDN + 'one.webp', new Response('x'));
  await (await sw.caches.open('moorish-saved:/articles/b')).put('/articles/b', new Response('x'));
  await sw.fire('activate', {});
  assert.deepEqual(await sw.caches.keys(), ['moorish-saved:/articles/b']);
});

test('an alert with a broken address, or options the system refuses, is still shown', async function () {
  var sw = boot(site({}));
  var seen = [];
  sw.context.self.registration = { showNotification: async function (title, o) { seen.push(o); if (o.actions) throw new TypeError('no'); } };
  await sw.fire('push', { data: { json: function () { return { title: 'a', url: 'https://' }; } } });
  assert.equal(seen[0].data.url, '/');
  await sw.fire('push', { data: { json: function () { return { title: 'b', url: '/articles/un' }; } } });
  assert.equal(seen.length, 3);
  assert.equal(seen[2].data.url, '/articles/un');
});

test('the Windows widget gets the card and the three latest articles of its edition', async function () {
  var items = ['a', 'b', 'c', 'd'].map(function (s) { return { slug: s, slugEn: s === 'a' ? null : s + '-en', titleFr: s, titleEn: s + '!', summaryFr: 'r', thumb: CDN + s }; });
  var sw = boot(async function (address) {
    return address.endsWith('latest.json') ? new Response('{"type":"AdaptiveCard"}') : new Response(JSON.stringify({ items: items }));
  });
  var sent = {};
  sw.context.self.widgets = {
    getByTag: async function (tag) { return { definition: { tag: tag }, instances: tag === 'latest-en' ? [1] : [] }; },
    updateByTag: async function (tag, payload) { sent[tag] = JSON.parse(payload.data); },
  };
  await sw.fire('widgetinstall', { widget: { definition: { tag: 'latest-fr' }, instances: [1] } });
  assert.deepEqual(sent['latest-fr'].more.map(function (i) { return i.title; }), ['b', 'c']);
  await sw.fire('periodicsync', { tag: 'latest-en' });
  assert.equal(sent['latest-en'].lead.url, ORIGIN + '/en/articles/b-en?utm_source=pwa&utm_medium=widget');
});

test('an Arabic piece is kept as Arabic, and the offline page reads from the right with the saved pieces only', async function () {
  var offline = {};
  var asked = [];
  var ARABIC = 'https://cdn.jsdelivr.net/gh/x/y@1/styles/mt-arabic.css';
  var answer = site(offline);
  var sw = boot(async function (address) {
    asked.push(address);
    if (!offline.now && address === ORIGIN + '/ar/articles/un') return html(PAGE.replace('Texte', 'نص').replace('<head>', '<head><script>document.write(\'<link rel="stylesheet" href="' + ARABIC + '">\')</script>'));
    if (address === ARABIC) return new Response('css');
    return answer(address);
  });
  sw.context.indexedDB = store();
  sw.context.self.registration = { showNotification: async function () {} };
  await sw.fire('notificationclick', { action: 'keep', notification: { title: 'عنوان', tag: 't', data: { url: ORIGIN + '/ar/articles/un' }, close: function () {} } });
  assert.equal(sw.context.indexedDB.rows['/ar/articles/un'].locale, 'ar');
  assert.ok(asked.some(function (a) { return /mt-naskh/.test(a); }));
  asked.length = 0;
  await sw.ask({ type: 'MT_EDITION', locale: 'ar' });
  assert.deepEqual(asked, []);
  offline.now = true;
  var kept = await (await sw.visit('/ar/articles/un')).text();
  assert.match(kept, /نص/);
  assert.ok(kept.includes('<link rel="stylesheet" href="/pwa/kept?u=' + encodeURIComponent(ARABIC)));
  assert.doesNotMatch(kept, /document\.write/);
  for (var address of ['/ar', '/ar/articles', '/pwa/go/saved?lang=ar']) {
    var page = await (await sw.visit(address)).text();
    assert.match(page, /<html lang="ar" dir="rtl"/);
    assert.match(page, /غير متصل|دون اتصال/);
    assert.doesNotMatch(page, /hors ligne|You are offline/);
  }
  assert.doesNotMatch(await (await sw.visit('/')).text(), /dir="rtl"/);
});
