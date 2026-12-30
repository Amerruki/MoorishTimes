"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "MoorishArabic.js"), "utf8");

function boot(lang, words) {
  const texts = (words || []).map((entry) => ({
    nodeType: 3,
    nodeValue: entry.text,
    parentNode: { closest: (list) => (entry.inside && list.replace(/:is\(|\)/g, "").split(/,\s*/).includes(entry.inside) ? {} : null) }
  }));
  const sandbox = {
    NodeFilter: { SHOW_TEXT: 4 },
    document: {
      readyState: "complete",
      documentElement: { lang },
      body: { nodeType: 1 },
      createTreeWalker() {
        let at = -1;
        return { nextNode() { at++; return at < texts.length; }, get currentNode() { return texts[at]; } };
      }
    },
    MutationObserver: function (run) { sandbox.added = (nodes) => run([{ addedNodes: nodes }]); this.observe = () => {}; }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(SOURCE, sandbox, { filename: "MoorishArabic.js" });
  return { sandbox, texts };
}

test("a date in figures is written with the month names used in Morocco", () => {
  const { date } = boot("ar").sandbox.mtArabic;
  assert.equal(date("12/1/2021"), "12 يناير 2021");
  assert.equal(date(" 05/07/2024 "), "5 يوليوز 2024");
  assert.equal(date("28/12/2026"), "28 دجنبر 2026");
});

test("what is not a date in figures is left as it is", () => {
  const { date } = boot("ar").sandbox.mtArabic;
  ["12 يناير 2021", "12/13/2021", "32/1/2021", "0/1/2021", "في 12/1/2021", "2021", ""].forEach((text) => assert.equal(date(text), text));
});

test("dates are rewritten on the page and in what is added later, never in the text or its sources", () => {
  const { sandbox, texts } = boot("ar", [
    { text: "12/1/2021" }, { text: "3/8/2020", inside: ".post-text" }, { text: "3/8/2020", inside: ".mt-article-text" }, { text: "3/8/2020", inside: ".references" }
  ]);
  assert.deepEqual(texts.map((node) => node.nodeValue), ["12 يناير 2021", "3/8/2020", "3/8/2020", "3/8/2020"]);
  const late = { nodeType: 3, nodeValue: "1/9/2022", parentNode: { closest: () => null } };
  sandbox.added([late]);
  assert.equal(late.nodeValue, "1 شتنبر 2022");
});

test("a French or English page is left alone", () => {
  ["fr", "en"].forEach((lang) => {
    const { sandbox, texts } = boot(lang, [{ text: "12/1/2021" }]);
    assert.equal(sandbox.mtArabic, undefined);
    assert.equal(texts[0].nodeValue, "12/1/2021");
  });
});
