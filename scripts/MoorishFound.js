(function () {
  'use strict';
  var box = document.querySelector('._404-page-wrap :is(.utility-page-content,.page-center)');
  if (!box || !window.fetch || !window.DOMParser) return;
  var en = /^en/i.test(document.documentElement.lang);
  var ar = /^ar/i.test(document.documentElement.lang);
  var list = ar ? '/ar/articles' : en ? '/en/articles' : '/articles';

  /* Words set in the Designer, in the site's footer; the ones in this file are the fallback. */
  function word(name, fallback) {
    var node = document.querySelector('[data-mt-word="' + name + '"]');
    return (node && (node.getAttribute('data-text') || '').trim()) || fallback;
  }
  /* What the page arrives with holds the places until the parts below take them, in one go. The search
     field stays: the reader may already be typing in it. */
  var field = box.querySelector('.found-search[data-sent]');
  if (field) field.removeAttribute('data-sent');
  var sent = box.querySelectorAll('[data-sent]');
  for (var s = 0; s < sent.length; s++) box.removeChild(sent[s]);

  var nav = document.querySelector('form:is(.nav-search,.menu-search), form.sheet-form');

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  if (nav && !field) {
    var form = make('form', 'found-search');
    var input = make('input', 'found-input');
    var go = make('button', 'found-button', ar ? '←' : '→');
    form.setAttribute('role', 'search');
    form.action = nav.getAttribute('action');
    input.type = 'search';
    input.name = 'query';
    input.required = true;
    input.maxLength = 256;
    input.placeholder = word('search', ar ? 'ابحث هنا' : en ? 'Search' : 'Rechercher');
    input.setAttribute('aria-label', input.placeholder);
    go.type = 'submit';
    go.setAttribute('aria-label', ar ? 'بحث' : en ? 'Search' : 'Chercher');
    form.appendChild(input);
    form.appendChild(go);
    box.appendChild(form);
  }

  var head = make('div', 'found-head');
  var all = make('a', 'found-link', word('see-all', ar ? 'شاهد المزيد' : en ? 'See all' : 'Tout voir'));
  var out = make('div', 'blog-side-posts rail-main not-found');
  head.appendChild(make('h2', 'found-title', word('recent', ar ? 'آخر المقالات' : en ? 'Recent' : 'Récents')));
  all.href = list;
  head.appendChild(all);
  out.setAttribute('aria-busy', 'true');
  for (var i = 0; i < 3; i++) out.appendChild(waiting());
  box.appendChild(head);
  box.appendChild(out);

  /* The look of a row is the "Row" version of the card in the Designer. */
  function asRow(row) {
    row.classList.remove('first');
    row.classList.add('row');
    var parts = row.querySelectorAll(':is(.post-v1,.mt-article-card), :is(.post-v1,.mt-article-card) [class]');
    for (var i = 0; i < parts.length; i++) parts[i].classList.add('w-variant-05f76a01-f01b-2c4a-f4f5-4fe96e554f4c', 'w-variant-a2182093-cef5-a148-bc32-347998d3b4f8');
    return row;
  }

  function waiting() {
    var row = make('div', 'post-huge story-item');
    var post = make('div', 'post-v1 mt-article-card');
    var thumb = make('div', 'post-v1-huge-thumb article-card-frame');
    var link = make('div', 'post-info-link article-card-plate w-inline-block');
    var info = make('div', 'post-v1-info-auto article-card-text');
    var title = make('h3', 'capitalize article-card-title');
    thumb.appendChild(make('div', 'post-thumb article-card-picture image-fit mt-skel'));
    title.appendChild(make('span', 'mt-skel', '\u00a0'));
    title.firstChild.style.cssText = 'display:block;width:80%';
    info.appendChild(title);
    link.appendChild(info);
    post.appendChild(thumb);
    post.appendChild(link);
    row.appendChild(post);
    row.setAttribute('aria-hidden', 'true');
    return asRow(row);
  }

  fetch(list).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.text();
  }).then(function (html) {
    var page = new DOMParser().parseFromString(html, 'text/html');
    var found = page.querySelectorAll(':is(.blog-side-posts,.rail-main) :is(.post-huge,.story-item).row');
    if (!found.length) found = page.querySelectorAll(':is(.blog-side-posts,.rail-main) :is(.post-huge,.story-item)');
    var rows = Array.prototype.slice.call(found, 0, 3);
    if (!rows.length) throw new Error('empty');
    while (out.firstChild) out.removeChild(out.firstChild);
    out.removeAttribute('aria-busy');
    rows.forEach(function (row) {
      out.appendChild(asRow(document.importNode(row, true)));
    });
  }).catch(function () {
    box.removeChild(head);
    box.removeChild(out);
  });
})();
