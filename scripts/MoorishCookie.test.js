"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "MoorishCookie.js"), "utf8");
const TAG = "G-V4X4EZ9LGQ";

function part(extra) {
  const classes = new Set(), listeners = [];
  return Object.assign({
    style: {}, matches: () => false, attributes: {}, firstElementChild: null, classes,
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener: (type, run) => listeners.push(run),
    click() { listeners.forEach((run) => run({ preventDefault() {}, target: this })); },
  }, extra);
}

function visit({ cookie = "", starts = false, tag = true, asked = false } = {}) {
  const jar = new Map(cookie ? [cookie.split("=")] : []);
  const parts = { banner: part(), allow: part(), deny: part(), dismiss: part(), close: part(), visits: part({ firstElementChild: part() }), profile: part({ firstElementChild: part() }) };
  parts.panel = part({ open: false, showModal() { this.open = true; }, close() { this.open = false; } });
  const link = part();
  const role = (selector) => (/mtcc="(\w+)"/.exec(selector) || [])[1];
  const woken = {}, timers = [];
  const listen = (type, run) => { woken[type] = run; };
  const window = { addEventListener: listen, removeEventListener() {}, innerHeight: 600, pageYOffset: 0, dataLayer: [], google_tag_manager: tag ? { [TAG]: {} } : undefined };
  window.gtag = function () { window.dataLayer.push(Array.from(arguments)); };
  const document = {
    readyState: "complete", hidden: false, addEventListener: listen,
    documentElement: { hasAttribute: (name) => name === "data-counted" && starts },
    querySelector: (selector) => parts[role(selector)] || null,
    querySelectorAll: (selector) => (role(selector) ? [parts[role(selector)]] : [link]),
    get cookie() { return [...jar].map((pair) => pair.join("=")).join("; "); },
    set cookie(line) {
      const [name, value] = line.split(";")[0].split("=");
      if (/max-age=0/.test(line)) jar.delete(name); else jar.set(name, value);
    },
  };
  vm.runInNewContext(SOURCE, { window, document, location: { hostname: "moorishtimes.com", protocol: "https:", hash: "" }, setTimeout: (run, after) => { timers.push([after, run]); return timers.length; }, clearTimeout() {}, sessionStorage: { getItem: () => (asked ? "1" : null), setItem: () => { asked = true; } }, Date });
  const sent = (kind) => window.dataLayer.filter((entry) => entry[0] === kind);
  return { jar, parts, link, window, document, woken, after: (time) => timers.filter((timer) => timer[0] === time).pop()[1](), wasAsked: () => asked, views: () => sent("event").filter((entry) => entry[1] === "page_view").length, consent: () => (sent("consent").pop() || [])[2] };
}

test("with no choice and no mark, the banner asks once the reader has begun to read", () => {
  const page = visit();
  assert.equal(page.parts.banner.style.display, undefined);
  page.window.pageYOffset = 250;
  page.woken.scroll();
  assert.equal(page.parts.banner.style.display, "flex");
});

test("an unanswered banner leaves, keeps no choice, and asks again only on the next visit", () => {
  const page = visit();
  page.after(8000);
  assert.equal(page.parts.banner.style.display, "flex");
  page.after(20000);
  page.after(450);
  assert.equal(page.parts.banner.style.display, "none");
  assert.ok(page.wasAsked());
  assert.ok(!page.jar.has("moorishcookie"));
  const next = visit({ asked: true });
  assert.equal(next.woken.scroll, undefined);
});

test("the cross gives no yes and keeps the question away", () => {
  const page = visit();
  page.after(8000);
  page.parts.dismiss.click();
  page.after(450);
  assert.equal(page.parts.banner.style.display, "none");
  assert.ok(!page.jar.has("moorishcookie"));
  assert.equal(page.consent(), undefined);
  assert.equal(visit({ cookie: "mtcc-asked=1" }).woken.scroll, undefined);
});

test("a tab nobody is looking at keeps its question", () => {
  const page = visit();
  page.document.hidden = true;
  page.after(8000);
  assert.equal(page.parts.banner.style.display, undefined);
  page.document.hidden = false;
  page.after(8000);
  page.document.hidden = true;
  page.after(20000);
  assert.equal(page.parts.banner.style.display, "flex");
  assert.ok(!page.wasAsked());
});

test("where both start on, or once a choice is made, there is no banner", () => {
  for (const reader of [{ starts: true }, { cookie: "moorishcookie=refused" }, { cookie: "moorishcookie=no" }, { cookie: "moorishcookie=visits" }, { cookie: "moorishcookie=accepted" }]) {
    assert.equal(visit(reader).parts.banner.style.display, "none", JSON.stringify(reader));
  }
});

test("a yes on the banner allows both and sends the page view once", () => {
  const page = visit();
  page.parts.allow.click();
  assert.equal(page.jar.get("moorishcookie"), "accepted");
  assert.deepEqual({ ...page.consent() }, { ad_storage: "granted", analytics_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
  assert.equal(page.views(), 1);
  page.parts.visits.click();
  page.parts.visits.click();
  assert.equal(page.views(), 1);
});

test("a yes before Google's tag has loaded leaves the page view to the tag", () => {
  const page = visit({ tag: false });
  page.parts.allow.click();
  assert.equal(page.views(), 0);
});

test("a page view that already counted is not sent again", () => {
  const page = visit({ starts: true });
  page.parts.visits.click();
  page.parts.visits.click();
  page.parts.profile.click();
  assert.equal(page.views(), 0);
});

test("turning visits off keeps the no, clears the analytics cookies and turns interests off", () => {
  const page = visit({ cookie: "moorishcookie=accepted" });
  page.jar.set("_ga", "1");
  page.parts.visits.click();
  assert.equal(page.jar.get("moorishcookie"), "no");
  assert.ok(!page.jar.has("_ga"));
  assert.equal(page.consent().ad_storage, "denied");
  assert.equal(page.parts.profile.attributes["aria-checked"], "false");
});

test("visits alone never allow the advertising data", () => {
  const page = visit();
  page.parts.visits.click();
  assert.equal(page.jar.get("moorishcookie"), "visits");
  assert.equal(page.consent().analytics_storage, "granted");
  assert.equal(page.consent().ad_personalization, "denied");
});

test("the link opens the pop-up on the reader's present choice", () => {
  const page = visit({ starts: true });
  page.link.click();
  assert.ok(page.parts.panel.open);
  assert.equal(page.parts.visits.attributes["aria-checked"], "true");
  assert.ok(page.parts.visits.firstElementChild.classes.has("on"));
  assert.equal(page.parts.profile.attributes["aria-checked"], "true");
  page.parts.close.click();
  assert.ok(!page.parts.panel.open);
});

test("where both start on, each can be turned off", () => {
  const page = visit({ starts: true });
  assert.equal(page.parts.banner.style.display, "none");
  page.link.click();
  assert.equal(page.parts.profile.attributes["aria-checked"], "true");
  page.parts.profile.click();
  assert.equal(page.jar.get("moorishcookie"), "visits");
  assert.equal(page.consent().ad_storage, "denied");
  page.parts.visits.click();
  assert.equal(page.jar.get("moorishcookie"), "no");
  assert.equal(page.consent().analytics_storage, "denied");
});

test("a stored no wins wherever the reader is", () => {
  const page = visit({ starts: true, cookie: "moorishcookie=refused" });
  page.link.click();
  assert.equal(page.parts.visits.attributes["aria-checked"], "false");
  assert.equal(page.parts.profile.attributes["aria-checked"], "false");
});

test("a page brought back, or open in another tab, follows a no given since", () => {
  for (const [type, event] of [["pageshow", { persisted: true }], ["visibilitychange", {}]]) {
    const page = visit({ starts: true });
    page.jar.set("_ga", "1");
    page.jar.set("moorishcookie", "refused");
    page.woken[type](event);
    assert.equal(page.consent().analytics_storage, "denied", type);
    assert.ok(!page.jar.has("_ga"));
  }
});

test("a no before Google's tag has loaded, then a yes after, counts the view once", () => {
  const page = visit({ starts: true, tag: false });
  page.parts.visits.click();
  page.window.google_tag_manager = { [TAG]: {} };
  page.parts.visits.click();
  assert.equal(page.views(), 1);
});
