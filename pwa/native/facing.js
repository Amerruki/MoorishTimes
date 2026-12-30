/*!
 * MoorishFacing v1.1: on a screen that folds like a book, the text reads on
 * the left and its pictures face it on the right, each one arriving as its
 * place in the text goes by. Nothing crosses the crease. native.js loads this
 * file only once the browser reports two halves side by side; opened flat or
 * closed, the page is the usual one. In Arabic the text keeps the left half too.
 */
(function (w, d) {
  'use strict';
  var root = d.documentElement;
  var article = d.querySelector('article.page-content');
  if (!article || !w.matchMedia || d.querySelector('.mt-facing')) return;
  var EN = /^en/i.test(root.lang);
  var AR = /^ar/i.test(root.lang);
  var BOOK = '(horizontal-viewport-segments: 2)';
  var book = w.matchMedia(BOOK);
  var LEFT = 'env(viewport-segment-width 0 0)';

  var css = d.createElement('style');
  css.textContent = '.mt-facing{display:none}@media screen and ' + BOOK + '{' +
    'body>*:not(.mt-facing):not(.mt-lightbox):not(dialog):not([popover]){max-width:' + LEFT + '}' +
    ':is(.navgoat,.menu-bar){right:auto!important;width:' + LEFT + '!important}' +
    'main.page-wrapper{width:' + LEFT + ';overflow-x:clip}' +
    ':is(.hero-background,.cover),:is(.side-social,.share-bar){display:none!important}' +
    ':is(.article-hero,.article-top).section{background:#151515;height:auto;min-height:0;padding-top:110px}' +
    ':is(.article-hero,.article-top) :is(.hero-intro,.cover-text),:is(.article-hero,.article-top) :is(.headline,.cover-title){max-width:100%!important;width:100%}' +
    'article.page-content :is(.post-text,.mt-article-text) figure:has(img),article.page-content .mt-gallery,article.page-content :is(.news-lead-image,.news-cover-picture){display:none!important}' +
    '.mt-facing{display:block;position:fixed;z-index:3;top:0;bottom:0;left:env(viewport-segment-left 1 0);width:env(viewport-segment-width 1 0);background:#151515;color:#ebe5db;overflow:hidden}' +
    '.mt-plate{position:absolute;inset:0;display:flex;overflow:auto hidden;scroll-snap-type:x mandatory;scrollbar-width:none;opacity:0;visibility:hidden;transition:opacity .35s,visibility 0s .35s}' +
    '.mt-plate.on{opacity:1;visibility:visible;transition:opacity .35s}' +
    '.mt-plate figure{flex:0 0 100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:14px;margin:0;padding:24px;scroll-snap-align:center}' +
    '.mt-plate:not(.on) button{visibility:hidden}.mt-plate.many figure{flex-basis:90%;padding:24px 10px}' +
    '.mt-facing .mt-plate figcaption i{display:block;margin-bottom:4px;font-style:normal;font-weight:600;color:#ebe5db}' +
    '.mt-quote.low,.mt-said,.mt-print-note{left:calc(' + LEFT + ' / 2)!important}' +
    '.mt-keys,.mt-dates,#mt-app-panel{left:env(viewport-segment-left 1 0);right:0;max-width:calc(env(viewport-segment-width 1 0) - 24px)}' +
    '.mt-plate button{all:unset;display:flex;min-height:0;cursor:zoom-in}.mt-plate button:focus-visible{outline:2px solid #f8db5a;outline-offset:3px}' +
    '.mt-plate img{display:block;width:100%;height:auto;max-height:100%;object-fit:contain;border-radius:2px}' +
    '.mt-plate.plate-cover figure{padding:0}.mt-plate.plate-cover img{height:100vh;max-height:none;object-fit:cover;border-radius:0}' +
    '.mt-facing .mt-plate figcaption{flex:none;margin:0;padding:0;border:0;max-width:none;background:none;font:400 13px/1.5 var(--_tokens---font-news,system-ui,sans-serif);color:#cfc7ba;text-align:center;text-wrap:balance}' +
    'article.page-content .mt-contents,article.page-content .mt-tr{width:auto!important;margin-left:17px!important;margin-right:17px!important;max-width:none}' +
    ':is(.up-button,.top-button){right:calc(100vw - ' + LEFT + ' + 12px)!important}' +
    (AR ? 'body>*:not(.mt-facing):not(.mt-lightbox):not(dialog):not([popover]){margin-right:auto!important;margin-left:0!important}' : '') +
    '}@media (prefers-reduced-motion:reduce){.mt-plate,.mt-plate.on{transition:none}}';

  var page = d.createElement('aside');
  page.className = 'mt-facing';
  page.setAttribute('aria-label', AR ? 'الصور' : EN ? 'Pictures' : 'Images');

  function shown(node) {
    while (node && !node.getClientRects().length) node = node.previousElementSibling || node.parentElement;
    return node;
  }
  /* Where the picture would have been: the end of what is still on the page before it. */
  function placeOf(node) {
    var before = shown(node.previousElementSibling || node.parentElement);
    return before ? before.getBoundingClientRect()[before.contains(node) ? 'top' : 'bottom'] : 0;
  }
  /* The last words before a picture. Pictures with none between them share one plate. */
  var PICTURE = '.mt-gallery, figure';
  function wordy(node) {
    return !(node.matches(PICTURE) && node.querySelector('img')) &&
      (/[^\s\u200b-\u200d\ufeff]/.test(node.textContent) || !!node.querySelector('iframe, video, img, hr'));
  }
  function lastWords(node) {
    for (var child = node.lastElementChild; child; child = child.previousElementSibling) {
      if (wordy(child)) return lastWords(child);
    }
    return node;
  }
  function wordsBefore(node) {
    for (; node && node !== article; node = node.parentElement) {
      for (var prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
        if (wordy(prev)) return lastWords(prev);
      }
    }
    return article;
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
      /* The viewer gives the focus back to the picture in the text, which is hidden here. */
      press.focus = function (how) { HTMLElement.prototype.focus.call(book.matches ? holder : press, how); };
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
    var last = plates[plates.length - 1];
    var words = place && wordsBefore(place);
    if (last && last.place && last.words === words) {
      figures.forEach(function (figure) { last.node.appendChild(figure); });
      return last.node;
    }
    var node = d.createElement('div');
    node.className = 'mt-plate';
    figures.forEach(function (figure) { node.appendChild(figure); });
    page.appendChild(node);
    plates.push({ place: place, words: words, node: node });
    return node;
  }
  function load(at) {
    if (!plates[at]) return;
    [].forEach.call(plates[at].node.querySelectorAll('img[data-src]'), function (img) {
      img.src = img.getAttribute('data-src');
      img.removeAttribute('data-src');
    });
  }

  var hero = d.querySelector(':is(.hero-image,.cover-picture)');
  var cover = hero && /url\("?([^")]+)"?\)/.exec(w.getComputedStyle(hero).backgroundImage);
  var lead = cover ? { src: cover[1], alt: '' } : article.querySelector(':is(.news-lead-image,.news-cover-picture)');
  if (lead) plate(null, [picture(lead, null, null)]).className += ' plate-cover';
  [].forEach.call(article.querySelectorAll(':is(.post-text,.mt-article-text) figure, .mt-gallery'), function (node) {
    if (node.parentElement.closest('figure, .mt-gallery')) return;
    var all = node.matches('.mt-gallery') ? [].slice.call(node.querySelectorAll('figure')) : [node];
    var figures = all.map(function (figure) {
      var img = figure.querySelector('img');
      return img && picture(img, figure.querySelector('figcaption'), figure.querySelector('button.mt-gallery__zoom') || img);
    }).filter(Boolean);
    if (figures.length) plate(node, figures);
  });
  if (!plates.length) return;
  plates.forEach(function (one) {
    var figures = one.node.children;
    if (figures.length < 2) return;
    one.node.className += ' many';
    [].forEach.call(figures, function (figure, i) {
      var line = figure.querySelector('figcaption') || figure.appendChild(d.createElement('figcaption'));
      line.count = (i + 1) + ' / ' + figures.length;
    });
  });
  d.head.appendChild(css);
  d.body.appendChild(page);

  /* Read again each time: a translation changes the words in the text. */
  function caption(at) {
    [].forEach.call(plates[at].node.querySelectorAll('figcaption'), function (line) {
      var words = line.source ? line.source.textContent : '';
      if (line.said === words) return;
      line.said = words;
      line.textContent = '';
      if (line.count) line.appendChild(d.createElement('i')).textContent = line.count;
      line.appendChild(d.createTextNode(words));
    });
  }
  var now = -1;
  var waiting = 0;
  function show() {
    waiting = 0;
    if (!book.matches) return;
    var line = w.innerHeight * 0.55;
    var at = 0;
    for (var i = 1; i < plates.length && placeOf(plates[i].place) < line; i++) at = i;
    if (at === now) { caption(at); return; }
    if (now >= 0) plates[now].node.classList.remove('on');
    now = at;
    load(at);
    load(at + 1);
    caption(at);
    plates[at].node.classList.add('on');
  }
  function soon() { if (!waiting) waiting = w.requestAnimationFrame(show); }
  w.addEventListener('scroll', soon, { passive: true });
  w.addEventListener('resize', soon);
  if (book.addEventListener) book.addEventListener('change', soon);
  new MutationObserver(soon).observe(article, { childList: true, characterData: true, subtree: true });
  show();
})(window, document);
