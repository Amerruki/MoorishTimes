/*!
 * MoorishShare v1.0: one Share button on phones and tablets.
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
  var row = doc.querySelector('.social-share-buttons');
  if (!row || !navigator.share || !window.matchMedia || !matchMedia('(pointer: coarse)').matches) return;

  var canonical = doc.querySelector('link[rel="canonical"]');
  var heading = doc.querySelector('h1');
  var page = {
    title: (heading && heading.textContent.trim()) || doc.title,
    url: (canonical && canonical.href) || location.origin + location.pathname
  };
  if (navigator.canShare && !navigator.canShare(page)) return;

  var style = doc.createElement('style');
  style.textContent =
    '.mt-share-away{position:absolute!important;left:-9999px!important;visibility:hidden!important}' +
    '.mt-share-sheet{margin:16px auto;text-align:center}' +
    '.mt-share-sheet button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-width:180px;min-height:44px;padding:0 24px;' +
    'border:1px solid currentColor;border-radius:15px;background:none;color:var(--mt-link,#1d7bbc);' +
    'font:700 14px/20px var(--_tokens---font-brand);letter-spacing:.08em;text-transform:uppercase;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.mt-share-sheet button:active{opacity:.6}' +
    '.mt-share-sheet button:focus-visible{outline:2px solid currentColor;outline-offset:2px}';
  doc.head.appendChild(style);

  var box = doc.createElement('div');
  box.className = 'mt-share-sheet';
  box.innerHTML = '<button type="button"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg><span></span></button>';
  var shareWord = doc.querySelector('[data-mt-word="share"]');
  box.querySelector('span').textContent = (shareWord && (shareWord.getAttribute('data-text') || '').trim()) || (/^en/i.test(doc.documentElement.lang) ? 'Share' : 'Partager');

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
