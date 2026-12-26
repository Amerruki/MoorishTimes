/*!
 * MoorishNative v1.0 — uses what each browser and system offers.
 *
 * Every feature has a test and a run. The test asks the browser for the exact
 * thing the feature needs, never for the browser's name, so a feature turns on
 * by itself the day a browser learns it. A feature that fails leaves the page
 * and the other features alone.
 *
 * window.mtNative lists what is on, off and broken on the page being read.
 */
(function (w, d) {
  'use strict';
  if (w.mtNative) return;

  var root = d.documentElement;
  var EN = /^en/i.test(root.lang);
  var PIECE = /^(\/en)?\/(articles|news)\/([^\/]+)\/?$/;
  var here = PIECE.exec(location.pathname);
  var article = here && d.querySelector('article.page-content');
  var status = w.mtNative = { version: '1.0', on: [], off: [], broken: {} };

  var T = EN ? {
    share: 'Share this passage', copied: 'Copied', by: 'The Moorish Times',
    keys: 'Keyboard shortcuts', search: 'Search', look: 'Day, night or automatic', list: 'This list',
    keysOn: 'Shortcuts on', close: 'Close', again: 'opens this list, even when shortcuts are off',
    opens: 'opens this page'
  } : {
    share: 'Partager ce passage', copied: 'Copié', by: 'The Moorish Times',
    keys: 'Raccourcis clavier', search: 'Rechercher', look: 'Jour, nuit ou automatique', list: 'Cette liste',
    keysOn: 'Raccourcis activés', close: 'Fermer', again: 'ouvre cette liste, même raccourcis coupés',
    opens: 'ouvre cette page'
  };

  function media(query) { return !!w.matchMedia && w.matchMedia(query).matches; }
  function still() { return media('(prefers-reduced-motion: reduce)'); }
  function el(tag, className, text) {
    var node = d.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function style(css) {
    var node = el('style');
    node.textContent = css;
    d.head.appendChild(node);
  }
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* the choice lasts for this page only */ }
  }
  function typing(node) {
    return !!node && (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(node.tagName));
  }

  // The same flat surface under everything this file draws.
  var SURFACE = 'background:#151515;color:#fff;border:0;font-family:var(--_tokens---font-news,system-ui,sans-serif);';

  // ── The screen stays on while a piece is being read ──
  // Five minutes without a scroll, a touch or a key means nobody is reading.
  function awake() {
    var IDLE = 5 * 60 * 1000;
    var lock = null, asking = false, timer = 0;

    function sleep() {
      if (lock) lock.release().catch(function () {});
      lock = null;
    }
    function hold() {
      if (lock || asking || d.visibilityState !== 'visible') return;
      asking = true;
      navigator.wakeLock.request('screen').then(function (got) {
        asking = false;
        lock = got;
        got.addEventListener('release', function () { if (lock === got) lock = null; });
      }, function () { asking = false; });
    }
    var last = 0;
    function active() {
      var now = Date.now();
      if (lock && now - last < 5000) return;
      last = now;
      clearTimeout(timer);
      timer = setTimeout(sleep, IDLE);
      hold();
    }
    ['scroll', 'pointerdown', 'pointermove', 'keydown'].forEach(function (name) {
      w.addEventListener(name, active, { passive: true });
    });
    d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'visible') active(); });
    active();
  }

  // ── A selected passage becomes a link that opens on it ──
  function clean(text) { return text.replace(/\s+/g, ' ').trim(); }
  function encode(text) { return encodeURIComponent(text).replace(/-/g, '%2D'); }

  var BLOCK = 'p,li,h2,h3,h4,h5,h6,blockquote,figcaption';
  function blockOf(node, scope) {
    var box = node.nodeType === 1 ? node : node.parentElement;
    box = box && box.closest(BLOCK);
    return box && scope.contains(box) ? box : null;
  }

  // Browsers match whole words, so a passage cut inside a word is widened to it.
  function wholeWords(range) {
    var LETTER = new RegExp('[\\p{L}\\p{N}\\p{M}]', 'u');
    var out = range.cloneRange(), node = out.startContainer, at = out.startOffset;
    if (node.nodeType === 3) {
      if (LETTER.test(node.data.charAt(at))) while (at > 0 && LETTER.test(node.data.charAt(at - 1))) at--;
      out.setStart(node, at);
    }
    node = out.endContainer;
    at = out.endOffset;
    if (node.nodeType === 3) {
      if (at > 0 && LETTER.test(node.data.charAt(at - 1))) while (at < node.data.length && LETTER.test(node.data.charAt(at))) at++;
      out.setEnd(node, at);
    }
    return out;
  }

  function within(block, range, side) {
    var part = d.createRange();
    part.selectNodeContents(block);
    if (side === 'start') part.setStart(range.startContainer, range.startOffset);
    else part.setEnd(range.endContainer, range.endOffset);
    return clean(part.toString());
  }

  function beside(block, range, side) {
    var part = d.createRange();
    part.selectNodeContents(block);
    if (side === 'before') part.setEnd(range.startContainer, range.startOffset);
    else part.setStart(range.endContainer, range.endOffset);
    var words = clean(part.toString()).split(' ').filter(Boolean);
    return (side === 'before' ? words.slice(-3) : words.slice(0, 3)).join(' ');
  }

  // Browsers look through the whole page and ignore case and accents, headline included.
  function fold(text) { return clean(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

  function directive(range, scope) {
    var text = clean(range.toString());
    var first = blockOf(range.startContainer, scope);
    var last = blockOf(range.endContainer, scope);
    if (!first || !last) return '';
    var start, end = '';
    if (first === last && text.length <= 120) {
      start = text;
    } else {
      start = (first === last ? text : within(first, range, 'start')).split(' ').slice(0, 5).join(' ');
      end = (first === last ? text : within(last, range, 'end')).split(' ').slice(-5).join(' ');
      if (!start || !end) return '';
    }
    var lead = '', trail = '';
    if (fold(d.body.innerText).split(fold(start)).length > 2) {
      lead = beside(first, range, 'before');
      trail = beside(last, range, 'after');
    }
    return (lead ? encode(lead) + '-,' : '') + encode(start) + (end ? ',' + encode(end) : '') + (trail ? ',-' + encode(trail) : '');
  }

  function pageTitle() {
    var h1 = d.querySelector('h1');
    return clean(h1 ? h1.textContent : d.title);
  }

  function quote() {
    var touch = media('(pointer: coarse)') && !!navigator.share;
    var pill = el('button', 'mt-quote', T.share);
    var chosen = null, timer = 0;
    pill.type = 'button';
    pill.hidden = true;
    style('::target-text{background:#f8db5a;color:#151515}' +
      '.mt-quote{' + SURFACE + 'position:absolute;z-index:40;padding:9px 14px;border-radius:3px;font-size:14px;line-height:1.2;font-weight:600;cursor:pointer;white-space:nowrap}' +
      '.mt-quote[hidden]{display:none}' +
      '.mt-quote.low{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom,0px));padding:13px 18px;font-size:16px}' +
      'html[data-theme=dark] .mt-quote{background:#ebe5db;color:#151515}' +
      '@media print{.mt-quote{display:none}}');
    d.body.appendChild(pill);

    function hide() { pill.hidden = true; chosen = null; }
    function look() {
      var selection = w.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) return hide();
      var range = selection.getRangeAt(0);
      var holder = range.commonAncestorContainer;
      holder = holder.nodeType === 1 ? holder : holder.parentElement;
      if (!article.contains(holder)) return hide();
      var from = blockOf(range.startContainer, article);
      if (!from || !from.closest('.post-text') || from.closest('.references')) return hide();
      var text = clean(range.toString());
      if (text.length < 12 || text.length > 1200) return hide();
      range = wholeWords(range);
      var link = directive(range, article);
      if (!link) return hide();
      chosen = {
        text: clean(range.toString()),
        url: location.origin + location.pathname + '#:~:text=' + link
      };
      pill.textContent = T.share;
      pill.hidden = false;
      if (touch) { pill.classList.add('low'); return; }
      var rects = range.getClientRects();
      var box = rects[rects.length - 1] || range.getBoundingClientRect();
      var left = Math.min(Math.max(8, box.right - pill.offsetWidth / 2), root.clientWidth - pill.offsetWidth - 8);
      pill.style.left = left + w.pageXOffset + 'px';
      pill.style.top = box.bottom + w.pageYOffset + 10 + 'px';
    }
    function later() { clearTimeout(timer); timer = setTimeout(look, 250); }

    d.addEventListener('selectionchange', later);
    // A press on the button must not clear the selection it is about.
    pill.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pill.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pill.addEventListener('click', function () {
      if (!chosen) return;
      var words = EN ? '“' + chosen.text + '”' : '« ' + chosen.text + ' »';
      if (touch) {
        navigator.share({ title: pageTitle(), text: words, url: chosen.url }).then(hide, function () {});
        return;
      }
      navigator.clipboard.writeText(words + '\n' + pageTitle() + ', ' + T.by + '\n' + chosen.url).then(function () {
        clearTimeout(timer);
        pill.textContent = T.copied;
        timer = setTimeout(hide, 1600);
      }, function () {});
    });
  }

  // ── A link to one of our pieces shows its card before the click ──
  function peek() {
    var card = el('div', 'mt-peek');
    var seen = {}, timer = 0, over = null, refused = null;
    card.setAttribute('popover', 'manual');
    card.setAttribute('aria-hidden', 'true');
    style('.mt-peek{' + SURFACE + 'position:fixed;inset:auto;margin:0;padding:0;width:320px;overflow:hidden;border-radius:4px;pointer-events:none;box-shadow:0 10px 34px #0006;opacity:0;transition:opacity .16s}' +
      '.mt-peek.in{opacity:1}' +
      '.mt-peek img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#2a2927}' +
      '.mt-peek b{display:block;padding:14px 16px 0;font:700 19px/1.25 var(--_tokens---font-title,serif)}' +
      '.mt-peek span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;margin:8px 16px 16px;font-size:14px;line-height:1.45;color:#d4d4d4}' +
      'html[data-theme=dark] .mt-peek{background:#2a2927}');
    d.body.appendChild(card);

    function target(e) {
      var link = e.target.closest && e.target.closest('.post-text a[href]');
      if (!link || !article.contains(link) || link.origin !== location.origin) return null;
      var piece = PIECE.exec(link.pathname);
      return piece && link.pathname !== location.pathname ? { link: link, piece: piece } : null;
    }
    function data(piece) {
      var key = piece[0];
      if (!seen[key]) {
        seen[key] = fetch('/app-api/v1/item/' + piece[2] + '/' + piece[3] + '?locale=' + (piece[1] ? 'en' : 'fr'))
          .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
        seen[key].catch(function () { delete seen[key]; });
      }
      return seen[key];
    }
    function place(link) {
      var box = link.getClientRects()[0];
      if (!box) return;
      var high = card.offsetHeight, room = w.innerHeight - box.bottom;
      card.style.left = Math.max(8, Math.min(box.left, root.clientWidth - card.offsetWidth - 8)) + 'px';
      card.style.top = (room < high + 16 && box.top > high + 16 ? box.top - high - 10 : box.bottom + 10) + 'px';
    }
    function hide() {
      clearTimeout(timer);
      over = null;
      card.classList.remove('in');
      if (card.matches(':popover-open')) card.hidePopover();
    }
    function show(hit) {
      if (over === hit.link) return;
      hide();
      over = hit.link;
      timer = setTimeout(function () {
        data(hit.piece).then(function (item) {
          if (over !== hit.link || !item.title) return;
          card.textContent = '';
          if (item.hero && item.hero.url) {
            var img = el('img');
            img.alt = '';
            // Older pictures have no small copy.
            img.onerror = function () {
              img.onerror = function () { img.remove(); };
              img.src = item.hero.url;
            };
            img.src = '/media/800/' + item.hero.url.split('/').pop();
            card.appendChild(img);
          }
          card.appendChild(el('b', '', item.title));
          card.appendChild(el('span', '', item.summary || ''));
          card.showPopover();
          place(hit.link);
          card.classList.add('in');
        }).catch(function () {});
      }, 320);
    }
    // Moves, not entries: a link scrolled under a resting pointer is entered only once.
    article.addEventListener('mousemove', function (e) {
      if (over || e.buttons) return;
      var hit = target(e);
      if (hit && hit.link !== refused) show(hit);
    }, { passive: true });
    article.addEventListener('mouseout', function (e) {
      if (refused && !refused.contains(e.relatedTarget)) refused = null;
      if (over && over.contains(e.target) && !over.contains(e.relatedTarget)) hide();
    });
    article.addEventListener('focusin', function (e) {
      var hit = target(e);
      if (hit && hit.link.matches(':focus-visible')) show(hit);
    });
    article.addEventListener('focusout', hide);
    w.addEventListener('scroll', hide, { passive: true });
    w.addEventListener('pagehide', hide);
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { refused = over; hide(); } });
  }

  // ── Day and night open like a circle from the button ──
  function reveal() {
    var passing = false;
    style('html.mt-reveal::view-transition-group(root){animation:none}' +
      'html.mt-reveal::view-transition-old(root),html.mt-reveal::view-transition-new(root){animation:none;mix-blend-mode:normal}');
    w.addEventListener('click', function (e) {
      var button = e.target.closest && e.target.closest('.theme-button');
      if (!button || passing || still()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      var box = button.getBoundingClientRect();
      var x = box.width ? box.left + box.width / 2 : w.innerWidth / 2;
      var y = box.width ? box.top + box.height / 2 : 0;
      var far = Math.hypot(Math.max(x, w.innerWidth - x), Math.max(y, w.innerHeight - y));
      function change() {
        passing = true;
        try { button.click(); } finally { passing = false; }
      }
      var was = root.getAttribute('data-theme'), same = false, move;
      root.classList.add('mt-reveal');
      try {
        move = d.startViewTransition(function () {
          change();
          same = root.getAttribute('data-theme') === was;
        });
      } catch (x) {
        root.classList.remove('mt-reveal');
        change();
        return;
      }
      function end() { root.classList.remove('mt-reveal'); }
      move.updateCallbackDone.then(function () { if (same) move.skipTransition(); }, function () {});
      move.ready.then(function () {
        if (same) return;
        root.animate(
          { clipPath: ['circle(0 at ' + x + 'px ' + y + 'px)', 'circle(' + far + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both', pseudoElement: '::view-transition-new(root)' }
        );
      }, function () {});
      move.finished.then(end, end);
    }, true);
  }

  // ── Keyboard shortcuts, with their list and their off switch ──
  function keys() {
    var KEY = 'mt-keys', off = read(KEY) === 'off', box = null;

    function search() { return d.querySelector('.nav-tools .search-form-input') || d.querySelector('input[type=search]'); }
    function seenBox(node) { return !!node && node.getClientRects().length > 0; }
    function theme() { return d.querySelector('.theme-button'); }

    function build() {
      style('.mt-keys{' + SURFACE + 'width:min(420px,calc(100vw - 32px));padding:24px;border-radius:4px;font-size:16px;line-height:1.4}' +
        '.mt-keys::backdrop{background:#0009}' +
        '.mt-keys h2{margin:0 0 16px;text-transform:none;font:700 22px/1.2 var(--_tokens---font-title,serif);color:#fff}' +
        '.mt-keys dl{display:grid;grid-template-columns:auto 1fr;gap:12px 16px;margin:0 0 18px;align-items:center}' +
        '.mt-keys dt,.mt-keys dd{margin:0}' +
        '.mt-keys kbd{display:inline-block;min-width:30px;padding:4px 8px;text-align:center;border:1px solid #6a6a6a;border-radius:3px;font:600 15px/1.2 inherit;font-family:inherit}' +
        '.mt-keys label{display:flex;gap:10px;align-items:center;margin:0 0 8px;font:600 16px/1.3 inherit;font-family:inherit;letter-spacing:0;text-transform:none;color:#fff;cursor:pointer}' +
        '.mt-keys input{width:20px;height:20px;margin:0;accent-color:#1d7bbc}' +
        '.mt-keys p{margin:0 0 18px;font-size:14px;color:#d4d4d4}' +
        '.mt-keys button{background:#fff;color:#151515;border:0;border-radius:3px;padding:10px 16px;font:600 15px/1.2 inherit;font-family:inherit;cursor:pointer}');
      box = el('dialog', 'mt-keys');
      var title = el('h2', '', T.keys);
      title.id = 'mt-keys-title';
      box.setAttribute('aria-labelledby', title.id);
      box.appendChild(title);
      var list = el('dl');
      [['/', T.search, seenBox(search())], ['T', T.look, seenBox(theme())], ['?', T.list, true]].forEach(function (row) {
        if (!row[2]) return;
        var dt = el('dt');
        dt.appendChild(el('kbd', '', row[0]));
        list.appendChild(dt);
        list.appendChild(el('dd', '', row[1]));
      });
      box.appendChild(list);
      var label = el('label'), check = el('input');
      check.type = 'checkbox';
      check.checked = !off;
      check.addEventListener('change', function () {
        off = !check.checked;
        write(KEY, off ? 'off' : null);
      });
      label.appendChild(check);
      label.appendChild(d.createTextNode(T.keysOn));
      box.appendChild(label);
      box.appendChild(el('p', '', 'Ctrl + / ' + T.again));
      var close = el('button', '', T.close);
      close.type = 'button';
      close.addEventListener('click', function () { box.close(); });
      box.appendChild(close);
      box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
      box.addEventListener('close', function () { box.remove(); box = null; });
      d.body.appendChild(box);
      box.showModal();
    }
    function toggle() { if (box) box.close(); else build(); }

    d.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.repeat || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '/') {
        if (d.querySelector('dialog[open]:not(.mt-keys)')) return;
        e.preventDefault();
        return toggle();
      }
      if (off || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === '?' && box) { e.preventDefault(); return toggle(); }
      if (d.querySelector('dialog[open],.mt-lightbox.active')) return;
      if (e.key === '?') { e.preventDefault(); toggle(); }
      else if (e.key === '/') {
        var input = search();
        if (!seenBox(input)) return;
        e.preventDefault();
        input.focus();
      } else if (e.key === 't' || e.key === 'T') {
        if (!seenBox(theme())) return;
        e.preventDefault();
        theme().click();
      }
    });
  }

  // ── The back gesture closes the photo viewer, not the piece ──
  function back() {
    var viewer, watcher = null;

    function follow() {
      var open = viewer.classList.contains('active');
      if (open && !watcher) {
        watcher = new w.CloseWatcher();
        watcher.onclose = function () {
          watcher = null;
          if (viewer.classList.contains('active')) viewer.querySelector('.mt-lightbox__close').click();
        };
      } else if (!open && watcher) {
        watcher.destroy();
        watcher = null;
      }
    }
    function find() {
      viewer = d.querySelector('.mt-lightbox');
      if (!viewer) return false;
      new MutationObserver(follow).observe(viewer, { attributes: true, attributeFilter: ['class'] });
      follow();
      return true;
    }
    if (find()) return;
    var wait = new MutationObserver(function () { if (find()) wait.disconnect(); });
    wait.observe(d.body, { childList: true });
  }

  // ── A printed piece says who wrote it and where it lives ──
  function sheet() {
    var PICTURES = '.post-text img,.mt-gallery img,.news-lead-image';
    var line = null, waiting = false;

    function pictures() { return [].slice.call(article.querySelectorAll(PICTURES)); }
    function ready(img) { return img.complete && img.naturalWidth > 0; }

    w.addEventListener('beforeprint', function () {
      if (line) return;
      var author = d.querySelector('.hero-byline-row a:not(.w-condition-invisible) .post-hero-author');
      line = el('div', 'mt-print-line');
      line.hidden = true;
      line.appendChild(el('b', '', pageTitle()));
      line.appendChild(d.createTextNode((author ? clean(author.textContent) + ', ' : '') + 'The Moorish Times, ' + location.host + location.pathname));
      line.appendChild(el('br'));
      line.appendChild(d.createTextNode('© ' + new Date().getFullYear() + ' The Moorish Times. ' + (EN ? 'All rights reserved.' : 'Tous droits réservés.')));
      article.appendChild(line);
      // A picture that has not arrived would leave a hole with a caption under it.
      pictures().forEach(function (img) {
        if (!ready(img)) (img.closest('figure') || img).classList.add('mt-print-skip');
      });
    });
    w.addEventListener('afterprint', function () {
      if (line) line.remove();
      line = null;
      [].forEach.call(d.querySelectorAll('.mt-print-skip'), function (node) { node.classList.remove('mt-print-skip'); });
    });

    // The shortcut leaves time to fetch the pictures further down the page, four seconds at most.
    d.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'p') return;
      var late = pictures().filter(function (img) { return !ready(img); });
      if (!late.length) return;
      e.preventDefault();
      if (waiting) return;
      waiting = true;
      var arrivals = late.map(function (img) {
        return new Promise(function (done) {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          img.loading = 'eager';
        });
      });
      Promise.race([Promise.all(arrivals), new Promise(function (done) { setTimeout(done, 4000); })]).then(function () {
        waiting = false;
        w.print();
      });
    });
  }

  var FEATURES = [
    ['awake', function () { return article && 'wakeLock' in navigator; }, awake],
    ['quote', function () {
      return article && 'fragmentDirective' in d && ((media('(pointer: coarse)') && navigator.share) || navigator.clipboard);
    }, quote],
    ['peek', function () {
      return article && media('(hover: hover) and (pointer: fine)') && 'popover' in HTMLElement.prototype;
    }, peek],
    ['reveal', function () { return 'startViewTransition' in d && 'animate' in root; }, reveal],
    ['keys', function () { return media('(hover: hover) and (pointer: fine)') && 'HTMLDialogElement' in w; }, keys],
    ['sheet', function () { return article && 'onbeforeprint' in w; }, sheet],
    ['back', function () { return article && 'CloseWatcher' in w; }, back]
  ];

  function start() {
    FEATURES.forEach(function (feature) {
      try {
        if (!feature[1]()) { status.off.push(feature[0]); return; }
        feature[2]();
        status.on.push(feature[0]);
      } catch (e) {
        status.broken[feature[0]] = String(e);
      }
    });
  }
  // A page the browser prepares ahead of the click stays asleep until it is opened.
  if (d.prerendering) d.addEventListener('prerenderingchange', start, { once: true });
  else start();
})(window, document);
