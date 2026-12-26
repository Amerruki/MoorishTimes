/*!
 * MoorishPosts v1.0.2: X posts quoted in articles and briefs
 *
 * Turns each <blockquote class="twitter-tweet"> into X's own card:
 *   - in the page's light or dark, and it follows when the reader switches;
 *   - with its links on x.com;
 *   - in a space of about its size, held from the start.
 * If X does not answer or the post is gone, the quoted text and its link show.
 *
 * v1.0.1: the card of the other theme stays laid out while it is out of sight.
 * X shrinks a card under display:none to nothing, and it never grew back.
 * v1.0.2: it is out of sight by opacity, since X forces its cards visible.
 *
 * Load without a script optimizer, before X's own script. Inert without posts.
 */
(function (d, w) {
  'use strict';

  var SRC = 'https://platform.x.com/widgets.js';
  var AHEAD = '1200px 0px';
  var PATIENCE = 12000;
  var root = d.documentElement;
  var dark = w.matchMedia ? w.matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  var posts = [];
  var ready = null;

  function theme() {
    return root.getAttribute('data-theme') || (dark.matches ? 'dark' : 'light');
  }

  function library() {
    if (ready) return ready;
    ready = new Promise(function (resolve) {
      var t = w.twttr = w.twttr || {};
      if (!t.widgets) {
        t._e = t._e || [];
        t.ready = t.ready || function (f) { t._e.push(f); };
        var s = d.createElement('script');
        s.async = true;
        s.src = SRC;
        d.head.appendChild(s);
      }
      t.ready(resolve);
    });
    return ready;
  }

  function show(post) {
    var want = post.cards[theme()];
    if (!want || !want.done) return;
    for (var k in post.cards) {
      post.cards[k].box.className = k === theme() ? 'mt-post__card' : 'mt-post__card is-off';
      post.cards[k].box.inert = k !== theme();
    }
    post.quote.hidden = true;
    post.box.className = 'mt-post is-in';
    post.box.style.minHeight = '';
  }

  function giveUp(post) {
    if (post.box.className === 'mt-post is-in') return;
    post.box.className = 'mt-post is-plain';
    post.box.style.minHeight = '';
  }

  function draw(post) {
    var name = theme();
    if (post.cards[name]) return show(post);
    var card = post.cards[name] = { box: d.createElement('div'), done: false };
    card.box.className = 'mt-post__card is-next';
    post.box.appendChild(card.box);
    library().then(function (t) {
      return t.widgets.createTweet(post.id, card.box, {
        theme: name, dnt: true, lang: post.lang, align: post.align
      });
    }).then(function (el) {
      if (!el) throw 0;
      card.done = true;
      show(post);
    }).catch(function () {
      card.box.remove();
      delete post.cards[name];
      giveUp(post);
    });
  }

  function room(quote, width) {
    var text = quote.textContent.length;
    var picture = /pic\.(twitter|x)\.com/.test(quote.textContent);
    return Math.round(215 + Math.ceil(text / (width / 9)) * 24 + (picture ? width * 0.55 : 0));
  }

  function prepare(quote) {
    var links = quote.querySelectorAll('a[href]');
    var id = null;
    for (var i = 0; i < links.length; i++) {
      links[i].href = links[i].href.replace(/^https?:\/\/(www\.|mobile\.)?twitter\.com\//, 'https://x.com/');
      var m = /^https:\/\/x\.com\/\w+\/status\/(\d+)/.exec(links[i].href);
      if (m) id = m[1];
    }
    if (!id) return;
    var next = quote.nextElementSibling;
    if (next && next.tagName === 'SCRIPT' && /platform\.(twitter|x)\.com/.test(next.src)) next.remove();

    var post = {
      id: id,
      quote: quote,
      cards: {},
      box: d.createElement('div'),
      lang: quote.getAttribute('data-lang') || root.lang.slice(0, 2) || 'fr',
      align: quote.closest('center') ? 'center' : undefined
    };
    quote.classList.remove('twitter-tweet');
    post.box.className = 'mt-post';
    quote.parentNode.insertBefore(post.box, quote);
    post.box.appendChild(quote);
    post.box.style.minHeight = room(quote, post.box.offsetWidth || 550) + 'px';
    posts.push(post);
  }

  function start(post) {
    post.started = true;
    draw(post);
    setTimeout(function () { giveUp(post); }, PATIENCE);
  }

  function follow() {
    for (var i = 0; i < posts.length; i++) if (posts[i].started) draw(posts[i]);
  }

  var found = d.querySelectorAll('blockquote.twitter-tweet');
  if (!found.length || !w.Promise || !w.IntersectionObserver || !w.MutationObserver) return;

  var css = d.createElement('style');
  css.textContent =
    '.mt-post{position:relative;max-width:550px;margin:10px 0 20px;color-scheme:light}' +
    'center>.mt-post{margin-left:auto;margin-right:auto}' +
    '.mt-post:not(.is-in,.is-plain)::before{content:"";position:absolute;inset:0;border-radius:12px;background:var(--mt-skel,rgba(127,127,127,.18))}' +
    '@media (prefers-reduced-motion:no-preference){.mt-post:not(.is-in,.is-plain)::before{animation:mt-breathe 1.1s ease-in-out .3s infinite alternate}}' +
    '.mt-post:not(.is-plain)>blockquote{position:absolute;inset:0;overflow:hidden;margin:0;opacity:0;pointer-events:none}' +
    '.mt-post__card.is-next,.mt-post__card.is-off{position:absolute;inset:0 0 auto;opacity:0;pointer-events:none}' +
    '.mt-post__card>*{margin:0!important}' +
    '@media print{.mt-post:not(.is-in)::before{display:none}.mt-post:not(.is-in)>blockquote{position:static;opacity:1}}';
  d.head.appendChild(css);

  for (var i = 0; i < found.length; i++) prepare(found[i]);

  var near = new IntersectionObserver(function (seen) {
    seen.forEach(function (e) {
      if (!e.isIntersecting) return;
      near.unobserve(e.target);
      for (var j = 0; j < posts.length; j++) if (posts[j].box === e.target) start(posts[j]);
    });
  }, { rootMargin: AHEAD });
  posts.forEach(function (p) { near.observe(p.box); });

  new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (dark.addEventListener) dark.addEventListener('change', follow);
})(document, window);
