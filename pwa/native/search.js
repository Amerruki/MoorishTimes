/*!
 * MoorishFind v1.1.1: the magazine answers while the reader types. The magnifier
 * opens five results under itself, the phone menu gives them its links' room,
 * and the search page fills its own list. Each result shows the sentence that
 * holds the word and opens on it. native.js loads this file when a search box
 * is first used, never in Arabic, which its answers do not cover. Without an answer, the boxes work as before: Enter opens the
 * search page and its own results.
 */
(function (w, d) {
  'use strict';
  if (w.mtFind || /^ar/i.test(d.documentElement.lang)) return;
  w.mtFind = true;

  var EN = /^en/i.test(d.documentElement.lang);
  var API = 'https://api.moorish.app/v2/passages?typing=1&cards=1&locale=' + (EN ? 'en' : 'fr');
  var LATEST = '/app-api/v1/articles?limit=3';
  var RESULTS = (EN ? '/en' : '') + '/search?query=';
  var PAGE_MAX = 100, STEP = 20;
  var CATS = EN ? { hist: 'History', cult: 'Culture', pol: 'Politics', eco: 'Economy', sport: 'Sport', soc: 'Society', actu: 'News' }
    : { hist: 'Histoire', cult: 'Culture', pol: 'Politique', eco: 'Économie', sport: 'Sport', soc: 'Société', actu: 'Actualité' };
  var T = EN ? {
    list: 'Results', filter: 'Filter', all: 'All results', latest: 'Latest articles', none: 'Nothing in the magazine for “%”.', close: 'Spelling close to “%”',
    article: 'Article', brief: 'Story', every: 'All', articles: 'Articles', briefs: 'Stories', more: 'More results', one: '1 result', many: '% results', down: 'The search isn’t answering. Try again in a moment.'
  } : {
    list: 'Résultats', filter: 'Filtrer', all: 'Tous les résultats', latest: 'Derniers articles', none: 'Rien dans le magazine pour « % ».', close: 'Orthographe proche de « % »',
    article: 'Article', brief: 'Actu', every: 'Tout', articles: 'Articles', briefs: 'Actus', more: 'Plus de résultats', one: '1 résultat', many: '% résultats', down: 'La recherche ne répond pas. Réessayez dans un instant.'
  };
  var WORD = new RegExp('[\\p{L}\\p{N}]+', 'gu');

  function el(tag, className, text) {
    var node = d.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function fold(text) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

  var kept = {};
  function get(url) {
    if (!kept[url]) {
      kept[url] = Promise.race([
        fetch(url).then(function (res) {
          if (!res.ok) throw new Error(String(res.status));
          return res.json();
        }),
        new Promise(function (done, fail) { setTimeout(function () { fail(new Error('late')); }, 6000); })
      ]);
      kept[url].catch(function () { delete kept[url]; });
    }
    return kept[url];
  }
  function latest() {
    return get(LATEST).then(function (body) {
      return body.items.map(function (item) {
        var en = EN && item.titleEn;
        return {
          id: 'articles/' + item.slug, passages: [],
          card: { title: en ? item.titleEn : item.titleFr, category: item.category, image: item.thumb || item.hero, path: (en ? '/en' : '') + '/articles/' + ((en && item.slugEn) || item.slug) }
        };
      });
    });
  }

  // The words to underline: what was typed, without its plural, and the spellings that answered for it.
  function stems(terms) {
    var out = [];
    terms.forEach(function (t, i) {
      out.push({ start: t.term.length > 5 ? t.term.replace(/e?s?$/, '') : t.term, open: i === terms.length - 1 });
      (t.corrected || []).forEach(function (c) { out.push({ start: c, open: true }); });
    });
    return out;
  }
  function hits(text, words) {
    var found = [], m;
    WORD.lastIndex = 0;
    while ((m = WORD.exec(text))) {
      var said = fold(m[0]);
      if (words.some(function (s) { return s.open || s.start.length > 3 ? said.indexOf(s.start) === 0 : said === s.start; })) found.push([m.index, m[0].length]);
    }
    return found;
  }
  function underline(node, text, words) {
    var at = 0;
    hits(text, words).forEach(function (hit) {
      node.appendChild(d.createTextNode(text.slice(at, hit[0])));
      node.appendChild(el('mark', '', text.substr(hit[0], hit[1])));
      at = hit[0] + hit[1];
    });
    node.appendChild(d.createTextNode(text.slice(at)));
    return node;
  }
  function around(text, words) {
    var first = hits(text, words)[0];
    if (!first || first[0] < 90) return text;
    return '… ' + text.slice(text.lastIndexOf(' ', first[0] - 50) + 1);
  }

  var css = el('style');
  css.textContent =
    '.mt-find mark,.search-results-content mark{background:none;color:inherit;font-weight:600;text-decoration:underline 2px #f8db5a;text-underline-offset:3px}' +
    '.mt-find{--ink:#fff;--soft:#bdbdbd;--line:#ffffff24;--over:#ffffff12;--blue:#6cb6ea;color:var(--ink);font-family:var(--_tokens---font-news,system-ui,sans-serif);text-align:left}' +
    '.mt-find.day{--ink:#151515;--soft:#5a5e64;--line:#15151524;--over:#1d7bbc14;--blue:#1669a3}' +
    '.mt-find[hidden]{display:none}' +
    '.mt-find.bar{position:absolute;z-index:4;right:0;top:calc(100% - 6px);width:min(560px,calc(100vw - 40px));max-height:calc(100vh - 110px);overflow:auto;overscroll-behavior:contain;background:#151515;border:1px solid var(--line);border-radius:10px;box-shadow:0 18px 50px #0008}' +
    '.mt-find.bar.day{background:#fff;box-shadow:0 18px 50px #0003}' +
    '.mt-find ul{list-style:none;margin:0;padding:0}.mt-find li{margin:0}' +
    '.mt-find a{color:inherit;text-decoration:none}' +
    '.mt-find .hit{display:grid;grid-template-columns:96px minmax(0,1fr);gap:16px;padding:12px 18px;align-items:start}' +
    '.mt-find li+li .hit{border-top:1px solid var(--line)}' +
    '.mt-find .hit.on{background:var(--over)}@media(hover:hover){.mt-find .hit:hover{background:var(--over)}}' +
    '.mt-find .hit:focus-visible,.mt-find .every:focus-visible{outline:2px solid #f8db5a;outline-offset:-2px}' +
    '.mt-find .pic{display:block;width:96px;aspect-ratio:3/2;border-radius:3px;overflow:hidden;background:var(--mt-skel,rgba(127,127,127,.18))}' +
    '.mt-find .pic img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .25s}.mt-find .pic img.in{opacity:1}' +
    '.mt-find .kind{display:block;font-size:12px;line-height:1.3;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--soft)}' +
    '.mt-find .name{display:block;margin-top:3px;font:600 17px/1.25 var(--_tokens---font-title,serif);text-wrap:pretty}' +
    '.mt-find .said{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:4px;font:400 14.5px/1.45 var(--_tokens---font-reading,serif);color:var(--soft)}.mt-find .said mark{color:var(--ink)}' +
    '.mt-find .note{margin:0;padding:12px 18px 4px;font-size:14px;line-height:1.4;color:var(--soft)}' +
    '.mt-find .every{display:flex;align-items:center;justify-content:center;min-height:50px;border-top:1px solid var(--line);color:var(--blue);font-weight:700;font-size:15px}.mt-find .every[hidden]{display:none}' +
    '.mt-find .grey i:not(.pic),.search-results-content .grey i{display:block;height:13px;border-radius:3px;background:var(--mt-skel,rgba(127,127,127,.18))}' +
    '.grey .w1{width:90px;margin-top:2px}.grey .w2{width:82%;height:20px!important;margin-top:9px}.grey .w3{margin-top:11px}.grey .w4{width:56%;margin-top:8px}' +
    '.mt-find.menu .hit{padding:14px 0}.mt-find.menu .note{padding:0 0 6px}:is(.nav-menu,.menu-body).mt-finding>:not(form):not(.mt-find){display:none!important}' +
    '.mt-kinds{display:flex;gap:22px;margin:-10px 0 4px}.mt-kinds[hidden],.mt-more[hidden]{display:none}' +
    '.mt-kinds button,.mt-more{all:unset;box-sizing:border-box;min-height:44px;cursor:pointer;font:600 15px/1.3 var(--_tokens---font-news,system-ui,sans-serif);color:#bdbdbd;border-bottom:3px solid transparent}' +
    '.mt-kinds button[aria-pressed=true]{color:#fff;border-color:#f8db5a}.mt-more{display:block;margin:18px auto 0;padding:0 18px;color:#62a9dc}' +
    '.mt-kinds button:focus-visible,.mt-more:focus-visible{outline:2px solid #f8db5a;outline-offset:3px}' +
    '.mt-found{margin:0;padding:10px 0;font:400 15px/1.4 var(--_tokens---font-news,system-ui,sans-serif);color:#bdbdbd}.mt-found:empty{display:none}' +
    'main .search-results-content .grey .search-result-info::before{display:none}main .search-results-content .search-result-summary mark{color:#fff}' +
    // The site head hides this list on a search page opened without a word.
    '.mt-search-fresh .search-results-content form+.mt-own:not([hidden]){display:block}.mt-search-fresh .search-results-content .mt-own+div,.mt-set-aside,.mt-own[hidden]{display:none!important}' +
    '.mt-find-count{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}' +
    '@media(prefers-reduced-motion:no-preference){.grey i:not(.pic){animation:mt-find-wait 1.1s ease-in-out .3s infinite alternate}}@keyframes mt-find-wait{to{opacity:.45}}' +
    '@media(prefers-reduced-motion:reduce){.mt-find .pic img{transition:none}}@media print{.mt-find{display:none}}';
  d.head.appendChild(css);

  function lines(box) {
    ['w1', 'w2', 'w3', 'w4'].forEach(function (name) { box.appendChild(el('i', name)); });
    return box;
  }
  function brief(result) { return result.id.indexOf('news/') === 0; }
  function address(result) { return result.card.path + (result.passages[0] ? result.passages[0].fragment : ''); }

  // One search box: when to ask, which answer still counts, and what a view draws.
  function box(input, view) {
    var turn = 0, timer = 0, shown = false;
    function paint() {
      clearTimeout(timer);
      var mine = ++turn, typed = input.value.replace(/^\s+/, ''), letters = fold(typed).trim().length;
      function when(answer, draw) {
        return answer.then(function (found) { if (mine === turn) draw(found); })
          .catch(function () { if (mine === turn) { shown = false; view.fail(typed.trim()); } });
      }
      // The API answers from three letters on.
      if (letters < 3) {
        shown = false;
        if (letters && view.few) return view.few();
        if (!view.idle) return view.clear();
        view.wait();
        return when(latest(), view.idle);
      }
      if (!shown) view.wait();
      return when(get(API + '&limit=' + view.limit + '&q=' + encodeURIComponent(typed)), function (found) {
        view.show(found.results.filter(function (r) { return r.card; }), found.terms, typed.trim());
        shown = true;
      });
    }
    input.addEventListener('input', function () { clearTimeout(timer); turn++; timer = setTimeout(paint, 150); });
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('spellcheck', 'false');
    return { paint: paint, stop: function () { clearTimeout(timer); turn++; } };
  }
  function count(n) { return n === 1 ? T.one : T.many.replace('%', n >= PAGE_MAX ? n + '+' : n); }
  function remark(results, terms, typed) {
    if (!results.length) return T.none.replace('%', function () { return typed; });
    var fixed = terms.filter(function (t) { return t.corrected; }).map(function (t) { return t.term; });
    return fixed.length ? T.close.replace('%', function () { return fixed.join(' '); }) : '';
  }

  // ── Under the magnifier, and in the phone menu ──
  function drop(input, kind, serial) {
    var form = input.form, menu = kind === 'menu' && input.closest(':is(.nav-menu,.menu-body)');
    var panel = el('div', 'mt-find ' + kind), note = el('p', 'note'), tally = el('span', 'mt-find-count'), list = el('ul'), every = el('a', 'every', T.all), on = -1;
    var name = 'mt-find-' + serial;
    panel.hidden = true; note.hidden = true;
    tally.setAttribute('role', 'status');
    list.id = name; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', T.list);
    [note, tally, list, every].forEach(function (node) { panel.appendChild(node); });
    form.parentNode.insertBefore(panel, form.nextSibling);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-controls', name);
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-autocomplete', 'list');

    function open(yes) {
      if (yes && !menu && !form.contains(d.activeElement) && !panel.contains(d.activeElement)) return;
      if (yes && !menu) {
        var rgb = (w.getComputedStyle(input).backgroundColor.match(/\d+/g) || [0]).map(Number);
        panel.classList.toggle('day', rgb[0] > 127);
      }
      panel.hidden = !yes;
      input.setAttribute('aria-expanded', String(yes));
      if (menu) menu.classList.toggle('mt-finding', yes);
    }
    function choose(n) {
      var rows = list.querySelectorAll('a');
      if (rows[on]) { rows[on].classList.remove('on'); rows[on].setAttribute('aria-selected', 'false'); }
      on = n;
      if (!rows[on]) { on = -1; input.removeAttribute('aria-activedescendant'); return; }
      rows[on].classList.add('on');
      rows[on].setAttribute('aria-selected', 'true');
      rows[on].scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', rows[on].id);
    }
    function row(result, i, words) {
      var li = el('li'), a = el('a', 'hit'), pic = el('span', 'pic'), text = el('span'), said = result.passages[0];
      li.setAttribute('role', 'presentation');
      a.id = name + '-' + i; a.tabIndex = -1; a.href = address(result);
      a.setAttribute('role', 'option'); a.setAttribute('aria-selected', 'false');
      if (result.card.image) {
        var img = el('img');
        img.alt = '';
        img.addEventListener('load', function () { img.classList.add('in'); });
        img.src = result.card.image;
        pic.appendChild(img);
      }
      text.appendChild(el('span', 'kind', (brief(result) ? T.brief : T.article) + (CATS[result.card.category] ? ', ' + CATS[result.card.category] : '')));
      text.appendChild(underline(el('span', 'name'), result.card.title, words));
      if (said) text.appendChild(underline(el('span', 'said'), around(said.quote, words), words));
      a.appendChild(pic); a.appendChild(text); li.appendChild(a);
      return li;
    }
    function fill(rows, text, tell) {
      choose(-1);
      list.textContent = '';
      rows.forEach(function (li) { list.appendChild(li); });
      note.textContent = text; note.hidden = !text;
      tally.textContent = tell;
      panel.scrollTop = 0;
      open(true);
    }
    var view = {
      limit: 6,
      clear: function () { open(false); },
      wait: function () {
        every.hidden = true;
        fill([0, 1, 2].map(function () {
          var li = el('li', 'grey'), hit = el('div', 'hit');
          li.setAttribute('aria-hidden', 'true');
          hit.appendChild(el('i', 'pic')); hit.appendChild(lines(el('span')));
          li.appendChild(hit);
          return li;
        }), '', '');
      },
      show: function (results, terms, typed) {
        var words = stems(terms), text = remark(results, terms, typed), first = results.slice(0, 5);
        every.hidden = results.length < 6;
        every.href = RESULTS + encodeURIComponent(typed);
        fill(first.map(function (r, i) { return row(r, i, words); }), text, text || count(first.length));
      },
      fail: function () { open(false); }
    };
    if (!menu) view.idle = function (results) {
      every.hidden = true;
      fill(results.map(function (r, i) { return row(r, i, []); }), T.latest, T.latest);
    };
    var ask = box(input, view);

    // Safari gives a clicked link no focus: the panel would close under the click.
    panel.addEventListener('mousedown', function (e) { e.preventDefault(); });
    list.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (a && a.pathname === location.pathname && !e.metaKey && !e.ctrlKey) leave();
    });
    function leave() {
      ask.stop(); input.blur(); open(false);
      if (!menu) return;
      input.value = '';
      var toggle = d.querySelector('.menu-button.w--open');
      if (toggle) toggle.click();
    }
    input.addEventListener('input', function () { choose(-1); });
    input.addEventListener('keydown', function (e) {
      // Safari ends a composed word with an Enter that only its old code tells apart.
      if (e.isComposing || e.keyCode === 229) return;
      var rows = list.querySelectorAll('a').length;
      if (e.key === 'Escape' && (input.value || !panel.hidden)) {
        e.preventDefault(); e.stopPropagation();
        ask.stop(); input.value = ''; open(false);
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !panel.hidden && rows) {
        e.preventDefault(); e.stopPropagation();
        choose(e.key === 'ArrowDown' ? (on + 1) % rows : (on < 1 ? rows : on) - 1);
      } else if (e.key === 'ArrowDown' && panel.hidden && !menu) {
        e.preventDefault();
        ask.paint();
      } else if (e.key === 'Enter' && on > -1 && !panel.hidden) {
        e.preventDefault();
        list.querySelectorAll('a')[on].click();
      }
    });
    function wake() { if (panel.hidden) ask.paint(); }
    input.addEventListener('focus', wake);
    input.addEventListener('click', wake);
    if (d.activeElement === input) ask.paint();
    if (menu) return;
    // The page the Back button brings back comes without its panel.
    w.addEventListener('pagehide', function () { ask.stop(); open(false); });
    d.addEventListener('focusout', function (e) {
      if (panel.hidden || !(form.contains(e.target) || panel.contains(e.target))) return;
      if (e.relatedTarget && (form.contains(e.relatedTarget) || panel.contains(e.relatedTarget))) return;
      // A switch to another window blurs the box and brings the focus back with it.
      if (!d.hasFocus()) return;
      ask.stop(); open(false);
    });
  }

  // ── The search page ──
  function page(input) {
    var form = input.form, theirs = form.nextElementSibling, asked = input.value.trim();
    if (!theirs) return;
    var ours = el('div', 'mt-own'), list = el('div', 'search-result-list search-result-items');
    var kinds = el('div', 'mt-kinds'), note = el('p', 'mt-found'), tally = el('span', 'mt-find-count'), more = el('button', 'mt-more', T.more);
    var only = '', all = [], words = [], room = STEP, own = false;
    kinds.setAttribute('role', 'group'); kinds.setAttribute('aria-label', T.filter); kinds.hidden = true;
    tally.setAttribute('role', 'status');
    more.type = 'button'; more.hidden = true;
    [kinds, note, tally, list, more].forEach(function (node) { ours.appendChild(node); });
    ours.hidden = true;
    form.parentNode.insertBefore(ours, theirs);

    function row(result) {
      var item = el('div', 'search-result-item'), pic = el('div', 'search-result-image'), info = el('div', 'search-result-info'), said = result.passages[0];
      var a = underline(el('a', 'search-result-name'), result.card.title, words);
      a.href = address(result);
      if (result.card.image) pic.style.backgroundImage = 'url("' + encodeURI(decodeURI(result.card.image)).replace(/"/g, '%22') + '")';
      else pic.style.backgroundImage = 'none';
      info.appendChild(a);
      if (said) info.appendChild(underline(el('p', 'search-result-summary'), around(said.quote, words), words));
      item.appendChild(pic); item.appendChild(info);
      return item;
    }
    function draw() {
      var some = all.filter(function (r) { return !only || brief(r) === (only === 'news'); });
      list.textContent = '';
      some.slice(0, room).forEach(function (r) { list.appendChild(row(r)); });
      more.hidden = some.length <= room;
      [].forEach.call(kinds.children, function (b) { b.setAttribute('aria-pressed', String(b.value === only)); });
      return some.length;
    }
    function take(yes) { own = yes; ours.hidden = !yes; theirs.classList.toggle('mt-set-aside', yes); }
    function filter(results) {
      var news = results.filter(brief).length, capped = results.length >= PAGE_MAX;
      kinds.textContent = '';
      [['', T.every, results.length], ['articles', T.articles, results.length - news], ['news', T.briefs, news]].forEach(function (k) {
        // Past the limit the shares are unknown: names only.
        var b = el('button', '', k[1] + (capped ? '' : ' ' + k[2]));
        b.type = 'button'; b.value = k[0];
        b.addEventListener('click', function () { only = k[0]; room = STEP; tally.textContent = count(draw()); });
        kinds.appendChild(b);
      });
      kinds.hidden = !news || news === results.length;
      if (kinds.hidden) only = '';
    }
    var ask = box(input, {
      limit: PAGE_MAX,
      wait: function () {
        // The page arrived with its own results: they stay until ours are ready.
        if (!own && theirs.querySelector('.search-result-item')) return;
        take(true);
        kinds.hidden = more.hidden = true; note.textContent = ''; list.textContent = '';
        for (var i = 0; i < 5; i++) {
          var item = el('div', 'search-result-item grey'), pic = el('div', 'search-result-image');
          item.setAttribute('aria-hidden', 'true');
          pic.style.background = 'var(--mt-skel,rgba(127,127,127,.18))';
          item.appendChild(pic); item.appendChild(lines(el('div', 'search-result-info')));
          list.appendChild(item);
        }
      },
      idle: function (results) {
        take(true);
        all = results; words = []; only = ''; room = STEP;
        kinds.hidden = true; draw();
        note.textContent = tally.textContent = T.latest;
        remember('');
      },
      show: function (results, terms, typed) {
        take(true);
        all = results; words = stems(terms); room = STEP;
        filter(results);
        var n = draw(), text = remark(results, terms, typed);
        note.textContent = text;
        tally.textContent = text || count(n);
        remember(typed);
      },
      // Too short for the API: Enter asks the page's own search.
      few: function () { own = false; },
      fail: function (typed) {
        // What the page arrived with still answers the words it was asked.
        if (typed === asked) { take(false); return; }
        take(true); own = false;
        list.textContent = ''; kinds.hidden = more.hidden = true;
        note.textContent = tally.textContent = typed ? T.down : '';
      }
    });
    function remember(typed) {
      history.replaceState(history.state, '', location.pathname + (typed ? '?query=' + encodeURIComponent(typed) : ''));
    }
    more.addEventListener('click', function () {
      var from = room;
      room += STEP; draw();
      var next = list.children[from];
      if (next) next.querySelector('a').focus({ preventScroll: true });
    });
    // While the API is down or still silent, Enter asks for the page's own results.
    form.addEventListener('submit', function (e) {
      if (!own || list.querySelector('.grey')) return;
      e.preventDefault();
      input.blur();
      ask.paint();
    });
    ask.paint();
  }

  [].forEach.call(d.querySelectorAll('input[name="query"]'), function (input, i) {
    if (!input.form) return;
    if (input.closest('.search-results-content')) page(input);
    else drop(input, input.closest(':is(.nav-menu,.menu-body)') ? 'menu' : 'bar', i);
  });
})(window, document);
