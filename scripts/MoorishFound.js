(function () {
  'use strict';
  var box = document.querySelector('._404-page-wrap .utility-page-content');
  if (!box || !window.fetch || !window.DOMParser) return;
  var en = /^en/i.test(document.documentElement.lang);
  var list = en ? '/en/articles' : '/articles';

  /* Words set in the Designer, in the site's footer; the ones in this file are the fallback. */
  function word(name, fallback) {
    var node = document.querySelector('[data-mt-word="' + name + '"]');
    return (node && (node.getAttribute('data-text') || '').trim()) || fallback;
  }
  var nav = document.querySelector('form.nav-search, form.sheet-form');

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  if (nav) {
    var form = make('form', 'found-search');
    var input = make('input', 'found-input');
    var go = make('button', 'found-button', '→');
    form.setAttribute('role', 'search');
    form.action = nav.getAttribute('action');
    input.type = 'search';
    input.name = 'query';
    input.required = true;
    input.maxLength = 256;
    input.placeholder = word('search', en ? 'Search' : 'Rechercher');
    input.setAttribute('aria-label', input.placeholder);
    go.type = 'submit';
    go.setAttribute('aria-label', en ? 'Search' : 'Chercher');
    form.appendChild(input);
    form.appendChild(go);
    box.appendChild(form);
  }

  var head = make('div', 'found-head');
  var all = make('a', 'found-link', word('see-all', en ? 'See all' : 'Tout voir'));
  var out = make('div', 'blog-side-posts not-found');
  head.appendChild(make('h2', 'found-title', word('recent', en ? 'Recent' : 'Récents')));
  all.href = list;
  head.appendChild(all);
  out.setAttribute('aria-busy', 'true');
  out.appendChild(make('div', 'post-huge found-first'));
  for (var i = 0; i < 3; i++) out.appendChild(waiting());
  box.appendChild(head);
  box.appendChild(out);

  function waiting() {
    var row = make('div', 'post-huge');
    var post = make('div', 'post-v1');
    var thumb = make('div', 'post-v1-huge-thumb');
    var link = make('div', 'post-info-link w-inline-block');
    var info = make('div', 'post-v1-info-auto');
    var title = make('h3', 'capitalize');
    thumb.appendChild(make('div', 'post-thumb image-fit mt-skel'));
    title.appendChild(make('span', 'mt-skel', '\u00a0'));
    title.firstChild.style.cssText = 'display:block;width:80%';
    info.appendChild(title);
    link.appendChild(info);
    post.appendChild(thumb);
    post.appendChild(link);
    row.appendChild(post);
    row.setAttribute('aria-hidden', 'true');
    return row;
  }

  fetch(list).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.text();
  }).then(function (html) {
    var page = new DOMParser().parseFromString(html, 'text/html');
    var rows = Array.prototype.slice.call(page.querySelectorAll('.blog-side-posts .post-huge'), 0, 3);
    if (!rows.length) throw new Error('empty');
    while (out.childNodes.length > 1) out.removeChild(out.lastChild);
    out.removeAttribute('aria-busy');
    rows.forEach(function (row) {
      out.appendChild(document.importNode(row, true));
    });
  }).catch(function () {
    box.removeChild(head);
    box.removeChild(out);
  });
})();
