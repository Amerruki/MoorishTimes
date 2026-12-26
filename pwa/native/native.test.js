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
    addEventListener() {}, getAttribute: () => null,
  });
  const document = {
    documentElement: Object.assign(node(), { lang: 'fr', animate() {} }),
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
  };
  vm.runInNewContext(source, context);
  return { status: window.mtNative, listeners };
}

test('a browser with none of it gets an untouched page', () => {
  const { status } = page('https://moorishtimes.com/articles/zellige', { article: true });
  assert.equal(status.on.length, 0);
  assert.deepEqual(Object.keys(status.broken), []);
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
