// MoorishPWA v3.3.4: alerts, resume reading, and the installed site's own controls.
//
//   Every browser    one line at the top of an article left halfway takes the
//                    reader back to it. The place stays on the device.
//   Alerts           a quiet line at the end of each piece turns them on, and so does
//                    the menu once the site is installed. The browser asks for
//                    permission only after a tap. On iPhone and iPad they exist in
//                    the installed site only.
//   Installable      an install row in the menu, and in the footer on computers,
//                    shown only when the browser offers the install. Safari on a
//                    Mac offers none, so the footer says where its menu has it.
//   Installed site   "read later" at the end of each piece, bookmarks and alerts
//                    in the menu, a way back beside it, a front page that renews
//                    itself after half an hour away. The icon counts the pieces
//                    announced since the last visit. Except on iPhone and iPad, the
//                    latest articles are kept for offline. A subject or section page
//                    can be kept whole. On a computer the header runs to the top edge,
//                    window buttons included.
//
// The Arabic edition holds articles only: no alerts, no latest articles kept ahead.
// There this script neither offers them nor touches what the reader chose elsewhere.
//
// The app icon's shortcuts open /pwa/go/<name>, which the mt-pwa worker answers. Two of
// them come back here, as #mes-signets and #reprendre on the front page.
//
// The service worker (pwa/sw.js) makes and serves the offline copies. All DOM is
// built with createElement and textContent. Served same-origin at /pwa/app.js by
// the mt-pwa worker, which injects MT_APP_PIN for the update toast.

(function () {
  'use strict';

  if (!/(^|\.)moorishtimes\.com$/.test(location.hostname)) return;
  var standalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches) ||
    window.navigator.standalone === true;
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var hasWorker = 'serviceWorker' in navigator;
  /* On an iPhone or iPad only the installed site has these: Safari's own tabs do not. */
  var canPush = hasWorker && 'PushManager' in window && 'Notification' in window;
  var installed = standalone;
  var inDockMenu = !isIOS && !standalone && /Macintosh/.test(ua) && !/DuckDuckGo|Ddg/.test(ua) && /Version\/(?:1[7-9]|[2-9]\d)[\d.]* Safari\//.test(ua);

  var EN = location.pathname === '/en' || location.pathname.indexOf('/en/') === 0;
  var AR = location.pathname === '/ar' || location.pathname.indexOf('/ar/') === 0;
  var LOCALE = AR ? 'ar' : EN ? 'en' : 'fr';
  var PIECE = /^(?:\/(?:en|ar))?\/(articles|news)\/[^/]+$/.exec(location.pathname);
  var SUBJECT = /^(?:\/(?:en|ar))?\/(?:tags|cat)\/[^/]+$/.test(location.pathname);
  var hasAlerts = canPush && !AR;
  var SUBJECT_SIZE = 20;
  var API = location.origin + '/app-api/v1';
  var LS_ALERTS = 'mt-alerts';
  var LS_SYNCED = 'mt-push-synced-at';
  var LS_READING = 'mt-reading';
  var WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  var ARTICLE_TOPICS = ['art-hist', 'art-cult', 'art-pol'];
  var NEWS_TOPICS = ['pol', 'eco', 'sport', 'actu'];
  var ALL = ARTICLE_TOPICS.concat(NEWS_TOPICS);

  var T = AR
    ? {
        failed: 'تعذّر ذلك الآن. حاول مرة أخرى لاحقًا.',
        later: 'اقرأ لاحقًا', keep: 'حفظ', keeping: 'لحظة…', kept: 'محفوظ، ويُقرأ دون اتصال', keptOnly: 'محفوظ', remove: 'إزالة', removed: 'أُزيل', passages: 'مقتطفاتي',
        whole: 'احفظ هذه المقالات للقراءة دون اتصال', wholeOn: 'المقالات محفوظة، وتُقرأ دون اتصال', coming: 'جارٍ التنزيل…', cancel: 'إلغاء',
        stopped: 'توقفت عند «\u00a0', stoppedEnd: '\u00a0»', stoppedPlain: 'كنت قد بدأت قراءة هذا المقال', resume: 'متابعة القراءة',
        install: 'تثبيت The Moorish Times', dock: 'على جهاز Mac: ملف \u203a إضافة إلى Dock', back: 'رجوع', saved: 'محفوظاتي', close: 'إغلاق',
        empty: 'لا محفوظات بعد. اختر «\u00a0اقرأ لاحقًا\u00a0» في نهاية المقال لتجده هنا.',
        offline: 'يُقرأ دون اتصال',
      }
    : EN
    ? {
        next: 'Get notified of the next article', front: 'Get notified of front-page stories',
        alertMe: 'Alert me', alertFor: 'Alert me about', turnOn: 'Turn on', turnOff: 'Turn off',
        on: 'Alerts on: ', change: 'Change', frontShort: 'front page',
        failed: 'Not possible right now. Try again later.',
        denied: 'Notifications are blocked in your browser settings.',
        noPush: 'Alerts are not supported in this browser.',
        later: 'Read later', keep: 'Save', keeping: 'Saving\u2026', kept: 'Saved, readable offline', keptOnly: 'Saved', remove: 'Remove', removed: 'Removed', passages: 'My passages',
        whole: 'Keep these articles for offline', wholeOn: 'Articles saved, readable offline', coming: 'Downloading\u2026', cancel: 'Cancel',
        stopped: 'You stopped at \u201c', stoppedEnd: '\u201d', stoppedPlain: 'You left this article halfway', resume: 'Resume',
        install: 'Install The Moorish Times', dock: 'On your Mac: File \u203a Add to Dock', back: 'Back', saved: 'My bookmarks', alerts: 'Alerts', close: 'Close',
        all: 'Everything', articles: 'Articles', news: 'News', featured: 'Front page',
        topics: { 'art-hist': 'History', 'art-cult': 'Culture', 'art-pol': 'Politics', pol: 'Politics', eco: 'Economy', sport: 'Sport', actu: 'News wire' },
        empty: 'No bookmarks yet. Choose \u201cRead later\u201d at the end of a piece to keep it here.',
        offline: 'Readable offline', edition: 'Ready to read offline',
      }
    : {
        next: '\u00catre notifi\u00e9 du prochain article', front: '\u00catre notifi\u00e9 des actus \u00e0 la une',
        alertMe: 'M\u2019alerter', alertFor: 'M\u2019alerter pour', turnOn: 'Activer', turnOff: 'D\u00e9sactiver',
        on: 'Alertes activ\u00e9es: ', change: 'Modifier', frontShort: '\u00e0 la une',
        failed: 'Impossible pour le moment. R\u00e9essayez plus tard.',
        denied: 'Les notifications sont bloqu\u00e9es dans les r\u00e9glages du navigateur.',
        noPush: 'Les alertes ne sont pas prises en charge par ce navigateur.',
        later: 'Lire plus tard', keep: 'Garder', keeping: 'Un instant\u2026', kept: 'Gard\u00e9, lisible hors ligne', keptOnly: 'Gard\u00e9', remove: 'Retirer', removed: 'Retir\u00e9', passages: 'Mes passages',
        whole: 'Garder ces articles hors ligne', wholeOn: 'Articles gard\u00e9s, lisibles hors ligne', coming: 'T\u00e9l\u00e9chargement\u2026', cancel: 'Annuler',
        stopped: 'Vous en \u00e9tiez \u00e0 \u00ab\u00a0', stoppedEnd: '\u00a0\u00bb', stoppedPlain: 'Vous aviez commenc\u00e9 cet article', resume: 'Reprendre',
        install: 'Installer The Moorish Times', dock: 'Sur votre Mac: Fichier \u203a Ajouter au Dock', back: 'Retour', saved: 'Mes signets', alerts: 'Alertes', close: 'Fermer',
        all: 'Tout', articles: 'Articles', news: 'Actualit\u00e9s', featured: '\u00c0 la une',
        topics: { 'art-hist': 'Histoire', 'art-cult': 'Culture', 'art-pol': 'Politique', pol: 'Politique', eco: '\u00c9conomie', sport: 'Sport', actu: 'Actualit\u00e9' },
        empty: 'Aucun signet. Choisissez \u00ab\u00a0Lire plus tard\u00a0\u00bb \u00e0 la fin d\u2019un article pour le retrouver ici.',
        offline: 'Lisible hors ligne', edition: '\u00c0 lire sans connexion',
      };

  /* The browser fires this early and once a page, so it is caught before anything else runs. */
  var installEvent = null;
  if (!isIOS && !standalone) {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      installEvent = e;
      renderRows();
    });
    window.addEventListener('appinstalled', function () {
      installEvent = null;
      renderRows();
    });
  }

  // ---- styles -------------------------------------------------------------
  var css = '' +
    '.mt-app-lines{box-sizing:border-box;clear:both;max-width:var(--mt-measure,590px);margin:0 auto 18px}' +
    '.mt-app-line{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;border-top:1px solid var(--mt-line,#e4e4e4);' +
    ' padding:6px 0;color:var(--dark,#151515);font:400 14px/20px var(--_tokens---font-reading,sans-serif);text-align:left}' +
    '.mt-app-lines .mt-app-line:last-child{border-bottom:1px solid var(--mt-line,#e4e4e4)}' +
    '.mt-app-line svg{flex:none;width:20px;height:20px;color:var(--dim-grey,#7c6f65)}' +
    '.mt-app-line.mt-is-on svg .mt-fillable{fill:currentColor}' +
    '.mt-app-line>span{flex:1 1 150px}' +
    '.mt-app-line button{min-height:44px;border:0;background:none;padding:0 0 0 8px;color:var(--mt-link,#1669a3);' +
    ' font:700 14px/20px var(--_tokens---font-reading,sans-serif);cursor:pointer}' +
    '.mt-app-line button:disabled{opacity:.6;cursor:default}' +
    '.mt-app-line .mt-chips{display:flex;flex-wrap:wrap;gap:8px;flex:1 1 100%;margin:0 0 4px}' +
    '.mt-app-line .mt-chips button{padding:0 14px;border:1px solid var(--mt-line,#e4e4e4);border-radius:3px;color:var(--mt-soft,#4a4a4a);font-weight:600}' +
    '.mt-app-line .mt-chips button[aria-pressed="true"]{border-color:var(--pacha-blue,#1d7bbc);color:var(--mt-link,#1669a3)}' +
    '.mt-app-line .mt-chips button[aria-pressed="true"]::before{content:"\\2713\\00a0"}' +
    '.mt-app-line button.mt-go{background:var(--pacha-blue,#1d7bbc);color:#fff}' +
    '.mt-app-line button.mt-go{padding:0 22px;border-radius:3px;margin:2px 0 8px}' +
    '.mt-app-line button:focus-visible,.mt-app-row:focus-visible,#mt-app-panel :focus-visible{outline:2px solid var(--pacha-blue,#1d7bbc);outline-offset:2px}' +
    '.mt-app-line button.mt-quiet:focus-visible,#mt-app-panel .mt-quiet:focus-visible,#mt-app-panel:focus-visible{outline:0}' +
    '@media (max-width:624px){article.page-content .mt-app-lines{margin-right:var(--mt-app-side,17px);margin-left:var(--mt-app-side,17px)}article.news-article .mt-app-lines{--mt-app-side:9px}}' +
    '.mt-app-lines.mt-app-subject{width:100%;max-width:1344px;margin:8px auto 36px;padding:0 32px;--mt-line:rgba(255,255,255,.18);--mt-link:#6cb6ea}.mt-app-subject .mt-app-line{color:#ebe5db}.mt-app-subject svg{color:#a79b8e}' +
    '@media (max-width:767px){.mt-app-lines.mt-app-subject{padding:0 16px}}@media (min-width:992px){.has-years+.mt-app-lines.mt-app-subject{padding-left:164px}}' +
    '.mt-app-rows{display:flex;flex-direction:column;align-items:flex-start;clear:both}' +
    '.nav-menu .mt-app-rows{border-top:1px solid rgba(255,255,255,.18);margin:14px 0 0;padding:8px 0}' +
    '.mt-app-rows:empty{display:none}' +
    '.mt-app-row{min-height:44px;border:0;background:none;padding:0;color:#f8db5a;font:600 16px/22px var(--_tokens---font-reading,sans-serif);text-align:left;cursor:pointer}' +
    'footer .mt-app-rows{flex-direction:row;flex-wrap:wrap;gap:0 26px;flex:1 1 100%;width:100%;grid-column:1/-1}' +
    'footer .mt-app-row{font-size:13px}' +
    'footer .mt-app-note{margin:0;min-height:44px;display:flex;align-items:center;color:#bdb6ab;font:400 13px/20px var(--_tokens---font-reading,sans-serif)}' +
    '@media (max-width:991px){footer .mt-app-rows{display:none}}' +
    '.mt-app-back{position:absolute;z-index:2001;left:calc(50px + env(safe-area-inset-left,0px));bottom:0;width:44px;height:60px;border:0;background:none;padding:0;color:#fff;cursor:pointer}' +
    '.mt-app-back.mt-dark{color:#151515}.mt-app-back svg{display:block;width:22px;height:22px;margin:auto}' +
    '.navgoat:has(.menu-button.w--open)>.mt-app-back{display:none}' +
    '.mt-app-back:focus-visible{outline:2px solid var(--pacha-blue,#1d7bbc);outline-offset:-6px}' +
    '@media (max-width:991px){.mt-in-chapter .navgoat:has(>.mt-app-back) .nav-logo-link{visibility:hidden}}' +
    '@media (min-width:768px){.mt-app-back{left:calc(60px + env(safe-area-inset-left,0px));height:80px}}' +
    '@media (min-width:992px){.mt-app-back{left:calc(8px + env(safe-area-inset-left,0px))}.navgoat:has(>.mt-app-back) .nav-logo-link{margin-left:32px}}' +
    '#mt-app-panel{box-sizing:border-box;width:min(400px,calc(100vw - 32px));max-height:min(80vh,620px);margin:auto;padding:0;overflow:auto;' +
    ' background:#201f1d;color:#ebe5db;border:1px solid #3b3936;border-radius:10px;font:400 14px/20px var(--_tokens---font-reading,sans-serif)}' +
    '#mt-app-panel::backdrop{background:rgba(0,0,0,.6)}' +
    '#mt-app-panel .mt-tabs{display:flex;border-bottom:1px solid #3b3936}' +
    '#mt-app-panel .mt-tabs button{flex:1;min-height:48px;background:none;border:0;border-bottom:2px solid transparent;color:#bdb6ab;font:600 14px/20px var(--_tokens---font-reading,sans-serif);cursor:pointer}' +
    '#mt-app-panel .mt-tabs button[aria-selected="true"]{color:#fff;border-bottom-color:#62a9dc}' +
    '#mt-app-panel .mt-tabs .mt-close{flex:0 0 48px;color:#fff}' +
    '#mt-app-panel .mt-body{padding:14px 18px 18px}' +
    '#mt-app-panel label{display:flex;align-items:center;gap:12px;min-height:44px;margin:0;color:#ebe5db;' +
    ' font:400 15px/20px var(--_tokens---font-reading,sans-serif);letter-spacing:normal;text-transform:none}' +
    '#mt-app-panel input{width:18px;height:18px;margin:0;accent-color:#62a9dc}' +
    '#mt-app-panel h2{margin:14px 0 2px;color:#a79b8e;font:700 13px/20px var(--_tokens---font-reading,sans-serif);text-transform:none}' +
    '#mt-app-panel p{margin:8px 0;color:#bdb6ab;font-size:14px;line-height:21px}' +
    '#mt-app-panel .mt-saved{display:flex;align-items:center;gap:12px;border-top:1px solid #3b3936;padding:10px 0}' +
    '#mt-app-panel .mt-saved a{flex:1;color:#ebe5db;font-weight:600;line-height:20px;text-decoration:none}' +
    '#mt-app-panel .mt-saved small{display:block;color:#a79b8e;font-size:13px;font-weight:400}' +
    '#mt-app-panel .mt-passage{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;padding-left:12px;border-left:3px solid #f8db5a;font-weight:400}' +
    '#mt-app-panel .mt-passage+small{padding:4px 0 0 15px}' +
    '#mt-app-panel .mt-saved button{min-width:44px;min-height:44px;border:0;background:none;color:#bdb6ab;font:600 13px/20px var(--_tokens---font-reading,sans-serif);cursor:pointer}' +
    '@media (display-mode:window-controls-overlay){' +
    '.navgoat{-webkit-app-region:drag;app-region:drag}' +
    '.navgoat :is(a,button,input,form,.w-nav-menu,.w-nav-button,.w-dropdown-toggle,.w-dropdown-list){-webkit-app-region:no-drag;app-region:no-drag}' +
    '.navgoat .nav-container{box-sizing:border-box;max-width:none;width:auto;margin-left:max(0px,env(titlebar-area-x,0px) - 20px);' +
    'margin-right:max(0px,100vw - env(titlebar-area-x,0px) - env(titlebar-area-width,100vw) - 20px)}' +
    '.navgoat>.mt-app-back{margin-left:max(0px,env(titlebar-area-x,0px) - 20px)}' +
    '.mt-lightbox.active,dialog[open],[popover]:popover-open,.cookie-banner,#mt-update-toast{-webkit-app-region:no-drag;app-region:no-drag}' +
    '.mt-lightbox .mt-lightbox__close{top:calc(env(titlebar-area-height,0px) + 12px)}}' +
    '#mt-update-toast{position:fixed;z-index:1001;left:50%;transform:translateX(-50%);bottom:calc(74px + env(safe-area-inset-bottom,0px));' +
    ' display:flex;align-items:center;box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);padding:6px 4px 6px 18px;' +
    ' background:#151515;color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:4px;box-shadow:0 8px 32px rgba(0,0,0,.5);' +
    ' font:400 15px/20px var(--_tokens---font-news,var(--_tokens---font-reading,sans-serif));white-space:nowrap}' +
    '#mt-update-toast button{min-height:44px;border:0;background:none;font:inherit;cursor:pointer}' +
    '#mt-update-toast .mt-up{padding:0 14px 0 18px;color:#6cb6ea;font-weight:700}' +
    '#mt-update-toast .mt-up:hover{color:#fff}' +
    '#mt-update-toast .mt-x{min-width:44px;padding:0;color:#bdb6ab}' +
    '#mt-update-toast button:focus-visible{outline:2px solid #6cb6ea;outline-offset:-4px}';
  /* The same lines read from the right. */
  if (AR) {
    css +=
      '.mt-app-line,.mt-app-row{text-align:start}' +
      '.mt-app-line button{padding:0 8px 0 0}' +
      '@media (min-width:992px){.has-years+.mt-app-lines.mt-app-subject{padding-right:164px;padding-left:32px}}' +
      '#mt-app-panel .mt-passage{padding-right:12px;padding-left:0;border-right:3px solid #f8db5a;border-left:0}' +
      '#mt-app-panel .mt-passage+small{padding:4px 15px 0 0}' +
      '#mt-update-toast{padding:6px 18px 6px 4px}#mt-update-toast .mt-up{padding:0 18px 0 14px}';
  }

  var styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  // small DOM helper: el('div', 'class', 'text content')
  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }

  // Inline stroke icons in the site's line style (currentColor, round caps).
  function svgIcon(paths) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach(function (d) {
      var p = document.createElementNS(NS, d[0]);
      Object.keys(d[1]).forEach(function (k) { p.setAttribute(k, d[1][k]); });
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', '1.8');
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p);
    });
    return svg;
  }
  function bellIcon() {
    return svgIcon([
      ['path', { d: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z', 'class': 'mt-fillable' }],
      ['path', { d: 'M10 20.5h4' }],
    ]);
  }
  function bookmarkIcon() {
    return svgIcon([
      ['path', { d: 'M7 4.5h10a1 1 0 0 1 1 1V20l-6-4.4L6 20V5.5a1 1 0 0 1 1-1z', 'class': 'mt-fillable' }],
    ]);
  }
  function button(text, onClick, className) {
    var b = el('button', className, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  /* Safari leaves a tapped button without focus, so it draws the ring on whatever a script focuses
     next. The ring is for a keyboard: after a tap the new place keeps it off until a key is pressed. */
  var byKeys = false;
  document.addEventListener('pointerdown', function () { byKeys = false; }, true);
  document.addEventListener('keydown', function () {
    byKeys = true;
    var quiet = document.querySelector('.mt-quiet');
    if (quiet) quiet.classList.remove('mt-quiet');
  }, true);
  function focusOn(node) {
    if (!byKeys) {
      node.classList.add('mt-quiet');
      /* A blur also comes when the reader leaves for another app; the node keeps its focus then. */
      node.addEventListener('blur', function left() {
        if (document.activeElement === node) return;
        node.classList.remove('mt-quiet');
        node.removeEventListener('blur', left);
      });
    }
    node.focus({ preventScroll: true });
  }
  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  function readStore(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || 'null');
      return v === null || typeof v !== 'object' ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage is full or off */ }
  }

  // ---- IndexedDB bookmarks ------------------------------------------------
  function withDB(fn) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open('moorish-app', 1);
      open.onupgradeneeded = function () {
        open.result.createObjectStore('bookmarks', { keyPath: 'url' });
      };
      open.onsuccess = function () { resolve(fn(open.result)); };
      open.onerror = function () { reject(open.error); };
    });
  }
  function idbOp(mode, run) {
    return withDB(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('bookmarks', mode);
        var req = run(tx.objectStore('bookmarks'));
        tx.oncomplete = function () { resolve(req && req.result); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function getBookmark(url) { return idbOp('readonly', function (s) { return s.get(url); }); }
  function allBookmarks() { return idbOp('readonly', function (s) { return s.getAll(); }); }
  function putBookmark(b) { return idbOp('readwrite', function (s) { return s.put(b); }); }
  function delBookmark(url) { return idbOp('readwrite', function (s) { return s.delete(url); }); }

  // ---- offline copies, made by the service worker ---------------------------
  function askWorker(message, patience) {
    if (!hasWorker) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var channel = new MessageChannel();
      var timer = setTimeout(function () { resolve(null); }, patience || 120000);
      channel.port1.onmessage = function (e) {
        clearTimeout(timer);
        resolve(e.data);
      };
      navigator.serviceWorker.ready.then(function (reg) {
        reg.active.postMessage(message, [channel.port2]);
      });
    });
  }

  // ---- alerts ---------------------------------------------------------------
  function alertPrefs() {
    var v = readStore(LS_ALERTS, {});
    var topics = Array.isArray(v.topics) ? v.topics : [];
    return {
      topics: ALL.filter(function (t) { return topics.indexOf(t) !== -1; }),
      front: v.front === true,
      locale: v.locale === 'en' || v.locale === 'fr' ? v.locale : EN ? 'en' : 'fr',
    };
  }
  /* What the page may claim: nothing, while the browser has no subscription to send to. */
  var alertsDown = false;
  function shownPrefs() {
    return alertsDown ? { topics: [], front: false } : alertPrefs();
  }
  if (isIOS && !AR) {
    T.denied = EN
      ? 'Notifications are off for this app: turn them on in Settings, Notifications.'
      : 'Les notifications sont coup\u00e9es pour cette app : activez-les dans R\u00e9glages, Notifications.';
  }
  function isOff(prefs) { return prefs.topics.length === 0 && !prefs.front; }

  function b64urlToUint8(s) {
    var pad = s.length % 4 === 0 ? '' : '===='.slice(s.length % 4);
    var raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function registerWithBackend(sub, prefs) {
    var j = sub.toJSON();
    return fetch(API + '/web-push/subscriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        endpoint: j.endpoint,
        keys: { p256dh: j.keys.p256dh, auth: j.keys.auth },
        locale: prefs.locale,
        sections: prefs.topics,
        breaking: prefs.front,
      }),
    }).then(function (r) {
      if (!r.ok) throw new Error('refused');
      try { localStorage.setItem(LS_SYNCED, String(Date.now())); } catch (e) {}
    });
  }

  function workerReady() {
    return new Promise(function (resolve, reject) {
      setTimeout(function () { reject(new Error('no worker')); }, 10000);
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
        .then(function () { return navigator.serviceWorker.ready; })
        .then(resolve, reject);
    });
  }

  function unsubscribe(sub) {
    if (!sub) return Promise.resolve();
    return fetch(API + '/web-push/subscriptions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(function () {}).then(function () { return sub.unsubscribe(); });
  }

  function subscribe(reg, prefs) {
    return fetch(API + '/web-push/vapid-public-key')
      .then(function (r) {
        if (!r.ok) throw new Error('no key');
        return r.json();
      })
      .then(function (j) {
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToUint8(j.key) });
      })
      .then(function (sub) {
        return registerWithBackend(sub, prefs).catch(function (e) {
          return sub.unsubscribe().then(function () { throw e; });
        });
      });
  }

  /* Resolves to 'ok', 'denied', 'dismissed' or 'failed'. The choice is kept only on 'ok', so
     what the page shows is what the server holds. */
  function applyAlerts(prefs) {
    prefs.locale = EN ? 'en' : 'fr';
    var ask = isOff(prefs) || Notification.permission === 'granted'
      ? Promise.resolve('granted')
      : Promise.resolve(Notification.requestPermission());
    return ask.then(function (permission) {
      if (permission === 'denied') return 'denied';
      if (permission !== 'granted') return 'dismissed';
      return workerReady().then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
          if (isOff(prefs)) return unsubscribe(sub);
          return sub ? registerWithBackend(sub, prefs) : subscribe(reg, prefs);
        });
      }).then(function () {
        alertsDown = false;
        writeStore(LS_ALERTS, prefs);
        return 'ok';
      });
    }).catch(function () { return 'failed'; });
  }

  function names(topics) {
    return topics.map(function (t) { return T.topics[t]; }).join(', ');
  }
  function onlyArticles(topics) {
    return topics.filter(function (t) { return ARTICLE_TOPICS.indexOf(t) !== -1; });
  }

  function alertLine(isArticle) {
    var line = el('div', 'mt-app-line');
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', T.alerts);

    function status(text) {
      var span = el('span', null, text);
      span.setAttribute('role', 'status');
      return span;
    }
    function draw(note, focus) {
      clearChildren(line);
      var prefs = shownPrefs();
      var mine = isArticle ? onlyArticles(prefs.topics) : prefs.front ? ['front'] : [];
      line.classList.toggle('mt-is-on', mine.length > 0);
      line.appendChild(bellIcon());
      var action;
      if (note) line.appendChild(status(note));
      else if (mine.length) line.appendChild(status(T.on + (isArticle ? names(mine) : T.frontShort)));
      else line.appendChild(el('span', null, isArticle ? T.next : T.front));
      if (isArticle) action = button(mine.length ? T.change : T.alertMe, choose);
      else action = button(mine.length ? T.turnOff : T.alertMe, function () { save(shownPrefs().topics, !mine.length, action); });
      if (note !== T.denied) line.appendChild(action);
      if (focus) focusOn(action);
    }
    function save(topics, front, pressed) {
      pressed.disabled = true;
      applyAlerts({ topics: topics, front: front }).then(function (result) {
        var here = line.contains(document.activeElement) || document.activeElement === document.body;
        draw(result === 'denied' ? T.denied : result === 'failed' ? T.failed : '', here);
      });
    }
    function choose() {
      var prefs = shownPrefs();
      var had = onlyArticles(prefs.topics);
      var picked = had.length ? had.slice() : ARTICLE_TOPICS.slice();
      clearChildren(line);
      line.appendChild(el('span', null, T.alertFor));
      var chips = el('div', 'mt-chips');
      var go = button('', function () {
        var now = shownPrefs();
        var others = now.topics.filter(function (t) { return ARTICLE_TOPICS.indexOf(t) === -1; });
        save(picked.concat(others), now.front, go);
      }, 'mt-go');
      function label() {
        go.textContent = picked.length || !had.length ? T.turnOn : T.turnOff;
        go.disabled = !picked.length && !had.length;
      }
      ARTICLE_TOPICS.forEach(function (topic) {
        var chip = button(T.topics[topic], function () {
          var at = picked.indexOf(topic);
          if (at === -1) picked.push(topic);
          else picked.splice(at, 1);
          chip.setAttribute('aria-pressed', String(at === -1));
          label();
        });
        chip.setAttribute('aria-pressed', String(picked.indexOf(topic) !== -1));
        chips.appendChild(chip);
      });
      line.appendChild(chips);
      line.appendChild(go);
      label();
      focusOn(chips.firstChild);
    }
    draw();
    return line;
  }

  /* The browser can drop a subscription or a permission on its own. */
  function syncAlerts() {
    if (!hasAlerts) return;
    var prefs = alertPrefs();
    if (isOff(prefs)) return;
    if (Notification.permission !== 'granted') {
      writeStore(LS_ALERTS, { topics: [], front: false });
      redrawLines();
      return;
    }
    var lost = false;
    workerReady().then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        lost = !sub;
        if (!sub) return subscribe(reg, prefs);
        var last = 0;
        try { last = parseInt(localStorage.getItem(LS_SYNCED) || '0', 10) || 0; } catch (e) {}
        if (Date.now() - last > WEEK_MS) return registerWithBackend(sub, prefs);
      });
    }).catch(function () {
      /* The choice is kept, and the next page tries again. */
      if (!lost) return;
      alertsDown = true;
      redrawLines();
    });
  }

  // ---- read later -----------------------------------------------------------
  function pageTitle() {
    var og = document.querySelector('meta[property="og:title"]');
    var t = (og && og.content) || document.title;
    return t.replace(/\s*[-—|]\s*The Moorish Times.*$/i, '').trim() || t;
  }

  function saveOffline(bookmark) {
    return askWorker({ type: 'MT_SAVE', path: bookmark.url, title: bookmark.title }).then(function (answer) {
      if (!answer || !answer.ok) return false;
      bookmark.offlineAt = Date.now();
      return getBookmark(bookmark.url).then(function (still) {
        if (!still) {
          askWorker({ type: 'MT_FORGET', path: bookmark.url });
          return false;
        }
        return putBookmark(bookmark).then(function () { return true; });
      });
    });
  }
  /* A kept piece follows its corrections: the installed site takes the older copies again, once an
     hour and twenty at most, without a word to the reader. A copy that cannot be renewed stays. */
  function renewKeeps() {
    var HOUR_MS = 60 * 60 * 1000;
    var KEY = 'mt-keeps-renewed';
    if (!hasWorker || navigator.onLine === false || (navigator.connection && navigator.connection.saveData)) return;
    try {
      if (Date.now() - (parseInt(localStorage.getItem(KEY) || '0', 10) || 0) < HOUR_MS) return;
      localStorage.setItem(KEY, String(Date.now()));
    } catch (e) { return; }
    allBookmarks().then(function (all) {
      return all
        .filter(function (b) { return b.offlineAt && b.url !== location.pathname && Date.now() - b.offlineAt > HOUR_MS; })
        .sort(function (a, b) { return a.offlineAt - b.offlineAt; })
        .slice(0, 20)
        .reduce(function (turn, b) {
          return turn.then(function () { return saveOffline(b); }).catch(function () { /* the next one still gets its turn */ });
        }, Promise.resolve());
    }).catch(function () { /* the copies stay as they are */ });
  }
  function forget(url) {
    askWorker({ type: 'MT_FORGET', path: url });
    return delBookmark(url);
  }

  function laterLine() {
    var line = el('div', 'mt-app-line');
    var path = location.pathname;
    function draw(bookmark, busy) {
      clearChildren(line);
      line.classList.toggle('mt-is-on', !!bookmark);
      line.appendChild(bookmarkIcon());
      var text = el('span', null, busy ? T.keeping : bookmark ? (bookmark.offlineAt ? T.kept : T.keptOnly) : T.later);
      text.setAttribute('role', 'status');
      line.appendChild(text);
      var act = button(bookmark ? T.remove : T.keep, function () {
        if (bookmark) return forget(path).then(function () { draw(null); tell(T.removed); });
        var fresh = { url: path, title: pageTitle(), locale: LOCALE, savedAt: Date.now() };
        putBookmark(fresh).then(function () {
          draw(fresh, true);
          return saveOffline(fresh);
        }).then(function () { return getBookmark(path); }).then(function (b) {
          draw(b);
          if (b) tell(b.offlineAt ? T.kept : T.keptOnly);
        });
      });
      /* pwa/native/native.js presses it for the S key. */
      act.setAttribute('data-mt-save', '');
      act.disabled = !!busy;
      line.appendChild(act);
    }
    function tell(text) { document.dispatchEvent(new CustomEvent('mt-saved', { detail: text })); }
    getBookmark(path).then(function (bookmark) {
      draw(bookmark);
      if (bookmark && navigator.onLine !== false) saveOffline(bookmark).then(function (ok) { if (ok) draw(bookmark); });
    });
    return line;
  }

  // ---- a whole subject, on its page ---------------------------------------------
  function piecesIn(root) {
    var out = [];
    Array.prototype.forEach.call(root.querySelectorAll('.list-front.list-articles a[href]'), function (a) {
      var url = new URL(a.getAttribute('href'), location.href);
      var path = url.pathname.replace(/\/+$/, '');
      if (url.origin === location.origin && /^(?:\/(?:en|ar))?\/articles\/[^/]+$/.test(path) && out.indexOf(path) === -1) out.push(path);
    });
    return out;
  }
  function nextPage(root) {
    var next = root.querySelector('.list-front.list-articles .w-pagination-next[href]');
    return next && next.getAttribute('href');
  }
  function subjectPieces() {
    function more(root, found) {
      piecesIn(root).forEach(function (path) { if (found.indexOf(path) === -1) found.push(path); });
      var next = found.length < SUBJECT_SIZE && nextPage(root);
      if (!next) return Promise.resolve(found.slice(0, SUBJECT_SIZE));
      return fetch(new URL(next, location.href)).then(function (r) {
        if (!r.ok) throw new Error('page ' + r.status);
        return r.text();
      }).then(function (html) { return more(new DOMParser().parseFromString(html, 'text/html'), found); });
    }
    return more(document, []);
  }

  function mountSubject() {
    var list = SUBJECT && document.querySelector('.list-front.list-articles');
    if (!list || !hasWorker || !('indexedDB' in window)) return;
    var here = piecesIn(document);
    if (here.length < 2 || document.querySelector('.list-front.list-articles .w-pagination-previous[href]')) return;
    var path = location.pathname;
    var host = el('div', 'mt-app-lines mt-app-subject');
    var line = el('div', 'mt-app-line');
    host.appendChild(line);
    list.parentNode.insertBefore(host, list.nextSibling);
    var id = 'mt-subject:' + path;

    var ours = false;
    var job = null;
    var focused = false;
    function draw(state, note) {
      var focus = line.contains(document.activeElement) || (focused && document.activeElement === document.body);
      clearChildren(line);
      line.classList.toggle('mt-is-on', state === 'on');
      line.appendChild(bookmarkIcon());
      var words = note || (state === 'on' ? T.wholeOn : state === 'coming' ? T.coming : T.whole);
      var text = el('span', null, words);
      text.setAttribute('role', 'status');
      line.appendChild(text);
      if (!state && !note && !nextPage(document)) text.textContent = words + ' (' + here.length + ')';
      var act = state === 'coming' && job ? button(T.cancel, function () { job.abort(); }) : button(state === 'on' ? T.remove : T.keep, state === 'on' ? drop : keep);
      act.disabled = state === 'coming' && !job;
      /* Kept one by one by hand: this line did not keep them, so it does not take them away. */
      if (state !== 'on' || ours) line.appendChild(act);
      if (!state && ours) line.appendChild(button(T.remove, drop));
      focused = focus && act.disabled;
      if (focus) focusOn(act);
    }
    function downloading() {
      return navigator.serviceWorker.getRegistration().then(function (reg) {
        return reg && reg.backgroundFetch ? reg.backgroundFetch.get(id) : null;
      }).then(function (found) { job = found && !found.result ? found : null; }).catch(function () { job = null; });
    }
    function refresh() {
      return Promise.all([allBookmarks(), downloading()]).then(function (both) {
        var kept = both[0].filter(function (b) { return b.offlineAt; }).map(function (b) { return b.url; });
        ours = both[0].some(function (b) { return b.subject === path; });
        draw(job ? 'coming' : here.every(function (p) { return kept.indexOf(p) !== -1; }) ? 'on' : '');
      });
    }
    function keep() {
      draw('coming');
      navigator.serviceWorker.ready.then(function (reg) {
        var paths = [];
        return subjectPieces().then(function (found) {
          paths = found;
          return askWorker({ type: 'MT_SUBJECT', subject: path, paths: paths, background: !!reg.backgroundFetch }, reg.backgroundFetch ? 60000 : 600000);
        }).then(function (answer) {
          if (!answer || !answer.ok) throw new Error('refused');
          if (!answer.files) return settle();
          var requests = answer.files.map(function (u) { return new Request(u, { mode: 'cors', credentials: 'omit' }); });
          var started = reg.backgroundFetch.fetch(id, requests, {
            title: (document.querySelector('h1') || {}).textContent || 'The Moorish Times',
            icons: [{ src: '/pwa/icons/icon-192-v4.png', sizes: '192x192', type: 'image/png' }],
          });
          var silent = new Promise(function (resolve, reject) { setTimeout(reject, 8000, new Error('silent')); });
          return Promise.race([started, silent]).then(refresh, function () {
            var found = downloading().then(function () { return job; });
            return Promise.race([found, new Promise(function (resolve) { setTimeout(resolve, 2000, null); })]).then(function (running) {
              /* Already on its way, from another window. */
              if (running) return refresh();
              /* The system refused the background download, or never answered: keep them from here. */
              return askWorker({ type: 'MT_SUBJECT', subject: path, paths: paths, background: false }, 600000).then(settle);
            });
          });
        });
        /* The twenty latest: what an earlier visit kept and is no longer among them makes room. */
        function settle() {
          return allBookmarks().then(function (all) {
            return Promise.all(all.filter(function (b) { return b.subject === path && paths.indexOf(b.url) === -1; }).map(function (b) { return forget(b.url); }));
          }).then(refresh);
        }
      }).catch(function () { draw('', T.failed); });
    }
    function drop() {
      allBookmarks().then(function (all) {
        return Promise.all(all.filter(function (b) { return b.subject === path; }).map(function (b) { return forget(b.url); }));
      }).then(refresh);
    }
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data && e.data.type === 'MT_KEPT') refresh();
    });
    refresh();
  }

  // ---- the title bar, on a computer -----------------------------------------------
  /* The window buttons sit on a patch the system paints in the page's theme colour: it takes the
     header's. */
  function matchTitleBar() {
    var overlay = window.matchMedia && window.matchMedia('(display-mode: window-controls-overlay)');
    var meta = document.querySelector('meta[name="theme-color"]');
    var nav = document.querySelector('.navgoat');
    if (!overlay || !meta || !nav) return;
    var usual = meta.content;
    function paint() {
      var c = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(getComputedStyle(nav).backgroundColor);
      meta.content = overlay.matches && c && (c[4] === undefined || +c[4] > 0) ? 'rgb(' + [c[1], c[2], c[3]].join(',') + ')' : usual;
    }
    overlay.addEventListener('change', paint);
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-dusk'] });
    paint();
  }

  // ---- resume reading -------------------------------------------------------
  function readingBlocks() {
    var out = [];
    var texts = document.querySelectorAll('article.page-content .post-text:not(.references)');
    Array.prototype.forEach.call(texts, function (text) {
      Array.prototype.forEach.call(text.children, function (block) { out.push(block); });
    });
    return out;
  }

  function resumeReading() {
    if (!PIECE || PIECE[1] !== 'articles') return;
    var article = document.querySelector('article.page-content');
    var blocks = readingBlocks();
    if (!article || blocks.length < 12) return;
    var path = location.pathname;
    var EDGE = 120;
    var places = readStore(LS_READING, {});
    var place = places[path];
    /* True from the start: this script can run after the reader has begun to scroll. */
    var moved = true;

    function headingAt(index) {
      for (var i = index; i >= 0; i--) {
        if (/^H[23]$/.test(blocks[i].tagName) && blocks[i].textContent.trim()) return blocks[i].textContent.trim();
      }
      return '';
    }
    if (place && place.of === blocks.length && blocks[place.at] && !location.hash && window.pageYOffset < 200) {
      var line = el('div', 'mt-app-lines');
      var row = el('div', 'mt-app-line');
      var heading = headingAt(place.at);
      row.appendChild(el('span', null, heading ? T.stopped + heading + T.stoppedEnd : T.stoppedPlain));
      row.appendChild(button(T.resume, function () {
        var top = blocks[place.at].getBoundingClientRect().top;
        line.remove();
        top = blocks[place.at].getBoundingClientRect().top;
        window.scrollTo(0, top + window.pageYOffset - EDGE + 10);
      }));
      line.appendChild(row);
      article.insertBefore(line, article.firstChild);
    }

    function remember() {
      if (!moved) return;
      moved = false;
      var at = -1;
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i].getBoundingClientRect().top > EDGE) break;
        at = i;
      }
      places = readStore(LS_READING, {});
      if (at < 3) return;
      if (at > blocks.length - 4) delete places[path];
      else places[path] = { at: at, of: blocks.length, on: Date.now() };
      Object.keys(places).sort(function (a, b) { return places[b].on - places[a].on; }).slice(30)
        .forEach(function (old) { delete places[old]; });
      writeStore(LS_READING, places);
    }
    window.addEventListener('scroll', function () { moved = true; }, { passive: true });
    setInterval(remember, 3000);
    window.addEventListener('pagehide', remember);
  }

  // ---- panel ----------------------------------------------------------------
  var panel = null;

  function renderAlerts(body) {
    clearChildren(body);
    if (!canPush) { body.appendChild(el('p', null, T.noPush)); return; }
    if (Notification.permission === 'denied') { body.appendChild(el('p', null, T.denied)); return; }
    var prefs = shownPrefs();
    var boxes = [];
    var note = el('p');
    note.setAttribute('role', 'status');

    function row(text, value, checked) {
      var label = el('label');
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.value = value;
      input.checked = checked;
      label.appendChild(input);
      label.appendChild(document.createTextNode(text));
      body.appendChild(label);
      return input;
    }
    var master = row(T.all, 'all', prefs.front && prefs.topics.length === ALL.length);
    body.appendChild(el('h2', null, T.articles));
    ARTICLE_TOPICS.forEach(function (t) { boxes.push(row(T.topics[t], t, prefs.topics.indexOf(t) !== -1)); });
    body.appendChild(el('h2', null, T.news));
    boxes.push(row(T.featured, 'front', prefs.front));
    NEWS_TOPICS.forEach(function (t) { boxes.push(row(T.topics[t], t, prefs.topics.indexOf(t) !== -1)); });
    body.appendChild(note);

    function save() {
      var chosen = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      var next = { topics: chosen.filter(function (v) { return v !== 'front'; }), front: chosen.indexOf('front') !== -1 };
      master.checked = chosen.length === boxes.length;
      var focused = document.activeElement;
      boxes.concat(master).forEach(function (b) { b.disabled = true; });
      applyAlerts(next).then(function (result) {
        if (result === 'ok') {
          boxes.concat(master).forEach(function (b) { b.disabled = false; });
          if (body.contains(focused) && document.activeElement === document.body) focusOn(focused);
          return;
        }
        renderAlerts(body);
        if (result === 'failed') body.lastChild.textContent = T.failed;
      });
    }
    master.addEventListener('change', function () {
      boxes.forEach(function (b) { b.checked = master.checked; });
      save();
    });
    boxes.forEach(function (b) { b.addEventListener('change', save); });
  }

  function savedRow(item, note, onRemove) {
    var row = el('div', 'mt-saved');
    var link = el('a', null, item.title);
    link.href = item.url;
    if (note) link.appendChild(el('small', null, note));
    row.appendChild(link);
    if (onRemove) row.appendChild(button(T.remove, function () { onRemove(row); }));
    return row;
  }

  // ---- passages kept in gold ink ------------------------------------------------
  /* pwa/native/native.js keeps and draws them; mt-ink tells the other side of a change. */
  var LS_INK = 'mt-ink';
  function passages() {
    var all = readStore(LS_INK, []);
    return Array.isArray(all) ? all.filter(function (p) { return p && typeof p.text === 'string' && /^\/(?!\/)/.test(p.url); }) : [];
  }
  function renderPassages(body) {
    var all = passages();
    if (!all.length) return;
    var head = el('h2', null, T.passages);
    body.appendChild(head);
    all.forEach(function (p) {
      var row = el('div', 'mt-saved');
      var link = el('a');
      link.href = p.url + (/^#/.test(p.link) ? p.link : '');
      link.appendChild(el('span', 'mt-passage', p.text));
      link.appendChild(el('small', null, p.title));
      link.addEventListener('click', function () { if (p.url === location.pathname && panel) panel.close(); });
      row.appendChild(link);
      row.appendChild(button(T.remove, function () {
        var left = passages().filter(function (one) { return one.at !== p.at; });
        try {
          if (left.length) localStorage.setItem(LS_INK, JSON.stringify(left));
          else localStorage.removeItem(LS_INK);
        } catch (e) { return; }
        row.remove();
        if (!left.length) head.remove();
        document.dispatchEvent(new CustomEvent('mt-ink'));
      }));
      body.appendChild(row);
    });
  }

  function renderSaved(body, current) {
    clearChildren(body);
    allBookmarks().catch(function () { return []; }).then(function (all) {
      if (!current()) return;
      clearChildren(body);
      var items = (all || []).sort(function (a, b) { return b.savedAt - a.savedAt; });
      if (!items.length && !passages().length) body.appendChild(el('p', null, T.empty));
      items.forEach(function (b) {
        body.appendChild(savedRow(b, b.offlineAt ? T.offline : '', function (row) {
          forget(b.url).then(function () {
            row.remove();
            renderLines();
          });
        }));
      });
      renderPassages(body);
      if (AR) return;
      var saved = items.map(function (b) { return b.url; });
      return askWorker({ type: 'MT_EDITION_LIST', locale: EN ? 'en' : 'fr' }, 1500).then(function (kept) {
        if (!current()) return;
        var edition = ((kept && kept.items) || []).filter(function (i) { return saved.indexOf(i.url) === -1; });
        if (!edition.length) return;
        body.appendChild(el('h2', null, T.edition));
        edition.forEach(function (i) { body.appendChild(savedRow(i, '')); });
      });
    });
  }

  function openPanel(which) {
    if (panel) panel.remove();
    panel = document.createElement('dialog');
    panel.id = 'mt-app-panel';
    panel.setAttribute('aria-label', which === 'saved' ? T.saved : T.alerts);
    var tabs = el('div', 'mt-tabs');
    var list = el('div');
    list.setAttribute('role', 'tablist');
    list.style.cssText = 'display:flex;flex:1';
    var body = el('div', 'mt-body');
    body.setAttribute('role', 'tabpanel');
    var tabButtons = [];
    var selected = '';
    function select(name) {
      selected = name;
      tabButtons.forEach(function (b) { b.setAttribute('aria-selected', String(b.name === name)); });
      if (name === 'saved') renderSaved(body, function () { return selected === 'saved'; });
      else renderAlerts(body);
    }
    (hasAlerts ? [['saved', T.saved], ['alerts', T.alerts]] : [['saved', T.saved]]).forEach(function (tab) {
      var b = button(tab[1], function () { select(tab[0]); });
      b.name = tab[0];
      b.setAttribute('role', 'tab');
      tabButtons.push(b);
      list.appendChild(b);
    });
    tabs.appendChild(list);
    var close = button('\u2715', function () { panel.close(); }, 'mt-close');
    close.setAttribute('aria-label', T.close);
    tabs.appendChild(close);
    panel.appendChild(tabs);
    panel.appendChild(body);
    /* The menu behind closes on any click outside it: clicks in the panel stay in the panel. */
    panel.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === panel) panel.close();
    });
    panel.addEventListener('close', renderLines);
    document.body.appendChild(panel);
    select(which);
    /* The panel takes the focus itself: on an iPhone its first tab would open with a ring around it. */
    panel.setAttribute('autofocus', '');
    panel.style.outline = 'none';
    panel.showModal();
    if (document.activeElement !== panel) { panel.tabIndex = -1; panel.focus(); }
  }

  // ---- lines at the end of a piece, rows in the menu and the footer -----------
  var lines = null;
  function renderLines() {
    var comments = PIECE && document.querySelector('article.page-content .comment-section');
    if (!comments || (isIOS && !installed)) return;
    var later = (installed || keeps) && 'indexedDB' in window;
    if (AR && !later && !lines) return;
    if (!lines) {
      lines = el('div', 'mt-app-lines');
      comments.parentNode.insertBefore(lines, comments);
    }
    clearChildren(lines);
    if (hasAlerts && Notification.permission !== 'denied') lines.appendChild(alertLine(PIECE[1] === 'articles'));
    if (later) lines.appendChild(laterLine());
  }

  /* A choice being made stays on the screen. */
  function redrawLines() {
    if (lines && !lines.querySelector('.mt-chips')) renderLines();
  }

  /* An alert's own button can keep a piece in a browser where the site is not installed: that
     reader gets the list and the button too. */
  var keeps = false;
  function checkKeeps() {
    if (installed || !canPush || Notification.permission !== 'granted' || !('indexedDB' in window)) return;
    allBookmarks().then(function (all) {
      if (!all.length === !keeps) return;
      keeps = all.length > 0;
      renderRows();
      redrawLines();
    }).catch(function () { /* private window */ });
  }

  var rowHosts = [];
  function mountRows() {
    var social = document.querySelector('.nav-menu .nav-social');
    var footer = document.querySelector('footer.footer-v2');
    if (social) {
      rowHosts.push(el('div', 'mt-app-rows'));
      social.parentNode.insertBefore(rowHosts[rowHosts.length - 1], social);
    }
    if (footer) {
      var sent = footer.querySelector('.mt-app-rows[data-sent]');
      if (sent) sent.removeAttribute('data-sent');
      rowHosts.push(sent || footer.appendChild(el('div', 'mt-app-rows')));
    }
  }
  function renderRows() {
    rowHosts.forEach(function (host) {
      clearChildren(host);
      if (installEvent) {
        host.appendChild(button(T.install, function () {
          var event = installEvent;
          installEvent = null;
          event.prompt();
          event.userChoice.then(renderRows, renderRows);
        }, 'mt-app-row'));
      }
      if (inDockMenu && host.parentNode.tagName === 'FOOTER') host.appendChild(el('p', 'mt-app-note', T.dock));
      if (installed || keeps || passages().length) host.appendChild(button(T.saved, function () { openPanel('saved'); }, 'mt-app-row'));
      if (installed) {
        if (hasAlerts) host.appendChild(button(T.alerts, function () { openPanel('alerts'); }, 'mt-app-row'));
      }
    });
  }

  // ---- the installed site has no browser bar: a way back, and a fresh front page ---
  function canGoBack() {
    if (window.navigation && typeof navigation.canGoBack === 'boolean') return navigation.canGoBack;
    return history.length > 1 && document.referrer.indexOf(location.origin + '/') === 0;
  }
  function mountBack() {
    var nav = document.querySelector('.navgoat');
    if (!nav || !canGoBack()) return;
    var back = button('', function () { history.back(); }, 'mt-app-back');
    back.setAttribute('aria-label', T.back);
    back.appendChild(svgIcon([['path', { d: 'M14.5 5.5 8 12l6.5 6.5' }]]));
    function match() {
      var line = nav.querySelector('.menu-line-top');
      var parts = line && /(\d+)[^\d]+(\d+)[^\d]+(\d+)/.exec(getComputedStyle(line).backgroundColor);
      back.classList.toggle('mt-dark', !!parts && +parts[1] + +parts[2] + +parts[3] < 384);
    }
    nav.appendChild(back);
    match();
    new MutationObserver(function () { setTimeout(match, 60); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  }

  var FRONT = /^(?:\/(?:en|ar))?\/?(?:|news|articles|(?:cat|tags|aut)\/[^/]+)$/;
  function renewFront() {
    var STALE_MS = 30 * 60 * 1000;
    var shown = Date.now();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') { shown = Date.now(); return; }
      if (Date.now() - shown < STALE_MS || navigator.onLine === false) return;
      if (!FRONT.test(location.pathname) || (panel && panel.open)) return;
      var typed = [].some.call(document.querySelectorAll('input, textarea'), function (field) {
        return field.type !== 'hidden' && /^(?:text|search|email|url|tel|textarea)$/.test(field.type) && field.value !== field.defaultValue;
      });
      if (typed) return;
      location.reload();
    });
  }

  function localeOf(path) {
    var edition = /^\/(en|ar)\//.exec(path);
    return edition ? edition[1] : 'fr';
  }
  function lastRead() {
    var places = readStore(LS_READING, {});
    return Object.keys(places)
      .filter(function (path) { return /^(?:\/(?:en|ar))?\/articles\/[^/]+$/.test(path) && localeOf(path) === LOCALE; })
      .sort(function (a, b) { return places[b].on - places[a].on; })[0];
  }
  function openShortcut() {
    var asked = location.hash;
    if (asked !== '#mes-signets' && asked !== '#reprendre') return;
    history.replaceState(history.state, '', location.pathname + location.search);
    var piece = asked === '#reprendre' && lastRead();
    if (piece) location.replace(piece);
    else openPanel('saved');
  }

  // ---- the latest articles, kept for offline ----------------------------------
  function keepEdition() {
    if (AR) return;
    var locale = EN ? 'en' : 'fr';
    if (navigator.connection && navigator.connection.saveData) return;
    askWorker({ type: 'MT_EDITION', locale: locale });
    navigator.serviceWorker.ready.then(function (reg) {
      if (!reg.periodicSync) return;
      return reg.periodicSync.register('mt-edition-' + locale, { minInterval: 12 * 60 * 60 * 1000 })
        .then(function () { return reg.periodicSync.unregister('mt-edition-' + (EN ? 'fr' : 'en')); });
    }).catch(function () { /* the browser keeps this for sites it sees used often */ });
  }

  // ---- update toast (« Nous avons fait une mise à jour ») -----------------
  // Staleness in this MPA is THIS pinned script inside a long-lived standalone
  // window. The mt-pwa worker announces the current pin at /pwa/release.json;
  // we read our own <script src> pin and compare. Never auto-reload.
  var UP_T = AR
    ? { msg: 'نسخة جديدة', btn: 'تحديث', later: 'لاحقًا' }
    : EN
    ? { msg: 'New version', btn: 'Refresh', later: 'Later' }
    : { msg: 'Nouvelle version', btn: 'Actualiser', later: 'Plus tard' };
  var CHECK_MIN_GAP = 5 * 60 * 1000;
  var lastCheck = 0;
  var toastEl = null;

  function ownPin() {
    if (typeof MT_APP_PIN === 'string' && MT_APP_PIN) return MT_APP_PIN;
    var scripts = document.querySelectorAll('script[src*="/scripts/MoorishPWA.js"]');
    for (var i = 0; i < scripts.length; i++) {
      var m = scripts[i].src.match(/MoorishTimes@([0-9a-f]{7,40})\//);
      if (m) return m[1];
    }
    return null;
  }

  function showUpdateToast(newPin) {
    if (toastEl) return;
    try { if (sessionStorage.getItem('mt-update-dismissed') === newPin) return; } catch (e) {}
    toastEl = el('div');
    toastEl.id = 'mt-update-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.appendChild(el('span', null, UP_T.msg));
    var go = el('button', 'mt-up', UP_T.btn);
    go.type = 'button';
    go.onclick = function () { location.reload(); };
    var x = el('button', 'mt-x', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', UP_T.later);
    x.onclick = function () {
      try { sessionStorage.setItem('mt-update-dismissed', newPin); } catch (e) {}
      toastEl.remove();
      toastEl = null;
    };
    toastEl.appendChild(go);
    toastEl.appendChild(x);
    document.body.appendChild(toastEl);
  }

  function checkRelease(force) {
    var now = Date.now();
    if (!force && now - lastCheck < CHECK_MIN_GAP) return;
    if (document.visibilityState !== 'visible') return;
    lastCheck = now;
    var mine = ownPin();
    if (!mine) return;
    fetch('/pwa/release.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.app && j.app.indexOf(mine) !== 0 && mine.indexOf(j.app) !== 0) {
          showUpdateToast(j.app);
        }
      })
      .catch(function () { /* next trigger retries */ });
  }

  function wireUpdateChecks() {
    setTimeout(function () { checkRelease(true); }, 5000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { checkRelease(); swUpdate(); }
    });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) checkRelease(); // bfcache restore: no SW/network involved
    });
    setInterval(function () { checkRelease(); swUpdate(); }, 60 * 60 * 1000);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'MT_SW_ACTIVATED') checkRelease(true);
      });
    }
  }

  // Long-lived windows never navigate, so they stop checking /sw.js on their
  // own — nudge the browser's byte-diff check while visible.
  function swUpdate() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg) reg.update().catch(function () {});
    });
  }

  // ---- launch analytics ---------------------------------------------------
  // GA4 reads utm_source=pwa from the landing URL on its own; we add the
  // display-mode dimension, then tidy the address bar for readers.
  function launchAnalytics() {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'pwa_context', { pwa_display_mode: 'standalone' });
      }
      var url = new URL(location.href);
      if (url.searchParams.get('utm_source') === 'pwa') {
        url.searchParams.delete('utm_source');
        url.searchParams.delete('utm_medium');
        history.replaceState(history.state, '', url.pathname + (url.search || '') + url.hash);
      }
    } catch (e) { /* analytics is garnish */ }
  }

  // The service worker adds to the number with each alert (pwa/sw.js).
  function clearCount() {
    if (document.visibilityState !== 'visible') return;
    navigator.clearAppBadge().catch(function () { /* garnish */ });
    if ('caches' in window) caches.delete('moorish-count').catch(function () { /* garnish */ });
  }

  // ---- boot -----------------------------------------------------------------
  function boot() {
    resumeReading();
    mountRows();
    renderRows();
    document.addEventListener('mt-ink', renderRows);
    window.addEventListener('storage', function (e) { if (e.key === LS_INK) renderRows(); });
    if (isIOS && !installed) return;
    if ('clearAppBadge' in navigator) {
      clearCount();
      document.addEventListener('visibilitychange', clearCount);
    }
    renderLines();
    syncAlerts();
    checkKeeps();
    if (hasWorker) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'MT_KEPT') { checkKeeps(); redrawLines(); }
      });
      navigator.serviceWorker.startMessages();
    }
    window.addEventListener('storage', function (e) { if (e.key === LS_ALERTS) redrawLines(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) redrawLines(); });
    if (!installed) return;
    launchAnalytics();
    mountBack();
    renewFront();
    openShortcut();
    wireUpdateChecks();
    if (hasWorker) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(function () {});
      /* An iPhone does not say whether it is on mobile data, and four articles weigh 10 MB. */
      if (!isIOS) keepEdition();
      mountSubject();
    }
    matchTitleBar();
    renewKeeps();
  }
  function ready() {
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot);
  }
  /* A page the browser prepares ahead of the click may never be opened. */
  if (document.prerendering) document.addEventListener('prerenderingchange', ready, { once: true });
  else ready();
})();
