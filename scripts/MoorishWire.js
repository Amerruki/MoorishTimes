/*!
 * MoorishWire v1.4: day headings and tag filters for the news list.
 * v1.4: a filter picked far down brings the reader back to the start of the list.
 * v1.3: takes the place of the headings and filters the page arrives with.
 * v1.2: a date already written in words keeps its figures in data-date.
 * v1.1: the Arabic edition.
 * Reads the dates and tags already on the page. Inert without the list.
 */
(function () {
  'use strict';

  var LIST = '.news-front-grid';
  if (window.__mtWire || !document.querySelector(LIST)) return;
  window.__mtWire = true;

  var lang = /^(?:en|ar)$/.test(document.documentElement.lang) ? document.documentElement.lang : 'fr';

  /* Words set in the Designer, in the site's footer; the ones in this file are the fallback. */
  function word(name, fallback) {
    var node = document.querySelector('[data-mt-word="' + name + '"]');
    return (node && (node.getAttribute('data-text') || '').trim()) || fallback;
  }

  /* The look of the headings and buttons is in the Designer: Day Heading, Filter Row, Filter Chip. */
  function label(text) {
    var m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text);
    if (!m) return '';
    var day = new Date(Date.UTC(+m[3], m[2] - 1, +m[1]));
    var name = day.toLocaleDateString(lang, { weekday: 'long', timeZone: 'UTC' });
    return name.charAt(0).toUpperCase() + name.slice(1) + ' ' + (window.mtArabic ? window.mtArabic.date(m[0]) : m[0]);
  }

  function group() {
    var list = document.querySelector(LIST);
    if (!list) return;
    var sent = list.querySelectorAll('.mt-day[data-sent]');
    if (!sent.length && list.querySelector('.mt-day')) return;
    var items = list.querySelectorAll('.w-dyn-item');
    var last = '';
    for (var s = 0; s < sent.length; s++) list.removeChild(sent[s]);
    for (var i = 0; i < items.length; i++) {
      var date = items[i].querySelector(':is(.post-date,.article-card-date)');
      var figures = date && date.querySelector('[data-date]');
      var text = date ? label(figures ? figures.getAttribute('data-date') : date.textContent) : '';
      if (!text) return;
      if (text !== last) {
        var head = document.createElement('div');
        head.className = 'day-heading mt-day';
        head.setAttribute('role', 'presentation');
        head.textContent = text;
        list.insertBefore(head, items[i]);
        last = text;
      }
    }
    chips(list, items);
  }

  function chips(list, items) {
    var old = document.querySelector('.filter-row:not([data-mt-sample])');
    if (old) old.parentNode.removeChild(old);
    var counts = {};
    var names = [];
    for (var i = 0; i < items.length; i++) {
      var tag = items[i].querySelector(':is(.post-category,.article-card-label)');
      var name = tag ? tag.textContent.trim() : '';
      items[i].setAttribute('data-mt-tag', name);
      if (!name) continue;
      if (!counts[name]) { counts[name] = 0; names.push(name); }
      counts[name]++;
    }
    names = names.filter(function (n) { return counts[n] > 1; });
    names.sort(function (a, b) { return counts[b] - counts[a]; });
    if (names.length < 2) return;
    var row = document.createElement('div');
    row.className = 'filter-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', word('filter', lang === 'ar' ? 'اختر وسمًا' : lang === 'en' ? 'Filter by tag' : 'Filtrer par tag'));
    add('', word('all', lang === 'ar' ? 'الكل' : lang === 'en' ? 'All' : 'Tout'), items.length);
    for (var k = 0; k < names.length; k++) add(names[k], names[k], counts[names[k]]);
    list.parentNode.insertBefore(row, list);

    function add(value, text, count) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = value ? 'filter-chip' : 'filter-chip selected';
      chip.setAttribute('aria-pressed', value ? 'false' : 'true');
      chip.appendChild(document.createTextNode(text));
      var number = document.createElement('span');
      number.className = 'filter-count';
      number.textContent = count;
      chip.appendChild(number);
      chip.addEventListener('click', function () { pick(value, chip); });
      row.appendChild(chip);
    }

    function pick(value, chip) {
      var all = row.children;
      for (var c = 0; c < all.length; c++) {
        all[c].setAttribute('aria-pressed', all[c] === chip ? 'true' : 'false');
        all[c].className = all[c] === chip ? 'filter-chip selected' : 'filter-chip';
      }
      var head = null;
      for (var n = list.firstElementChild; n; n = n.nextElementSibling) {
        if (n.classList.contains('mt-day')) {
          head = n;
          head.hidden = true;
        } else {
          n.hidden = !!value && n.getAttribute('data-mt-tag') !== value;
          if (!n.hidden && head) head.hidden = false;
        }
      }
      chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      var gone = (parseFloat(getComputedStyle(row).top) || 0) + row.offsetHeight - list.getBoundingClientRect().top;
      if (gone > 0) window.scrollBy({ top: -gone, behavior: 'instant' });
    }
  }

  group();
  var swap = document.querySelector('#seamless-replace');
  if (swap && window.MutationObserver) {
    new MutationObserver(group).observe(swap.parentNode, { childList: true, subtree: true });
  }
})();
