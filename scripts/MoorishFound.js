(function () {
  'use strict';
  var box = document.querySelector('._404-page-wrap .utility-page-content');
  if (!box || !window.fetch || !window.DOMParser) return;
  var en = /^en/i.test(document.documentElement.lang);
  var list = en ? '/en/articles' : '/articles';
  var nav = document.querySelector('form.nav-search, form.sheet-form');

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  if (nav) {
    var form = make('form', 'found-search');
    var input = make('input');
    var go = make('button', '', '→');
    form.setAttribute('role', 'search');
    form.action = nav.getAttribute('action');
    input.type = 'search';
    input.name = 'query';
    input.required = true;
    input.maxLength = 256;
    input.placeholder = en ? 'Search' : 'Rechercher';
    input.setAttribute('aria-label', input.placeholder);
    go.type = 'submit';
    go.setAttribute('aria-label', en ? 'Search' : 'Chercher');
    form.appendChild(input);
    form.appendChild(go);
    box.appendChild(form);
  }

  fetch(list).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.text();
  }).then(function (html) {
    var page = new DOMParser().parseFromString(html, 'text/html');
    var rows = Array.prototype.slice.call(page.querySelectorAll('.blog-side-posts .post-huge'), 0, 3);
    if (!rows.length) return;
    var head = make('div', 'found-head');
    var all = make('a', '', en ? 'See all' : 'Tout voir');
    var out = make('div', 'blog-side-posts');
    head.appendChild(make('h2', '', en ? 'Recent' : 'Récents'));
    all.href = list;
    head.appendChild(all);
    out.appendChild(make('div', 'post-huge found-first'));
    rows.forEach(function (row) {
      out.appendChild(document.importNode(row, true));
    });
    box.appendChild(head);
    box.appendChild(out);
  }).catch(function () {});
})();
