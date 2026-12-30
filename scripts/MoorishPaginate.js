/*!
 * MoorishPaginate v1.6 — seamless CMS pagination for moorishtimes.com
 * Replaces jquery.pjax 2.0.1 (archived upstream). Zero dependencies.
 *
 * Behavior: intercepts CMS pagination links (.w-pagination-wrapper a),
 * fetches the target page (cache-first), swaps the #seamless-replace
 * container in place (inside a View Transition where supported), updates
 * the URL, re-inits page interactions once, and smooth-scrolls back to
 * the top of the list — offset by the fixed nav's clearance. Neighbor pages
 * are prefetched at idle and after every swap, so clicks are instant.
 * Any failure (timeout, missing container, HTTP error) falls back to a
 * normal full navigation. Inert on pages without the container.
 *
 * v1.1: nav-clearance scroll offset (reads the Nav Clearance design token,
 * falls back to 104px) · pagination prefetch with a small session cache ·
 * double-click guard + busy dim on the container.
 * v1.2: the scroll starts immediately on click, in parallel with the fetch —
 * the swap lands mid-glide (target Y precomputed from the stable layout
 * above the list, so the destination never shifts).
 * v1.3: honors prefers-reduced-motion — instant jump instead of the glide,
 * plain swap instead of the View Transition crossfade. Queried per action,
 * so an OS-level toggle applies without a reload. The opacity dim stays:
 * fades are the reduced-motion-safe feedback.
 * v1.4: a pager outside the container (a second list on the page) is left to
 * a normal navigation, since swapping the container would not update that list.
 * v1.5: a page that takes more than a blink shows the rows as grey shapes
 * (the site's --mt-skel look) in place of the old page's titles and photos.
 * v1.6: hover effects are tied to the new list with Webflow's GSAP engine.
 * v1.7: a list from another published version of the site opens in full.
 */
(function () {
  'use strict';

  var SEL = '#seamless-replace';
  var SCROLL_TARGET = '#Beginarticles';
  var TIMEOUT_MS = 2500;
  var SCROLL_MS = 1000;
  var NAV_CLEARANCE_FALLBACK = 104;   // px — mirrors the Nav Clearance token
  var CACHE_MAX = 8;
  var SHAPES_AFTER_MS = 150;

  if (window.__mtPaginate) return;            // paste-twice / double-load guard
  if (!document.querySelector(SEL)) return;   // no container on this page → stay inert
  window.__mtPaginate = true;

  var pages = new Map();                      // absolute URL → Promise<html text>
  var busy = false;

  // Webflow ties its effects to the elements present when the page loads, so the
  // new list needs its hover effects tied again. Page-load and scroll effects are
  // left alone, or they would play a second time.
  function reinitInteractions() {
    try {
      var ix = window.Webflow && window.Webflow.require('ix3').getInstance();
      if (!ix) return;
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

  function navOffset() {
    var v = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--_tokens---nav-clearance'));
    return isNaN(v) ? NAV_CLEARANCE_FALLBACK : v;
  }

  function reducedMotion() {
    return window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // jQuery-free equivalent of the old $('html,body').animate(..., 1000),
  // landing the target just below the fixed nav instead of underneath it
  function scrollToList() {
    var t = document.querySelector(SCROLL_TARGET) || document.querySelector(SEL);
    if (!t) return;
    var from = window.pageYOffset || document.documentElement.scrollTop || 0;
    var to = Math.max(0, t.getBoundingClientRect().top + from - navOffset());
    if (reducedMotion()) { window.scrollTo(0, to); return; }
    var start;
    function step(ts) {
      if (start === undefined) start = ts;
      var p = Math.min((ts - start) / SCROLL_MS, 1);
      var eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      window.scrollTo(0, from + (to - from) * eased);
      if (p < 1) window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  // Single fetch path for prefetches and clicks — concurrent callers share
  // one request; failures evict so a retry stays possible.
  function fetchPage(url) {
    if (!pages.has(url)) {
      if (pages.size >= CACHE_MAX) pages.delete(pages.keys().next().value);
      pages.set(url, fetch(url, { credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .catch(function (e) {
          pages.delete(url);
          throw e;
        }));
    }
    return pages.get(url);
  }

  // Warm the cache with every pagination link in the current container
  // (the CMS emits at most prev + next). Respects the browser's data saver.
  function prefetch() {
    if (navigator.connection && navigator.connection.saveData) return;
    var c = document.querySelector(SEL);
    if (!c) return;
    var links = c.querySelectorAll('.w-pagination-wrapper a[href]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].origin === window.location.origin) {
        fetchPage(links[i].href).catch(function () {});
      }
    }
  }

  function schedulePrefetch() {
    var go = function () {
      if (window.requestIdleCallback) window.requestIdleCallback(prefetch, { timeout: 4000 });
      else setTimeout(prefetch, 800);
    };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }

  function shape(container) {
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
    container.style.opacity = '';
    var parts = container.querySelectorAll('.w-dyn-item *');
    for (var i = 0; i < parts.length; i++) {
      var words = false;
      for (var n = parts[i].firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && n.nodeValue.trim()) words = true;
      }
      if (words || parts[i].tagName === 'IMG') parts[i].classList.add('mt-turning');
    }
  }

  function unshape(container) {
    var parts = container.querySelectorAll('.mt-turning');
    for (var i = 0; i < parts.length; i++) parts[i].classList.remove('mt-turning');
    container.style.opacity = '';
  }

  // Each published version of the site has its own stylesheet, so a list from
  // another version would arrive unstyled: that page is opened in full instead.
  function sheet(page) {
    var link = page.querySelector('link[rel="stylesheet"][href*=".webflow."]');
    return link ? link.getAttribute('href') : '';
  }

  function swap(url, push) {
    var container = document.querySelector(SEL);
    if (!container) { window.location.href = url; return; }
    if (busy) return;                          // double-tap guard
    busy = true;
    container.style.transition = 'opacity .15s';
    container.style.opacity = '0.55';          // instant feedback on cold fetches
    var shapes = setTimeout(shape, SHAPES_AFTER_MS, container);
    scrollToList();                            // v1.2: glide starts NOW, parallel with the fetch

    var timedOut = new Promise(function (ignore, reject) {
      setTimeout(reject, TIMEOUT_MS, new Error('timeout'));
    });

    Promise.race([fetchPage(url), timedOut])
      .then(function (html) {
        clearTimeout(shapes);
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var next = doc.querySelector(SEL);
        if (!next) throw new Error('no ' + SEL + ' in response');
        if (sheet(doc) !== sheet(document)) throw new Error('another version of the site');

        function apply() {
          container.replaceWith(next);
          reinitInteractions();
        }

        var transitioned = (document.startViewTransition && !reducedMotion())
          ? document.startViewTransition(apply).finished.catch(function () {})
          : (apply(), Promise.resolve());

        return transitioned.then(function () {
          if (push) {
            // mark the current entry the first time, so Back can return to it seamlessly
            if (!window.history.state || !window.history.state.mtPaginate) {
              window.history.replaceState({ mtPaginate: true }, '', window.location.href);
            }
            window.history.pushState({ mtPaginate: true }, '', url);
          }
          if (doc.title) document.title = doc.title;
          busy = false;
          prefetch();                          // warm the new neighbors (page 3, …)
        });
      })
      .catch(function () {
        clearTimeout(shapes);
        unshape(container);
        busy = false;
        // On the way back the address is already this one: only a reload brings the page.
        if (push) window.location.href = url; else window.location.reload();
      });
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest('.w-pagination-wrapper a');
    if (!a || !a.href) return;
    if (!a.closest(SEL)) return;               // a list outside the container pages natively
    if (a.target && a.target !== '_self') return;
    if (a.origin !== window.location.origin) return;
    e.preventDefault();
    swap(a.href, true);
  });

  window.addEventListener('popstate', function (e) {
    if (e.state && e.state.mtPaginate) swap(window.location.href, false);
  });

  schedulePrefetch();
})();
