// Checks MoorishWebMCP against a static copy of the Contact form, in a Chromium with WebMCP on.
// Run: node scripts/test-webmcp-contact.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const FORM = fs.readFileSync(path.join(__dirname, 'test-webmcp-contact.html'), 'utf8');
const SCRIPT = fs.readFileSync(path.join(__dirname, 'MoorishWebMCP.js'), 'utf8');
const TOOLS = JSON.stringify({ tools: [{ name: 'search', title: 'Search', description: 'Search.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } }] });

async function open(browser, url, body) {
  const page = await browser.newPage();
  await page.route('**/*', (r) => r.fulfill(r.request().url().endsWith('/mcp/tools')
    ? { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: TOOLS }
    : { contentType: 'text/html; charset=utf-8', body: body + '<script>' + SCRIPT + '</script>' }));
  await page.goto(url);
  await page.waitForFunction(async () => (await document.modelContext.getTools()).some((t) => t.name === 'search'));
  return page;
}

const fillThen = (page, outcome) => page.evaluate(async (outcome) => {
  const tool = (await document.modelContext.getTools()).find((t) => t.name === 'fill_contact_form');
  const form = document.getElementById('wf-form-Contact-Form');
  let submits = 0;
  form.addEventListener('submit', () => { submits += 1; });
  const answer = document.modelContext.executeTool(tool, { 'Contact-Topic': 'Correction', 'Contact-Email': 'a@b.co', 'Contact-Message': 'Date fausse à la ligne 3' });
  await new Promise((r) => setTimeout(r, 500));
  const before = { submits, topic: form.elements['Contact-Topic'].value, message: form.elements['Contact-Message'].value };
  form.querySelector('[type=submit]').click();
  document.querySelector(outcome).style.display = 'block';
  return { before, answer: JSON.parse(await answer) };
}, outcome);

(async () => {
  const browser = await chromium.launch({ args: ['--enable-features=WebMCP'] });
  try {
    let page = await open(browser, 'https://moorishtimes.com/contact', FORM);
    const sent = await fillThen(page, '.w-form-done');
    assert.deepEqual(sent.before, { submits: 0, topic: 'Correction', message: 'Date fausse à la ligne 3' });
    assert.equal(sent.answer.sent, true);

    page = await open(browser, 'https://moorishtimes.com/contact', FORM);
    assert.equal((await fillThen(page, '.w-form-fail')).answer.sent, false);

    for (const [at, url] of [['/news/x', '/contact'], ['/en/articles/x', '/en/contact'], ['/ar/news/x', '/ar/contact']]) {
      page = await open(browser, 'https://moorishtimes.com' + at, '<!doctype html><title>x</title>');
      const off = await page.evaluate(async () => {
        const tool = (await document.modelContext.getTools()).find((t) => t.name === 'fill_contact_form');
        return JSON.parse(await document.modelContext.executeTool(tool, {}));
      });
      assert.equal(off.url, 'https://moorishtimes.com' + url);
    }
    console.log('fill_contact_form: all checks passed');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
