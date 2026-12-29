const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'native.js'), 'utf8');

function page(url, options = {}) {
  const listeners = {};
  const node = () => ({
    style: {}, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, appendChild() {},
    addEventListener() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [],
  });
  const document = {
    documentElement: Object.assign(node(), { lang: options.lang || 'fr', animate() {} }, options.root),
    head: node(), body: node(), visibilityState: 'visible',
    createElement: node, createTextNode: node,
    querySelector: (query) => (query === 'article.page-content' && options.article ? node() : null),
    querySelectorAll: () => [],
    addEventListener(name, run) { (listeners[name] = listeners[name] || []).push(run); },
    ...options.document,
  };
  const window = {
    matchMedia: (query) => ({ matches: options.mouse ? /hover/.test(query) : false }),
    addEventListener() {},
    ...options.window,
  };
  const context = {
    window, document, location: new URL(url), navigator: options.navigator || {}, localStorage: { getItem: () => null },
    HTMLElement: class {}, MutationObserver: class { observe() {} disconnect() {} }, setTimeout: () => 0, clearTimeout() {},
    ...options.globals,
  };
  vm.runInNewContext(source, context);
  return { status: window.mtNative, listeners };
}

test('a browser with none of it gets only the icon, the name and the closing star', () => {
  const { status } = page('https://moorishtimes.com/articles/zellige', { article: true });
  assert.deepEqual([...status.on], ['face', 'seal']);
  assert.deepEqual(Object.keys(status.broken), []);
});

test('an iPhone gets the opening screen of its exact size, and the clock pill only once installed', () => {
  const tags = [];
  const element = () => ({ content: '', textContent: '', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, appendChild() {}, classList: { add() {} } });
  const run = (standalone) => {
    tags.length = 0;
    return page('https://moorishtimes.com/', {
      navigator: { standalone, maxTouchPoints: 5 },
      window: { screen: { width: 402, height: 874 }, devicePixelRatio: 3 },
      document: { createElement: element, head: { appendChild(tag) { tags.push(tag); return tag; } } },
    }).status;
  };
  const inSafari = run(false);
  const pictures = tags.filter((t) => t.attributes.rel === 'apple-touch-startup-image').map((t) => t.attributes.href);
  assert.deepEqual(pictures, ['/pwa/icons/open-1206x2622.png', '/pwa/icons/open-2622x1206.png']);
  pictures.forEach((href) => assert.ok(fs.existsSync(path.join(__dirname, '..', '..', href)), href));
  assert.ok(inSafari.on.includes('opening') && !inSafari.on.includes('clock'));
  assert.ok(run(true).on.includes('clock'));
});

test('the screen lock is asked for on articles and briefs only', () => {
  let asked = 0;
  const navigator = { wakeLock: { request: () => { asked++; return new Promise(() => {}); } } };
  page('https://moorishtimes.com/articles/zellige', { article: true, navigator });
  page('https://moorishtimes.com/en/news/some-brief', { article: true, navigator });
  assert.equal(asked, 2);
  page('https://moorishtimes.com/articles', { article: true, navigator });
  page('https://moorishtimes.com/', { navigator });
  assert.equal(asked, 2);
});

test('a feature that throws is recorded and the next ones still run', () => {
  const navigator = { get wakeLock() { return { request() { throw new Error('no'); } }; } };
  const { status } = page('https://moorishtimes.com/articles/zellige', {
    article: true, navigator, document: { startViewTransition() {} },
  });
  assert.match(status.broken.awake, /no/);
  assert.ok(status.on.includes('reveal'));
});

test('a page prepared ahead of the click waits until it is opened', () => {
  const { status, listeners } = page('https://moorishtimes.com/articles/zellige', {
    article: true, document: { prerendering: true, startViewTransition() {} },
  });
  assert.equal(status.on.length, 0);
  listeners.prerenderingchange[0]();
  assert.ok(status.on.includes('reveal'));
});

test('a kept passage is found again word for word, across blocks, beside its own neighbours', () => {
  const cut = (name) => source.slice(source.indexOf('  function ' + name + '('), source.indexOf('\n  }\n', source.indexOf('  function ' + name + '(')) + 4);
  const block = (...pieces) => ({ classList: { contains: () => false }, pieces });
  const blocks = [block('La pierre polie. '), block('Au M', 'aroc,\n la  Pierre polie, l\u2019\u00e9t\u00e9.'), block('Une fin.')];
  const context = { article: {}, leaves: () => blocks, d: { createRange: () => ({ setStart(node, at) { this.from = [node.data, at]; }, setEnd(node, at) { this.to = [node.data, at]; } }) } };
  context.flat = (b) => {
    let at = 0;
    const runs = b.pieces.map((data) => { const run = { node: { data, length: data.length }, at }; at += data.length; return run; });
    return { block: b, runs, text: b.pieces.join('') };
  };
  vm.createContext(context);
  vm.runInContext(['clean', 'plain', 'fold', 'letters', 'script', 'trace'].map((name) => name === 'clean' || name === 'plain' || name === 'fold' || name === 'letters'
    ? source.split('\n').find((line) => line.startsWith('  function ' + name + '(')) : cut(name)).join('\n'), context);
  const find = (text, before) => Array.from(context.trace({ text, before }, context.script()), (r) => [...r.from, ...r.to]);
  assert.deepEqual(find('pierre polie', 'Au Maroc, la'), [['aroc,\n la  Pierre polie, l\u2019\u00e9t\u00e9.', 11, 'aroc,\n la  Pierre polie, l\u2019\u00e9t\u00e9.', 23]]);
  assert.deepEqual(find('pierre polie', 'La')[0].slice(0, 2), ['La pierre polie. ', 3]);
  assert.equal(find('l\u2019\u00e9t\u00e9. Une fin.', '').length, 2);
  assert.deepEqual(find('Maroc', ''), [['Au M', 3, 'aroc,\n la  Pierre polie, l\u2019\u00e9t\u00e9.', 4]]);
  assert.deepEqual(find('une phrase partie', ''), []);
});

test('the search file comes with the first use of a search box, and at once on the search page', () => {
  const run = (url, own) => {
    const added = [];
    const element = () => ({ style: {}, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, appendChild() {} });
    const { status, listeners } = page(url, {
      window: { fetch() {} },
      document: {
        documentElement: { lang: 'fr', closest() {}, style: {}, setAttribute() {}, classList: { add() {} } },
        createElement: element,
        head: { appendChild(node) { if (node.src) added.push(node.src); return node; } },
        querySelector: (query) => (query === 'input[name="query"]' || (own && query === '.search-results-content') ? element() : null),
        removeEventListener(name) { delete listeners_[name]; },
      },
    });
    const listeners_ = listeners;
    return { status, listeners, added };
  };
  const home = run('https://moorishtimes.com/');
  assert.ok(home.status.on.includes('find'));
  assert.deepEqual(home.added, []);
  home.listeners.focusin[0]({ target: { name: 'email' } });
  assert.deepEqual(home.added, []);
  home.listeners.focusin[0]({ target: { name: 'query' } });
  assert.deepEqual(home.added, ['/pwa/native/search.js']);
  const menu = run('https://moorishtimes.com/');
  const tap = menu.listeners.pointerdown.at(-1);
  tap({ type: 'pointerdown', target: { closest: () => null } });
  assert.deepEqual(menu.added, []);
  tap({ type: 'pointerdown', target: { closest: (query) => (query === '.menu-button' ? {} : null) } });
  assert.deepEqual(menu.added, ['/pwa/native/search.js']);
  assert.deepEqual(run('https://moorishtimes.com/search', true).added, ['/pwa/native/search.js']);
});

test('on an iPhone a header search box takes the focus without a scroll; other fields are left to the browser', () => {
  const { status, listeners } = page('https://moorishtimes.com/', { navigator: { standalone: false, maxTouchPoints: 5 }, window: { screen: { width: 402, height: 874 } } });
  assert.ok(status.on.includes('steady'));
  const press = (field) => {
    const calls = [];
    listeners.mousedown.forEach((run) => run({ button: 0, preventDefault() { calls.push('stopped'); }, target: { focus(how) { calls.push(how.preventScroll); }, closest: (query) => (query === '.navgoat' && field.header ? {} : null), ...field } }));
    return calls;
  };
  assert.deepEqual(press({ name: 'query', header: true }), ['stopped', true]);
  assert.deepEqual(press({ name: 'query' }), []);
  assert.deepEqual(press({ name: 'Contact-Email', header: true }), []);
  assert.ok(!page('https://moorishtimes.com/', {}).status.on.includes('steady'));
});

test('opening the comments stops the zoom in Safari and keeps what the viewport already said', () => {
  const open = (userAgent, standalone) => {
    const view = { content: 'width=device-width, initial-scale=1, viewport-fit=cover' };
    const { listeners } = page('https://moorishtimes.com/articles/zellige', {
      navigator: { standalone, maxTouchPoints: 5, userAgent }, window: { screen: { width: 402, height: 874 } },
      document: { querySelector: (query) => (query === 'meta[name="viewport"]' ? view : null) },
    });
    const target = { closest: (query) => (query === '.mt-disqus-show' ? {} : null) };
    [1, 2].forEach(() => listeners.click.at(-1)({ target }));
    return view.content;
  };
  const kept = 'width=device-width, initial-scale=1, viewport-fit=cover';
  assert.equal(open('Version/27.0 Mobile/15E148 Safari/604.1', false), kept + ', maximum-scale=1');
  assert.equal(open('Mobile/15E148', true), kept + ', maximum-scale=1');
  assert.equal(open('Mobile/15E148 Instagram', false), kept);
});

test('both editions of an article close on the same star, and two articles on different ones', () => {
  const star = (address, french) => {
    let drawn = '';
    const text = { offsetParent: {}, textContent: 'Text', nextSibling: null, parentNode: { insertBefore(box) { drawn = box.innerHTML; } } };
    const article = { querySelector: () => null, querySelectorAll: (query) => (/references/.test(query) ? [text] : []) };
    const { status } = page('https://moorishtimes.com' + address, {
      document: { querySelector: (query) => (query === 'article.page-content' ? article : /language-button/.test(query) ? { pathname: french } : null) },
      lang: /^\/ar\//.test(address) ? 'ar' : 'fr',
    });
    assert.equal(status.broken.seal, undefined);
    return drawn;
  };
  const french = star('/articles/madrassa', '/articles/madrassa');
  assert.match(french, /<polygon points="[-\d., ]+" fill="#[0-9a-f]{6}"/);
  assert.doesNotMatch(french, /NaN|undefined/);
  assert.equal(star('/en/articles/madrasa', '/articles/madrassa'), french);
  assert.equal(star('/ar/articles/madrassa', '/articles/madrassa'), french);
  assert.notEqual(star('/articles/zellige', '/articles/zellige'), french);
  assert.equal(star('/news/some-brief', '/news/some-brief'), '');
});

test('the Arabic edition has no word search, no calendar and no translation, and keeps the screen lock', () => {
  let asked = 0;
  const run = (lang, url) => {
    const element = () => ({ lang, href: '', style: {}, classList: { add() {}, remove() {}, contains: () => false }, closest: () => null, setAttribute() {}, getAttribute: () => null, appendChild() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
    return page(url, {
      window: { fetch() {}, HTMLDialogElement: class {}, Translator: {} },
      navigator: { wakeLock: { request: () => { asked++; return new Promise(() => {}); } } },
      document: { documentElement: element(), createElement: element, querySelector: (query) => (/page-content$|"query"|^\.passage$/.test(query) ? element() : null) },
    }).status;
  };
  const tried = (status) => ['find', 'days', 'translate', 'awake'].filter((name) => status.on.includes(name) || name in status.broken);
  assert.deepEqual(tried(run('fr', 'https://moorishtimes.com/articles/zellige')), ['find', 'days', 'translate', 'awake']);
  assert.deepEqual(tried(run('ar', 'https://moorishtimes.com/ar/articles/zellige')), ['awake']);
  assert.equal(asked, 2);
});

test('every picture the text wraps around has its mask', () => {
  const wrap = fs.readFileSync(path.join(__dirname, 'wrap.js'), 'utf8');
  const masks = [...wrap.matchAll(/mask: '(\w+)'/g)].map((m) => m[1]);
  assert.equal(masks.length, 3);
  masks.forEach((name) => assert.ok(fs.existsSync(path.join(__dirname, `mask-${name}.webp`)), name));
});

test('a click on another language notes the place once and keeps the open list page', () => {
  const store = {};
  const sessionStorage = {
    getItem: (key) => store[key] || null, setItem(key, value) { store[key] = value; }, removeItem(key) { delete store[key]; },
  };
  const link = { href: 'https://moorishtimes.com/ar/news?2d835466_page=5&query=old', origin: 'https://moorishtimes.com', closest: () => link };
  const { status, listeners } = page('https://moorishtimes.com/news?2d835466_page=2&utm_source=x', {
    document: { querySelector: (query) => (/hreflang/.test(query) ? link : null) },
    window: { pageYOffset: 0, innerHeight: 800, sessionStorage },
    root: { closest() {}, scrollHeight: 4000 },
    globals: { URL, URLSearchParams, sessionStorage },
  });
  assert.ok(status.on.includes('place'));
  const click = (more) => listeners.click.forEach((run) => run({ target: link, button: 0, ...more }));
  click({ metaKey: true });
  assert.equal(store['mt-place'], undefined);
  click();
  assert.equal(link.href, 'https://moorishtimes.com/ar/news?2d835466_page=2');
  assert.equal(JSON.parse(store['mt-place']).lang, 'fr');
});
