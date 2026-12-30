/*!
 * MoorishArabic v1.0: the dates of the Arabic edition.
 *
 * The CMS prints its dates in figures, day first. Here 12/1/2021 becomes
 * 12 يناير 2021, with the month names used in Morocco. Only a text that is a date
 * and nothing else is rewritten, and never inside the article's text or its
 * sources. What other scripts add later (a page of a list, the rows of the page
 * not found) is read as it arrives.
 *
 * window.mtArabic.date('12/1/2021') gives the same words to the other scripts,
 * and window.mtArabic.dates(node) rewrites the dates under a node.
 *
 * Load it in the page head, before the other scripts. Zero-dep ES5 IIFE, inert
 * unless the page is in Arabic.
 */
(function () {
  'use strict';

  var doc = document;
  if (!/^ar/i.test(doc.documentElement.lang) || window.mtArabic) return;

  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
  var DATE = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/;
  var LEFT_ALONE = ':is(.post-text,.mt-article-text), .references, .citation-text, script, style, textarea';

  function date(text) {
    var part = DATE.exec(text);
    var month = part && MONTHS[part[2] - 1];
    return month && +part[1] >= 1 && +part[1] <= 31 ? +part[1] + ' ' + month + ' ' + part[3] : text;
  }

  function rewrite(text) {
    var words = date(text.nodeValue);
    if (words !== text.nodeValue && text.parentNode && !text.parentNode.closest(LEFT_ALONE)) text.nodeValue = words;
  }

  function dates(node) {
    if (node.nodeType === 3) return rewrite(node);
    if (node.nodeType !== 1) return;
    var walk = doc.createTreeWalker(node, NodeFilter.SHOW_TEXT, null, false);
    while (walk.nextNode()) rewrite(walk.currentNode);
  }

  function start() {
    dates(doc.body);
    if (!window.MutationObserver) return;
    new MutationObserver(function (changes) {
      changes.forEach(function (change) {
        [].forEach.call(change.addedNodes, dates);
      });
    }).observe(doc.body, { childList: true, subtree: true });
  }

  window.mtArabic = { date: date, dates: dates };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})();
