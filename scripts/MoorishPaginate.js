/*!
 * MoorishPaginate v1.8: page numbers that load the next items in place.
 *
 * A click on Next or Previous fetches that page, puts its list in the place of
 * the one on screen, changes the address and scrolls up to the first item. The
 * pages next door are fetched ahead. Lists: #seamless-replace (articles, news,
 * authors) and .list-front (sections and tags, two lists on a page). A page
 * that fails or takes more than 2.5 seconds opens as a normal link.
 */
(function () {
  'use strict';

  var LISTS = '#seamless-replace,.list-front';
  var PAGER = '.w-pagination-wrapper a[href]';
  var TIMEOUT_MS = 2500;
  var SCROLL_MS = 1000;
  var NAV_CLEARANCE = 104;
  var CACHE_MAX = 8;
  var SHAPES_AFTER_MS = 150;

  if (window.__mtPaginate) return;
  if (!document.querySelector(LISTS)) return;
  window.__mtPaginate = true;

  var pages = new Map();                      // address -> Promise of its text
  var kept = {};                              // list and page number -> the list taken off the screen
  var busy = false;
  var shown = lists(document).map(function (list) {
    var name = pagerName(list);
    return name && +new URLSearchParams(location.search).get(name) || 1;
  });

  function lists(page) { return Array.from(page.querySelectorAll(LISTS)); }

  function pagerName(list) {
    var a = list.querySelector(PAGER);
    var m = a && /[?&]([^=&]+_page)=/.exec(a.getAttribute('href'));
    return m ? m[1] : '';
  }

  function pageOf(address, name) {
    return +new URL(address).searchParams.get(name) || 1;
  }

  // Webflow ties its hover effects to the elements present when the page loads.
  function tieHovers() {
    try {
      var ix = window.Webflow.require('ix3').getInstance();
      var hovers = Array.from(ix.interactions.values()).filter(function (one) {
        return one.triggers.length && one.triggers.every(function (t) {
          return t[0] === 'wf:hover' || t[0] === 'wf:mouse-move';
        });
      });
      var steps = Array.from(ix.timelineDefs.values());
      ix.remove(hovers.map(function (one) { return one.id; }));
      ix.register(hovers, steps);
    } catch (e) { /* no effects on this page */ }
  }

  function reducedMotion() {
    return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scrollToList(index) {
    var from = window.pageYOffset, last = from, start;
    var room = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--_tokens---nav-clearance')) || NAV_CLEARANCE;
    function top() {
      var list = lists(document)[index];
      var first = list.id === 'seamless-replace' && document.getElementById('Beginarticles') || list;
      return Math.max(0, first.getBoundingClientRect().top + window.pageYOffset - room);
    }
    function to(y) { window.scrollTo({ top: y, behavior: 'instant' }); }
    if (reducedMotion()) { to(top()); return; }
    function stop() { start = -1; }
    ['wheel', 'touchstart'].forEach(function (what) {
      window.addEventListener(what, stop, { once: true, passive: true });
    });
    function step(now) {
      if (start === -1) return;
      if (start === undefined) start = now;
      var p = Math.min((now - start) / SCROLL_MS, 1);
      var eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      to(from + (top() - from) * eased);
      if (p < 1) requestAnimationFrame(step);
      else ['wheel', 'touchstart'].forEach(function (what) { window.removeEventListener(what, stop); });
    }
    requestAnimationFrame(step);
  }

  function fetchPage(address) {
    if (!pages.has(address)) {
      if (pages.size >= CACHE_MAX) pages.delete(pages.keys().next().value);
      pages.set(address, fetch(address, { credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .catch(function (e) {
          pages.delete(address);
          throw e;
        }));
    }
    return pages.get(address);
  }

  function prefetch() {
    if (navigator.connection && navigator.connection.saveData) return;
    lists(document).forEach(function (list) {
      Array.from(list.querySelectorAll(PAGER)).forEach(function (a) {
        if (a.origin === location.origin) fetchPage(a.href).catch(function () {});
      });
    });
  }

  function whenIdle() {
    if (window.requestIdleCallback) requestIdleCallback(prefetch, { timeout: 4000 });
    else setTimeout(prefetch, 800);
  }

  function shape(list) {
    if (!document.getElementById('mt-turning-css')) {
      var css = document.createElement('style');
      css.id = 'mt-turning-css';
      css.textContent =
        '.mt-turning{color:transparent!important;background:var(--mt-skel,rgba(127,127,127,.18))!important;border-radius:3px}' +
        'img.mt-turning{opacity:0!important}' +
        '*:has(>img.mt-turning){background:var(--mt-skel,rgba(127,127,127,.18))}' +
        'html[data-theme="dark"] *:has(>img.mt-turning){background:#2a2926}' +
        '@media (prefers-reduced-motion:no-preference){.mt-turning:not(img){animation:mt-breathe 1.1s ease-in-out .3s infinite alternate}}';
      document.head.appendChild(css);
    }
    list.style.opacity = '';
    Array.from(list.querySelectorAll('.w-dyn-item *')).forEach(function (part) {
      var words = Array.from(part.childNodes).some(function (n) {
        return n.nodeType === 3 && n.nodeValue.trim();
      });
      if (words || part.tagName === 'IMG') part.classList.add('mt-turning');
    });
  }

  function unshape(list) {
    Array.from(list.querySelectorAll('.mt-turning')).forEach(function (part) {
      part.classList.remove('mt-turning');
    });
    list.style.opacity = '';
    list.style.transition = '';
  }

  // A page made by an earlier publish can carry a class this page's stylesheet no longer has.
  function looks(page, list) {
    var ours = sheet(document), theirs = sheet(page), css = '';
    if (!ours || !theirs || ours.getAttribute('href') === theirs.getAttribute('href')) return true;
    try {
      css = Array.from(ours.sheet.cssRules).map(function (rule) { return rule.cssText; }).join('');
    } catch (e) { return false; }
    return Array.from(list.querySelectorAll('.w-dyn-item,.w-dyn-item [class]')).every(function (part) {
      return Array.from(part.classList).every(function (name) {
        return /^w-/.test(name) || css.indexOf('.' + name) !== -1 || document.getElementsByClassName(name).length;
      });
    });
  }

  function sheet(page) {
    return page.querySelector('link[rel="stylesheet"][href*=".webflow."]');
  }

  function find(index, page, address) {
    var was = kept[index + ':' + page];
    if (was) return Promise.resolve({ list: was });
    var late = new Promise(function (ignore, reject) {
      setTimeout(reject, TIMEOUT_MS, new Error('timeout'));
    });
    return Promise.race([fetchPage(address), late]).then(function (text) {
      var doc = new DOMParser().parseFromString(text, 'text/html');
      var list = lists(doc)[index];
      if (!list || !looks(doc, list)) throw new Error('a page of another make');
      if (page === 1 && list.matches('.list-articles') && doc.querySelector('.dynasty:not([data-period=""])')) {
        throw new Error('the box of the dynasty is placed as the page opens');
      }
      return { list: list, title: doc.title };
    });
  }

  function turn(index, page, address, push) {
    if (busy) return;
    busy = true;
    var old = lists(document)[index];
    old.style.transition = 'opacity .15s';
    old.style.opacity = '0.55';
    var shapes = setTimeout(shape, SHAPES_AFTER_MS, old);
    scrollToList(index);

    find(index, page, address).then(function (found) {
      clearTimeout(shapes);
      var list = found.list;
      list.style.opacity = '0.55';
      old.replaceWith(list);
      unshape(old);
      if (old.id !== 'seamless-replace') kept[index + ':' + shown[index]] = old;
      if (push) history.replaceState({ mtPaginate: shown.slice() }, '', location.href);
      shown[index] = page;
      if (push) history.pushState({ mtPaginate: shown.slice() }, '', address);
      if (found.title) document.title = found.title;
      document.dispatchEvent(new CustomEvent('mt:list', { detail: list }));
      tieHovers();
      list.getBoundingClientRect();
      list.style.transition = 'opacity .25s';
      list.style.opacity = '1';
      setTimeout(function () { list.style.opacity = list.style.transition = ''; }, 300);
      busy = false;
      prefetch();
    }).catch(function () {
      clearTimeout(shapes);
      unshape(old);
      busy = false;
      if (push) location.href = address; else location.reload();
    });
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest(PAGER);
    var list = a && a.closest(LISTS);
    if (!list || a.origin !== location.origin || (a.target && a.target !== '_self')) return;
    e.preventDefault();
    turn(lists(document).indexOf(list), pageOf(a.href, pagerName(list)), a.href, true);
  });

  function back() {
    var at = history.state && history.state.mtPaginate;
    if (!at || !at.length) return;
    if (busy) { setTimeout(back, 100); return; }
    lists(document).some(function (list, index) {
      if (at[index] === shown[index]) return false;
      var address = location.pathname + '?' + pagerName(list) + '=' + at[index];
      turn(index, at[index], new URL(address, location.href).href, false);
      return true;
    });
  }
  window.addEventListener('popstate', back);

  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });
})();
