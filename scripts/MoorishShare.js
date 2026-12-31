/*!
 * MoorishShare v1.3: one Share button on phones and tablets.
 *
 * v1.3: the button is the site's own, Button and Quiet, with its icon in Button Icon.
 *
 * v1.2: the Arabic edition, where what leaves the screen leaves it on the right.
 *
 * Where the browser has the system's share sheet and the reader uses a finger,
 * the row of share links gives way to one button that opens the sheet with the
 * title and address of the page. Everywhere else the row stays as it is.
 *
 * Works on articles and news. Zero-dep ES5 IIFE, inert without the row.
 */
(function () {
  'use strict';

  var doc = document;
  var row = doc.querySelector(':is(.social-share-buttons,.share-buttons)');
  if (!row || !navigator.share || !window.matchMedia || !matchMedia('(pointer: coarse)').matches) return;

  var canonical = doc.querySelector('link[rel="canonical"]');
  var heading = doc.querySelector('h1');
  var page = {
    title: (heading && heading.textContent.trim()) || doc.title,
    url: (canonical && canonical.href) || location.origin + location.pathname
  };
  if (navigator.canShare && !navigator.canShare(page)) return;

  var lang = doc.documentElement.lang;
  var style = doc.createElement('style');
  style.textContent =
    '.mt-share-away{position:absolute!important;' + (/^ar/i.test(lang) ? 'right' : 'left') + ':-9999px!important;visibility:hidden!important}' +
    '.mt-share-sheet button{-webkit-tap-highlight-color:transparent}' +
    '.mt-share-sheet button:active{opacity:.6}' +
    '.mt-share-sheet button:focus-visible{outline:2px solid currentColor;outline-offset:2px}';
  doc.head.appendChild(style);

  var box = doc.createElement('div');
  box.className = 'share-sheet mt-share-sheet';
  box.innerHTML = '<button type="button" class="button quiet"><span class="button-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg></span><span></span></button>';
  var shareWord = doc.querySelector('[data-mt-word="share"]');
  box.querySelector('button > span:last-child').textContent = (shareWord && (shareWord.getAttribute('data-text') || '').trim()) || (/^ar/i.test(lang) ? 'شارك' : /^en/i.test(lang) ? 'Share' : 'Partager');

  /* The links stay in the page, out of sight, so the scripts that fill them still find them.
     Closing the sheet rejects with AbortError. Any other refusal brings the links back. */
  box.firstChild.addEventListener('click', function () {
    navigator.share(page).catch(function (error) {
      if (!error || error.name === 'AbortError' || error.name === 'InvalidStateError' || !box.parentNode) return;
      box.parentNode.removeChild(box);
      row.classList.remove('mt-share-away');
    });
  });
  row.parentNode.insertBefore(box, row);
  row.classList.add('mt-share-away');
})();
