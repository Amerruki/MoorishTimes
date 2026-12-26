const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
const pngSize = (src) => {
  const bytes = fs.readFileSync(path.join(__dirname, '..', src));
  return bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20);
};

for (const language of ['fr', 'en']) {
  const general = read(`manifest.${language}.webmanifest`);
  const safari = read(`manifest.${language}.safari.webmanifest`);

  test(`${language}: the Safari manifest differs by its icons only`, () => {
    assert.deepEqual({ ...safari, icons: null }, { ...general, icons: null });
  });

  test(`${language}: every icon exists at the size it announces`, () => {
    for (const icon of [...general.icons, ...safari.icons].filter((i) => i.type === 'image/png')) {
      assert.equal(pngSize(icon.src), icon.sizes, icon.src);
    }
  });

  test(`${language}: Safari never sees the plain star, and shortcuts go through the redirect`, () => {
    assert.ok(!safari.icons.some((i) => /opening-star/.test(i.src)));
    assert.equal(safari.icons.find((i) => i.purpose === 'maskable').sizes, '1024x1024');
    for (const s of general.shortcuts) assert.match(s.url, language === 'en' ? /^\/pwa\/go\/[a-z]+\?lang=en$/ : /^\/pwa\/go\/[a-z]+$/);
  });
}
