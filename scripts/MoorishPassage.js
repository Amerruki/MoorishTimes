/*!
 * MoorishPassage v1.1: one passage a day in the « Le saviez-vous ? » block.
 *
 * Every passage has its own small page, /passages/1 onwards, holding the same
 * block filled in. The page being read carries the block empty, with the number
 * of passages in data-total. When the reader comes near, today's page is
 * fetched and its block takes the place of the empty one.
 *
 * The day turns at midnight in Morocco, which keeps UTC all year. The first
 * passage ran on 25/12/2026; after the last one the round starts again. On the
 * very article a passage comes from, the next passage shows instead.
 *
 * v1.1: the passages exist in French and English only, so the block leaves the
 * Arabic pages.
 *
 * Zero-dep ES5 IIFE. Inert without the block and on the passage pages. If the
 * passage cannot be loaded, the block goes away.
 */
(function () {
  'use strict';

  var doc = document;
  var box = doc.querySelector('.passage');
  if (!box || /\/passages\//.test(location.pathname)) return;

  var DAY = 864e5;
  var FIRST_DAY = 20812;
  var total = parseInt(box.getAttribute('data-total'), 10);
  var base = (/^en/i.test(doc.documentElement.lang) ? '/en' : '') + '/passages/';
  var now = new Date();
  var today = Math.floor(now.getTime() / DAY) - FIRST_DAY;

  function drop() {
    if (box.parentNode) box.parentNode.removeChild(box);
  }

  function two(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function path(href) {
    return href.replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  }

  function show(next) {
    var date = next.querySelector('.passage-date');
    var photo = next.querySelector('.passage-photo');
    if (date) date.textContent = two(now.getUTCDate()) + '/' + two(now.getUTCMonth() + 1) + '/' + now.getUTCFullYear();
    if (photo) {
      if (/\.webp|\.jpe?g|\.png|\.avif/i.test(photo.getAttribute('src') || '')) photo.sizes = '112px';
      else photo.parentNode.removeChild(photo);
    }
    Array.prototype.forEach.call(next.querySelectorAll('script'), function (one) { one.parentNode.removeChild(one); });
    next = doc.importNode(next, true);
    next.className += ' is-ready';
    box.parentNode.replaceChild(next, box);
    box = next;
  }

  function load(day, again) {
    var number = (day % total + total) % total + 1;
    fetch(base + number).then(function (answer) {
      if (!answer.ok) throw new Error(answer.status);
      return answer.text();
    }).then(function (text) {
      var next = new DOMParser().parseFromString(text, 'text/html').querySelector('.passage');
      var title = next && next.querySelector('.passage-title');
      var link = next && next.querySelector('.passage-link');
      if (!title || !title.textContent.trim() || !link) throw new Error('empty');
      if (again && path(link.getAttribute('href') || '') === path(location.pathname)) load(day + 1, false);
      else show(next);
    }).catch(drop);
  }

  if (/^ar/i.test(doc.documentElement.lang) || !total || !window.fetch || !window.DOMParser) {
    drop();
    return;
  }
  if (!window.IntersectionObserver) {
    load(today, true);
    return;
  }
  var near = new IntersectionObserver(function (seen) {
    if (!seen.some(function (one) { return one.isIntersecting; })) return;
    near.disconnect();
    load(today, true);
  }, { rootMargin: '1200px 0px' });
  near.observe(box);
})();
