/* MoorishSW v5.4.3: The Moorish Times service worker.
 *
 * Pages are network-first: a site publish can never be masked. A copy of a page
 * is shown only when the network fails, or takes too long to answer.
 *
 * What is kept, one cache each:
 *   moorish-shell-v4          wordmark, app icon and fonts, for the offline page
 *   moorish-saved:<path>      a piece the reader saved, with its pictures
 *   moorish-edition:<path>    one of the latest articles, fetched ahead
 *   moorish-edition           the list of those articles, per language
 *   moorish-count             the pieces announced since the reader last opened the
 *                             site, for the number on the installed site's icon
 *   moorish-pending           what a subject still downloading is made of
 *
 * It also fills the Windows widget (pwa/widgets/latest.json), lists saved pieces in
 * Android's own offline list, and answers the buttons of an alert.
 *
 * A kept page carries none of its scripts, only LOOK, which applies the reader's light or dark
 * choice to a style element named mt-night, on kept pages and on the offline page alike. Its pictures and styles are asked for at
 * /pwa/kept?u=<address>, which only this file answers.
 *
 * A piece of the Arabic edition can be saved like any other. The latest articles, the
 * widget and the alerts exist in French and English only.
 *
 * MoorishPWA.js asks for copies with messages; it is also where a reader turns
 * alerts on. This file never asks for a permission.
 *
 * Served same-origin at moorishtimes.com/sw.js by the `mt-pwa` Cloudflare
 * zone worker (commit-pinned jsDelivr proxy). Kill switch: repin the zone
 * worker to serve pwa/sw-noop.js instead (it clears every moorish-* cache).
 */

var SHELL_CACHE = 'moorish-shell-v4';
var EDITION_CACHE = 'moorish-edition';
var COUNT_CACHE = 'moorish-count';
var COUNT_KEY = '/pwa/count';
var PENDING_CACHE = 'moorish-pending';
var SAVED = 'moorish-saved:';
var AHEAD = 'moorish-edition:';

/* The site serves Webflow's files from its own address, where "%25" travels as "~25". */
var OWN_FILES = 'https://moorishtimes.com/media/cdn/';
var SITE_FILES = '603218b0b7c47aa6470d49b0/';
var WEBFLOW_FILES = 'https://cdn.prod.website-files.com/' + SITE_FILES;
function ownAddress(address) {
  return address.indexOf(WEBFLOW_FILES) === 0 ? OWN_FILES + SITE_FILES + address.slice(WEBFLOW_FILES.length).replace(/%25/g, '~25') : address;
}
function isFile(url) {
  return (url.protocol === 'https:' && ASSET_HOSTS.indexOf(url.hostname) !== -1) || url.href.indexOf(OWN_FILES) === 0;
}

var WORDMARK = OWN_FILES + SITE_FILES + '6b345b9c117bf21d541a289b_moorish-times-logo-entrance-white.svg';
var WORDMARK_AR = OWN_FILES + SITE_FILES + '6b345b9cc3f21a366b491025_moorish-times-logo-arabic-entrance-white.svg';
var APP_ICON = '/pwa/icons/icon-192-v4.png';
var PRECACHE = [WORDMARK, WORDMARK_AR, APP_ICON];

/* The site's own font files, the same addresses as in its page head. */
var FONT_FILES = OWN_FILES + SITE_FILES + 'fonts/';
var FONT_TITLE = FONT_FILES + '6b2e8fdc6897af7c8c6dc4f2-mt-fraunces.woff2';
var FONT_TEXT = FONT_FILES + '6b2e8fd1d51a4b7ff82aa9d9-mt-literata.woff2';
var FONTS = [
  FONT_TITLE,
  FONT_TEXT,
  FONT_FILES + '6b2e8fdda75bd6ded7b7c009-mt-literata-italic.woff2',
  FONT_FILES + '6b2e8fde624e7c184ae5e834-mt-noto-sans.woff2',
  FONT_FILES + '6b2e8fe14c326e9665772ea8-mt-baloo2.woff2',
  FONT_FILES + '6b2e8fe26e9ecb38a43c41fd-mt-star.woff2',
];
var ARABIC_FONTS = [
  FONT_FILES + '6b32f95397f462b79b17c8b5-mt-naskh.woff2',
  FONT_FILES + '6b330a48069f593f3f69b430-mt-alyamama.woff2',
  FONT_FILES + '6b32f9546df9acc52be5d231-mt-bhaijaan.woff2',
];
/* A script in the page head writes this link, and a kept copy has no scripts. */
var ARABIC_STYLE = /https:\/\/cdn\.jsdelivr\.net\/[^"'\s]+\/styles\/mt-arabic\.css/;

var PIECE = /^(?:\/(?:en|ar))?\/(?:articles|news)\/[^/]+$/;
var KEPT = '/pwa/kept';
var ASSET_HOSTS = ['cdn.prod.website-files.com', 'cdn.jsdelivr.net'];
var SLOW_MS = 10000;
var EDITION_SIZE = 4;
var EDITION_PICTURES = 12;
var EDITION_AGE_MS = 12 * 60 * 60 * 1000;
var RETRY_MS = 60 * 60 * 1000;
var SUBJECT_SIZE = 20;
var WIDGET = /^latest-(fr|en)$/;

function isShellAsset(url) {
  if (PRECACHE.indexOf(url.href) !== -1) return true;
  return isFile(url) && /\.woff2$/.test(url.pathname);
}

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    var cache = await caches.open(SHELL_CACHE);
    // A missing asset must never block installation.
    await Promise.all(PRECACHE.map(async function (u) {
      try {
        var res = await fetch(u, { mode: 'cors' });
        if (res.ok) await cache.put(u, res);
      } catch (e) { /* cached on a later visit via runtime caching */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys
      .filter(function (k) {
        return k.indexOf('moorish-') === 0 && k !== SHELL_CACHE && k !== EDITION_CACHE && k !== COUNT_CACHE && k !== PENDING_CACHE &&
          k.indexOf(SAVED) !== 0 && k.indexOf(AHEAD) !== 0;
      })
      .map(function (k) { return caches.delete(k); }));
    // A piece whose page never arrived, because the browser stopped halfway, only takes up room.
    await Promise.all(keys.filter(function (k) { return k.indexOf(SAVED) === 0; }).map(async function (k) {
      var files = await (await caches.open(k)).keys();
      if (!files.some(function (file) { return file.url.indexOf(self.location.origin + '/') === 0; })) await caches.delete(k);
    }));
    await self.clients.claim();
    // A nudge, not a command: pages confirm against /pwa/release.json before
    // showing the update toast (MoorishPWA.js), and never reload by themselves.
    var windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    windows.forEach(function (c) { c.postMessage({ type: 'MT_SW_ACTIVATED' }); });
    // Pages wait for this event to end, so a slow line does not hold them for the widget.
    await Promise.race([showWidgets(), new Promise(function (resolve) { setTimeout(resolve, 2000); })]);
  })());
});

self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);

  if (event.request.mode === 'navigate') {
    event.respondWith(openPage(event.request, url));
    return;
  }
  if (event.request.method !== 'GET') return;

  if (url.origin === self.location.origin && url.pathname === KEPT) {
    event.respondWith(keptAsset(url.searchParams.get('u') || ''));
    return;
  }

  if (isShellAsset(url)) {
    event.respondWith((async function () {
      // A style kept before, or one from elsewhere, names the same font at Webflow's address.
      var address = ownAddress(url.href);
      var cached = (await caches.match(address, { cacheName: SHELL_CACHE })) || (await caches.match(url.href, { cacheName: SHELL_CACHE }));
      if (cached) return cached;
      var res = address === url.href ? null : await fetch(address).catch(function () { return null; });
      if (!res || !res.ok) res = await fetch(event.request);
      if (res.ok) {
        var copy = res.clone();
        event.waitUntil(caches.open(SHELL_CACHE).then(function (cache) {
          return cache.put(address, copy);
        }).catch(function () { /* storage is full */ }));
      }
      return res;
    })());
  }
  // Everything else: untouched passthrough.
});

// ---- pages ------------------------------------------------------------------
function languageOf(path) {
  var edition = /^\/(en|ar)(?:\/|$)/.exec(path);
  return edition ? edition[1] : 'fr';
}

function trimmed(path) {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

async function findCopy(path) {
  return (await caches.match(path, { cacheName: SAVED + path })) ||
    (await caches.match(path, { cacheName: AHEAD + path }));
}

async function openPage(request, url) {
  var network = fetch(request).catch(function () { return null; });
  var path = trimmed(url.pathname);
  var copy = PIECE.test(path) ? await findCopy(path).catch(function () { return null; }) : null;
  if (!copy) return (await network) || offlinePage(url);
  var slow = new Promise(function (resolve) { setTimeout(resolve, SLOW_MS, null); });
  var res = await Promise.race([network, slow]);
  return res && res.status < 500 ? res : copy;
}

async function keptAsset(address) {
  var url;
  try { url = new URL(address); } catch (e) { return Response.error(); }
  if (!isFile(url)) return Response.error();
  return (await caches.match(url.href)) || fetch(url.href, { mode: 'cors' });
}

/* The site keeps the choice in localStorage as mt-look: light, dark, or nothing for automatic.
   A worker cannot read it, so the page does. "only light" keeps a browser that darkens pages by
   itself away from a page the reader asked to have light; one that does not know it keeps "light".
   On automatic the night also comes with the clock, from 8:45 PM to 6 AM, as it does on the site. */
var LOOK = '<script>(function(){var d=document.documentElement,s=document.getElementById("mt-night"),' +
  'q=matchMedia("(prefers-color-scheme:dark)");' +
  'function set(){var v=null;try{v=localStorage.getItem("mt-look")}catch(e){}' +
  'if(v!=="light"&&v!=="dark"){var t=new Date(),h=t.getHours()+t.getMinutes()/60;v=h>=20.75||6>h?"dark":""}' +
  'd.setAttribute("data-theme",(v?v==="dark":q.matches)?"dark":"light");d.style.colorScheme=v;if(v==="light")d.style.colorScheme="only light";' +
  'if(s)s.media=v==="dark"?"screen":v==="light"?"not all":"screen and (prefers-color-scheme:dark)"}' +
  'set();addEventListener("pageshow",set);addEventListener("storage",set);' +
  'if(q.addEventListener)q.addEventListener("change",set)})()</script>';

// ---- making a copy ------------------------------------------------------------
function unescapeAttribute(value) {
  return value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}
function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* Installed on an iPhone or iPad the page runs up behind the clock. These pages have no script to
   make room for it, so the room is in their styles; it is zero everywhere else. */
function besideClock() {
  return /iPhone|iPad|iPod|Macintosh/.test((self.navigator && self.navigator.userAgent) || '');
}
var KEPT_NOTE = { fr: 'Copie hors ligne', en: 'Offline copy', ar: 'نسخة محفوظة للقراءة دون اتصال' };
var CLOCK_ROOM = ':root{--mt-bar:70px;--mt-top:env(safe-area-inset-top,0px)}@media (min-width:768px){:root{--mt-bar:90px}}' +
  ':is(.navgoat,.menu-bar){box-sizing:border-box!important;height:calc(var(--mt-bar) + var(--mt-top))!important;padding-top:calc(10px + var(--mt-top))!important}' +
  // A blur that fades down from the top edge, and an ink tint behind the clock.
  'html::before{content:"";position:fixed;inset:0 0 auto;height:calc(var(--mt-bar) + var(--mt-top));z-index:2021;pointer-events:none;-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);-webkit-mask-image:linear-gradient(#000 15%,#0000 80%);mask-image:linear-gradient(#000 15%,#0000 80%)}' +
  ':is(.navgoat,.menu-bar)::before{content:"";position:absolute;inset:0 0 auto;height:calc(var(--mt-top) + 8px);background:linear-gradient(#15151599,#15151580 62%,#15151540 84%,#15151500);pointer-events:none}' +
  '@media (max-width:991px){html:not(:has(.grand-format:not(.w-condition-invisible))) :is(.hero-background,.cover).article-photo{margin-top:0;aspect-ratio:auto;height:calc(66.67vw + var(--mt-bar));max-height:calc(64svh + var(--mt-bar))}}' +
  'main{border-left:env(safe-area-inset-left,0px) solid transparent;border-right:env(safe-area-inset-right,0px) solid transparent}' +
  'main:not(:has(:is(.hero-image,.cover-picture))){padding-top:var(--mt-top)}';

/* The page without its scripts, with every style and picture of the piece asked for at KEPT.
   `styles` and `pictures` are the files to keep beside it. */
function offlineCopy(html, base, lang) {
  var styles = [];
  var pictures = [];
  function keep(list, raw) {
    var url;
    try { url = new URL(unescapeAttribute(raw), base); } catch (e) { return raw; }
    if (!isFile(url)) return raw;
    if (list.indexOf(url.href) === -1) list.push(url.href);
    return KEPT + '?u=' + encodeURIComponent(url.href).replace(/'/g, '%27');
  }
  function picturesIn(part) {
    return part
      .replace(/<img\b[^>]*>/g, function (tag) {
        return tag
          .replace(/\s(?:srcset|sizes)="[^"]*"/g, '')
          .replace(/(\ssrc=")([^"]*)(")/, function (_, before, src, after) { return before + keep(pictures, src) + after; });
      })
      .replace(/url\((&quot;|'|)([^"<>]*?)\1\)/g, function (_, quote, src) { return 'url(' + quote + keep(pictures, src) + quote + ')'; });
  }

  var arabic = lang === 'ar' && ARABIC_STYLE.exec(html);
  html = html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<noscript\b[\s\S]*?<\/noscript\s*>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe\s*>/gi, '')
    .replace(/<link\b[^>]*>/gi, function (tag) {
      if (/\brel="(?:preload|preconnect|prefetch|dns-prefetch|modulepreload)"/i.test(tag)) return '';
      if (!/\brel="stylesheet"/i.test(tag)) return tag;
      var href = /\shref="([^"]*)"/.exec(tag);
      var media = /\smedia="([^"]*)"/.exec(tag);
      if (!href || (media && media[1] === 'print')) return '';
      return '<link rel="stylesheet" href="' + keep(styles, href[1]) + '"' + (media ? ' media="' + media[1] + '"' : '') + '>';
    })
    .replace(/<div\b[^>]*\bclass="(?:hero-image|cover-picture)[^>]*>/g, picturesIn);

  var start = html.indexOf('<article');
  var end = html.lastIndexOf('</article>');
  if (start < 0 || end < start) return null;
  var open = html.indexOf('>', start) + 1;
  html = html.slice(0, open) +
    '<p class="mt-kept-note">' + KEPT_NOTE[lang] + '</p>' +
    picturesIn(html.slice(open, end)) + html.slice(end);

  html = html.replace(/<\/head>/i, function () {
    return (arabic ? '<link rel="stylesheet" href="' + keep(styles, arabic[0]) + '">' : '') + '<style>' +
      ':is(.nav-dropdown,.menu-drawer),.menu-links,:is(.side-social,.share-bar),:is(.social-share-buttons,.share-buttons),.theme-button,.passage,.comment-section,.after-article,footer{display:none!important}' +
      // A script draws a gallery from these pictures, and a kept piece has none.
      '[style*="--gallery-picture"]{margin-bottom:8px}[style*="--gallery-picture"]>img[hidden]{display:block!important;width:100%;height:auto;border-radius:4px}' +
      '.mt-kept-note{max-width:590px;margin:18px auto 14px;color:var(--mt-meta,#6a6a6a);font:600 13px/20px var(--_tokens---font-reading,sans-serif)}' +
      '@media (max-width:624px){.mt-kept-note{margin-right:17px;margin-left:17px}}' +
      (besideClock() ? CLOCK_ROOM : '') +
      '</style>' + LOOK + '</head>';
  });
  if (besideClock()) {
    html = html.replace(/<meta\b[^>]*\bname="viewport"[^>]*>/i, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  }
  return { html: html, styles: styles, pictures: pictures };
}

async function inTurns(items, size, work) {
  var next = 0;
  async function worker() {
    while (next < items.length) await work(items[next++]);
  }
  var workers = [];
  for (var i = 0; i < size; i++) workers.push(worker());
  await Promise.all(workers);
}

/* Only for a reader who keeps pieces: 190 KB is too much to fetch ahead for everyone. */
async function keepFonts(arabic) {
  var cache = await caches.open(SHELL_CACHE);
  await Promise.all((arabic ? FONTS.concat(ARABIC_FONTS) : FONTS).map(async function (address) {
    if (await cache.match(address)) return;
    var file = await fetch(address, { mode: 'cors', credentials: 'omit' });
    if (file.ok) await cache.put(address, file);
  }));
}

function metaIn(html, key) {
  var tag = new RegExp('<meta\\b[^>]*\\b(?:name|property)="' + key + '"[^>]*>', 'i').exec(html);
  var content = tag && /\bcontent="([^"]*)"/i.exec(tag[0]);
  return content ? unescapeAttribute(content[1]).trim() : '';
}

async function hasPage(path) {
  if ((await caches.keys()).indexOf(SAVED + path) === -1) return false;
  return !!(await (await caches.open(SAVED + path)).match(path));
}

/* A new copy that fails at any point leaves nothing behind. */
async function wholeOrNothing(path, work) {
  var had = await hasPage(path);
  try {
    return await work();
  } catch (e) {
    if (!had) await caches.delete(SAVED + path);
    throw e;
  }
}

/* One piece as it will be kept. Throws when the page cannot be had. */
async function readPage(path) {
  // Tells the site that this worker keeps files named at its own address.
  var res = await fetch(path, { headers: { 'x-mt-files': 'own' } });
  if (!res.ok || trimmed(new URL(res.url).pathname) !== path) throw new Error('page ' + res.status);
  if ((res.headers.get('content-type') || '').indexOf('text/html') === -1) throw new Error('not a page');
  var html = await res.text();
  var copy = offlineCopy(html, res.url, languageOf(path));
  if (!copy) throw new Error('no article');
  copy.title = metaIn(html, 'og:title').replace(/\s*[-—|]\s*The Moorish Times.*$/i, '').trim() || 'The Moorish Times';
  copy.summary = metaIn(html, 'description');
  return copy;
}

/* Keeps one piece in the cache `name`. Throws when a style cannot be had, so a copy is either
   readable or absent. A picture that fails is left out. `downloaded` answers with a file already
   fetched in the background, or nothing. */
async function storePage(path, name, most, copy, downloaded) {
  var isNew = (await caches.keys()).indexOf(name) === -1;
  var cache = await caches.open(name);
  var pictures = copy.pictures.slice(0, most);

  async function add(address) {
    if (await cache.match(address)) return;
    var file = (downloaded && await downloaded(address)) || await fetch(address, { mode: 'cors', credentials: 'omit' });
    if (!file.ok) throw new Error('file ' + file.status);
    await cache.put(address, file);
  }
  try {
    await Promise.all(copy.styles.map(add));
  } catch (e) {
    if (isNew) await caches.delete(name);
    throw e;
  }
  await keepFonts(languageOf(path) === 'ar').catch(function () { /* the piece reads in the phone's own font */ });
  await inTurns(pictures, 4, function (address) { return add(address).catch(function () {}); });
  await cache.put(path, new Response(copy.html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));

  var wanted = copy.styles.concat(pictures, new URL(path, self.location.origin).href);
  var entries = await cache.keys();
  await Promise.all(entries
    .filter(function (request) { return wanted.indexOf(request.url) === -1; })
    .map(function (request) { return cache.delete(request); }));
}

async function keepPage(path, name, most) {
  var copy = await readPage(path);
  await storePage(path, name, most, copy);
  return copy;
}

// ---- saved pieces -------------------------------------------------------------------
/* Android lists these beside the reader's other downloads. */
async function listInSystem(path, copy) {
  if (!self.registration || !self.registration.index) return;
  await self.registration.index.add({
    id: path, url: path, title: copy.title, description: copy.summary || copy.title, category: 'article',
    icons: [{ src: APP_ICON, sizes: '192x192', type: 'image/png' }],
  });
}

async function savePiece(path) {
  var copy = await wholeOrNothing(path, function () { return keepPage(path, SAVED + path, Infinity); });
  await listInSystem(path, copy).catch(function () { /* the site's own list has it */ });
  return copy;
}

async function forgetPiece(path) {
  await caches.delete(SAVED + path);
  if (self.registration && self.registration.index) await self.registration.index.delete(path).catch(function () {});
}

self.addEventListener('contentdelete', function (event) {
  if (!PIECE.test(event.id)) return;
  event.waitUntil(Promise.all([caches.delete(SAVED + event.id), changeBookmark(function (store) { store.delete(event.id); })])
    .then(tellPages));
});

function bookmarkOf(path, copy, subject) {
  var now = Date.now();
  var mark = { url: path, title: copy.title, locale: languageOf(path), savedAt: now, offlineAt: now };
  if (subject) mark.subject = subject;
  return mark;
}

/* A piece the reader had already kept by hand stays theirs, not the subject's. */
function bookmark(mark) {
  return changeBookmark(function (store) {
    var had = store.get(mark.url);
    had.onsuccess = function () {
      var old = had.result;
      if (old) {
        mark.savedAt = old.savedAt;
        if (old.subject) mark.subject = old.subject;
        else delete mark.subject;
      }
      store.put(mark);
    };
  });
}

async function tellPages() {
  var windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  windows.forEach(function (c) { c.postMessage({ type: 'MT_KEPT' }); });
}

// ---- a whole subject ------------------------------------------------------------------
/* Where the browser can download in the background, the page starts that download itself (the
   browser wants a window behind it) with the files named here, and the pieces are put together
   when it ends. Elsewhere they are kept one after the other. */
async function keepSubject(paths, subject, background) {
  var id = 'mt-subject:' + subject;
  var marked = (await savedPieces()).filter(function (b) { return b.offlineAt; }).map(function (b) { return b.url; });
  var missing = [];
  await inTurns(paths.slice(), 4, async function (path) {
    if (marked.indexOf(path) === -1 || !(await hasPage(path))) missing.push(path);
  });
  var items = [];
  await inTurns(missing.slice(), 4, async function (path) {
    try {
      var copy = await readPage(path);
      items.push({ path: path, copy: copy });
    } catch (e) { /* the others are still worth having */ }
  });
  if (missing.length && !items.length) throw new Error('nothing');
  if (!items.length) return { ok: true };
  if (!background) {
    await (await takePending(id)).drop();
    var kept = 0;
    await inTurns(items.slice(), 2, async function (item) {
      if (await finishPiece(item, subject).then(function () { return true; }, function () { return false; })) kept++;
    });
    if (!kept) throw new Error('nothing');
    await tellPages();
    return { ok: true };
  }
  var files = [];
  items.forEach(function (item) {
    item.copy.styles.concat(item.copy.pictures).forEach(function (address) { if (files.indexOf(address) === -1) files.push(address); });
  });
  var cache = await caches.open(PENDING_CACHE);
  await cache.put('/pwa/pending?id=' + encodeURIComponent(id), new Response(JSON.stringify({ subject: subject, paths: paths, items: items })));
  return { ok: true, id: id, files: files };
}

async function finishPiece(item, subject, downloaded) {
  await wholeOrNothing(item.path, async function () {
    await storePage(item.path, SAVED + item.path, Infinity, item.copy, downloaded);
    await bookmark(bookmarkOf(item.path, item.copy, subject));
  });
  await listInSystem(item.path, item.copy).catch(function () {});
}

async function takePending(id) {
  var cache = await caches.open(PENDING_CACHE);
  var key = '/pwa/pending?id=' + encodeURIComponent(id);
  var res = await cache.match(key);
  return { plan: res ? await res.json() : null, drop: function () { return cache.delete(key); } };
}

async function finishSubject(download) {
  var pending = await takePending(download.id);
  if (!pending.plan) return tellPages();
  var plan = pending.plan;
  var kept = 0;
  await inTurns(plan.items.slice(), 2, function (item) {
    return finishPiece(item, plan.subject, async function (address) {
      var record = await download.match(address).catch(function () { return null; });
      return record ? record.responseReady.then(function (res) { return res.ok ? res : null; }, function () { return null; }) : null;
    }).then(function () { kept++; }, function () { /* the others are still worth having */ });
  });
  /* What an earlier download kept and is no longer among the latest makes room. */
  var old = kept ? (await savedPieces()).filter(function (b) { return b.subject === plan.subject && plan.paths.indexOf(b.url) === -1; }) : [];
  await Promise.all(old.map(function (b) {
    return Promise.all([forgetPiece(b.url), changeBookmark(function (store) { store.delete(b.url); })]).catch(function () {});
  }));
  await pending.drop();
  await tellPages();
}

['backgroundfetchsuccess', 'backgroundfetchfail'].forEach(function (type) {
  self.addEventListener(type, function (event) {
    if (event.registration.id.indexOf('mt-subject:') === 0) event.waitUntil(finishSubject(event.registration));
  });
});
self.addEventListener('backgroundfetchabort', function (event) {
  event.waitUntil(takePending(event.registration.id).then(function (pending) { return pending.drop(); }).then(tellPages));
});
self.addEventListener('backgroundfetchclick', function (event) {
  var path = event.registration.id.replace('mt-subject:', '');
  if (/^(?:\/(?:en|ar))?\/(?:tags|cat)\/[^/]+$/.test(path)) event.waitUntil(self.clients.openWindow(path));
});

// ---- the Windows widget -----------------------------------------------------------------
/* The system draws nothing by itself: it waits for this file to send the card and its words. */
async function widgetData(locale) {
  var en = locale === 'en';
  var res = await fetch('/app-api/v1/articles?limit=6');
  if (!res.ok) throw new Error('list ' + res.status);
  var items = ((await res.json()).items || [])
    .filter(function (i) { return (en ? i.slugEn && i.titleEn : i.slug && i.titleFr) && i.thumb; })
    .slice(0, 3)
    .map(function (i) {
      return {
        url: self.location.origin + (en ? '/en/articles/' + i.slugEn : '/articles/' + i.slug) + '?utm_source=pwa&utm_medium=widget',
        image: i.thumb, alt: en ? i.titleEn : i.titleFr, title: en ? i.titleEn : i.titleFr, summary: (en ? i.summaryEn : i.summaryFr) || '',
      };
    });
  if (!items.length) throw new Error('empty');
  return JSON.stringify({ lead: items[0], more: items.slice(1) });
}

async function showWidget(widget) {
  var tag = WIDGET.exec(widget.definition.tag);
  if (!tag) return;
  var card = await fetch('/pwa/widgets/latest.json');
  if (!card.ok) throw new Error('card ' + card.status);
  await self.widgets.updateByTag(tag[0], { template: await card.text(), data: await widgetData(tag[1]) });
}

async function showWidgets() {
  if (!self.widgets) return;
  for (var tag of ['latest-fr', 'latest-en']) {
    try {
      var widget = await self.widgets.getByTag(tag);
      if (widget && widget.instances && widget.instances.length) await showWidget(widget);
    } catch (e) { /* the card keeps what it showed */ }
  }
}

self.addEventListener('widgetinstall', function (event) {
  event.waitUntil((async function () {
    try {
      await self.registration.periodicSync.register(event.widget.definition.tag, { minInterval: 4 * 60 * 60 * 1000 });
    } catch (e) { /* it still changes with each alert and each opening of the board */ }
    await showWidget(event.widget);
  })());
});
self.addEventListener('widgetresume', function (event) { event.waitUntil(showWidgets()); });
self.addEventListener('widgetuninstall', function (event) {
  if (!event.widget || event.widget.instances.length > 1 || !self.registration.periodicSync) return;
  event.waitUntil(self.registration.periodicSync.unregister(event.widget.definition.tag));
});

// ---- the latest articles, fetched ahead ------------------------------------------
async function readEdition(locale) {
  var res = await caches.match('/pwa/edition-' + locale, { cacheName: EDITION_CACHE });
  return res ? res.json() : { at: 0, items: [] };
}

async function refreshEdition(locale) {
  if (locale === 'ar') return;
  // Four articles weigh about 10 MB: never on a reader's mobile data.
  var line = navigator.connection;
  if (line && (line.saveData || line.type === 'cellular')) return;
  var before = await readEdition(locale);
  if (Date.now() - before.at < EDITION_AGE_MS) return;
  var res = await fetch('/app-api/v1/articles?limit=' + EDITION_SIZE);
  if (!res.ok) throw new Error('list ' + res.status);
  var en = locale === 'en';
  var latest = ((await res.json()).items || [])
    .filter(function (i) { return en ? i.slugEn && i.titleEn : i.slug && i.titleFr; })
    .map(function (i) {
      return en ? { url: '/en/articles/' + i.slugEn, title: i.titleEn } : { url: '/articles/' + i.slug, title: i.titleFr };
    })
    .filter(function (i) { return PIECE.test(i.url); });
  var items = [];
  var missed = false;
  for (var n = 0; n < latest.length; n++) {
    try {
      await keepPage(latest[n].url, AHEAD + latest[n].url, EDITION_PICTURES);
      items.push(latest[n]);
    } catch (e) {
      missed = true;
      if (await caches.match(latest[n].url, { cacheName: AHEAD + latest[n].url })) items.push(latest[n]);
    }
  }
  if (!items.length) return;
  var at = missed ? Date.now() - EDITION_AGE_MS + RETRY_MS : Date.now();
  var cache = await caches.open(EDITION_CACHE);
  await cache.put('/pwa/edition-' + locale, new Response(JSON.stringify({ at: at, items: items })));

  var other = await readEdition(en ? 'fr' : 'en');
  var current = items.concat(other.items).map(function (i) { return AHEAD + i.url; });
  var names = await caches.keys();
  await Promise.all(names
    .filter(function (name) { return name.indexOf(AHEAD) === 0 && current.indexOf(name) === -1; })
    .map(function (name) { return caches.delete(name); }));
}

/* One language at a time: each clears the articles that neither list names. */
var refreshing = {};
var lastRefresh = Promise.resolve();
function refreshOnce(locale) {
  if (!refreshing[locale]) {
    refreshing[locale] = lastRefresh.then(function () { return refreshEdition(locale); })
      .finally(function () { delete refreshing[locale]; });
    lastRefresh = refreshing[locale].catch(function () {});
  }
  return refreshing[locale];
}

self.addEventListener('periodicsync', function (event) {
  var tag = /^mt-edition-(fr|en)$/.exec(event.tag);
  if (tag) event.waitUntil(refreshOnce(tag[1]));
  else if (WIDGET.test(event.tag)) event.waitUntil(showWidgets());
});

self.addEventListener('message', function (event) {
  var m = event.data || {};
  var port = event.ports && event.ports[0];
  function answer(work) {
    event.waitUntil(work.then(
      function (value) { if (port) port.postMessage(value); },
      function () { if (port) port.postMessage({ ok: false }); }
    ));
  }
  var locale = m.locale === 'en' || m.locale === 'ar' ? m.locale : 'fr';
  if (m.type === 'MT_SAVE' && PIECE.test(m.path)) {
    answer(savePiece(m.path).then(function () { return { ok: true }; }));
  } else if (m.type === 'MT_FORGET' && PIECE.test(m.path)) {
    answer(forgetPiece(m.path).then(function () { return { ok: true }; }));
  } else if (m.type === 'MT_SUBJECT' && /^(?:\/(?:en|ar))?\/(?:tags|cat)\/[^/]+$/.test(m.subject) && Array.isArray(m.paths)) {
    var paths = m.paths.filter(function (path) { return typeof path === 'string' && PIECE.test(path); }).slice(0, SUBJECT_SIZE);
    answer(keepSubject(paths, m.subject, m.background === true));
  } else if (m.type === 'MT_EDITION') {
    answer(refreshOnce(locale).then(function () { return { ok: true }; }));
  } else if (m.type === 'MT_EDITION_LIST') {
    answer(readEdition(locale).then(function (edition) { return { ok: true, items: edition.items }; }));
  }
});

// ---- alerts -------------------------------------------------------------------
/* One at a time: two alerts landing together would both read the same list and lose one.
   A piece announced twice counts once. With the site on screen there is nothing to count. */
var counting = Promise.resolve();
function countPiece(piece) {
  if (!('setAppBadge' in navigator)) return Promise.resolve();
  counting = counting.then(async function () {
    var windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some(function (w) { return w.visibilityState === 'visible'; })) return;
    var cache = await caches.open(COUNT_CACHE);
    var kept = await cache.match(COUNT_KEY);
    var pieces = kept ? await kept.json() : [];
    if (pieces.indexOf(piece) === -1) pieces.push(piece);
    await cache.put(COUNT_KEY, new Response(JSON.stringify(pieces)));
    await navigator.setAppBadge(pieces.length);
  }).catch(function () { /* the number is garnish */ });
  return counting;
}

function clearCount() {
  if (!('clearAppBadge' in navigator)) return Promise.resolve();
  counting = counting.then(async function () {
    await caches.delete(COUNT_CACHE);
    await navigator.clearAppBadge();
  }).catch(function () { /* the number is garnish */ });
  return counting;
}

var ALERT_WORDS = {
  fr: { read: 'Lire', keep: 'Garder', kept: 'Gard\u00e9, lisible hors ligne', failed: 'Impossible pour le moment. R\u00e9essayez plus tard.' },
  en: { read: 'Read', keep: 'Save', kept: 'Saved, readable offline', failed: 'Not possible right now. Try again later.' },
};

/* The alert says what became of it, and opens the piece when tapped. */
async function keepFromAlert(shown, url) {
  var path = trimmed(url.pathname);
  var words = ALERT_WORDS[shown.data.locale === 'en' ? 'en' : 'fr'];
  var body = words.failed;
  try {
    await wholeOrNothing(path, async function () { await bookmark(bookmarkOf(path, await savePiece(path))); });
    body = words.kept;
    await tellPages();
  } catch (e) { /* the alert says so */ }
  await self.registration.showNotification(shown.title, {
    body: body, icon: APP_ICON, badge: '/pwa/icons/badge-96.png', tag: shown.tag, silent: true, data: shown.data,
  });
}

self.addEventListener('push', function (event) {
  // Payload: {title, body, url, tag, locale, section, image} — unknown fields ignored.
  // Always show something: Safari revokes the subscription on silent pushes.
  var n = null;
  try {
    n = event.data ? event.data.json() : null;
  } catch (e) {
    n = null;
  }
  var title = (n && n.title) || 'The Moorish Times';
  var options = {
    body: (n && n.body) || '',
    icon: '/pwa/icons/icon-192-v4.png',
    badge: '/pwa/icons/badge-96.png',
    tag: (n && n.tag) || 'mt-news',
    data: { url: (n && n.url) || '/', locale: n && n.locale === 'en' ? 'en' : 'fr' },
  };
  // The cover fills the alert on Android and Windows; the others leave it out.
  if (n && typeof n.image === 'string' && /^https:/.test(n.image)) options.image = n.image;
  var target = '/';
  try {
    target = new URL(options.data.url, self.location.origin).pathname;
  } catch (e) {
    options.data.url = '/';
  }
  if (PIECE.test(trimmed(target))) {
    var words = ALERT_WORDS[options.data.locale];
    options.actions = [{ action: 'read', title: words.read }, { action: 'keep', title: words.keep }];
  }
  event.waitUntil((async function () {
    await self.registration.showNotification(title, options).catch(function () {
      return self.registration.showNotification(title, { body: options.body, icon: options.icon, tag: options.tag, data: options.data });
    });
    await countPiece(target);
    await showWidgets();
  })());
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  if (event.action === 'keep' && PIECE.test(trimmed(url.pathname))) {
    event.waitUntil(keepFromAlert(event.notification, url));
    return;
  }
  event.waitUntil((async function () {
    await clearCount();
    // A tab that shows something else is the reader's: the piece opens beside it.
    var windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (var i = 0; i < windows.length; i++) {
      if (trimmed(new URL(windows[i].url).pathname) === trimmed(url.pathname)) {
        await windows[i].focus();
        return;
      }
    }
    await self.clients.openWindow(url.href);
  })());
});

// ---- offline page ---------------------------------------------------------------
/* The store is created here too: opening a missing database makes it, and a database made without
   its store would never get one. Same name and version as MoorishPWA.js. */
function savedPieces() {
  return new Promise(function (resolve) {
    var open = indexedDB.open('moorish-app', 1);
    open.onupgradeneeded = function () { open.result.createObjectStore('bookmarks', { keyPath: 'url' }); };
    open.onerror = open.onblocked = function () { resolve([]); };
    open.onsuccess = function () {
      var db = open.result;
      try {
        var all = db.transaction('bookmarks').objectStore('bookmarks').getAll();
        all.onsuccess = function () { db.close(); resolve(all.result || []); };
        all.onerror = function () { db.close(); resolve([]); };
      } catch (e) {
        db.close();
        resolve([]);
      }
    };
  });
}

function changeBookmark(change) {
  return new Promise(function (resolve, reject) {
    var open = indexedDB.open('moorish-app', 1);
    open.onupgradeneeded = function () { open.result.createObjectStore('bookmarks', { keyPath: 'url' }); };
    open.onerror = open.onblocked = function () { reject(open.error); };
    open.onsuccess = function () {
      var db = open.result;
      var work = db.transaction('bookmarks', 'readwrite');
      work.oncomplete = function () { db.close(); resolve(); };
      work.onerror = work.onabort = function () { db.close(); reject(work.error); };
      change(work.objectStore('bookmarks'));
    };
  });
}

async function readableOffline(locale) {
  try {
    var names = await caches.keys();
    var saved = (await savedPieces())
      .filter(function (b) { return PIECE.test(b.url) && names.indexOf(SAVED + b.url) !== -1; })
      .sort(function (a, b) { return b.savedAt - a.savedAt; });
    var urls = saved.map(function (b) { return b.url; });
    var ahead = (await readEdition(locale)).items
      .filter(function (i) { return urls.indexOf(i.url) === -1 && names.indexOf(AHEAD + i.url) !== -1; });
    return { saved: saved, ahead: ahead };
  } catch (e) {
    return { saved: [], ahead: [] };
  }
}

async function offlinePage(url) {
  var asked = url.pathname.indexOf('/pwa/go/') === 0 && url.searchParams.get('lang');
  var lang = asked === 'en' || asked === 'ar' ? asked : languageOf(url.pathname);
  var t = lang === 'ar'
    ? {
        lang: 'ar', title: 'أنت غير متصل بالإنترنت', body: 'ستجد هذه الصفحة في انتظارك فور عودة الاتصال.', retry: 'إعادة المحاولة',
        saved: 'محفوظاتي',
      }
    : lang === 'en'
    ? {
        lang: 'en', title: 'You are offline', body: 'This page will be waiting once the network returns.', retry: 'Try again',
        saved: 'My bookmarks', ahead: 'Ready to read offline',
      }
    : {
        lang: 'fr', title: 'Vous êtes hors ligne', body: 'Cette page vous attendra dès que le réseau reviendra.', retry: 'Réessayer',
        saved: 'Mes signets', ahead: 'À lire sans connexion',
      };
  var lists = await readableOffline(t.lang);
  function list(heading, items) {
    if (!items.length) return '';
    return '<section><h2>' + heading + '</h2><ul>' + items.map(function (i) {
      return '<li><a href="' + escapeHtml(i.url) + '">' + escapeHtml(i.title) + '</a></li>';
    }).join('') + '</ul></section>\n';
  }
  var html = '<!DOCTYPE html>\n<html lang="' + t.lang + '"' + (lang === 'ar' ? ' dir="rtl"' : '') + '>\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1' + (besideClock() ? ', viewport-fit=cover' : '') + '">\n' +
    '<meta name="theme-color" content="#151515">\n' +
    '<title>' + t.title + ' · The Moorish Times</title>\n' +
    '<style>\n' +
    '@font-face{font-family:"MT Title";src:url("' + FONT_TITLE + '") format("woff2");font-weight:500 700;font-display:swap}\n' +
    '@font-face{font-family:"MT Text";src:url("' + FONT_TEXT + '") format("woff2");font-weight:400 700;font-display:swap}\n' +
    ':root{color-scheme:light dark;--sheet:#fff;--text:#151515;--soft:#4a4a4a;--meta:#6a6a6a;--line:#e4e4e4}\n' +
    "body{margin:0;background:var(--sheet);color:var(--text);font:400 16px/26px 'MT Text',Georgia,serif}\n" +
    'header{background:#151515;padding:calc(22px + env(safe-area-inset-top,0px)) 20px 22px;text-align:center}\n' +
    'header img{display:block;margin:0 auto;width:min(230px,60%);height:auto}\n' +
    'main{max-width:590px;margin:0 auto;padding:40px 20px 56px}\n' +
    'h1{margin:0 0 8px;font-family:"MT Title",Georgia,serif;font-weight:600;font-size:26px;line-height:34px}\n' +
    'p{margin:0 0 20px;color:var(--soft)}\n' +
    'button{min-height:44px;border:0;border-radius:3px;padding:0 26px;background:#1d7bbc;color:#fff;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer}\n' +
    'h2{margin:40px 0 6px;color:var(--meta);font-size:14px;line-height:20px}\n' +
    'ul{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}\n' +
    'li{border-bottom:1px solid var(--line)}\n' +
    'li a{display:block;padding:13px 0;color:var(--text);font-weight:600;line-height:22px;text-decoration:none}\n' +
    'li a:hover{text-decoration:underline}\n' +
    ':focus-visible{outline:2px solid #1d7bbc;outline-offset:2px}\n' +
    '</style>\n' +
    '<style id="mt-night" media="screen and (prefers-color-scheme:dark)">:root{--sheet:#201f1d;--text:#ebe5db;--soft:#bdb6ab;--meta:#a79b8e;--line:#3b3936}</style>\n' +
    LOOK + '\n</head>\n<body>\n' +
    '<header><a href="' + (lang === 'fr' ? '/' : '/' + lang) + '"><img src="' + (lang === 'ar' ? WORDMARK_AR : WORDMARK) + '" alt="The Moorish Times"></a></header>\n' +
    '<main>\n<h1>' + t.title + '</h1>\n<p>' + t.body + '</p>\n' +
    '<button onclick="location.reload()">' + t.retry + '</button>\n' +
    list(t.saved, lists.saved) + list(t.ahead, lists.ahead) +
    '</main>\n</body>\n</html>';
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
