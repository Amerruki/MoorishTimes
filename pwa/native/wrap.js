/*!
 * MoorishWrap v1.0.1 — the text of an article follows the outline of a picture.
 *
 * The photograph stays the one in the page: a mask hides its background, so the
 * full-screen view, the caption and the printed page keep working on it.
 * Loaded by native.js on the articles listed below.
 */
(function (w, d) {
  'use strict';
  // box: where the subject starts in the photograph (left, top), then the size of the photograph, against the subject's own width and height.
  // tall: the height of the subject; edge: its outline on the side of the text, x then y. Both in widths of the subject.
  // cut: the whole outline for the printed page, x and y in thousandths of the photograph.
  var PICTURES = [
    { file: 'juba-denier-bnf', mask: 'coin', side: 'right', most: 290, share: 38.5, box: [0.041, 0.0972, 1.0828, 1.1532], tall: 0.9389,
      edge: [0.496, 0, 0.364, 0.039, 0.292, 0.078, 0.217, 0.118, 0.162, 0.156, 0.092, 0.196, 0.063, 0.234, 0.031, 0.274, 0.015, 0.312, 0.004, 0.352, 0, 0.391, 0, 0.43, 0.006, 0.469, 0.003, 0.508, 0.005, 0.548, 0.019, 0.586, 0.028, 0.626, 0.04, 0.664, 0.05, 0.704, 0.07, 0.742, 0.09, 0.782, 0.122, 0.821, 0.165, 0.86, 0.222, 0.899, 0.304, 0.938],
      cut: '578 85 581 86 593 89 612 95 629 103 662 112 694 124 739 138 787 154 825 171 852 191 868 212 891 234 905 258 921 284 936 310 943 338 953 366 960 396 960 426 960 456 959 487 953 517 950 548 926 579 931 609 923 639 909 669 890 697 874 725 858 751 843 777 827 801 809 823 786 844 759 864 732 881 705 897 667 911 596 923 565 932 540 940 520 946 491 949 472 951 441 950 434 949 408 946 342 940 316 932 294 923 268 911 243 897 221 881 194 864 169 844 150 823 131 801 112 777 102 751 87 725 82 697 71 669 62 639 56 609 45 579 42 548 45 517 43 487 38 456 42 426 50 396 60 366 79 338 99 310 121 284 180 258 199 234 233 212 272 191 313 171 341 154 374 138 412 124 463 112 489 103 509 95 524 89 548 86 553 85' },
    { file: 'juba-cherchell', mask: 'head', side: 'left', up: true, most: 250, share: 36, box: [0.418, 0.2102, 1.8045, 1.2102], tall: 1.5023,
      edge: [0.644, 0, 0.783, 0.063, 0.83, 0.125, 0.886, 0.188, 0.908, 0.25, 0.919, 0.313, 0.923, 0.376, 0.91, 0.438, 0.892, 0.501, 0.868, 0.562, 0.862, 0.626, 0.854, 0.687, 0.838, 0.75, 0.815, 0.814, 0.791, 0.875, 0.802, 0.938, 0.847, 1, 0.917, 1.063, 0.971, 1.125, 0.977, 1.188, 0.968, 1.251, 0.938, 1.313, 0.959, 1.376, 0.985, 1.438, 0.998, 1.501],
      cut: '551 174 558 175 568 178 578 183 591 191 602 200 634 211 666 224 679 239 691 256 717 275 727 295 734 316 739 339 740 363 742 389 734 415 721 442 712 470 709 499 707 528 701 557 691 586 681 616 668 645 665 674 671 703 675 731 717 758 756 784 770 810 771 834 764 857 753 878 741 898 723 917 705 934 765 949 770 962 774 973 778 982 782 990 784 995 785 998 785 1000 232 999 233 998 235 995 240 990 246 982 254 973 263 962 274 949 339 934 317 917 300 898 285 878 269 857 260 834 261 810 279 784 295 758 337 731 369 703 388 674 387 645 373 616 368 586 362 557 342 528 337 499 328 470 323 442 325 415 319 389 309 363 313 339 313 316 320 295 333 275 349 256 372 239 389 224 402 211 431 200 454 191 470 183 517 178 539 175 543 174' },
    { file: '60d383f829c6ecdb1dc953f4', mask: 'moon', side: 'right', up: true, most: 290, share: 38.5, box: [0.4737, 0.0819, 1.9474, 1.2651], tall: 1,
      edge: [0.357, 0, 0.259, 0.041, 0.193, 0.084, 0.146, 0.125, 0.111, 0.166, 0.08, 0.209, 0.057, 0.25, 0.037, 0.29, 0.021, 0.333, 0.012, 0.374, 0.004, 0.415, 0, 0.458, 0, 0.499, 0, 0.54, 0.004, 0.583, 0.01, 0.624, 0.021, 0.665, 0.037, 0.708, 0.055, 0.749, 0.08, 0.789, 0.109, 0.832, 0.146, 0.873, 0.193, 0.914, 0.257, 0.957, 0.355, 0.998],
      cut: '519 65 529 66 544 69 559 74 574 80 591 89 608 100 624 112 641 128 655 143 670 162 683 180 695 200 707 223 717 247 726 270 734 296 741 322 747 348 751 376 755 404 756 431 757 459 757 487 755 515 751 542 747 570 741 596 734 622 726 649 717 672 707 695 695 718 683 738 670 757 655 775 641 790 624 806 609 818 592 829 575 838 560 844 545 849 532 852 522 855 478 854 468 852 455 849 440 844 425 838 408 829 391 818 376 806 359 790 345 775 330 757 317 738 305 718 293 695 283 672 274 649 266 622 259 596 253 570 249 542 245 515 243 487 243 459 244 431 245 404 249 376 253 348 259 322 266 296 274 270 283 247 293 223 305 200 317 180 330 162 345 143 359 128 376 112 392 100 409 89 426 80 441 74 456 69 471 66 481 65' }
  ];
  var article = d.querySelector('article.page-content');
  if (!article || w.mtWrap) return;
  w.mtWrap = true;

  function pct(n) { return +(n * 100).toFixed(3) + '%'; }
  function by(n) { return 'calc(var(--w)*' + n + ')'; }

  // The outline as a clip, grown a little on screen so that it only bounds the clicks and the mask draws the edge.
  function outline(cut, grow) {
    var n = cut.split(' ').map(Number), xs = n.filter(function (v, i) { return i % 2 === 0; }), ys = n.filter(function (v, i) { return i % 2; });
    function middle(list) { return (Math.min.apply(null, list) + Math.max.apply(null, list)) / 2; }
    var cx = middle(xs), cy = middle(ys);
    return 'clip-path:polygon(' + xs.map(function (x, i) {
      return ((cx + (x - cx) * grow) / 10).toFixed(2) + '% ' + ((cy + (ys[i] - cy) * grow) / 10).toFixed(2) + '%';
    }).join(',') + ')';
  }

  function rules(p) {
    var left = p.side === 'left', me = ':is(.post-text,.mt-article-text) figure.mt-wrap.mt-wrap-' + p.mask;
    var out = left ? '0px' : 'var(--w)', into = left ? 'var(--w)' : '0px';
    var line = [out + ' 0px'], bottom = 'calc(var(--w)*' + p.tall + ' + 6px)';
    for (var i = 0; i < p.edge.length; i += 2) line.push(by(p.edge[i]) + ' ' + by(p.edge[i + 1]));
    // Under the picture, the caption takes the full width.
    line.push(into + ' ' + bottom, into + ' max(100%,' + bottom + ')', out + ' max(100%,' + bottom + ')');
    var b = p.box;
    var mask = 'url(/pwa/native/mask-' + p.mask + '.webp) 0 0/100% 100% no-repeat';
    return me + '{--w:clamp(130px,' + p.share + 'vw,' + p.most + 'px);float:' + p.side + '!important;margin:6px ' + (left ? 'var(--g) 10px 0' : '0 10px var(--g)') + '!important;shape-outside:polygon(' + line.join(',') + ') border-box}' +
      me + '>div{aspect-ratio:1/' + p.tall + '}' +
      me + '>div>img{left:' + pct(-b[0]) + '!important;top:' + pct(-b[1]) + '!important;width:' + pct(b[2]) + '!important;height:' + pct(b[3]) + '!important;' +
      '-webkit-mask:' + mask + ';mask:' + mask + ';' + outline(p.cut, 1.04) + '}' +
      // A mask leaves a hairline around its box in a PDF; a drawn outline does not.
      '@media print{' + me + '>div>img{-webkit-mask:none;mask:none;' + outline(p.cut, 1) + '}}';
  }

  var all = ':is(.post-text,.mt-article-text) figure.mt-wrap';
  var css = '.mt-wraps::after{content:"";display:block;clear:both}.mt-wraps>:is(h2,h3,hr,blockquote,figure:not(.mt-wrap)){clear:both}' +
    all + '{--g:26px;shape-margin:var(--g);box-sizing:border-box;position:relative;display:block;width:var(--w)!important;min-width:0!important;max-width:none!important;height:auto!important;padding:0!important;border:0!important;background:none!important;transform:none!important}' +
    all + '>div{position:relative;width:100%!important;max-width:none!important;height:auto!important;margin:0!important;padding:0!important;overflow:hidden!important;background:none!important;filter:drop-shadow(0 6px 10px #0002)}' +
    all + '>div>img{position:absolute!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;margin:0!important;border-radius:0!important;object-fit:fill!important;transform:none!important}' +
    all + '>div:has(>img:focus-visible){outline:2px solid #1d7bbc;outline-offset:4px}' +
    all + '>figcaption{display:block!important;position:static!important;width:auto!important;min-width:0!important;max-width:none!important;margin:10px 0 0!important;padding:0!important;text-align:start!important;hyphens:none}' +
    '@media(max-width:767px){' + all + '{--g:14px}:is(.post-text,.mt-article-text) p.mt-wrapped{text-align:start}}' +
    '@media print{' + all + '.mt-wrap{--w:34mm!important;--g:4mm;break-inside:avoid}' + all + '>div{filter:none}}';

  var found = [];
  PICTURES.forEach(function (p) {
    var img = article.querySelector(':is(.post-text,.mt-article-text) figure>div>img[src*="' + p.file + '"]');
    var figure = img && img.closest('figure'), text = figure && figure[p.up ? 'previousElementSibling' : 'nextElementSibling'];
    if (!text || text.tagName !== 'P') return;
    css += rules(p);
    found.push({ figure: figure, text: text, up: p.up, mask: p.mask });
  });
  if (!found.length) return;
  var sheet = d.createElement('style');
  sheet.textContent = css;
  d.head.appendChild(sheet);

  // The line being read stays where it is when a picture above it changes size.
  function steady(change) {
    var mark = w.scrollY > 0 && d.elementFromPoint(w.innerWidth / 2, w.innerHeight / 2);
    var at = mark ? mark.getBoundingClientRect().top : null;
    change();
    if (at === null) return;
    var moved = mark.getBoundingClientRect().top - at;
    if (Math.abs(moved) > 1) w.scrollBy({ top: moved, behavior: 'instant' });
  }
  // A narrow column or large letters leave no room beside a picture: it goes back to its own line.
  function fit() {
    found.forEach(function (one) {
      if (!one.ready) return;
      var room = one.text.clientWidth / parseFloat(w.getComputedStyle(one.text).fontSize) >= 18;
      if (one.figure.classList.contains('mt-wrap') === room) return;
      steady(function () {
        one.figure.classList.toggle('mt-wrap', room);
        one.text.classList.toggle('mt-wrapped', room);
        one.text.parentNode.classList.add('mt-wraps');
        if (!one.up) return;
        var held = d.activeElement;
        one.text.parentNode.insertBefore(one.figure, room ? one.text : one.text.nextSibling);
        if (held !== d.activeElement && one.figure.contains(held)) held.focus({ preventScroll: true });
      });
    });
  }
  // Without its mask a picture would vanish, so it keeps its own line until the mask is here.
  found.forEach(function (one) {
    var mask = new Image();
    mask.onload = function () {
      one.ready = true;
      one.figure.classList.add('mt-wrap-' + one.mask);
      fit();
    };
    mask.src = '/pwa/native/mask-' + one.mask + '.webp';
  });
  w.addEventListener('resize', fit);
})(window, document);
