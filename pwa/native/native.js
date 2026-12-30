/*!
 * MoorishNative v1.6.1 — uses what each browser and system offers.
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
  var AR = /^ar/i.test(root.lang);
  var PIECE = /^(\/(?:en|ar))?\/(articles|news)\/([^\/]+)\/?$/;
  var here = PIECE.exec(location.pathname);
  var article = here && d.querySelector('article.page-content');
  var status = w.mtNative = { version: '1.6.1', on: [], off: [], broken: {} };

  var T = AR ? {
    share: 'شارك هذا المقتطف', copied: 'تم النسخ', keep: 'حفظ', kept: 'حُفظ في محفوظاتك', drop: 'إزالة', full: 'تعذّر الحفظ هنا', by: 'The Moorish Times',
    keys: 'اختصارات لوحة المفاتيح', search: 'بحث', look: 'نهاري أو ليلي أو تلقائي', list: 'هذه القائمة',
    keysOn: 'الاختصارات مفعّلة', close: 'إغلاق', again: 'يفتح هذه القائمة، حتى عند إيقاف الاختصارات',
    sheet: 'جارٍ إعداد الصفحة…', save: 'حفظ هذا المقال أو إزالته', aside: 'إبقاء الصورة بجانب النص'
  } : EN ? {
    share: 'Share this passage', copied: 'Copied', keep: 'Keep', kept: 'Kept in your bookmarks', drop: 'Remove', full: 'Could not keep it', by: 'The Moorish Times',
    keys: 'Keyboard shortcuts', search: 'Search', look: 'Day, night or automatic', list: 'This list',
    keysOn: 'Shortcuts on', close: 'Close', again: 'opens this list, even when shortcuts are off',
    sheet: 'Preparing the page…', save: 'Save or remove this piece', aside: 'Keep beside the text',
    days: 'Moroccan history in your calendar', daysAbout: '87 dates, each on its own day.', other: 'Another app', copy: 'Copy the address'
  } : {
    share: 'Partager ce passage', copied: 'Copié', keep: 'Garder', kept: 'Gardé dans vos signets', drop: 'Retirer', full: 'Impossible à garder ici', by: 'The Moorish Times',
    keys: 'Raccourcis clavier', search: 'Rechercher', look: 'Jour, nuit ou automatique', list: 'Cette liste',
    keysOn: 'Raccourcis activés', close: 'Fermer', again: 'ouvre cette liste, même raccourcis coupés',
    sheet: 'Mise en page…', save: 'Garder ou retirer ce texte', aside: 'Garder à côté du texte',
    days: 'L’histoire du Maroc dans votre agenda', daysAbout: '87 dates, chacune à son jour.', other: 'Une autre application', copy: 'Copier l’adresse'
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
  // The dialog itself takes the focus: on an iPhone the first row would open with a ring around it.
  function openDialog(box) {
    box.setAttribute('autofocus', '');
    box.style.outline = 'none';
    box.showModal();
    if (d.activeElement !== box) { box.tabIndex = -1; box.focus(); }
  }
  // Closed by hand, a panel gives the focus back to its button, and Safari draws the ring around it.
  // The ring stays for a reader who closed the panel from the keyboard.
  var byKey = false;
  d.addEventListener('keydown', function () { byKey = true; }, true);
  d.addEventListener('pointerdown', function () { byKey = false; }, true);
  d.addEventListener('close', function (e) {
    var back = d.activeElement;
    if (!byKey && e.target.tagName === 'DIALOG' && back && back !== d.body) back.blur();
  }, true);
  function typing(node) {
    if (!node) return false;
    if (node.tagName === 'INPUT') return !/^(checkbox|radio|button|submit|reset)$/.test(node.type);
    return node.isContentEditable || /^(TEXTAREA|SELECT|IFRAME)$/.test(node.tagName);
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
      if (now - last < 5000) return;
      last = now;
      clearTimeout(timer);
      timer = setTimeout(sleep, IDLE);
      hold();
    }
    ['scroll', 'pointerdown', 'pointermove', 'keydown'].forEach(function (name) {
      w.addEventListener(name, active, { passive: true });
    });
    d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'visible') { last = 0; active(); } });
    active();
  }

  // ── A selected passage becomes a link that opens on it ──
  function clean(text) { return text.replace(/\s+/g, ' ').trim(); }
  function encode(text) { return encodeURIComponent(text).replace(/-/g, '%2D'); }

  var BLOCK = 'p,li,h2,h3,h4,h5,h6,blockquote,figcaption';
  function leaves(scope) {
    return [].filter.call(scope.querySelectorAll(BLOCK), function (node) {
      return !node.querySelector(BLOCK) && node.textContent.trim() && !node.closest('.mt-contents,.passage');
    });
  }

  // A block as one string, a line break as \n, with the way back to the page.
  function flat(block) {
    var walk = d.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    var runs = [], text = '', node;
    while ((node = walk.nextNode())) {
      if (node.nodeType === 3) {
        runs.push({ node: node, at: text.length });
        text += node.data;
      } else if (node.tagName === 'BR') text += '\n';
    }
    return { block: block, runs: runs, text: text };
  }
  function indexIn(line, range, side) {
    var node = side === 'start' ? range.startContainer : range.endContainer;
    var offset = side === 'start' ? range.startOffset : range.endOffset;
    var point = d.createRange(), at = 0;
    point.setStart(node, offset);
    for (var i = 0; i < line.runs.length; i++) {
      var run = line.runs[i];
      if (run.node === node) return run.at + offset;
      if (point.comparePoint(run.node, run.node.length) > 0) break;
      at = run.at + run.node.length;
    }
    return at;
  }

  // Browsers match whole words, and « l’histoire » is one word to them.
  function wordsOf(text) {
    var WORD = new RegExp('[\\p{L}\\p{N}\\p{M}\\u2060]+(?:[\'’\\u2060]+[\\p{L}\\p{N}\\p{M}]+)*', 'gu');
    var out = [], hit;
    while ((hit = WORD.exec(text))) out.push({ from: hit.index, to: hit.index + hit[0].length });
    return out;
  }
  function plain(text) { return clean(text.replace(/\u2060/g, '')); }

  // The selection, block by block, each end widened to its whole word.
  function passage(range, scope) {
    var parts = [];
    leaves(scope).forEach(function (block) {
      if (!range.intersectsNode(block)) return;
      var line = flat(block), words = wordsOf(line.text);
      var from = indexIn(line, range, 'start'), to = indexIn(line, range, 'end');
      if (!line.text.slice(from, to).trim()) return;
      words.forEach(function (word) {
        if (word.from < from && word.to > from) from = word.from;
        if (word.from < to && word.to > to) to = word.to;
      });
      line.from = from;
      line.to = to;
      line.words = words;
      parts.push(line);
    });
    return parts;
  }

  // Browsers look through the whole page and ignore case and accents, headline included.
  function fold(text) { return plain(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function times(text, piece) { return text.split(piece).length - 1; }

  function directive(parts, scope) {
    var first = parts[0], last = parts[parts.length - 1];
    if (!first) return '';
    var from = first.from;
    // The large first letter is cut from its word on the page, so that word cannot be matched.
    var cut = first.block.classList.contains('mt-lettrine') && first.words[1] ? first.words[1].from : 0;
    if (from < cut) from = cut;
    if (first === last && from >= last.to) return '';

    var head = first.text.slice(from, first === last ? last.to : first.text.length).replace(/^\s+/, '').split('\n')[0];
    var tail = last.text.slice(first === last ? from : last.from, last.to).replace(/\s+$/, '').split('\n').pop();
    var whole = first === last && last.text.slice(from, last.to).trim().indexOf('\n') < 0;
    var start, end = '';
    if (whole && plain(head).length <= 120) {
      start = plain(head);
    } else {
      var a = plain(head).split(' '), z = plain(tail).split(' ');
      var most = whole ? Math.min(5, Math.floor(a.length / 2)) : 5;
      start = a.slice(0, most).join(' ');
      end = z.slice(-most).join(' ');
    }
    if (!start) return '';

    var blocks = leaves(scope), page = fold(d.body.innerText);
    function neighbour(block, step) {
      var other = blocks[blocks.indexOf(block) + step];
      if (!other) return [];
      var line = flat(other), skip = other.classList.contains('mt-lettrine') && wordsOf(line.text)[1];
      return plain(line.text.slice(skip ? skip.from : 0)).split(' ');
    }
    var lead = '', trail = '';
    if (times(page, fold(start)) > 1) {
      var before = plain(first.text.slice(cut, from).split('\n').pop()).split(' ').filter(Boolean);
      lead = (before.length ? before : from > cut ? [] : neighbour(first.block, -1)).slice(-3).join(' ');
    }
    var inside = fold(parts.map(function (line) { return line.text.slice(line.from, line.to); }).join(' '));
    if (end ? times(inside, fold(end)) > 1 : times(page, fold(start)) > 1) {
      var after = plain(last.text.slice(last.to).split('\n')[0]).split(' ').filter(Boolean);
      trail = (after.length ? after : neighbour(last.block, 1)).slice(0, 3).join(' ');
    }
    return (lead ? encode(lead) + '-,' : '') + encode(start) + (end ? ',' + encode(end) : '') + (trail ? ',-' + encode(trail) : '');
  }

  // ── A link to a passage keeps it in view while the page above it settles ──
  // The browser scrolls to the passage first; the galleries and the contents list then push it away.
  var MARK = '#passage';
  function asked() {
    var entry = w.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    var found = entry && entry.type === 'navigate' && /:~:.*?text=([^&]+)/.exec(entry.name);
    // Safari hides the passage from the page and leaves the mark our links carry: the first scroll
    // nobody made then shows where the passage is.
    if (!found) return entry && entry.type === 'navigate' && location.hash === MARK ? { blind: true } : null;
    var bits = found[1].split(','), want = { lead: '', start: '' };
    try {
      if (/-$/.test(bits[0])) want.lead = fold(decodeURIComponent(bits.shift().slice(0, -1)));
      want.start = fold(decodeURIComponent(bits[0] || ''));
    } catch (e) { return null; }
    return want.start ? want : null;
  }
  function find(want) {
    var spare = null;
    var hit = leaves(article).some(function (block) {
      var line = flat(block), map = [], text = '';
      for (var i = 0; i < line.text.length; i++) {
        var c = line.text.charAt(i);
        c = /\s/.test(c) ? (/ $/.test(text) || !text ? '' : ' ') : c.normalize('NFD').replace(/[\u0300-\u036f\u2060]/g, '').toLowerCase();
        for (var k = 0; k < c.length; k++) map.push(i);
        text += c;
      }
      var at = text.indexOf(want.lead ? want.lead + ' ' + want.start : want.start);
      var sure = at >= 0;
      if (sure && want.lead) at += want.lead.length + 1;
      if (!sure) at = text.indexOf(want.start);
      if (at < 0 || (!sure && spare)) return false;
      var run = line.runs.filter(function (r) { return r.at <= map[at]; }).pop();
      if (!run) return false;
      spare = d.createRange();
      spare.setStart(run.node, map[at] - run.at);
      spare.setEnd(run.node, Math.min(run.node.length, map[at] - run.at + 1));
      return sure;
    });
    return hit || spare ? spare : null;
  }
  function hold(want) {
    var spot = null, watch = null, done = false, at = 0, deep = 0;
    var INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    function stop() {
      done = true;
      if (watch) watch.disconnect();
      w.removeEventListener('scroll', moved);
      INPUT.forEach(function (name) { w.removeEventListener(name, stop); });
    }
    function top() { return spot.getBoundingClientRect().top; }
    function note() { at = top(); deep = at + w.pageYOffset; }
    // A scroll that leaves the passage where it was in the page is the reader's: it is followed.
    function moved() {
      if (spot && Math.abs(top() + w.pageYOffset - deep) < 2) at = top();
    }
    function settle() {
      if (done || !spot) return;
      if (!spot.startContainer.isConnected) return stop();
      if (Math.abs(top() + w.pageYOffset - deep) < 2) return;
      if (Math.abs(top() - at) > 2) w.scrollTo({ top: w.pageYOffset + top() - at, behavior: 'instant' });
      note();
    }
    function begin() {
      if (done) return;
      if (!want.blind) {
        spot = find(want);
        if (!spot || !spot.getBoundingClientRect().height) return stop();
        w.scrollTo({ top: w.pageYOffset + top() - w.innerHeight * 0.4, behavior: 'instant' });
        note();
      }
      w.addEventListener('scroll', moved, { passive: true });
      watch = new ResizeObserver(settle);
      watch.observe(article);
      setTimeout(stop, 12000);
    }
    INPUT.forEach(function (name) { w.addEventListener(name, stop, { passive: true }); });
    if (want.blind) {
      var landed = function () {
        if (done || spot || w.pageYOffset < 200) return;
        w.removeEventListener('scroll', landed);
        var node = d.elementFromPoint(w.innerWidth / 2, w.innerHeight / 2);
        node = node && node.closest('.post-text ' + BLOCK.split(',').join(',.post-text '));
        if (!node) return;
        spot = d.createRange();
        spot.selectNode(node);
        note();
      };
      w.addEventListener('scroll', landed);
      landed();
      setTimeout(function () { if (!spot) stop(); }, 4000);
    }
    if (d.readyState === 'complete') setTimeout(begin, 60);
    else w.addEventListener('load', function () { setTimeout(begin, 60); });
  }

  // ── Another language, the same place in the page ──
  // The editions of a page share one structure. The way down to what is being read is noted when a
  // language is picked, and followed again on the page that opens.
  var TONGUE = '.w-locales-item a[hreflang]', PLACE = 'mt-place', LINE = 110;
  function kids(node) {
    var widest = 0;
    var all = [].filter.call(node.children, function (one) {
      var box = one.getBoundingClientRect();
      if (!box.height || !box.width || /^(fixed|absolute|sticky)$/.test(getComputedStyle(one).position)) return false;
      widest = Math.max(widest, box.width);
      return true;
    });
    // A narrow column beside the text is not what is being read.
    return all.filter(function (one) { return one.getBoundingClientRect().width >= widest / 2; });
  }
  function kind(node) {
    return node.tagName + [].filter.call(node.classList, function (name) { return !/^(w-|mt-)/.test(name); }).sort().join('.');
  }
  function along(box, node) { return (box - node.top) / node.height; }
  // Inside a text, the nth block after the nth heading: an edition may have a paragraph more elsewhere.
  function chapters(node) {
    var list = [{ blocks: [] }];
    kids(node).forEach(function (one) {
      if (/^H[23]$/.test(one.tagName)) list.push({ blocks: [] });
      list[list.length - 1].blocks.push(one);
    });
    return list;
  }
  function span(chapter) {
    var top = chapter.blocks[0].getBoundingClientRect().top;
    return { top: top, height: chapter.blocks[chapter.blocks.length - 1].getBoundingClientRect().bottom - top || 1 };
  }
  // The box on the line, the widest of a row, or the last one passed.
  function begun(list, box) {
    var hit = -1, wide = 0;
    list.forEach(function (one, i) {
      var b = box(one);
      if (!b || b.top > LINE) return;
      var on = b.top + b.height > LINE ? b.width || 1 : 0;
      if (on >= wide) { hit = i; wide = on; }
    });
    return hit;
  }
  function rect(node) { return node.getBoundingClientRect(); }
  function way() {
    var node = d.body, steps = [];
    while (node) {
      var next = null;
      if (node.classList.contains('w-richtext')) {
        var all = chapters(node);
        var c = begun(all, function (one) { return one.blocks.length ? span(one) : null; });
        if (c < 0) break;
        var blocks = all[c].blocks, b = begun(blocks, rect);
        steps.push({ c: c, cs: all.length, b: b, bs: blocks.length, in: along(LINE, span(all[c])), at: along(LINE, rect(blocks[b])) });
        break;
      }
      var list = kids(node), i = begun(list, rect);
      if (i >= 0) next = list[i];
      if (!next) break;
      var name = kind(next), same = list.filter(function (one) { return kind(one) === name; });
      steps.push({ k: name, i: same.indexOf(next), n: same.length, at: along(LINE, rect(next)) });
      node = next;
    }
    return steps;
  }
  // How far the page is from the noted place, in pixels.
  function off(steps) {
    var node = d.body, gap = null;
    for (var s = 0; s < steps.length; s++) {
      var step = steps[s], box;
      if (step.cs) {
        var all = chapters(node), chapter = all[step.c];
        if (all.length !== step.cs || !chapter || !chapter.blocks.length) break;
        var block = chapter.blocks.length === step.bs && chapter.blocks[step.b];
        box = block ? rect(block) : span(chapter);
        gap = box.top + box.height * (block ? step.at : step.in) - LINE;
        break;
      }
      var same = kids(node).filter(function (one) { return kind(one) === step.k; });
      // One list may be longer than the other and still start alike; blocks of a page may not.
      if (!same[step.i] || (same.length !== step.n && !same[step.i].classList.contains('w-dyn-item'))) break;
      node = same[step.i];
      box = rect(node);
      gap = box.top + box.height * step.at - LINE;
    }
    return gap;
  }
  function most() { return root.scrollHeight - w.innerHeight; }
  function chipsOf() { return [].slice.call(d.querySelectorAll('.filter-row:not([data-mt-sample]):not([data-sent]) .filter-chip')); }
  function listed(row) {
    return [].slice.call(row.parentNode.querySelectorAll('.w-dyn-item[data-mt-tag]'));
  }
  // The tag picked on the wire is known by the stories it shows: its name is another word here.
  function picked() {
    var chips = chipsOf(), on = chips.filter(function (one) { return one.getAttribute('aria-pressed') === 'true'; })[0];
    if (!on || on === chips[0]) return null;
    return listed(on.parentNode).reduce(function (out, one, i) { return one.hidden ? out : out.concat(i); }, []);
  }
  function pickAgain(shown) {
    var chips = chipsOf(), best = null, score = 0;
    if (!chips.length) return false;
    var items = listed(chips[0].parentNode), tags = {};
    items.forEach(function (one, i) {
      var tag = one.getAttribute('data-mt-tag');
      if (tag) (tags[tag] = tags[tag] || []).push(i);
    });
    chips.slice(1).forEach(function (chip) {
      var mine = tags[chip.firstChild.nodeValue] || [];
      var both = mine.filter(function (i) { return shown.indexOf(i) >= 0; }).length;
      var fit = both / (mine.length + shown.length - both);
      if (fit > score) { score = fit; best = chip; }
    });
    if (best && score > 0.5) best.click();
    return true;
  }
  function folds() { return [].slice.call(d.querySelectorAll('details')); }

  function place() {
    d.addEventListener('click', function (e) {
      var link = e.target.closest && e.target.closest(TONGUE);
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.origin !== location.origin) return;
      try {
        var to = new URL(link.href), view = /^(query|[0-9a-f]{8}_page)$/;
        // A page brought back by the browser still has the link as it was left.
        Array.from(to.searchParams.keys()).forEach(function (name) { if (view.test(name)) to.searchParams.delete(name); });
        new URLSearchParams(location.search).forEach(function (value, name) { if (view.test(name)) to.searchParams.set(name, value); });
        link.href = to.href;
        sessionStorage.setItem(PLACE, JSON.stringify({
          t: Date.now(), page: root.getAttribute('data-wf-page'), lang: root.lang,
          steps: w.pageYOffset > 40 ? way() : null, share: most() > 0 ? w.pageYOffset / most() : 0,
          end: w.pageYOffset > 40 && most() - w.pageYOffset < 4,
          tag: picked(), open: folds().map(function (one) { return one.open ? 1 : 0; })
        }));
      } catch (err) { /* the page opens at its top */ }
    });

    var note = null;
    try {
      note = JSON.parse(sessionStorage.getItem(PLACE));
      sessionStorage.removeItem(PLACE);
    } catch (e) { return; }
    if (!note || !(Date.now() - note.t < 30000) || note.lang === root.lang || note.page !== root.getAttribute('data-wf-page')) return;
    // A list with fewer pages in this language has nothing at that number.
    if (/[?&][0-9a-f]{8}_page=/.test(location.search) && d.querySelector('.w-dyn-empty + .w-pagination-wrapper')) {
      try { sessionStorage.setItem(PLACE, JSON.stringify(note)); } catch (e) { /* top of the list */ }
      var plain = new URL(location.href);
      Array.from(plain.searchParams.keys()).forEach(function (name) { if (/_page$/.test(name)) plain.searchParams.delete(name); });
      location.replace(plain.href);
      return;
    }

    var INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    var done = false, tall = 0, set = -1, watch = null;
    function stop() {
      done = true;
      if (watch) watch.disconnect();
      w.removeEventListener('scroll', moved);
      INPUT.forEach(function (name) { w.removeEventListener(name, stop, true); });
    }
    // A scroll while the page keeps its height is the reader's.
    function moved() {
      if (set >= 0 && root.scrollHeight === tall && Math.abs(w.pageYOffset - set) > 4) stop();
    }
    function settle() {
      if (done) return;
      if (note.tag && pickAgain(note.tag)) note.tag = null;
      if (note.open) {
        var all = folds();
        if (all.length === note.open.length) {
          all.forEach(function (one, i) { one.open = !!note.open[i]; });
          note.open = null;
        }
      }
      if (!note.steps) return;
      var gap = note.end ? null : off(note.steps);
      var y = note.end ? most() : gap === null ? note.share * most() : w.pageYOffset + gap;
      y = Math.round(Math.max(0, Math.min(y, most())));
      tall = root.scrollHeight;
      if (Math.abs(y - w.pageYOffset) > 1) w.scrollTo({ top: y, behavior: 'instant' });
      set = w.pageYOffset;
    }
    INPUT.forEach(function (name) { w.addEventListener(name, stop, { passive: true, capture: true }); });
    w.addEventListener('scroll', moved, { passive: true });
    settle();
    if ('ResizeObserver' in w) {
      watch = new ResizeObserver(settle);
      watch.observe(d.body);
    }
    function loaded() { settle(); setTimeout(function () { settle(); stop(); }, 3000); }
    if (d.readyState === 'complete') loaded();
    else w.addEventListener('load', loaded);
    setTimeout(stop, 12000);
  }

  function pageTitle() {
    var h1 = d.querySelector('h1');
    return clean(h1 ? h1.textContent : d.title);
  }

  // ── Kept passages, underlined in gold ──
  // They live on this device only, in localStorage: [{ url, title, text, before, link, at }], the
  // newest first. The bookmarks panel (MoorishPWA.js) lists them and says mt-ink when it drops one.
  var INK = 'mt-ink';
  function kept() {
    try {
      var all = JSON.parse(read(INK) || '[]');
      return Array.isArray(all) ? all.filter(function (one) { 
        return one && [one.text, one.url, one.link, one.before].every(function (part) { return typeof part === 'string'; });
      }) : [];
    } catch (e) { return []; }
  }
  function letters(text) { return text.normalize('NFD').replace(/[\u0300-\u036f\u2060]/g, '').toLowerCase(); }
  // The whole piece as one line of plain letters, each with its way back to the page.
  function script() {
    var text = '', from = [];
    leaves(article).forEach(function (block) {
      if (block.classList.contains('mt-tr-text')) return;
      if (text && !/ $/.test(text)) { text += ' '; from.push(null); }
      var line = flat(block), run = 0;
      for (var i = 0; i < line.text.length; i++) {
        while (line.runs[run + 1] && line.runs[run + 1].at <= i) run++;
        var c = line.text.charAt(i);
        c = /\s/.test(c) ? (/ $/.test(text) || !text ? '' : ' ') : letters(c);
        for (var k = 0; k < c.length; k++) from.push({ block: block, node: line.runs[run].node, at: i - line.runs[run].at });
        text += c;
      }
    });
    return { text: text, from: from };
  }
  // One range for each block the passage runs through, or none when the piece no longer says it.
  function trace(item, page) {
    var want = fold(item.text), before = fold(item.before), at = -1, hit = want ? page.text.indexOf(want) : -1;
    while (hit >= 0) {
      if (at < 0) at = hit;
      // With nothing before it, the passage opens its block.
      var ahead = page.from[hit - 1], opens = !ahead || ahead.block !== page.from[hit].block;
      if (before ? page.text.slice(0, hit).trim().slice(-before.length) === before : opens) { at = hit; break; }
      hit = page.text.indexOf(want, hit + 1);
    }
    var out = [], last = null;
    for (var i = at; at >= 0 && i < at + want.length; i++) {
      var spot = page.from[i];
      if (!spot) continue;
      if (!last || last.block !== spot.block) {
        last = { block: spot.block, range: d.createRange() };
        last.range.setStart(spot.node, spot.at);
        out.push(last.range);
      }
      last.range.setEnd(spot.node, spot.at + 1);
    }
    return out;
  }
  var inked = [];
  function ink() {
    if (!w.Highlight || !w.CSS || !CSS.highlights) return;
    var mine = kept().filter(function (one) { return one.url === location.pathname; });
    var page = mine.length ? script() : null;
    inked = mine.map(function (one) { return { item: one, ranges: trace(one, page) }; }).filter(function (one) { return one.ranges.length; });
    var gold = new w.Highlight();
    inked.forEach(function (one) { one.ranges.forEach(function (range) { gold.add(range); }); });
    CSS.highlights.set(INK, gold);
  }

  // Android only: iPhones give a page no way to do it.
  function tap() { if (navigator.vibrate && media('(pointer: coarse)')) navigator.vibrate(12); }

  function quote() {
    var touch = media('(pointer: coarse)') && !!navigator.share;
    var canInk = !!(w.Highlight && w.CSS && CSS.highlights);
    var pill = el('div', 'mt-quote'), send = el('button', '', T.share), keep = el('button', 'ink', T.keep), said = el('span');
    var chosen = null, timer = 0, leaving = 0, held = false;
    pill.hidden = said.hidden = true;
    pill.setAttribute('role', 'group');
    said.setAttribute('role', 'status');
    send.type = keep.type = 'button';
    pill.appendChild(send);
    if (canInk) pill.appendChild(keep);
    pill.appendChild(said);
    style('::target-text{background:#f8db5a;color:#151515}' +
      '::highlight(' + INK + '){text-decoration-line:underline;text-decoration-color:#f8db5a;text-decoration-thickness:3px;text-decoration-skip-ink:none;text-underline-offset:3px;background-color:rgb(248 219 90/.32)}' +
      // The evening paper is close to gold: the ink gets darker on it.
      'html[data-dusk] .page-content::highlight(' + INK + '),html[data-dusk] .page-content *::highlight(' + INK + '){text-decoration-color:#d39c12;background-color:rgb(248 208 60/.42)}' +
      'html[data-theme=dark] .page-content::highlight(' + INK + '),html[data-theme=dark] .page-content *::highlight(' + INK + '){background-color:rgb(248 219 90/.16)}' +
      '.mt-quote{' + SURFACE + 'position:absolute;z-index:40;display:flex;border-radius:3px;font-size:14px;line-height:1.2;font-weight:600;white-space:nowrap}' +
      '.mt-quote button,.mt-quote span{margin:0;padding:9px 14px;border:0;background:none;color:inherit;font:inherit}' +
      '.mt-quote button{border-radius:3px;cursor:pointer}' +
      '.mt-quote button+button{border-left:1px solid #555;border-radius:0 3px 3px 0}' +
      (AR ? '.mt-quote button+button{border-right:1px solid #555;border-left:0;border-radius:3px 0 0 3px}' : '') +
      '.mt-quote .ink{text-decoration:underline 3px #f8db5a;text-underline-offset:3px}' +
      '.mt-quote[hidden],.mt-quote [hidden]{display:none}' +
      '.mt-quote.low{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom,0px));font-size:16px}' +
      '.mt-quote.low button,.mt-quote.low span{padding:14px 18px}' +
      'html[data-theme=dark] .mt-quote{background:#ebe5db;color:#151515}' +
      'html[data-theme=dark] .mt-quote .ink{text-decoration-color:#a9821a}' +
      '@media print{.mt-quote{display:none}}');
    d.body.appendChild(pill);

    function hide() { clearTimeout(leaving); pill.hidden = true; chosen = null; held = false; }
    function say(text) {
      clearTimeout(leaving);
      send.hidden = keep.hidden = true;
      said.hidden = false;
      said.textContent = text;
      place();
      leaving = setTimeout(hide, 1600);
    }
    function place() {
      if (touch) {
        var cookies = d.querySelector('.cookie-banner'), tall = cookies ? cookies.getBoundingClientRect().height : 0;
        pill.classList.add('low');
        pill.style.bottom = tall ? tall + 12 + 'px' : '';
        return;
      }
      var box = chosen.box;
      pill.style.left = Math.min(Math.max(8, box.x - pill.offsetWidth / 2), root.clientWidth - pill.offsetWidth - 8) + w.pageXOffset + 'px';
      pill.style.top = box.y + 'px';
    }
    function show(next) {
      clearTimeout(leaving);
      chosen = next;
      send.hidden = keep.hidden = pill.hidden = false;
      said.hidden = true;
      said.textContent = '';
      keep.textContent = chosen.item ? T.drop : T.keep;
      place();
    }
    function meets(one, range) {
      var first = one.ranges[0], last = one.ranges[one.ranges.length - 1];
      return first.compareBoundaryPoints(Range.END_TO_START, range) < 0 && last.compareBoundaryPoints(Range.START_TO_END, range) > 0;
    }
    // The selection lies inside a passage already kept. Words are compared, not edges: a triple click
    // ends its selection in the next paragraph.
    function within(range, text) {
      return inked.filter(function (one) { return fold(one.item.text).indexOf(fold(text)) >= 0 && meets(one, range); })[0];
    }
    function look() {
      var selection = w.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) { if (!held) hide(); return; }
      held = false;
      var range = selection.getRangeAt(0);
      var holder = range.commonAncestorContainer;
      holder = holder.nodeType === 1 ? holder : holder.parentElement;
      if (!article.contains(holder)) return hide();
      var parts = passage(range, article);
      if (parts.some(function (line) { return line.block.classList.contains('mt-tr-text'); })) return hide();
      if (!parts.length || !parts[0].block.closest('.post-text') || parts[0].block.closest('.references')) return hide();
      var text = plain(parts.map(function (line) { return line.text.slice(line.from, line.to); }).join(' '));
      if (text.length < 12 || text.length > 1200) return hide();
      var link = directive(parts, article);
      if (!link) return hide();
      var rects = range.getClientRects();
      var box = rects[rects.length - 1] || range.getBoundingClientRect();
      var old = within(range, text);
      show({
        text: old ? old.item.text : text,
        link: old ? old.item.link : MARK + ':~:text=' + link,
        before: plain(parts[0].text.slice(0, parts[0].from)).slice(-40),
        item: old && old.item,
        // A longer passage takes the place of the shorter ones it covers.
        covers: inked.filter(function (one) { return meets(one, range) && fold(text).indexOf(fold(one.item.text)) >= 0; }).map(function (one) { return one.item.at; }),
        box: { x: box.right, y: box.bottom + w.pageYOffset + 10 }
      });
    }
    function later() { clearTimeout(timer); timer = setTimeout(look, 250); }

    d.addEventListener('selectionchange', later);
    // A press on a button must not clear the selection it is about.
    pill.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pill.addEventListener('mousedown', function (e) { e.preventDefault(); });
    send.addEventListener('click', function () {
      if (!chosen) return;
      var words = EN ? '“' + chosen.text + '”' : '« ' + chosen.text + ' »', url = location.origin + location.pathname + chosen.link;
      if (touch) {
        navigator.share({ title: pageTitle(), text: words, url: url }).then(hide, function () {});
        return;
      }
      navigator.clipboard.writeText(words + '\n' + pageTitle() + ', ' + T.by + '\n' + url).then(function () { say(T.copied); }, function () {});
    });
    keep.addEventListener('click', function () {
      if (!chosen) return;
      var all = kept(), item = chosen.item;
      if (item) all = all.filter(function (one) { return one.at !== item.at; });
      else {
        var fresh = { url: location.pathname, title: pageTitle(), text: chosen.text, before: chosen.before, link: chosen.link, at: Date.now() };
        all = all.filter(function (one) { return chosen.covers.indexOf(one.at) < 0; });
        all.unshift(fresh);
      }
      var line = JSON.stringify(all);
      write(INK, all.length ? line : null);
      if (all.length && read(INK) !== line) return say(T.full);
      tap();
      held = true;
      w.getSelection().removeAllRanges();
      d.dispatchEvent(new CustomEvent(INK));
      if (item) hide(); else say(T.kept);
    });
    if (!canInk) return;
    // A tap on a kept passage brings the same bar back.
    article.addEventListener('click', function (e) {
      var selection = w.getSelection();
      if ((selection && !selection.isCollapsed) || e.target.closest('a,button,input,textarea,summary')) return;
      var hit = inked.filter(function (one) {
        return one.ranges.some(function (range) {
          return [].some.call(range.getClientRects(), function (r) {
            return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4;
          });
        });
      })[0];
      if (!hit) { if (held) hide(); return; }
      clearTimeout(timer);
      show({ text: hit.item.text, link: hit.item.link, item: hit.item, box: { x: e.clientX, y: e.clientY + w.pageYOffset + 18 } });
      held = true;
    });
    d.addEventListener('click', function (e) { if (held && !pill.contains(e.target) && !article.contains(e.target)) hide(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && held) hide(); });
    d.addEventListener(INK, ink);
    w.addEventListener('storage', function (e) { if (e.key === INK || e.key === null) ink(); });
    w.addEventListener('pageshow', function (e) { if (e.persisted) ink(); });
    ink();
    // The page's own scripts cut the first letter and lay the pictures out after this one.
    if (d.readyState !== 'complete') w.addEventListener('load', function () { setTimeout(ink, 300); });
  }

  // ── A finished chapter sends one glint across the star in the header ──
  // Finished means read: a chapter crossed in under eight seconds was only passed over.
  function glint() {
    var DWELL = 8000, texts = article.querySelectorAll('.post-text:not(.references)');
    var heads = article.querySelectorAll('.post-text:not(.references) h2');
    // The chapters MoorishArticle.js counts: older articles have theirs one level down.
    if (heads.length < 2) heads = article.querySelectorAll('.post-text:not(.references) h3');
    heads = [].filter.call(heads, function (head) { return head.textContent.trim(); });
    if (heads.length < 2) return;
    var done = {}, now = -1, since = 0, waiting = 0;
    style('.mt-glint{position:absolute;z-index:5;pointer-events:none;background:linear-gradient(115deg,transparent 42%,#fffbe8 50%,transparent 58%) no-repeat;background-size:300% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}@media print{.mt-glint{display:none}}');

    function shine() {
      if (still() || d.visibilityState !== 'visible') return;
      // Asked for each time: beside a chapter's name the header swaps the logo for the short one.
      var seen = [].filter.call(d.querySelectorAll('.nav-logo-link .logo-text,.nav-logo-link [data-glint]'), function (star) { return star.offsetParent && star.complete && star.naturalWidth && +getComputedStyle(star).opacity > 0.1; });
      if (!seen.length) return;
      // A picture used as a mask is asked for again, this time as shared: the light waits for it.
      Promise.all(seen.map(function (star) {
        var copy = new Image();
        copy.crossOrigin = 'anonymous';
        copy.src = star.currentSrc || star.src;
        return copy.decode();
      })).then(function () { sweep(seen); }, function () {});
    }
    function sweep(seen) {
      var left = Math.min.apply(null, seen.map(function (s) { return s.getBoundingClientRect().left; }));
      var right = Math.max.apply(null, seen.map(function (s) { return s.getBoundingClientRect().right; }));
      seen.forEach(function (star) {
        var box = star.getBoundingClientRect(), light = el('i', 'mt-glint');
        var holder = star.offsetParent.getBoundingClientRect();
        light.style.cssText = 'left:' + (left - holder.left) + 'px;top:' + (box.top - holder.top) + 'px;width:' + (right - left) + 'px;height:' + box.height + 'px;' +
          ['-webkit-mask-', 'mask-'].map(function (m) {
            return m + 'image:url("' + (star.currentSrc || star.src) + '");' + m + 'position:' + (box.left - left) + 'px 0;' + m + 'size:' + box.width + 'px ' + box.height + 'px;';
          }).join('');
        light.setAttribute('aria-hidden', 'true');
        star.parentNode.appendChild(light);
        light.animate({ backgroundPosition: ['130% 0', '-30% 0'] }, { duration: 1300, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = function () { light.remove(); };
      });
    }
    function finish(chapter) {
      if (chapter < 0 || done[chapter] || Date.now() - since < DWELL) return;
      done[chapter] = true;
      shine();
    }
    function look() {
      waiting = 0;
      var at = -1, end = texts[texts.length - 1].getBoundingClientRect().bottom;
      heads.forEach(function (head, i) { if (head.offsetParent && head.getBoundingClientRect().top < 130) at = i; });
      if (at === heads.length - 1 && at === now && end < w.innerHeight) finish(at);
      if (at === now) return;
      if (at === now + 1) finish(now);
      now = at;
      since = Date.now();
    }
    w.addEventListener('scroll', function () { if (!waiting) waiting = setTimeout(look, 150); }, { passive: true });
    look();
  }

  // ── A tap that is felt: keeping a piece, changing the light ──
  function feel() {
    d.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-mt-save],.theme-button')) tap(); });
  }

  // ── A link to one of our pieces shows its card before the click ──
  function peek() {
    var card = el('div', 'mt-peek');
    var seen = {}, timer = 0, early = 0, over = null, above = null, refused = null, byKey = false;
    card.setAttribute('popover', 'manual');
    card.setAttribute('aria-hidden', 'true');
    style('.mt-peek{' + SURFACE + 'position:fixed;inset:auto;margin:0;padding:0;width:320px;overflow:hidden;border-radius:4px;pointer-events:none;box-shadow:0 10px 34px #0006;opacity:0;transition:opacity .16s}' +
      '.mt-peek.in{opacity:1}' +
      '.mt-peek .pic{overflow:hidden;aspect-ratio:16/9}' +
      '.mt-peek img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .25s}.mt-peek img.in{opacity:1}' +
      '.mt-peek i{display:block;height:12px;margin:9px 16px 0;border-radius:3px}.mt-peek i.big{height:20px;margin-top:16px}.mt-peek i.big+i.big{margin-top:8px}.mt-peek i:last-child{margin-bottom:20px}' +
      '.mt-peek .wait{background:var(--mt-skel,rgba(127,127,127,.18))}.mt-peek i{animation:mt-peek-wait 1.1s ease-in-out .3s infinite alternate}' +
      '@keyframes mt-peek-wait{to{opacity:.45}}@media(prefers-reduced-motion:reduce){.mt-peek i{animation:none}}' +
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
        seen[key] = fetch('/app-api/v1/item/' + piece[2] + '/' + piece[3] + '?locale=' + (piece[1] ? piece[1].slice(1) : 'fr'))
          .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (item) { if (AR && item.locale !== 'ar') throw new Error('no Arabic edition'); return item; });
        seen[key].catch(function () { delete seen[key]; });
      }
      return seen[key];
    }
    function place(link) {
      var box = link.getClientRects()[0];
      if (!box) return;
      var high = card.offsetHeight, room = w.innerHeight - box.bottom;
      card.style.left = Math.max(8, Math.min(AR ? box.right - card.offsetWidth : box.left, root.clientWidth - card.offsetWidth - 8)) + 'px';
      // Above its link the card hangs from its foot, so it can grow without covering the line.
      if (above === null) above = room < high + 16 && box.top > high + 16;
      card.style.top = above ? 'auto' : box.bottom + 10 + 'px';
      card.style.bottom = above ? w.innerHeight - box.top + 10 + 'px' : 'auto';
    }
    function hide() {
      clearTimeout(timer);
      clearTimeout(early);
      over = above = null;
      byKey = false;
      card.classList.remove('in');
      if (card.matches(':popover-open')) card.hidePopover();
    }
    function open(link) {
      if (!card.matches(':popover-open')) card.showPopover();
      place(link);
      card.classList.add('in');
    }
    function outline() {
      card.textContent = '';
      card.appendChild(el('div', 'pic wait'));
      ['94%', '58%', '90%', '86%', '89%', '52%'].forEach(function (width, n) {
        var line = el('i', n < 2 ? 'wait big' : 'wait');
        line.style.width = 'calc(' + width + ' - 32px)';
        card.appendChild(line);
      });
    }
    function fill(item) {
      card.textContent = '';
      if (item.hero && item.hero.url) {
        var frame = el('div', 'pic wait'), img = el('img');
        img.alt = '';
        img.onload = function () { frame.classList.remove('wait'); img.classList.add('in'); };
        // Older pictures have no small copy.
        img.onerror = function () {
          img.onerror = function () { frame.remove(); };
          img.src = item.hero.url;
        };
        img.src = '/media/800/' + item.hero.url.split('/').pop();
        frame.appendChild(img);
        card.appendChild(frame);
      }
      card.appendChild(el('b', '', item.title));
      card.appendChild(el('span', '', item.summary || ''));
    }
    function show(hit) {
      if (over === hit.link) return;
      hide();
      over = hit.link;
      early = setTimeout(function () { data(hit.piece).catch(function () {}); }, 120);
      timer = setTimeout(function () {
        var full = false;
        data(hit.piece).then(function (item) {
          if (over !== hit.link) return;
          if (!item.title) throw new Error('empty');
          full = true;
          fill(item);
          open(hit.link);
        }).catch(function () {
          if (over !== hit.link) return;
          refused = hit.link;
          hide();
        });
        // A piece already fetched fills the card first: the outline is only for a real wait.
        setTimeout(function () {
          if (full || over !== hit.link) return;
          outline();
          open(hit.link);
        }, 30);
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
      if (!hit || !hit.link.matches(':focus-visible')) return;
      show(hit);
      byKey = true;
    });
    article.addEventListener('focusout', hide);
    // Reaching a link with Tab scrolls the page to it: that card follows its link.
    w.addEventListener('scroll', function () {
      if (!byKey) hide();
      else if (over && card.matches(':popover-open')) { above = null; place(over); }
    }, { passive: true });
    w.addEventListener('pagehide', hide);
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { refused = over; hide(); } });
  }

  // ── Day and night open like a circle from the button ──
  function reveal() {
    var passing = false, current = null, pressed;
    // Safari, and Firefox before 161, leave backdrop blur out of the pictures a transition is made of.
    // The header gets its own, and the blur is drawn live behind it.
    style('html.mt-reveal::view-transition-group(*){animation:none}' +
      'html.mt-reveal::view-transition-old(*),html.mt-reveal::view-transition-new(*){animation:none;mix-blend-mode:normal}' +
      'html.mt-reveal .navgoat{view-transition-name:mt-nav!important}' +
      'html.mt-reveal::view-transition-group(mt-nav){z-index:1;-webkit-backdrop-filter:var(--mt-nav-blur,none);backdrop-filter:var(--mt-nav-blur,none)}' +
      // The reading line and its chapter cuts lie over the header.
      'html.mt-reveal .progress-bar{view-transition-name:mt-line!important}html.mt-reveal .mt-cuts{view-transition-name:mt-cuts!important}' +
      'html.mt-reveal::view-transition-group(mt-line){z-index:2}html.mt-reveal::view-transition-group(mt-cuts){z-index:3}' +
      'html.mt-reveal::view-transition-old(mt-line),html.mt-reveal::view-transition-old(mt-cuts){display:none}');
    function settle() {
      root.classList.remove('mt-reveal');
      root.style.removeProperty('--mt-nav-blur');
      if (!root.getAttribute('style')) root.removeAttribute('style');
    }
    function around(x, y, r) {
      return 'path(evenodd,"M-9999 -9999H9999V9999H-9999Z M' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z")';
    }
    // The browser on an iPhone or iPad cuts a transition's pictures at its floating bars (WebKit bug 330927), so the
    // article goes black behind them. The page itself changes colour there. The installed site has no bars.
    var live = onApplePhone() && !navigator.standalone, fading = [];
    var COLOURS = ['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'fill', 'stroke'];
    if (live) style('html.mt-swap,html.mt-swap *{transition:none!important}');
    function colours(el) {
      var now = getComputedStyle(el);
      return COLOURS.map(function (name) { return now[name]; });
    }
    function fade() {
      var seen = [root].concat([].filter.call(d.body.querySelectorAll('*'), function (el) {
        var at = el.getBoundingClientRect();
        return at.width && at.height && at.bottom > -200 && at.top < w.innerHeight + 200;
      }), d.body);
      var was = seen.map(colours);
      fading.forEach(function (one) { one.cancel(); });
      fading = [];
      root.classList.add('mt-swap');
      change();
      var is = seen.map(colours);
      root.classList.remove('mt-swap');
      seen.forEach(function (el, i) {
        var from = {}, to = {}, moved = false;
        COLOURS.forEach(function (name, j) {
          if (was[i][j] === is[i][j]) return;
          from[name] = was[i][j];
          to[name] = is[i][j];
          moved = true;
        });
        if (moved) fading.push(el.animate([from, to], { duration: 320, easing: 'ease' }));
      });
    }
    function change() {
      passing = true;
      // Not click(): a key or VoiceOver press is itself a click() in progress, and a second one inside it is ignored.
      try { pressed.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } finally { passing = false; }
    }
    w.addEventListener('click', function (e) {
      if (passing) return;
      var button = e.target.closest && e.target.closest('.theme-button');
      // While the circle opens, a click lands on the picture of the page, not on the button.
      if (!button && root.classList.contains('mt-reveal')) button = [].filter.call(d.querySelectorAll('.theme-button'), function (one) {
        var at = one.getBoundingClientRect();
        return at.width && e.clientX >= at.left && e.clientX <= at.right && e.clientY >= at.top && e.clientY <= at.bottom;
      })[0];
      if (!button || still()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      pressed = button;
      if (live) { fade(); return; }
      var box = button.getBoundingClientRect();
      var x = box.width ? box.left + box.width / 2 : w.innerWidth / 2;
      var y = box.width ? box.top + box.height / 2 : 0;
      var far = Math.hypot(Math.max(x, w.innerWidth - x), Math.max(y, w.innerHeight - y));
      var was = root.getAttribute('data-theme'), same = false, move;
      var bar = d.querySelector('.navgoat'), look = bar && getComputedStyle(bar);
      if (look) root.style.setProperty('--mt-nav-blur', look.backdropFilter || look.webkitBackdropFilter || 'none');
      root.classList.add('mt-reveal');
      try {
        move = d.startViewTransition(function () {
          change();
          same = root.getAttribute('data-theme') === was;
        });
      } catch (x) {
        settle();
        change();
        return;
      }
      current = move;
      function end() { if (current === move) settle(); }
      move.updateCallbackDone.then(function () { if (same) move.skipTransition(); }, function () {});
      move.ready.then(function () {
        if (same) return;
        function open(part, from, to) {
          root.animate({ clipPath: [from, to] },
            { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both', pseudoElement: '::view-transition-' + part });
        }
        function circle(r, left, top) { return 'circle(' + r + 'px at ' + (x - left) + 'px ' + (y - top) + 'px)'; }
        open('new(root)', circle(0, 0, 0), circle(far, 0, 0));
        if (!bar) return;
        var at = bar.getBoundingClientRect();
        open('new(mt-nav)', circle(0, at.left, at.top), circle(far, at.left, at.top));
        // Both headers are see-through: the old one leaves where the new one arrives, a pixel later so no gap shows.
        open('old(mt-nav)', around(x - at.left, y - at.top, .01), around(x - at.left, y - at.top, far - 1));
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
    function save() { return d.querySelector('[data-mt-save]'); }

    var said = null, fade = 0, pressed = false;
    function say(text) {
      if (!said) {
        said = el('div', 'mt-said');
        said.setAttribute('role', 'status');
        style('.mt-said{' + SURFACE + 'position:fixed;z-index:950;left:50%;bottom:32px;transform:translateX(-50%);padding:12px 18px;border-radius:3px;font-size:15px;line-height:1.3}.mt-said:empty,.mt-said[hidden]{display:none}@media print{.mt-said{display:none}}');
        d.body.appendChild(said);
      }
      said.hidden = false;
      said.textContent = text;
      clearTimeout(fade);
      fade = setTimeout(function () { said.hidden = true; }, 2500);
    }
    d.addEventListener('mt-saved', function (e) {
      if (pressed) say(e.detail);
      pressed = false;
    });

    function build() {
      style('.mt-keys{' + SURFACE + 'width:min(420px,calc(100vw - 32px));padding:24px;border-radius:4px;font-size:16px;line-height:1.4}' +
        '.mt-keys::backdrop{background:#0009}' +
        '.mt-keys h2{margin:0 0 16px;text-transform:none;font:700 22px/1.2 var(--_tokens---font-title,serif);color:#fff}' +
        '.mt-keys dl{display:grid;grid-template-columns:auto 1fr;gap:12px 16px;margin:0 0 18px;align-items:center}' +
        '.mt-keys dt,.mt-keys dd{margin:0}' +
        '.mt-keys kbd{display:inline-block;min-width:30px;padding:4px 8px;text-align:center;border:1px solid #6a6a6a;border-radius:3px;font-family:inherit;font-size:15px;font-weight:600;line-height:1.2}' +
        '.mt-keys label{display:flex;gap:10px;align-items:center;margin:0 0 8px;font-family:inherit;font-size:16px;font-weight:600;line-height:1.3;letter-spacing:0;text-transform:none;color:#fff;cursor:pointer}' +
        '.mt-keys input{width:20px;height:20px;margin:0;accent-color:#1d7bbc}' +
        '.mt-keys p{margin:0 0 18px;font-size:14px;color:#d4d4d4}' +
        '.mt-keys button{background:#fff;color:#151515;border:0;border-radius:3px;padding:10px 16px;font-family:inherit;font-size:15px;font-weight:600;line-height:1.2;cursor:pointer}');
      box = el('dialog', 'mt-keys');
      var title = el('h2', '', T.keys);
      title.id = 'mt-keys-title';
      box.setAttribute('aria-labelledby', title.id);
      box.appendChild(title);
      var list = el('dl');
      [['/', T.search, seenBox(search())], ['S', T.save, !!save()], ['T', T.look, seenBox(theme())], ['?', T.list, true]].forEach(function (row) {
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
      openDialog(box);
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
        input.focus({ preventScroll: true });
      } else if (e.key === 's' || e.key === 'S') {
        if (!save() || save().disabled) return;
        e.preventDefault();
        pressed = true;
        setTimeout(function () { pressed = false; }, 20000);
        save().click();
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

  // ── The printed piece: masthead, cover, author, address, copyright ──
  function sheet() {
    var PICTURES = '.post-text img,.mt-gallery img,.news-lead-image';
    var added = [], ready = false, waiting = false;
    var logo = new Image(), cover = null;

    function pictures() { return [].slice.call(article.querySelectorAll(PICTURES)); }
    function here(img) { return img.complete && img.naturalWidth > 0; }
    function add(node, parent, first) {
      parent.insertBefore(node, first || null);
      added.push(node);
      return node;
    }
    // Both are small or already on the page, and must be decoded before the print dialog opens.
    function prepare() {
      if (ready) return;
      ready = true;
      if (d.fonts && d.fonts.load) ['400', '600'].forEach(function (weight) { d.fonts.load(weight + ' 12px "MT News"').catch(function () {}); });
      logo.src = '/pwa/native/logo.svg';
      logo.alt = 'The Moorish Times';
      var hero = d.querySelector('.hero-image.article-photo');
      var url = hero && /url\((["']?)(.+?)\1\)/.exec(w.getComputedStyle(hero).backgroundImage);
      if (!url) return;
      cover = new Image();
      cover.alt = '';
      cover.className = 'mt-print-cover';
      cover.src = url[2];
    }
    if (d.readyState === 'complete') setTimeout(prepare, 1500);
    else w.addEventListener('load', function () { setTimeout(prepare, 1500); });

    function css(text) { return '"' + text.replace(/["\\]/g, '\\$&').replace(/\n/g, ' ') + '"'; }

    function dress() {
      if (added.length) return;
      var title = pageTitle();
      var author = d.querySelector('.hero-byline-row a:not(.w-condition-invisible) .post-hero-author');
      var address = location.host + location.pathname;
      var year = new Date().getFullYear();
      var intro = d.querySelector('.hero-intro') || d.querySelector('.news-intro');

      var head = el('div', 'mt-print-head');
      if (here(logo)) head.appendChild(logo);
      else head.appendChild(el('b', '', 'The Moorish Times'));
      head.appendChild(el('span', '', location.host));
      if (intro) {
        add(head, intro, intro.firstChild);
        var labels = [].map.call(d.querySelectorAll('.hero-meta-row > a, .hero-meta-row > .article-date'), function (a) { return a.offsetWidth ? clean(a.textContent) : ''; })
          .filter(function (text, i, all) { return text && all.indexOf(text) === i; });
        if (labels.length) add(el('div', 'mt-print-section', labels.join(AR ? '، ' : ', ')), intro, head.nextSibling);
        var date = d.querySelector('.hero-byline-row .article-date');
        if (author || date) {
          var byline = el('div', 'mt-print-byline', author ? (AR ? 'بقلم ' : EN ? 'By ' : 'Par ') + clean(author.textContent) : '');
          if (date) byline.appendChild(el('span', '', (author ? (AR ? '،\u200f ' : ', ') : '') + (/\d{1,2}(?:\/\d{1,2}\/| [\u0621-\u064a]+ )\d{4}/.exec(date.textContent) || [''])[0]));
          add(byline, intro);
        }
        if (cover && here(cover)) add(cover, intro);
      }

      var foot = el('div', 'mt-print-line');
      foot.appendChild(el('b', '', title));
      var place = el('p');
      if (author) place.appendChild(d.createTextNode(clean(author.textContent) + (AR ? '،\u200f ' : ', ')));
      place.appendChild(el('i', '', 'The Moorish Times'));
      place.appendChild(d.createTextNode('. '));
      var link = el('a', '', address);
      link.href = location.origin + location.pathname;
      place.appendChild(link);
      foot.appendChild(place);
      foot.appendChild(el('p', '', '© ' + year + ' The Moorish Times. ' + (AR ? 'جميع الحقوق محفوظة.' : EN ? 'All rights reserved.' : 'Tous droits réservés.')));
      add(foot, article);

      var pages = el('style');
      pages.media = 'print';
      pages.textContent = '@page{@top-left{content:"The Moorish Times"}@top-right{content:' + css(title.length > 70 ? title.slice(0, 68).replace(/\s+\S*$/, '') + '…' : title) + '}' +
        '@bottom-left{content:' + css('© ' + year + ' The Moorish Times') + '}@bottom-right{content:counter(page)" / "counter(pages)}}' +
        '@page:first{@top-left{content:none}@top-right{content:none}}';
      add(pages, d.head);

      [].forEach.call(article.querySelectorAll('.mt-gallery__item img'), function (img) {
        if (clean(img.alt)) add(el('figcaption', '', clean(img.alt)), img.closest('.mt-gallery__item'));
      });
      var landscapes = 0;
      pictures().forEach(function (img) {
        // A picture that has not arrived would leave a hole with a caption under it.
        var box = img.closest('figure') || img;
        if (!here(img)) box.classList.add('mt-print-skip');
        // One landscape picture in three runs across the page, the others sit in their column.
        else if (img.closest('.post-text') && !img.closest('.mt-wrap') && img.naturalWidth > img.naturalHeight * 1.15 && landscapes++ % 3 === 0) box.classList.add('mt-print-wide');
      });
    }
    function undress() {
      added.forEach(function (node) { node.remove(); });
      added = [];
      ['mt-print-skip', 'mt-print-wide'].forEach(function (name) {
        [].forEach.call(d.querySelectorAll('.' + name), function (node) { node.classList.remove(name); });
      });
    }
    w.addEventListener('beforeprint', dress);
    w.addEventListener('afterprint', undress);

    // Browsers store a WebP picture unpacked in a PDF, a JPEG as it is: 37 MB against 6 on a long article.
    var swapped = [];
    var turn = 0;
    function lighten(img, mine) {
      var from = img.currentSrc || img.src;
      if (!from || /^(blob|data):/.test(from) || /\.svg($|\?)/.test(from)) return Promise.resolve();
      return fetch(from, { mode: 'cors' }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.blob();
      }).then(function (blob) { return createImageBitmap(blob); }).then(function (map) {
        var scale = Math.min(1, 1500 / Math.max(map.width, map.height));
        var canvas = el('canvas');
        canvas.width = Math.round(map.width * scale);
        canvas.height = Math.round(map.height * scale);
        var pen = canvas.getContext('2d');
        pen.fillStyle = '#fff';
        pen.fillRect(0, 0, canvas.width, canvas.height);
        pen.drawImage(map, 0, 0, canvas.width, canvas.height);
        map.close();
        return new Promise(function (done) { canvas.toBlob(done, 'image/jpeg', 0.86); });
      }).then(function (jpeg) {
        if (!jpeg || !waiting || mine !== turn || swapped.some(function (was) { return was.img === img; })) return;
        var url = URL.createObjectURL(jpeg);
        swapped.push({ img: img, src: img.getAttribute('src'), srcset: img.getAttribute('srcset'), url: url });
        img.removeAttribute('srcset');
        return new Promise(function (done) {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          img.src = url;
        });
      }).catch(function () {});
    }
    function restore() {
      swapped.forEach(function (was) {
        if (was.srcset !== null) was.img.setAttribute('srcset', was.srcset);
        was.img.src = was.src;
        URL.revokeObjectURL(was.url);
      });
      swapped = [];
    }
    w.addEventListener('afterprint', restore);

    function arrive(img) {
      if (img.complete) return Promise.resolve();
      return new Promise(function (done) {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        img.loading = 'eager';
      });
    }

    // The shortcut leaves time to fetch every picture, eight seconds at most.
    d.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'p') return;
      e.preventDefault();
      if (waiting) return;
      waiting = true;
      var mine = ++turn;
      prepare();
      var note = el('div', 'mt-print-note', T.sheet);
      note.setAttribute('role', 'status');
      d.body.appendChild(note);
      var all = pictures().concat(cover || []).map(function (img) {
        return arrive(img).then(function () { return lighten(img, mine); });
      });
      Promise.race([Promise.all(all.concat(arrive(logo))), new Promise(function (done) { setTimeout(done, 8000); })]).then(function () {
        waiting = false;
        note.remove();
        w.print();
      });
    });
    style('.mt-print-note{' + SURFACE + 'position:fixed;z-index:950;left:50%;bottom:32px;transform:translateX(-50%);padding:12px 18px;border-radius:3px;font-size:15px;line-height:1.3}@media print{.mt-print-note{display:none}}');
  }

  // ── The text follows the size chosen in the phone's or the browser's settings ──
  // The page is set in pixels, so each reading size is multiplied by the reader's own ratio.
  function textRatio() {
    var probe = el('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;font-size:medium;width:calc(1000px*env(preferred-text-scale,1))';
    d.body.appendChild(probe);
    var ratio = parseFloat(getComputedStyle(probe).fontSize) / 16 * (probe.offsetWidth / 1000 || 1);
    // 17 px is the iPhone's and the iPad's own body size before anyone changes it.
    if (navigator.maxTouchPoints > 1 && w.CSS && CSS.supports('font', '-apple-system-body')) {
      probe.style.font = '-apple-system-body';
      ratio = parseFloat(getComputedStyle(probe).fontSize) / 17;
    }
    probe.remove();
    return Math.min(2, Math.max(0.85, ratio || 1));
  }
  function textSize() {
    var SIZED = [
      '.post-text:not(.references) p:not(.mt-quote-source)', '.post-text li', '.post-text h2', '.post-text h3', '.post-text h4',
      '.post-text blockquote', '.post-text figcaption', '.post-text .mt-quote-source', '.references li', '.headline-paragraph.standfirst',
      '.mt-contents li b', '.mt-contents li span', '.mt-app-line', '.passage-first', '.passage-rest'
    ];
    var sheet = el('style');
    sheet.media = 'screen';
    d.head.appendChild(sheet);
    var width = 0, applied = 1, later = 0;
    function fit(again) {
      var ratio = textRatio();
      if (again !== true && w.innerWidth === width && ratio === applied) return;
      width = w.innerWidth;
      applied = ratio;
      sheet.textContent = '';
      if (Math.abs(ratio - 1) < 0.03) return;
      sheet.textContent = SIZED.map(function (selector) {
        var node = article.querySelector(selector) || d.querySelector(selector);
        if (!node) return '';
        var now = getComputedStyle(node);
        var size = parseFloat(now.fontSize), line = parseFloat(now.lineHeight) || size * 1.5;
        return selector + '{font-size:' + (size * ratio).toFixed(2) + 'px!important;line-height:' + (line * ratio).toFixed(2) + 'px!important}';
      }).join('') + (ratio > 1.25 ? '.post-text p,.post-text li{text-align:start!important;hyphens:auto}' : '');
    }
    fit();
    w.addEventListener('resize', fit);
    // The contents list, the quote sources and the lines at the end are added by other scripts.
    if (applied !== 1 && 'MutationObserver' in w) {
      new MutationObserver(function () {
        clearTimeout(later);
        later = setTimeout(fit, 120, true);
      }).observe(article, { childList: true, subtree: true });
    }
    d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'visible') fit(); });
  }

  // ── A map or a photo stays in its own window beside the text ──
  function aside() {
    var pip = w.documentPictureInPicture;
    style('.mt-aside{' + SURFACE + 'position:absolute;top:10px;right:10px;display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;border-radius:3px;opacity:0;cursor:pointer;transition:opacity .15s}' +
      '.mt-aside svg{width:20px;height:20px}figure:hover>.mt-aside,.mt-aside:focus-visible{opacity:.92}.mt-aside:focus-visible{outline:2px solid #f8db5a;outline-offset:2px}@media print{.mt-aside{display:none}}');
    var ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 16H3V4h14v4"/><path d="M11 11h6v5h-6z" fill="currentColor"/></svg>';

    function open(img, figure) {
      var ratio = (img.naturalWidth / img.naturalHeight) || 1.5;
      var width = Math.round(Math.min(560, Math.max(320, 420 * Math.sqrt(ratio))));
      var words = figure.querySelector('figcaption');
      pip.requestWindow({ width: width, height: Math.round(width / ratio) + (words ? 64 : 0) }).then(function (win) {
        var page = win.document;
        page.documentElement.lang = root.lang;
        page.documentElement.dir = root.dir;
        page.title = 'The Moorish Times';
        var css = page.createElement('style');
        css.textContent = 'html,body{height:100%;margin:0;background:#151515;color:#ebe5db}body{display:flex;flex-direction:column}img{flex:1;min-height:0;width:100%;object-fit:contain}p{margin:0;padding:9px 14px 11px;font:13px/1.45 system-ui,sans-serif;max-height:4.4em;overflow:auto}';
        page.head.appendChild(css);
        var copy = page.createElement('img');
        copy.src = img.currentSrc || img.src;
        copy.alt = img.alt;
        page.body.appendChild(copy);
        if (words) {
          var line = page.createElement('p');
          line.textContent = clean(words.textContent);
          page.body.appendChild(line);
        }
      }).catch(function () { /* the browser refused the window: the page is unchanged */ });
    }
    [].forEach.call(article.querySelectorAll('.post-text figure'), function (figure) {
      var img = figure.querySelector('img');
      if (!img) return;
      var go = el('button', 'mt-aside');
      go.type = 'button';
      go.title = T.aside;
      go.setAttribute('aria-label', T.aside);
      go.innerHTML = ICON;
      go.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        open(img, figure);
      });
      if (getComputedStyle(figure).position === 'static') figure.style.position = 'relative';
      figure.appendChild(go);
    });
  }

  // ── The next piece is prepared while the pointer rests on its link ──
  function ahead() {
    var link = navigator.connection;
    if (link && (link.saveData || /2g/.test(link.effectiveType || ''))) return;
    var rules = el('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({
      prerender: [{
        where: { and: [
          { href_matches: ['/articles/*', '/news/*', '/en/articles/*', '/en/news/*'].concat(AR ? '/ar/articles/*' : []) },
          { not: { href_matches: '/*\\?(.+)' } },
          { not: { selector_matches: '[target=_blank],[download],[rel~=nofollow]' } }
        ] },
        eagerness: 'moderate'
      }]
    });
    d.head.appendChild(rules);
  }

  // ── The face the site shows once added to a Home Screen or a Dock ──
  // An iPhone or iPad copies the icon, the name, the opening screen and the clock setting once,
  // when the reader adds the site, and never reads them again.
  function meta(name, content) {
    var tag = d.querySelector('meta[name="' + name + '"]');
    if (!tag) {
      tag = el('meta');
      tag.setAttribute('name', name);
      d.head.appendChild(tag);
    }
    tag.setAttribute('content', content);
  }
  function face() {
    var icon = d.querySelector('link[rel="apple-touch-icon"]');
    if (!icon) {
      icon = el('link');
      d.head.appendChild(icon);
    }
    icon.setAttribute('rel', 'apple-touch-icon');
    icon.setAttribute('sizes', '180x180');
    icon.setAttribute('href', '/pwa/icons/apple-touch-180-v5.png');
    meta('apple-mobile-web-app-title', 'Moorish Times');
  }
  function onApplePhone() { return typeof navigator.standalone === 'boolean' && navigator.maxTouchPoints > 1; }
  function opening() {
    meta('apple-mobile-web-app-capable', 'yes');
    meta('apple-mobile-web-app-status-bar-style', 'black-translucent');
    // The picture must match the screen to the pixel. A screen with no file gets the plain opening.
    var ratio = w.devicePixelRatio || 1;
    var a = Math.round(Math.min(w.screen.width, w.screen.height) * ratio);
    var b = Math.round(Math.max(w.screen.width, w.screen.height) * ratio);
    [[a, b, 'portrait'], [b, a, 'landscape']].forEach(function (size) {
      var link = el('link');
      link.setAttribute('rel', 'apple-touch-startup-image');
      link.setAttribute('media', '(orientation: ' + size[2] + ')');
      link.setAttribute('href', '/pwa/icons/open-' + size[0] + 'x' + size[1] + '.png');
      d.head.appendChild(link);
    });
  }

  // ── The page runs behind the clock, under a blur that grows towards the top edge ──
  // The system draws the clock and the battery in white on every page. The menu bar grows up to the
  // edge, and three blurs under it add up on the way there, with an ink tint: no edge shows, and the
  // photo keeps its colours. On a white bar the tint goes over the bar, behind the clock only.
  function clock() {
    var view = d.querySelector('meta[name="viewport"]');
    if (view && !/viewport-fit/.test(view.content)) view.content += ', viewport-fit=cover';
    root.classList.add('mt-clock');
    var TOP = 'env(safe-area-inset-top,0px)', FOOT = 'env(safe-area-inset-bottom,0px)';
    var LEFT = 'env(safe-area-inset-left,0px)', RIGHT = 'env(safe-area-inset-right,0px)';
    var BAR = 'calc(var(--mt-bar) + ' + TOP + ')';
    style('.mt-clock{--mt-bar:70px;--mt-bar-side:10px}@media (min-width:768px){.mt-clock{--mt-bar:90px;--mt-bar-side:20px}}' +
      '.mt-clock .navgoat{box-sizing:border-box;height:' + BAR + ';padding:calc(10px + ' + TOP + ') calc(var(--mt-bar-side) + ' + RIGHT + ') 0 calc(var(--mt-bar-side) + ' + LEFT + ')}' +
      '@media (max-width:991px){.mt-clock .nav-menu{padding-top:calc(var(--mt-bar) + 14px + ' + TOP + ');padding-bottom:calc(36px + ' + FOOT + ')}}' +
      '.mt-haze{position:fixed;inset:0 0 auto;height:' + BAR + ';z-index:2021;pointer-events:none}' +
      '.mt-haze i{position:absolute;inset:0 0 auto;height:100%;transition:opacity .25s}' +
      '.mt-haze i:nth-child(1){--b:6px;--m:linear-gradient(#000 45%,#0000 95%)}' +
      '.mt-haze i:nth-child(2){--b:12px;--m:linear-gradient(#000 25%,#0000 75%)}' +
      '.mt-haze i:nth-child(3){--b:24px;--m:linear-gradient(#000 10%,#0000 58%)}' +
      '.mt-haze i:nth-child(-n+3){-webkit-backdrop-filter:blur(var(--b));backdrop-filter:blur(var(--b));-webkit-mask-image:var(--m);mask-image:var(--m)}' +
      '.mt-haze i:nth-child(4){background:linear-gradient(#1515158c,#15151573 22%,#1515154d 42%,#1515151f 66%,#15151500)}' +
      '.mt-haze.mt-off i{opacity:0}@media print{.mt-haze{display:none}}' +
      '.mt-haze.mt-on-light{z-index:2023;height:calc(' + TOP + ' + 8px)}.mt-haze.mt-on-light i:nth-child(-n+3){display:none}' +
      '.mt-haze.mt-on-light i:nth-child(4){background:linear-gradient(#151515d9,#151515c7 62%,#15151566 84%,#15151500)}' +
      // In a tab an article's photo starts under the menu bar; here it starts at the very top.
      '@media (max-width:991px){.mt-clock:not(:has(.grand-format:not(.w-condition-invisible))) .hero-background.article-photo{margin-top:0;aspect-ratio:auto;height:calc(66.67vw + var(--mt-bar));max-height:calc(64svh + var(--mt-bar))}}' +
      '.mt-clock .progress-bar,.mt-clock .mt-cuts,.mt-clock .mt-day{top:' + BAR + '}' +
      '.mt-clock .mt-chapters{top:calc(var(--mt-bar) + 8px + ' + TOP + ')}' +
      '.mt-clock main,.mt-clock footer,.mt-clock .post-huge .post-v4-info{border-left:' + LEFT + ' solid transparent;border-right:' + RIGHT + ' solid transparent}' +
      // A photo runs up behind the clock. Words that start right under the menu bar move down.
      '.mt-clock ' + (/^(\/(?:en|ar))?\/search\/?$/.test(location.pathname) ? 'main' : 'main:not(:has(.home-cover,.hero-image))') + '{padding-top:' + TOP + '}' +
      '.mt-clock .contact-hero>.container,.mt-clock .all-articles-hero>.page-mini-title{border-top:' + TOP + ' solid transparent}' +
      '.mt-clock .home-cover-mast{margin-top:' + TOP + '}' +
      '@media (max-width:767px){.mt-clock .cookie-banner{padding-bottom:calc(8px + ' + FOOT + ')}}' +
      '.mt-clock .up-button{bottom:calc(16px + ' + FOOT + ')}');
    var bar = d.querySelector('.navgoat');
    if (!bar || !w.ResizeObserver) return;
    var probe = el('div'), haze = el('div', 'mt-haze mt-off'), top = 0, waiting = false;
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:' + TOP;
    bar.appendChild(probe);
    haze.setAttribute('aria-hidden', 'true');
    for (var n = 0; n < 4; n++) haze.appendChild(el('i'));
    d.body.appendChild(haze);
    function shade() {
      waiting = false;
      var paint = (getComputedStyle(bar).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      var cover = paint.length > 3 ? paint[3] : 1;
      var light = cover > 0.3 && paint[0] + paint[1] + paint[2] > 384;
      haze.classList.toggle('mt-on-light', light);
      haze.classList.toggle('mt-off', !top || (!light && cover > 0.9));
    }
    function soon() {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(shade);
    }
    function place() {
      top = probe.offsetHeight;
      soon();
    }
    new ResizeObserver(place).observe(probe);
    w.addEventListener('resize', place);
    w.addEventListener('scroll', soon, { passive: true });
    bar.addEventListener('transitionend', soon);
    w.addEventListener('pageshow', soon);
    new MutationObserver(soon).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    place();
  }

  // Larger features live in their own file, fetched only by the browsers that can run them.
  function part(name) {
    return function () {
      var script = el('script');
      script.src = '/pwa/native/' + name + '.js';
      script.setAttribute('data-cfasync', 'false');
      d.head.appendChild(script);
    };
  }

  // ── A screen that folds like a book: the text on one side, its pictures on the other ──
  // The file is fetched the first time the screen is held half open.
  function facing() {
    var book = w.matchMedia('(horizontal-viewport-segments: 2)');
    var bring = part('facing');
    if (book.matches) return bring();
    book.addEventListener('change', bring, { once: true });
  }

  // ── The search answers while the reader types ──
  function find() {
    var bring = part('search');
    if (d.querySelector('.search-results-content')) return bring();
    function first(e) {
      // Opening the menu is early enough for the file to land before the keyboard rises.
      if (e.target.name !== 'query' && !(e.type === 'pointerdown' && e.target.closest('.menu-button'))) return;
      d.removeEventListener('focusin', first);
      d.removeEventListener('pointerdown', first);
      bring();
    }
    d.addEventListener('focusin', first);
    d.addEventListener('pointerdown', first);
    if (d.activeElement && d.activeElement.name === 'query') first({ target: d.activeElement });
  }

  // ── A field stays where the reader touched it ──
  // An iPhone or iPad recentres a field when its keyboard rises, even one already in full view, and
  // drags the page to do it. A focus that asks for no scroll is left alone. The boxes this covers sit
  // in the fixed header and menu; on a phone held sideways, the menu itself brings its box back into view.
  function steady() {
    d.addEventListener('mousedown', function (e) {
      var field = e.target;
      if (e.button || field.name !== 'query' || field === d.activeElement || !field.closest('.navgoat')) return;
      e.preventDefault();
      field.focus({ preventScroll: true });
    });
    // The comment form lives in Disqus's own page, and its small text makes the browser zoom in on it.
    // Safari still lets fingers zoom past this limit; browsers inside other apps do not, so they keep theirs.
    // The site installed on the home screen takes the limit too, until its next page.
    d.addEventListener('click', function (e) {
      var view = d.querySelector('meta[name="viewport"]');
      if (!view || !e.target.closest || !e.target.closest('.mt-disqus-show')) return;
      if (navigator.standalone || /Version\/\S+ .*Safari\//.test(navigator.userAgent)) {
        if (!/maximum-scale/.test(view.content)) view.content += ', maximum-scale=1';
      }
    });
  }

  // ── The phone menu keeps the page still behind it, and its last line above the keyboard ──
  function menu() {
    var sheet = d.querySelector('.navgoat .nav-menu'), view = w.visualViewport;
    style('@media(max-width:991px){html:has(.navgoat .nav-menu.w--open){overflow:hidden}.navgoat .nav-menu{overscroll-behavior:contain}.mt-tight .navgoat :is(.menu-button,.nav-tools){visibility:hidden}}');
    function fit() {
      var hidden = Math.round(w.innerHeight - view.height * view.scale);
      var typing = hidden > 120 && sheet.contains(d.activeElement);
      sheet.style.paddingBottom = typing ? hidden + 24 + 'px' : '';
      // On a phone held sideways the keyboard leaves room for the box alone, so the bar steps aside.
      root.classList.toggle('mt-tight', typing && view.height < 220);
      if (!typing) return;
      var under = d.activeElement.getBoundingClientRect().bottom + 12 - view.offsetTop - view.height;
      if (under > 0) sheet.scrollTop += under;
    }
    view.addEventListener('resize', fit);
  }

  // ── The dates of Moroccan history, in the reader's own calendar ──
  function days() {
    var passage = d.querySelector('.passage'), box = null;
    var feed = 'moorishtimes.com' + (EN ? '/en/feeds/on-this-day.ics' : '/feeds/ce-jour-la.ics');
    style('.mt-days{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:fit-content;min-height:44px;margin:6px 0 0;cursor:pointer;font:600 15px/1.3 var(--_tokens---font-news,system-ui,sans-serif);color:inherit}' +
      '.mt-days svg{flex:none;width:20px;height:20px}.mt-days:hover span{text-decoration:underline;text-underline-offset:3px}' +
      '.mt-days:focus-visible,.mt-dates :focus-visible{outline:2px solid #1d7bbc;outline-offset:2px}' +
      '.mt-dates{' + SURFACE + 'box-sizing:border-box;width:min(360px,calc(100vw - 32px));padding:24px;border-radius:4px;font-size:16px;line-height:1.4}' +
      '.mt-dates::backdrop{background:#0009}.mt-dates b{display:block;font:700 22px/1.2 var(--_tokens---font-title,serif)}.mt-dates p{margin:8px 0 16px;color:#d4d4d4;font-size:15px}' +
      '.mt-dates a,.mt-dates button{all:unset;box-sizing:border-box;display:block;width:100%;padding:12px 0;border-top:1px solid #ffffff2b;color:#fff;cursor:pointer;font-weight:600}' +
      '.mt-dates a:hover,.mt-dates button:hover{color:#6cb6ea}.mt-dates .shut{color:#d4d4d4;font-weight:400}@media print{.mt-days{display:none}}');

    function choice(text, href) {
      var link = el('a', '', text);
      link.href = href;
      if (/^https/.test(href)) { link.target = '_blank'; link.rel = 'noopener'; }
      link.addEventListener('click', function () { box.close(); });
      return link;
    }
    function build() {
      var apple = /Mac|iP(hone|ad|od)/.test(navigator.platform || '');
      box = el('dialog', 'mt-dates');
      box.setAttribute('aria-label', T.days);
      box.appendChild(el('b', '', T.days));
      box.appendChild(el('p', '', T.daysAbout));
      var own = choice(apple ? (EN ? 'Apple Calendar' : 'Calendrier Apple') : T.other, 'webcal://' + feed);
      if (apple) box.appendChild(own);
      box.appendChild(choice(EN ? 'Google Calendar' : 'Google Agenda', 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent('webcal://' + feed)));
      box.appendChild(choice('Outlook', 'https://outlook.live.com/calendar/0/addfromweb?url=' + encodeURIComponent('https://' + feed) + '&name=' + encodeURIComponent(EN ? 'On this day in Morocco' : 'Ce jour-là au Maroc')));
      if (!apple) box.appendChild(own);
      if (navigator.clipboard) {
        var copy = el('button', '', T.copy);
        copy.type = 'button';
        copy.addEventListener('click', function () {
          navigator.clipboard.writeText('https://' + feed).then(function () { copy.textContent = T.copied; }, function () {});
        });
        box.appendChild(copy);
      }
      var shut = el('button', 'shut', T.close);
      shut.type = 'button';
      shut.addEventListener('click', function () { box.close(); });
      box.appendChild(shut);
      box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
      box.addEventListener('close', function () { box.remove(); box = null; });
      d.body.appendChild(box);
    }
    var button = el('button', 'mt-days');
    button.type = 'button';
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 2.8V7M16 2.8V7"/></svg>';
    button.appendChild(el('span', '', T.days));
    button.addEventListener('click', function () {
      if (!box) build();
      openDialog(box);
    });
    // Beside the block, not in it: the day's passage takes the place of the whole block.
    button.style.marginLeft = w.getComputedStyle(passage).marginLeft;
    passage.parentNode.insertBefore(button, passage.nextSibling);
  }

  // ── Every article closes on its own zellige star ──
  // Drawn from the French address, so both editions carry the same one and a new title never changes it.
  function seal() {
    function dice(name) {
      var a = 2166136261;
      for (var i = 0; i < name.length; i++) a = Math.imul(a ^ name.charCodeAt(i), 16777619);
      return function () {
        a = a + 0x6D2B79F5 | 0;
        var t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    // Star, points, petals, ground, rim: the glazes of Fez, five at a time.
    var INKS = ['f8db5a1d7bbcebe5db1f5a46f8db5a', 'f8db5a7a2e22ebe5db1d7bbcf8db5a', 'ebe5db1f5a46f8db5a17384febe5db', 'f8db5a17384fc9893febe5dbf8db5a', 'ebe5db1d7bbcc9893f17384febe5db',
      'ebe5db7a2e221f5a46f8db5aebe5db', '1d7bbcf8db5a17384febe5db1d7bbc', 'c9893febe5db1f5a462b2623c9893f', 'f8db5aebe5db7a2e2217384ff8db5a', '1f5a46ebe5dbc9893febe5db1f5a46'];
    function shapes(name) {
      var r = dice(name), n = [8, 10, 12, 14, 16][r() * 5 | 0], a = Math.PI / n, c = INKS[r() * INKS.length | 0].match(/.{6}/g), out = [];
      var rim = r() * 3 | 0, heart = r() < .5, split = r() < .5, stone = r() < .5;
      var R1 = 26 + r() * 12, r1 = R1 * (.5 + r() * .22), R2 = R1 + 6 + r() * 12, R4 = 76 + r() * 8, R3 = R2 + (R4 - R2) * (.35 + r() * .3), w = .4 + r() * .35;
      function P(q, t) { return (q * Math.sin(t)).toFixed(1) + ',' + (-q * Math.cos(t)).toFixed(1); }
      function add(fill, points) { out.push(['#' + c[fill], points.join(' ')]); }
      function round(draw) { for (var k = 0; k < n; k++) draw(2 * k * a); }
      function star(fill, far, near, turn) {
        var points = [];
        round(function (t) { points.push(P(far, t + turn), P(near, t + a + turn)); });
        add(fill, points);
      }
      star(0, R1, r1, 0);
      if (heart) { star(3, r1 * .86, r1 * .5, a); star(0, r1 * .42, r1 * .24, 0); }
      round(function (t) { add(1, [P(R1, t), P(r1, t + a), P(R1, t + 2 * a), P(R2, t + a)]); });
      round(function (t) {
        add(2, [P(R1, t), P(R2, t + a), P(R3, t + w * a), P(R4, t), P(R3, t - w * a), P(R2, t - a)]);
        if (split) add(1, [P(R1 + (R4 - R1) * .3, t), P(R3, t + w * a * .42), P(R4 - (R4 - R3) * .42, t), P(R3, t - w * a * .42)]);
      });
      round(function (t) {
        add(3, [P(R2, t + a), P(R3, t + (2 - w) * a), P(R4, t + 2 * a), P(R4 + 2, t + a), P(R4, t), P(R3, t + w * a)]);
        if (stone) add(0, [P(R4 - 13, t + a), P(R4 - 6, t + a * 1.3), P(R4 - 1, t + a), P(R4 - 6, t + a * .7)]);
      });
      round(function (t) {
        if (rim === 0) {
          add(4, [P(R4, t), P(R4 + 2, t + a), P(100, t + a), P(R4 + 9, t)]);
          add(1, [P(R4, t), P(R4 + 2, t - a), P(100, t - a), P(R4 + 9, t)]);
        } else if (rim === 1) {
          add(1, [P(R4, t), P(R4 + 2, t + a), P(R4, t + 2 * a), P(97, t + 2 * a), P(99, t + a), P(97, t)]);
        } else {
          add(4, [P(R4, t), P(R4 + 2, t + a), P(100, t)]);
          add(4, [P(R4 + 2, t + a), P(R4, t + 2 * a), P(100, t + 2 * a)]);
          add(1, [P(R4 + 2, t + a), P(100, t), P(100, t + 2 * a)]);
        }
      });
      if (rim === 1) round(function (t) { add(4, [P(R4 + 1.5, t), P((R4 + 98) / 2, t + a * .55), P(97, t), P((R4 + 98) / 2, t - a * .55)]); });
      return out;
    }

    var french = d.querySelector('a.language-button[hreflang="fr"]');
    var name = french && PIECE.exec(french.pathname);
    var texts = [].filter.call(article.querySelectorAll('.post-text:not(.references)'), function (node) { return node.offsetParent && node.textContent.trim(); });
    var last = texts[texts.length - 1];
    if (!last) return;
    style('.mt-seal{clear:both;display:block;width:84px;height:84px;margin:44px auto 36px}.mt-seal svg{display:block;width:100%;height:100%}' +
      '@media print{.mt-seal{width:20mm;height:20mm;margin:7mm auto;break-inside:avoid;break-before:avoid}}');
    var box = el('div', 'mt-seal');
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<svg viewBox="-101 -101 202 202" focusable="false" stroke="#151515" stroke-width="1.1" stroke-linejoin="round">' +
      shapes(name ? name[3] : here[3]).map(function (one) { return '<polygon points="' + one[1] + '" fill="' + one[0] + '"/>'; }).join('') + '</svg>';
    var after = article.querySelector('.mt-sources:not(.mt-cite)') || article.querySelector('.references-label');
    if (after) after.parentNode.insertBefore(box, after);
    else last.parentNode.insertBefore(box, last.nextSibling);
  }

  var FEATURES = [
    ['place', function () { return 'closest' in root && w.sessionStorage && d.querySelector(TONGUE); }, place],
    ['face', function () { return 'head' in d; }, face],
    ['opening', function () { return onApplePhone() && w.screen; }, opening],
    ['clock', function () { return onApplePhone() && navigator.standalone; }, clock],
    ['awake', function () { return article && 'wakeLock' in navigator; }, awake],
    ['quote', function () {
      return article && 'fragmentDirective' in d && ((media('(pointer: coarse)') && navigator.share) || navigator.clipboard);
    }, quote],
    ['glint', function () { return article && 'animate' in root && (w.CSS && CSS.supports && (CSS.supports('mask-image', 'none') || CSS.supports('-webkit-mask-image', 'none'))); }, glint],
    ['feel', function () { return 'vibrate' in navigator && media('(pointer: coarse)'); }, feel],
    ['peek', function () {
      return article && media('(hover: hover) and (pointer: fine)') && 'popover' in HTMLElement.prototype;
    }, peek],
    ['reveal', function () { return 'animate' in root && ('startViewTransition' in d || (onApplePhone() && !navigator.standalone)); }, reveal],
    ['keys', function () { return media('(hover: hover) and (pointer: fine)') && 'HTMLDialogElement' in w; }, keys],
    ['sheet', function () { return article && 'onbeforeprint' in w; }, sheet],
    ['textSize', function () { return article && w.CSS && CSS.supports; }, textSize],
    ['hold', function () { return article && 'ResizeObserver' in w && asked(); }, function () { hold(asked()); }],
    ['aside', function () { return article && 'documentPictureInPicture' in w && media('(hover: hover) and (min-width: 992px)'); }, aside],
    ['ahead', function () { return w.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'); }, ahead],
    ['translate', function () { return article && !AR && 'Translator' in w; }, part('translate')],
    ['facing', function () { return article && (media('(horizontal-viewport-segments: 1)') || media('(horizontal-viewport-segments: 2)')); }, facing],
    ['back', function () { return article && 'CloseWatcher' in w; }, back],
    ['steady', onApplePhone, steady],
    ['menu', function () { return w.visualViewport && media('(pointer: coarse)') && d.querySelector('.navgoat .nav-menu'); }, menu],
    // The search the box asks knows French and English only: in Arabic, Enter opens the search page.
    ['find', function () { return !AR && 'fetch' in w && 'closest' in root && d.querySelector('input[name="query"]'); }, find],
    ['seal', function () { return article && /articles/.test(here[2]) && 'imul' in Math; }, seal],
    ['wrap', function () {
      return article && /^\/((en|ar)\/)?articles\/(juba|avempace)\/?$/.test(location.pathname) && w.CSS && CSS.supports && CSS.supports('shape-outside', 'polygon(0 0,1px 0,0 1px)') &&
        CSS.supports('aspect-ratio', '1') && (CSS.supports('mask-image', 'none') || CSS.supports('-webkit-mask-image', 'none'));
    }, part('wrap')],
    ['days', function () { return !AR && d.querySelector('.passage') && !/\/passages\//.test(location.pathname) && 'HTMLDialogElement' in w; }, days]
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
