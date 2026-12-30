/*!
 * MoorishTranslate v1.2: a piece read in Arabic or Spanish, translated on the
 * reader's own device by the browser. Nothing is sent anywhere, nothing is
 * saved, and the page says it is a machine's work. native.js loads this file
 * only where the browser has the translator, and never on an Arabic page. A piece
 * with an Arabic edition of its own is offered in Spanish only: the page's language
 * menu opens the real one.
 */
(function (w, d) {
  'use strict';
  var root = d.documentElement;
  var article = d.querySelector('article.page-content');
  var body = article && article.querySelector(':is(.post-text,.mt-article-text):not(.references)');
  if (/^ar/i.test(root.lang) || !body || !('Translator' in w) || d.querySelector('.mt-tr')) return;

  var EN = /^en/i.test(root.lang);
  var FROM = EN ? 'en' : 'fr';
  var BLOCKS = 'p,h2,h3,h4,li,figcaption,blockquote';
  var T = EN
    ? { read: 'Read in', by: 'Machine translation, on your device', load: 'Downloading the translator, once: ', going: 'Translating…', fail: 'This browser could not translate the page.' }
    : { read: 'Lire en', by: 'Traduction automatique, sur votre appareil', load: 'Téléchargement du traducteur, une seule fois : ', going: 'Traduction en cours…', fail: 'Ce navigateur n’a pas pu traduire la page.' };
  var TONGUES = [
    { code: 'ar', name: 'العربية', dir: 'rtl', back: 'العودة إلى النص الأصلي', done: 'تقدّم الترجمة',
      note: EN ? 'ترجمة آلية لم يراجعها أحد. النص الإنجليزي هو المرجع.' : 'ترجمة آلية لم يراجعها أحد. النص الفرنسي هو المرجع.' },
    { code: 'es', name: 'Español', dir: 'ltr', back: 'Volver al original', done: 'Progreso de la traducción',
      note: EN ? 'Traducción automática sin revisar. El texto de referencia es el inglés.' : 'Traducción automática sin revisar. El texto de referencia es el francés.' }
  ];
  // The feeds are listed with a language too, but they carry a type.
  if (d.querySelector('link[rel="alternate"][hreflang="ar"]:not([type])')) TONGUES.shift();

  function el(tag, className, text) {
    var node = d.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(text, run) {
    var node = el('button', '', text);
    node.type = 'button';
    node.addEventListener('click', run);
    return node;
  }

  var css = el('style');
  css.textContent =
    '.mt-tr{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;max-width:min(var(--mt-measure,590px),calc(100% - 40px));margin:22px auto 6px;padding:11px 0;border-top:1px solid var(--mt-line,#dcdcdc);border-bottom:1px solid var(--mt-line,#dcdcdc);font:500 14px/1.45 var(--_tokens---font-news,sans-serif);color:var(--mt-meta,#6a6a6a)}' +
    '.mt-tr button{padding:6px 0;border:0;background:none;color:var(--mt-link,#1d7bbc);font:700 15px/1.4 "MT News","MT Signs",sans-serif;cursor:pointer}' +
    '.mt-tr button:hover{text-decoration:underline;text-underline-offset:3px}' +
    '.mt-tr [role=status]:empty{margin-right:-14px}.mt-tr [role=status]:focus{outline:0}.mt-tr small{font-size:13px}' +
    '.mt-tr.on{position:sticky;top:0;z-index:5;margin-top:0;background:var(--mt-sheet,#fff);box-shadow:8px 0 0 var(--mt-sheet,#fff),-8px 0 0 var(--mt-sheet,#fff)}' +
    '.mt-tr-done{position:relative;font:700 14px/1.4 "MT News",sans-serif;font-variant-numeric:tabular-nums}.mt-tr-line{position:absolute;inset:auto 0 -2px;height:3px;background:linear-gradient(currentColor,currentColor) 0 0/0 100% no-repeat;color:#e2be6a;transition:background-size .3s}[dir=rtl]>.mt-tr-line{background-position:100% 0}@media (prefers-reduced-motion:reduce){.mt-tr-line{transition:none}}' +
    '@media print{.mt-tr-done,.mt-tr-line{display:none}}' +
    '.mt-tr-text[dir=rtl]{text-align:right!important;font-family:"MT Signs","Noto Naskh Arabic","Geeza Pro",serif!important;line-height:1.95!important;letter-spacing:0!important;hyphens:none}' +
    '.mt-tr-text::first-letter{all:unset}' +
    '@media print{.mt-tr:not(.on){display:none}}';
  d.head.appendChild(css);

  var bar = el('div', 'mt-tr');
  var kept = [], run = 0, offers = [];
  // One element for the whole visit: a status added with its words is not announced.
  var said = el('span');
  said.setAttribute('role', 'status');

  function blocks() {
    var out = [], h1 = d.querySelector('h1:is(.headline,.cover-title)'), lead = d.querySelector(':is(.headline-paragraph,.cover-intro).standfirst');
    if (h1) out.push(h1);
    if (lead) out.push(lead);
    [].forEach.call(article.querySelectorAll(':is(.post-text,.mt-article-text):not(.references)'), function (text) {
      [].forEach.call(text.querySelectorAll(BLOCKS), function (node) {
        if (!node.querySelector(BLOCKS) && node.textContent.trim()) out.push(node);
      });
    });
    return out;
  }

  function clear() {
    while (bar.lastChild && bar.lastChild !== said) bar.removeChild(bar.lastChild);
    while (bar.firstChild !== said && bar.firstChild) bar.removeChild(bar.firstChild);
    if (!said.parentNode) bar.appendChild(said);
    said.textContent = '';
  }
  function focusOn(node) { if (node) node.focus({ preventScroll: true }); }

  function offer(back) {
    bar.className = 'mt-tr';
    bar.removeAttribute('dir');
    bar.removeAttribute('lang');
    bar.style.top = '';
    clear();
    bar.appendChild(el('span', '', T.read));
    offers.forEach(function (tongue) {
      var choice = button(tongue.name, function () { translate(tongue); });
      choice.lang = tongue.code;
      bar.appendChild(choice);
      if (back === tongue) focusOn(choice);
    });
    bar.appendChild(el('small', '', T.by));
  }

  function original(tongue) {
    run++;
    kept.forEach(function (was) {
      was.node.textContent = '';
      was.node.appendChild(was.content);
      ['class', 'lang', 'dir'].forEach(function (name) {
        if (was[name] === null) was.node.removeAttribute(name);
        else was.node.setAttribute(name, was[name]);
      });
    });
    kept = [];
    offer(tongue);
  }

  function put(node, text, tongue) {
    var content = d.createDocumentFragment();
    var was = { node: node, content: content, 'class': node.getAttribute('class'), lang: node.getAttribute('lang'), dir: node.getAttribute('dir') };
    while (node.firstChild) content.appendChild(node.firstChild);
    kept.push(was);
    node.textContent = text;
    node.classList.remove('mt-lettrine');
    node.classList.add('mt-tr-text');
    node.lang = tongue.code;
    node.dir = tongue.dir;
  }

  function translate(tongue) {
    var mine = ++run;
    clear();
    said.tabIndex = -1;
    focusOn(said);
    said.textContent = T.going;
    // create() has to be called from the click itself, or the browser refuses the download.
    w.Translator.create({
      sourceLanguage: FROM,
      targetLanguage: tongue.code,
      monitor: function (m) {
        m.addEventListener('downloadprogress', function (e) {
          if (mine === run && e.loaded < 1) said.textContent = T.load + Math.round(e.loaded * 100) + ' %';
        });
      }
    }).then(function (translator) {
      if (mine !== run) { translator.destroy(); return; }
      bar.className = 'mt-tr on';
      var header = d.querySelector('.navbar, .w-nav');
      bar.style.top = (header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0) + 'px';
      bar.lang = tongue.code;
      bar.dir = tongue.dir;
      var held = d.activeElement === said;
      clear();
      said.textContent = tongue.note;
      var back = button(tongue.back, function () { original(tongue); });
      bar.appendChild(back);
      if (held) focusOn(back);
      var list = blocks(), whole = 0, read = 0;
      list.forEach(function (node) { whole += node.textContent.length; });
      var done = el('span', 'mt-tr-done', '0%'), line = el('span', 'mt-tr-line');
      done.dir = 'ltr';
      done.setAttribute('role', 'progressbar');
      done.setAttribute('aria-label', tongue.done);
      done.setAttribute('aria-valuenow', 0);
      bar.insertBefore(done, back);
      bar.appendChild(line);
      return list.reduce(function (before, node) {
        return before.then(function () {
          if (mine !== run) return;
          var size = node.textContent.length;
          return translator.translate(node.textContent.replace(/\s+/g, ' ').trim()).then(function (text) {
            if (mine !== run) return;
            if (text) put(node, text, tongue);
            read += size;
            var part = Math.min(100, Math.floor(read / whole * 100));
            done.textContent = part + '%';
            done.setAttribute('aria-valuenow', part);
            line.style.backgroundSize = part + '% 100%';
          });
        });
      }, Promise.resolve()).then(function () {
        translator.destroy();
        done.remove();
        line.remove();
      });
    }).catch(function () {
      if (mine !== run) return;
      original(tongue);
      said.textContent = T.fail;
    });
  }

  Promise.all(TONGUES.map(function (tongue) {
    return w.Translator.availability({ sourceLanguage: FROM, targetLanguage: tongue.code }).then(function (state) {
      return state === 'unavailable' ? null : tongue;
    }, function () { return null; });
  })).then(function (found) {
    offers = found.filter(Boolean);
    if (!offers.length) return;
    offer();
    article.insertBefore(bar, article.firstChild);
  });
})(window, document);
