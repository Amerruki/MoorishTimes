// The Moorish Times Cookie Consent Script — v2.3
// Self-contained consent banner wired to Google Consent Mode v2.
// Markup contract: [mtcc="banner"], [mtcc="allow"], [mtcc="deny"],
// and optionally [mtcc="reopen"].
// Pairs with the inline "consent default" snippet in the site head,
// which reads the same cookie so returning visitors get the right
// consent state before GTM boots.
//
// v2.1: the script owns the banner's entrance and exit animations.
// The legacy page interaction ("Cookie Show Up") only fired on a
// homepage scroll marker, so the banner never appeared on any other
// landing page; its baked initial state (off-screen right, opacity 0)
// kept the banner invisible site-wide. The entrance below reproduces
// the designed slide-in on every page. The exit mirrors "Cookie Bye"
// and coexists with it if the interaction is still present.
//
// v2.2: honors prefers-reduced-motion — the banner appears in place
// (same 800ms delay, no slide) and dismissal hides it immediately.
// Queried per action, so an OS-level toggle applies without a reload.
//
// v2.3: [mtcc="reopen"] lets a reader change their mind. It forgets the
// stored choice, withdraws consent, clears the analytics cookies and
// brings the banner back. Refusing now clears the analytics cookies too.

(function () {
  var COOKIE_NAME = 'moorishcookie';
  var COOKIE_DAYS = 365;
  var ACCEPTED = 'accepted';
  var REFUSED = 'refused';
  var ANALYTICS_ID = 'G-V4X4EZ9LGQ';
  var ANALYTICS_COOKIE = /^_ga(_|$)/;
  var ENTRANCE_DELAY = 800; // ms before the slide-in starts
  var REOPEN_DELAY = 50; // ms, lets the browser paint the off-screen state first
  var EXIT_HIDE_AFTER = 2600; // ms before display:none, lets the slide-out finish
  var REOPEN_AFTER = 3200; // ms after a choice, clear of the legacy exit animation
  var timer = null;
  var isOpen = false;
  var entered = false;
  var closedAt = 0;
  var opener = null;

  function getCookie(name) {
    var match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return match ? match[1] : null;
  }

  function setCookie(name, value, days) {
    var maxAge = days * 24 * 60 * 60;
    var attrs = ';path=/;max-age=' + maxAge + ';SameSite=Lax';
    if (location.protocol === 'https:') attrs += ';Secure';
    document.cookie = name + '=' + value + attrs;
  }

  function expireCookie(name, domain) {
    document.cookie = name + '=;path=/;max-age=0' + (domain ? ';domain=' + domain : '');
  }

  // Analytics sets its cookies on the widest domain it can, so try them all.
  function clearAnalyticsCookies() {
    var labels = location.hostname.split('.');
    document.cookie.split('; ').forEach(function (pair) {
      var name = pair.split('=')[0];
      if (!ANALYTICS_COOKIE.test(name)) return;
      expireCookie(name);
      for (var i = 0; i < labels.length - 1; i++) {
        expireCookie(name, labels.slice(i).join('.'));
      }
    });
  }

  // Use the gtag defined by the head snippet; fall back to a local stub
  // so consent updates still reach the dataLayer if the snippet is absent.
  function gtagCall() {
    if (typeof window.gtag === 'function') {
      window.gtag.apply(null, arguments);
    } else {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(arguments);
    }
  }

  function updateConsent(granted, eventName) {
    var state = granted ? 'granted' : 'denied';
    gtagCall('consent', 'update', {
      ad_storage: state,
      analytics_storage: state,
      ad_user_data: state,
      ad_personalization: state
    });
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: eventName });
  }

  function banner() {
    return document.querySelector('[mtcc="banner"]');
  }

  function reducedMotion() {
    return window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function reveal(el, still) {
    entered = true;
    el.style.transition = still ? 'none' : 'transform 0.9s ease-in-out, opacity 1s ease-in-out';
    el.style.transform = 'translate3d(-15px, 0, 0)';
    el.style.opacity = '1';
    el.style.display = 'flex';
  }

  function showBanner(delay) {
    var el = banner();
    if (!el) return;
    clearTimeout(timer);
    isOpen = true;
    entered = false;
    var still = reducedMotion();
    if (!still) {
      // Start from the designed off-screen state. The legacy interaction
      // bakes the same state inline, but never rely on it being there.
      el.style.transition = 'none';
      el.style.transform = 'translate3d(100vw, 0, 0)';
      el.style.opacity = '0';
      el.style.display = 'flex';
    }
    // Reduced motion appears in place after the same delay — no slide, no fade.
    timer = setTimeout(function () { reveal(el, still); }, delay);
  }

  function hideBanner() {
    var el = banner();
    if (el) el.style.display = 'none';
  }

  function dismissBanner() {
    var el = banner();
    if (!el) return;
    clearTimeout(timer);
    isOpen = false;
    closedAt = Date.now();
    if (opener) opener.focus({ preventScroll: true });
    opener = null;
    if (reducedMotion()) { hideBanner(); return; }
    el.style.transition = 'transform 0.9s ease-in-out, opacity 0.9s ease-in-out';
    el.style.transform = 'translate3d(100vw, 0, 0)';
    el.style.opacity = '0';
    timer = setTimeout(hideBanner, EXIT_HIDE_AFTER);
  }

  function choose(value, granted) {
    setCookie(COOKIE_NAME, value, COOKIE_DAYS);
    if (granted) window['ga-disable-' + ANALYTICS_ID] = false;
    updateConsent(granted, granted ? 'mtcc-allow' : 'mtcc-deny');
    if (!granted) clearAnalyticsCookies();
    dismissBanner();
  }

  function reopen(control) {
    var el = banner();
    expireCookie(COOKIE_NAME);
    // A reader who takes consent back expects silence on this page at once.
    window['ga-disable-' + ANALYTICS_ID] = true;
    updateConsent(false, 'mtcc-reopen');
    clearAnalyticsCookies();
    if (!el) return;
    // "Cookie Bye" writes the same styles until the exit ends, so wait it out.
    if (!isOpen) showBanner(Math.max(REOPEN_DELAY, closedAt + REOPEN_AFTER - Date.now()));
    else if (entered) reveal(el, reducedMotion());
    opener = control;
    el.style.display = 'flex'; // a hidden element cannot take focus
    el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }

  function onClick(role, handler) {
    [].forEach.call(document.querySelectorAll('[mtcc="' + role + '"]'), function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        handler(el);
      });
    });
  }

  function init() {
    var consent = getCookie(COOKIE_NAME);

    onClick('allow', function () { choose(ACCEPTED, true); });
    onClick('deny', function () { choose(REFUSED, false); });
    onClick('reopen', reopen);

    if (consent === ACCEPTED || consent === REFUSED) {
      // Returning visitor: the head snippet already applied their state.
      if (consent === REFUSED) clearAnalyticsCookies();
      hideBanner();
      return;
    }

    // First visit: defaults are denied (head snippet); show the banner.
    showBanner(ENTRANCE_DELAY);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
