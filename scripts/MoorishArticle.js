/*!
 * MoorishArticle v1.6: contents, chapter bar, quote sources, picture credits,
 * folded references, the citation and the share line for the article template.
 *
 * v1.6: the Arabic edition, with its own number agreement and the chapter cuts
 * counted from the right.
 *
 * v1.5: the cards after the article come from two lists drawn at random, so the
 * second list drops the article the first one shows, and the one being read.
 *
 * v1.4: what is built here wears the site's own classes, so its look is changed
 * in the Designer (the Article Boxes component shows every part). The mt- names
 * stay for the states and for the scripts that look for these parts.
 *
 * v1.3: beside a chapter's name the mark is the short logo (styles/mt-logo.svg,
 * from the same release as this file), and it opens the homepage.
 *
 * v1.2: a picture on its way is held as a wide one, the most common, so it does
 * not grow when it lands. Load the script without defer and outside any script
 * optimizer: the contents are then there before the reader reaches the text.
 *
 * v1.1: « Citer cet article », a second folded line under the sources.
 *
 * Everything is read from the page: chapters are the level 2 headings of the
 * text, or its level 3 headings when it has fewer than two of the former.
 * Under three chapters the contents and the chapter bar stay off. Reading time
 * is the text's word count at 200 words a minute, rounded up.
 *
 * The gold bar itself belongs to MoorishProgress. This script lays the chapter
 * cuts over it and names the current chapter beside the logo.
 *
 * Zero-dep ES5 IIFE. Inert when the page has no article text. Loads after
 * MoorishGallery, with styles/mt-article.css.
 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var article = doc.querySelector('article.page-content');
  if (!article) return;
  var texts = article.querySelectorAll('.post-text:not(.references)');
  if (!texts.length) return;

  var base = ((doc.currentScript || {}).src || '').split('scripts/')[0];
  var EN = /^en/i.test(root.lang);
  var AR = /^ar/i.test(root.lang);
  var L = AR
    ? { contents: 'محتويات المقال', chapters: 'الفصول', source: ' مصدر', sources: ' مصادر', plain: 'مصادر', top: 'العودة إلى الأعلى', share: 'شارك', link: 'الرابط', copied: 'تم النسخ', cite: 'اقتبس هذا المقال', copy: 'نسخ', updated: 'تم التحديث في', open: '«\u00A0', close: '\u00A0»' }
    : EN
    ? { contents: 'Contents', chapters: 'Chapters', source: ' source', sources: ' sources', plain: 'Sources', top: 'Top', share: 'Share', link: 'Link', copied: 'Copied', cite: 'Cite this article', copy: 'Copy', updated: 'updated', open: '“', close: '”' }
    : { contents: 'Sommaire', chapters: 'Chapitres', source: ' source', sources: ' sources', plain: 'Sources', top: 'Haut de page', share: 'Partager', link: 'Lien', copied: 'Copié', cite: 'Citer cet article', copy: 'Copier', updated: 'mis à jour le', open: '«\u00A0', close: '\u00A0»' };

  /* The words can be changed in the Designer: the site's footer holds one empty element
     per word, with the word in data-text, in each language. The list above is what shows when one is missing or empty. */
  function word(name, fallback) {
    var node = doc.querySelector('[data-mt-word="' + name + '"]');
    return (node && (node.getAttribute('data-text') || '').trim()) || fallback;
  }
  ['contents', 'chapters', 'top', 'share', 'link', 'copied', 'cite', 'copy', 'updated'].forEach(function (name) {
    L[name] = word(name, L[name]);
  });
  L.source = ' ' + word('source', L.source.trim());
  L.sources = ' ' + word('sources', L.sources.trim());
  L.plain = word('sources-title', L.plain);
  // The mark after the Arabic comma keeps a date that follows a Latin name on its own side of it.
  var COMMA = AR ? '،\u200f ' : ', ';

  /* Arabic counts one and two without a figure, 3 to 10 with a plural, and the rest with a singular. */
  function minutesText(n) {
    if (!AR) return n + ' min';
    if (n === 1) return 'دقيقة واحدة';
    if (n === 2) return 'دقيقتان';
    return n + (n % 100 >= 3 && n % 100 <= 10 ? ' دقائق' : ' دقيقة');
  }
  function minutesShort(n) {
    return n + (AR ? ' د' : ' min');
  }
  function sourcesText(n) {
    if (!AR) return n + (n > 1 ? L.sources : L.source);
    var one = L.source.trim();
    if (n === 1) return one + ' واحد';
    if (n === 2) return one + 'ان';
    if (n % 100 >= 3 && n % 100 <= 10) return n + L.sources;
    return n + L.source + (n % 100 > 10 ? 'ًا' : '');
  }
  var WORDS_A_MINUTE = 200;
  var CREDIT = /^([\s\S]*?[.!?؟»"”)])\s+((?:الصورة|الصور|صورة|صور|تصوير|نقش|وثيقة|خريطة|رسم|المصدر|المصادر|مصدر|Photos?|Photographies?|Photographs?|Gravures?|Engravings?|Documents?|Cartes?|Maps?|Images?|Illustrations?|Crédits?|Credits?|Source|Sources)\s?:[\s\S]*)$/;
  var DASH = /^\s*(?:—|–|-)\s*\S/;
  var BLANK = /[\u200B-\u200D\uFEFF]/g;

  function el(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function words(node) {
    var text = node.textContent.trim();
    return text ? text.split(/\s+/).length : 0;
  }

  function each(list, fn) {
    for (var i = 0; i < list.length; i++) fn(list[i], i);
  }

  /* A last line reads as the source when it opens on a dash. Older pieces leave the
     dash out: there, a short line with no closing stop, under text that has one. */
  function readsAsSource(line, before) {
    line = line.replace(BLANK, '').trim();
    before = before.replace(BLANK, '').trim();
    if (DASH.test(line)) return true;
    return line.length > 3 && line.length < 90 && before.length > 80 &&
      /[.!?؟»"”)]$/.test(before) && !/[.!?؟»"”]$/.test(line);
  }

  function quoteSources() {
    each(article.querySelectorAll('.post-text:not(.references) blockquote'), function (quote) {
      var last = quote.lastElementChild;
      if (last && last.tagName === 'P' && last !== quote.firstElementChild) {
        if (readsAsSource(last.textContent, last.previousElementSibling.textContent)) last.className += ' mt-quote-source';
        return;
      }
      var breaks = quote.querySelectorAll('br');
      var at = breaks.length - 1;
      var rest = doc.createRange();
      while (at >= 0) {
        rest.setStartAfter(breaks[at]);
        rest.setEndAfter(quote.lastChild);
        if (rest.toString().replace(BLANK, '').trim()) break;
        at--;
      }
      if (at < 0 || breaks[at].parentNode !== quote && breaks[at].parentNode.parentNode !== quote) return;
      var before = doc.createRange();
      before.setStart(quote, 0);
      before.setEndBefore(breaks[at]);
      if (!readsAsSource(rest.toString(), before.toString())) return;
      var line = el('span', 'mt-quote-source');
      line.appendChild(rest.extractContents());
      while (breaks[at] && !gapText(quote, breaks[at])) {
        breaks[at].parentNode.removeChild(breaks[at]);
        at--;
      }
      quote.appendChild(line);
    });
  }

  /* Text left between a line break and the end of the quote */
  function gapText(quote, br) {
    var gap = doc.createRange();
    gap.setStartAfter(br);
    gap.setEndAfter(quote.lastChild);
    return gap.toString().replace(BLANK, '').trim();
  }

  function credits() {
    each(article.querySelectorAll('.post-text figcaption'), function (caption) {
      if (caption.children.length) return;
      var parts = CREDIT.exec(caption.textContent.trim());
      if (!parts) return;
      caption.textContent = parts[1] + ' ';
      caption.appendChild(el('span', 'picture-credit mt-credit', parts[2]));
    });
  }

  function shapes() {
    each(article.querySelectorAll('.post-text figure.w-richtext-figure-type-image img'), function (img) {
      var figure = img.closest('figure');
      function mark() {
        if (!img.naturalWidth) return;
        var ratio = img.naturalWidth / img.naturalHeight;
        figure.classList.toggle('mt-tall', ratio < 1);
        figure.classList.toggle('mt-wide', img.naturalWidth >= 800 && ratio >= 1.2);
      }
      if (img.complete) mark();
      else {
        figure.classList.add('mt-wide');
        img.addEventListener('load', mark, { once: true });
      }
    });
  }

  function foldSources() {
    var list = article.querySelector('.post-text.references');
    if (!list || !list.textContent.trim()) return;
    var label = article.querySelector('.references-label');
    var count = list.querySelectorAll('li').length;
    var box = el('details', 'fold-box sources mt-sources');
    var line = el('summary', 'fold-line', count ? sourcesText(count) : L.plain);
    list.classList.add('folded');
    list.parentNode.insertBefore(box, label || list);
    box.appendChild(line);
    box.appendChild(list);
    if (label) label.parentNode.removeChild(label);

    /* A closed fold keeps its height for anyone who measures it. Out of the text's
       class while closed, the references no longer count in the reading progress. */
    function refit() {
      list.classList.toggle('post-text', box.open);
      window.dispatchEvent(new Event('resize'));
    }
    box.addEventListener('toggle', refit);

    var openedToPrint = false;
    window.addEventListener('beforeprint', function () {
      if (box.open) return;
      openedToPrint = box.open = true;
      list.classList.add('post-text');
    });
    window.addEventListener('afterprint', function () {
      if (openedToPrint) box.open = openedToPrint = false;
    });
    list.classList.remove('post-text');
  }

  function findChapters() {
    var heads = article.querySelectorAll('.post-text:not(.references) h2');
    if (heads.length < 2) heads = article.querySelectorAll('.post-text:not(.references) h3');
    var found = [];
    each(heads, function (head) {
      if (head.textContent.trim()) found.push({ head: head, title: head.textContent.trim(), words: 0 });
    });
    return found;
  }

  function countWords(chapters) {
    var total = 0;
    var current = -1;
    each(texts, function (text) {
      each(text.children, function (block) {
        if (current + 1 < chapters.length && chapters[current + 1].head === block) current++;
        var n = words(block);
        total += n;
        if (current >= 0) chapters[current].words += n;
      });
    });
    return total;
  }

  /* The site's own handler for in-page links stops headings flush under the header.
     Kept from it, the browser jumps by itself and leaves the room the stylesheet asks for. */
  function ownJump(e) {
    e.stopPropagation();
  }

  function chapterList(chapters, menu) {
    var list = el('ol', 'contents-list' + menu);
    list.addEventListener('click', ownJump);
    each(chapters, function (chapter, i) {
      var item = el('li');
      var link = el('a', 'contents-row' + menu);
      link.href = '#' + chapter.head.id;
      link.appendChild(el('b', 'contents-number' + menu, String(i + 1)));
      link.appendChild(el('span', 'contents-title', chapter.title));
      link.appendChild(el('i', 'contents-minutes' + menu, minutesShort(Math.max(1, Math.round(chapter.words / WORDS_A_MINUTE)))));
      item.appendChild(link);
      list.appendChild(item);
    });
    return list;
  }

  function contents(chapters, minutes) {
    var box = el('details', 'fold-box contents mt-contents');
    var line = el('summary', 'fold-line');
    line.appendChild(el('span', '', L.contents));
    line.appendChild(el('i', 'fold-count', minutesShort(minutes)));
    box.appendChild(line);
    box.appendChild(chapterList(chapters, ''));
    if (window.matchMedia && matchMedia('(min-width: 992px)').matches) box.open = true;
    article.insertBefore(box, article.firstChild);
  }

  function mark(nav) {
    var star = nav.querySelector('.nav-logo-link .disassemled-logo:not(.missing-piece)');
    if (!star || !base) return;
    var logo = star.cloneNode(false);
    logo.classList.add('mt-mark');
    logo.removeAttribute('loading');
    logo.setAttribute('data-glint', '');
    logo.onload = function () { star.parentNode.appendChild(logo); };
    logo.src = base + 'styles/mt-logo.svg';
  }

  function chapterBar(chapters) {
    var bar = doc.querySelector('.progress-bar');
    var nav = doc.querySelector('.nav-container');
    if (!bar || !nav) return;

    var cuts = el('div', 'mt-cuts');
    cuts.setAttribute('aria-hidden', 'true');
    each(chapters.slice(1), function () { cuts.appendChild(el('i')); });
    bar.parentNode.insertBefore(cuts, bar.nextSibling);

    var canPop = 'popover' in HTMLElement.prototype;
    var button = el(canPop ? 'button' : 'div', 'mt-chapter');
    var number = el('b', 'chapter-number');
    var name = el('span', 'chapter-label');
    button.appendChild(number);
    button.appendChild(name);
    nav.appendChild(button);
    mark(nav);

    var pop = null;
    if (canPop) {
      pop = el('nav', 'chapter-menu mt-chapters');
      pop.id = 'mt-chapters';
      pop.setAttribute('popover', '');
      pop.setAttribute('aria-label', L.chapters);
      pop.appendChild(chapterList(chapters, ' menu'));
      var up = el('a', 'chapter-menu-top mt-chapters-top', L.top);
      up.href = '#Hero';
      up.addEventListener('click', ownJump);
      pop.appendChild(up);
      doc.body.appendChild(pop);
      button.type = 'button';
      button.setAttribute('popovertarget', 'mt-chapters');
      pop.addEventListener('click', function (e) {
        if (e.target.closest('a')) pop.hidePopover();
      }, true);
    }
    var links = pop ? pop.querySelectorAll('li a') : [];
    var first = texts[0];
    var current = -2;
    var waiting = false;

    function navHeight() {
      return Math.round(parseFloat(getComputedStyle(bar).top)) || 90;
    }

    function lastText() {
      var last = null;
      each(article.querySelectorAll('.post-text'), function (text) {
        if (text.offsetParent !== null) last = text;
      });
      return last;
    }

    function frame() {
      waiting = false;
      var last = lastText();
      if (!last) return;
      var edge = navHeight();
      var start = first.getBoundingClientRect().top;
      var end = last.getBoundingClientRect().bottom;
      var span = end - start;
      var view = window.innerHeight || root.clientHeight;
      var active = -1;
      each(chapters, function (chapter, i) {
        var top = chapter.head.getBoundingClientRect().top;
        if (top < edge + 40) active = i;
        if (i) cuts.children[i - 1].style[AR ? 'right' : 'left'] = Math.min(100, (top - start + view - edge - 40) / span * 100) + '%';
      });
      root.classList.toggle('mt-reading', start < edge && article.getBoundingClientRect().bottom > edge);
      root.classList.toggle('mt-in-chapter', start < edge && end > edge + 60 && active >= 0);
      if (active === current) return;
      current = active;
      if (active >= 0) {
        number.textContent = active + 1;
        name.textContent = chapters[active].title;
        button.setAttribute('aria-label', L.chapters + ': ' + (active + 1) + COMMA + chapters[active].title);
      }
      each(links, function (link, i) {
        if (i === active) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }

    function ask() {
      if (waiting) return;
      waiting = true;
      if (window.requestAnimationFrame && !doc.hidden) requestAnimationFrame(frame);
      else setTimeout(frame, 33);
    }

    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    window.addEventListener('load', ask);
    ask();
  }

  function readingTime(minutes) {
    var date = doc.querySelector('.hero-byline-row .article-date');
    if (date) date.appendChild(el('span', 'mt-minutes', minutesText(minutes)));
  }

  /* The dot before the revision date takes the only ::before its element has */
  function revisionDate() {
    var date = doc.querySelector('.hero-byline-row .updated-date:not(.w-dyn-bind-empty)');
    if (!date) return;
    var label = el('span', 'mt-revised', date.textContent);
    label.setAttribute('data-label', L.updated);
    date.textContent = '';
    date.appendChild(label);
  }

  function pageAddress() {
    var canonical = doc.querySelector('link[rel="canonical"]');
    return (canonical && canonical.href) || location.origin + location.pathname;
  }

  function copyButton(name, className, text) {
    var button = el('button', className, name);
    button.type = 'button';
    button.setAttribute('aria-live', 'polite');
    button.addEventListener('click', function () {
      navigator.clipboard.writeText(text).then(function () {
        button.textContent = L.copied;
        setTimeout(function () { button.textContent = name; }, 2000);
      }, function () {});
    });
    return button;
  }

  function canCopy() {
    return !!(navigator.clipboard && navigator.clipboard.writeText);
  }

  /* Day first in every edition. MoorishArabic.js, loaded before this file, spells the month out. */
  function dayText(day, month, year) {
    var text = day + '/' + month + '/' + year;
    return AR && window.mtArabic ? window.mtArabic.date(text) : text;
  }

  /* Author, title, magazine, date, address. An author the page hides is left out. Without a list of sources the line
     goes above the tags, where the sources would have been. */
  function citation() {
    var title = doc.querySelector('h1');
    var after = article.querySelector('.mt-sources');
    var tags = article.querySelector('.post-tags');
    if (!title || !title.textContent.trim() || (!after && !tags)) return;
    var author = [].filter.call(doc.querySelectorAll('.hero-byline-row .post-hero-author a'), function (one) {
      return one.textContent.trim() && !one.closest('.w-condition-invisible');
    })[0];
    var date = doc.querySelector('meta[property="article:published_time"]');
    date = date && /^(\d{4})-(\d\d)-(\d\d)/.exec(date.content);
    var text = (author ? author.textContent.trim() + COMMA : '') +
      L.open + title.textContent.trim() + L.close + COMMA + 'The Moorish Times' +
      (date ? COMMA + dayText(date[3], date[2], date[1]) : '') + '. ' + pageAddress();
    var box = el('details', 'fold-box sources ' + (after ? 'citation ' : '') + 'mt-sources mt-cite');
    box.appendChild(el('summary', 'fold-line', L.cite));
    box.appendChild(el('p', 'citation-text', text));
    if (canCopy()) box.appendChild(copyButton(L.copy, 'citation-button', text));
    if (after) after.parentNode.insertBefore(box, after.nextSibling);
    else tags.parentNode.insertBefore(box, tags);
    box.addEventListener('toggle', function () { window.dispatchEvent(new Event('resize')); });
  }

  /* One quiet line of plain links after the text. The page brings the WhatsApp link;
     the others need no more than an address, so no outside script loads for them. */
  function shareRow() {
    var row = article.querySelector('.social-share-buttons');
    if (!row) return;
    var url = pageAddress();
    var title = doc.querySelector('h1');
    title = title ? title.textContent.trim() : doc.title;
    var whatsapp = row.querySelector('a[href*="wa.me"]');
    var line = el('div', 'share-line mt-share');
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', L.share);
    line.appendChild(el('span', 'share-label', L.share));

    function out(name, href) {
      var link = el('a', 'share-link', name);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener';
      line.appendChild(link);
    }

    out('WhatsApp', whatsapp ? whatsapp.href : 'https://wa.me/?text=' + encodeURIComponent(title + '\n' + url));
    out('X', 'https://x.com/intent/post?text=' + encodeURIComponent(title) + '&url=' + encodeURIComponent(url) + '&via=MoorishTimes');
    out('Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url));
    if (canCopy()) line.appendChild(copyButton(L.link, 'share-link', url));
    row.textContent = '';
    row.appendChild(line);
  }

  function pathOf(link) {
    return link.pathname.replace(/\/$/, '');
  }

  function dropRepeats() {
    var lead = doc.querySelector('.after-lead a[href]');
    if (!lead) return;
    var shown = [location.pathname.replace(/\/$/, ''), pathOf(lead)];
    each(doc.querySelectorAll('.after-rows .w-dyn-item'), function (item) {
      var link = item.querySelector('a[href]');
      if (link && shown.indexOf(pathOf(link)) > -1) item.parentNode.removeChild(item);
    });
  }

  quoteSources();
  credits();
  shapes();
  foldSources();
  citation();
  shareRow();
  var chapters = findChapters();
  each(chapters, function (chapter, i) {
    if (!chapter.head.id) chapter.head.id = 'chapitre-' + (i + 1);
  });
  var minutes = Math.max(1, Math.ceil(countWords(chapters) / WORDS_A_MINUTE));
  readingTime(minutes);
  revisionDate();
  dropRepeats();
  if (chapters.length >= 3) {
    contents(chapters, minutes);
    chapterBar(chapters);
  }
})();
