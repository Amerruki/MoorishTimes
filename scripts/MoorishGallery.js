/*!
 * MoorishGallery v2.7 — CMS photo galleries as grid + lightbox.
 * One script, replaces both the 2021 slider-init paste and mt-gallery.js.
 *
 * v2.7: the Arabic edition. There the next picture is on the left, for the arrow
 * keys and the swipe alike.
 *
 * v2.6: a picture on its way holds its place with a grey ground (.mt-wait),
 * then fades in (.mt-arrived). Load the script without defer and outside any
 * script optimizer, so the grids are there before the reader reaches them.
 *
 * v2.5: on articles, a picture inside the text opens in the same lightbox,
 * with its own caption.
 *
 * v2.4: no fade when the reader asks for reduced motion, and a held Enter no
 * longer opens and closes the viewer in a loop.
 *
 * v2.3: labels follow the page language, and the keyboard stays inside the
 * open lightbox: focus goes to Close, Tab loops over its buttons, and closing
 * returns to the picture that opened it.
 *
 * v2.2: a picture's caption shows under it in the lightbox. It comes from the
 * alt of the hidden image the template keeps in each CMS item; a picture with
 * no alt, or an item with no image, opens without a caption.
 *
 * v2.1: galleries anchor on the CMS wrapper when the slider element is absent
 * — the 7 template slider components are now deletable in the Designer (the
 * wrappers stay: they are the data). Layout niceties live in mt-gallery.css
 * (orphan-tile spans, editorial-gutter alignment).
 *
 * Why v2: v1 populated the CMS slider DOM and a stylesheet dressed it as a
 * grid — but the platform slider engine (autoplay fade, 4s) kept writing inline
 * transform/visibility on the same nodes, flying tiles off-screen and leaving
 * the mask's height as an empty gap. Rig tape: translateX(-7063px) +
 * visibility:hidden on every slide, every tick.
 *
 * v2 never fights the engine: for each #MultiImageCollectionWrapperN it reads
 * the CMS items' background-image URLs, builds its own .mt-gallery grid of
 * lazy <img> tiles in the slider's place, then REMOVES the slider and wrapper
 * nodes entirely — the slider engine finds nothing to bind. All images show
 * (no more slide-count cap). Empty galleries and empty rich-text sections
 * self-remove. Click a tile for the lightbox (Esc / arrows / swipe).
 *
 * Runs IMMEDIATELY at parse time (the script sits at end of body, below the
 * content): the slider nodes are gone before the platform's DOM-ready slider init
 * queries ".w-slider", so the engine never binds and no autoplay timer ever
 * starts. Falls back to DOMContentLoaded only if it finds nothing mid-parse
 * (e.g. someone moves the tag into the head). No dependencies.
 */
(function () {
  'use strict';

  var MAX_GALLERIES = 20;
  var RTL = document.documentElement.dir === 'rtl';
  var LABELS = /^ar/i.test(document.documentElement.lang) ? {
    gallery: 'معرض الصور ',
    enlarge: 'تكبير الصورة ',
    zoom: 'تكبير الصورة',
    image: 'الصورة ',
    of: ' من ',
    dialog: 'معرض الصور',
    close: 'إغلاق',
    prev: 'الصورة السابقة',
    next: 'الصورة التالية'
  } : /^en/i.test(document.documentElement.lang) ? {
    gallery: 'Photo gallery ',
    enlarge: 'Enlarge image ',
    zoom: 'Enlarge image',
    image: 'Image ',
    of: ' of ',
    dialog: 'Image gallery',
    close: 'Close',
    prev: 'Previous image',
    next: 'Next image'
  } : {
    gallery: 'Galerie photo ',
    enlarge: 'Agrandir l’image ',
    zoom: 'Agrandir l’image',
    image: 'Image ',
    of: ' sur ',
    dialog: 'Galerie d’images',
    close: 'Fermer',
    prev: 'Image précédente',
    next: 'Image suivante'
  };

  function el(tag, className, attrs) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) node.setAttribute(k, attrs[k]);
      }
    }
    return node;
  }

  // Quoted url("…") first — filenames may contain ')' (e.g. "(1887-1981).jpg"),
  // so a naive [^)]+ match truncates. Unquoted url(…) as fallback.
  function extractUrl(style) {
    var m = style.match(/url\((['"])([\s\S]*?)\1\)/);
    if (!m) m = style.match(/url\(([^)]*)\)/);
    var url = m ? (m[2] !== undefined ? m[2] : m[1]).trim() : '';
    return url && url !== 'none' ? url : null;
  }

  function readImages(wrapper) {
    var images = [];
    var items = wrapper.querySelectorAll('.w-dyn-item');
    for (var i = 0; i < items.length; i++) {
      var url = extractUrl(items[i].getAttribute('style') || '');
      var source = items[i].querySelector('img');
      var caption = ((source && source.getAttribute('alt')) || '').trim();
      if (url) images.push({ url: url, caption: caption });
    }
    return images;
  }

  function buildGallery(images, n) {
    var g = el('div', 'mt-gallery', {
      'data-count': images.length,
      role: 'group',
      'aria-label': LABELS.gallery + n
    });
    for (var i = 0; i < images.length; i++) {
      var fig = el('figure', 'mt-gallery__item');
      var btn = el('button', 'mt-gallery__zoom', {
        type: 'button',
        'data-index': i,
        'aria-label': LABELS.enlarge + (i + 1) + LABELS.of + images.length +
          (images[i].caption ? ': ' + images[i].caption : '')
      });
      var img = el('img', null, { alt: images[i].caption, loading: 'lazy', decoding: 'async' });
      img.src = images[i].url;
      btn.appendChild(img);
      hold(img);
      fig.appendChild(btn);
      g.appendChild(fig);
    }
    return g;
  }

  // Until its picture is there, the frame keeps the room and the grey ground.
  function hold(img) {
    var frame = img.parentNode;
    if (img.complete) return;
    frame.classList.add('mt-wait');
    function done(e) {
      frame.classList.remove('mt-wait');
      if (e.type === 'load') frame.classList.add('mt-arrived');
      img.removeEventListener('load', done);
      img.removeEventListener('error', done);
    }
    img.addEventListener('load', done);
    img.addEventListener('error', done);
  }

  function initGalleries() {
    var built = [];
    built.found = 0;
    for (var n = 1; n <= MAX_GALLERIES; n++) {
      var slider = document.getElementById('MultiImageSlider' + n);
      var wrapper = document.getElementById('MultiImageCollectionWrapper' + n);
      if (!slider && !wrapper) continue;
      built.found++;

      var conditionHidden =
        (slider && slider.className.indexOf('w-condition-invisible') !== -1) ||
        (!slider && wrapper && wrapper.className.indexOf('w-condition-invisible') !== -1);
      var images = wrapper ? readImages(wrapper) : [];
      var anchor = slider || wrapper;

      if (anchor && images.length && !conditionHidden) {
        var gallery = buildGallery(images, n);
        anchor.parentNode.insertBefore(gallery, anchor);
        built.push({ gallery: gallery, images: images });
      }
      // Either way the platform slider machinery leaves the page.
      if (slider) slider.parentNode.removeChild(slider);
      if (wrapper) wrapper.parentNode.removeChild(wrapper);
    }
    return built;
  }

  // ── Empty rich-text sections self-remove (unchanged from mt-gallery) ──
  function hideEmptySections() {
    var richTexts = document.querySelectorAll('.w-richtext');
    for (var i = 0; i < richTexts.length; i++) {
      var rt = richTexts[i];
      var parent = rt.closest('[class*="post-text"], [class*="mt-article-text"]') || rt;
      if (parent.classList.contains('references')) continue;
      if (rt.textContent.trim() || rt.querySelector('img') || rt.querySelector('figure')) continue;
      parent.style.display = 'none';
      var prev = parent.previousElementSibling;
      if (prev && (prev.classList.contains('divider') || prev.classList.contains('section-divider'))) {
        prev.style.display = 'none';
      }
    }
  }

  // ── Lightbox ──
  var lightbox, lightboxClose, lightboxImg, lightboxCaption, lightboxCounter, opener, currentImages = [], currentIndex = 0;

  function createLightbox() {
    lightbox = el('div', 'mt-lightbox', {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': LABELS.dialog
    });

    var close = el('button', 'mt-lightbox__close', { type: 'button', 'aria-label': LABELS.close });
    close.textContent = '×';
    lightboxClose = close;
    var prev = el('button', 'mt-lightbox__nav mt-lightbox__prev', { type: 'button', 'aria-label': LABELS.prev });
    prev.textContent = '‹';
    lightboxImg = el('img', 'mt-lightbox__img', { alt: '' });
    var next = el('button', 'mt-lightbox__nav mt-lightbox__next', { type: 'button', 'aria-label': LABELS.next });
    next.textContent = '›';
    lightboxImg.addEventListener('load', showCaption);
    lightboxImg.addEventListener('error', showCaption);
    lightboxCaption = el('div', 'mt-lightbox__caption', { 'aria-live': 'polite' });
    lightboxCounter = el('div', 'mt-lightbox__counter');

    lightbox.appendChild(close);
    lightbox.appendChild(prev);
    lightbox.appendChild(lightboxImg);
    lightbox.appendChild(lightboxCaption);
    lightbox.appendChild(next);
    lightbox.appendChild(lightboxCounter);
    document.body.appendChild(lightbox);

    close.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    prev.addEventListener('click', function (e) { e.stopPropagation(); navigate(-1); });
    next.addEventListener('click', function (e) { e.stopPropagation(); navigate(1); });
    document.addEventListener('keydown', function (e) {
      if (e.repeat && (e.key === 'Enter' || e.key === ' ') && togglesViewer(e.target)) e.preventDefault();
      if (!lightbox.classList.contains('active')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') navigate(RTL ? 1 : -1);
      if (e.key === 'ArrowRight') navigate(RTL ? -1 : 1);
      if (e.key === 'Tab') keepFocusInside(e);
    });
    var touchStartX = 0;
    lightbox.addEventListener('touchstart', function (e) {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });
    lightbox.addEventListener('touchend', function (e) {
      var diff = touchStartX - e.changedTouches[0].screenX;
      if (Math.abs(diff) > 50) navigate(diff > 0 !== RTL ? 1 : -1);
    }, { passive: true });
  }

  function reducedMotion() {
    return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // Focus jumps between a tile and Close, so a held Enter would open and close the viewer in a loop.
  function togglesViewer(target) {
    return target === lightboxClose || !!(target.closest && target.closest('.mt-gallery__zoom'));
  }

  // Close and the arrows that show: a single picture hides its arrows.
  function visibleButtons() {
    return [].filter.call(lightbox.querySelectorAll('button'), function (b) { return b.offsetWidth; });
  }

  function keepFocusInside(e) {
    var buttons = visibleButtons();
    var at = buttons.indexOf(document.activeElement);
    var to = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
    e.preventDefault();
    buttons[to].focus();
  }

  function openLightbox(images, index, from) {
    opener = from;
    currentImages = images;
    currentIndex = index;
    lightbox.setAttribute('data-count', images.length);
    lightbox.classList.toggle('captioned', images.some(function (image) { return image.caption; }));
    lightbox.classList.remove('has-caption');
    lightboxCaption.textContent = '';
    showImage();
    // Only opacity fades in: while visibility fades too, its buttons take no focus.
    if (!reducedMotion()) lightbox.style.transition = 'opacity 0.3s ease';
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
    lightboxClose.focus();
  }

  function closeLightbox() {
    lightbox.style.transition = '';
    lightbox.classList.remove('active');
    document.body.style.overflow = '';
    if (opener) opener.focus({ preventScroll: true });
    opener = null;
  }

  function navigate(dir) {
    currentIndex = (currentIndex + dir + currentImages.length) % currentImages.length;
    showImage();
  }

  function showImage() {
    var image = currentImages[currentIndex];
    lightboxImg.src = image.url;
    lightboxImg.alt = LABELS.image + (currentIndex + 1) + LABELS.of + currentImages.length;
    lightboxCounter.textContent = (currentIndex + 1) + ' / ' + currentImages.length;
  }

  // The caption waits for its picture, so it never sits under the previous one.
  function showCaption() {
    var caption = currentImages[currentIndex].caption;
    lightboxCaption.textContent = caption;
    lightbox.classList.toggle('has-caption', !!caption);
  }

  function attachHandlers(built) {
    for (var i = 0; i < built.length; i++) {
      (function (entry) {
        entry.gallery.addEventListener('click', function (e) {
          var btn = e.target.closest && e.target.closest('.mt-gallery__zoom');
          if (!btn || !entry.gallery.contains(btn)) return;
          openLightbox(entry.images, parseInt(btn.getAttribute('data-index'), 10) || 0, btn);
        });
      })(built[i]);
    }
  }

  function attachBodyPictures(figures) {
    for (var i = 0; i < figures.length; i++) {
      (function (img) {
        var figure = img.closest('figure');
        hold(img);
        img.setAttribute('role', 'button');
        img.setAttribute('tabindex', '0');
        img.setAttribute('aria-label', LABELS.zoom + (img.alt ? ': ' + img.alt : ''));
        function open() {
          var caption = figure.querySelector('figcaption');
          openLightbox([{ url: img.currentSrc || img.src, caption: caption ? caption.textContent.trim() : '' }], 0, img);
        }
        img.addEventListener('click', open);
        img.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) open();
        });
      })(figures[i]);
    }
  }

  function run() {
    var built = initGalleries();
    if (!built.found && document.readyState === 'loading') {
      // Tag was placed above the content — retry once the DOM is parsed.
      document.addEventListener('DOMContentLoaded', run, { once: true });
      return;
    }
    hideEmptySections();
    var figures = document.querySelectorAll('article.page-content :is(.post-text,.mt-article-text) figure.w-richtext-figure-type-image > div > img');
    if (built.length || figures.length) {
      createLightbox();
      attachHandlers(built);
      attachBodyPictures(figures);
    }
  }

  run();
})();
