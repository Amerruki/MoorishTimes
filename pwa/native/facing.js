/*!
 * MoorishFacing v1.0: on a screen that folds like a book, the text reads on
 * the left and its pictures face it on the right, each one arriving as its
 * place in the text goes by. Nothing crosses the crease. native.js loads this
 * file only once the browser reports two halves side by side; opened flat or
 * closed, the page is the usual one.
 */
(function (w, d) {
  'use strict';
  var root = d.documentElement;
  var article = d.querySelector('article.page-content');
  if (!article || !w.matchMedia || d.querySelector('.mt-facing')) return;
  var EN = /^en/i.test(root.lang);
  var BOOK = '(horizontal-viewport-segments: 2)';
  var book = w.matchMedia(BOOK);
  var LEFT = 'env(viewport-segment-width 0 0)';

  var css = d.createElement('style');
  css.textContent = '.mt-facing{display:none}@media screen and ' + BOOK + '{' +
    'body>*:not(.mt-facing):not(dialog):not([popover]){max-width:' + LEFT + '}' +
    '.navgoat{right:auto!important;width:' + LEFT + '!important}' +
    'main.page-wrapper{width:' + LEFT + ';overflow-x:clip}' +
    '.hero-background,.side-social{display:none!important}' +
    '.article-hero.section{background:#151515;height:auto;min-height:0;padding-top:110px}' +
    '.article-hero .hero-intro,.article-hero .headline{max-width:100%!important;width:100%}' +
    'article.page-content .post-text figure:has(img),article.page-content .mt-gallery{display:none!important}' +
    '.mt-facing{display:block;position:fixed;z-index:3;top:0;bottom:0;left:env(viewport-segment-left 1 0);width:env(viewport-segment-width 1 0);background:#151515;color:#ebe5db;overflow:hidden}' +
    '.mt-plate{position:absolute;inset:0;display:flex;overflow:auto hidden;scroll-snap-type:x mandatory;scrollbar-width:none;opacity:0;visibility:hidden;transition:opacity .35s,visibility 0s .35s}' +
    '.mt-plate.on{opacity:1;visibility:visible;transition:opacity .35s}' +
    '.mt-plate figure{flex:0 0 100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:14px;margin:0;padding:24px;scroll-snap-align:center}' +
    '.mt-plate button{all:unset;display:flex;min-height:0;cursor:zoom-in}.mt-plate button:focus-visible{outline:2px solid #f8db5a;outline-offset:3px}' +
    '.mt-plate img{display:block;width:100%;height:auto;max-height:100%;object-fit:contain;border-radius:2px}' +
    '.mt-plate.cover figure{padding:0}.mt-plate.cover img{height:100vh;max-height:none;object-fit:cover;border-radius:0}' +
    '.mt-facing .mt-plate figcaption{flex:none;margin:0;padding:0;border:0;max-width:none;background:none;font:400 13px/1.5 var(--_tokens---font-news,system-ui,sans-serif);color:#cfc7ba;text-align:center;text-wrap:balance}' +
    'article.page-content .mt-contents,article.page-content .mt-tr{width:auto!important;margin-left:17px!important;margin-right:17px!important;max-width:none}' +
    '.up-button{right:calc(100vw - ' + LEFT + ' + 12px)!important}' +
    '}@media (prefers-reduced-motion:reduce){.mt-plate,.mt-plate.on{transition:none}}';
  d.head.appendChild(css);

  var page = d.createElement('aside');
  page.className = 'mt-facing';
  page.setAttribute('aria-label', EN ? 'Pictures' : 'Images');
  d.body.appendChild(page);

  function shown(node) {
    while (node && !node.getClientRects().length) node = node.previousElementSibling || node.parentElement;
    return node;
  }
  /* Where the picture would have been: the end of what is still on the page before it. */
  function placeOf(node) {
    var before = shown(node.previousElementSibling || node.parentElement);
    return before ? before.getBoundingClientRect()[before.contains(node) ? 'top' : 'bottom'] : 0;
  }
  function picture(img, words, press) {
    var figure = d.createElement('figure');
    var copy = d.createElement('img');
    copy.alt = img.alt;
    copy.decoding = 'async';
    copy.setAttribute('data-src', img.currentSrc || img.src);
    var holder = figure;
    if (press) {
      holder = d.createElement('button');
      holder.type = 'button';
      holder.addEventListener('click', function () { press.click(); });
      figure.appendChild(holder);
    }
    holder.appendChild(copy);
    if (words) {
      var line = d.createElement('figcaption');
      line.source = words;
      figure.appendChild(line);
    }
    return figure;
  }

  var plates = [];
  function plate(place, figures) {
    var node = d.createElement('div');
    node.className = 'mt-plate';
    figures.forEach(function (figure) { node.appendChild(figure); });
    page.appendChild(node);
    plates.push({ place: place, node: node });
    return node;
  }
  function load(at) {
    if (!plates[at]) return;
    [].forEach.call(plates[at].node.querySelectorAll('img[data-src]'), function (img) {
      img.src = img.getAttribute('data-src');
      img.removeAttribute('data-src');
    });
  }

  var hero = d.querySelector('.hero-image');
  var cover = hero && /url\("?([^")]+)"?\)/.exec(w.getComputedStyle(hero).backgroundImage);
  if (cover) plate(null, [picture({ src: cover[1], alt: '' }, null, null)]).className += ' cover';
  [].forEach.call(article.querySelectorAll('.post-text figure, .mt-gallery'), function (node) {
    if (node.parentElement.closest('figure, .mt-gallery')) return;
    var all = node.matches('.mt-gallery') ? [].slice.call(node.querySelectorAll('figure')) : [node];
    var figures = all.map(function (figure) {
      var img = figure.querySelector('img');
      return img && picture(img, figure.querySelector('figcaption'), figure.querySelector('button.mt-gallery__zoom') || img);
    }).filter(Boolean);
    if (figures.length) plate(node, figures);
  });
  if (!plates.length) return;

  var now = -1;
  var waiting = 0;
  function show() {
    waiting = 0;
    if (!book.matches) return;
    var line = w.innerHeight * 0.55;
    var at = 0;
    for (var i = 1; i < plates.length && placeOf(plates[i].place) < line; i++) at = i;
    if (at === now) return;
    if (now >= 0) plates[now].node.classList.remove('on');
    now = at;
    load(at);
    load(at + 1);
    [].forEach.call(plates[at].node.querySelectorAll('figcaption'), function (words) { words.textContent = words.source.textContent; });
    plates[at].node.classList.add('on');
  }
  function soon() { if (!waiting) waiting = w.requestAnimationFrame(show); }
  w.addEventListener('scroll', soon, { passive: true });
  w.addEventListener('resize', soon);
  if (book.addEventListener) book.addEventListener('change', soon);
  show();
})(window, document);
