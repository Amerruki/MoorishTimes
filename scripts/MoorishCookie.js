// The Moorish Times cookie consent, v3.1
// The banner, the "manage cookies" pop-up and Google Consent Mode v2.
//
// The choice is one cookie, `moorishcookie`:
//   accepted  visit statistics, and age and interests
//   visits    visit statistics only
//   no        neither ("refused" when it was given to the banner before v3.0)
// With no choice yet, <html data-counted> says that the reader is somewhere
// both may start on without asking first: no banner there. Without that
// attribute the banner asks, once the reader has begun to read, and an answer
// that never comes is a no: it leaves after 20 seconds, until the next visit. The inline snippet in the site head reads the same
// two things before Google's tag starts, and keeps what Google learns here out
// of personalised advertising, whatever the choice.
//
// Markup: [mtcc="banner"] with [mtcc="allow"], [mtcc="deny"] and
// [mtcc="dismiss"], a cross that gives no yes and asks again in a month; and
// <dialog mtcc="panel"> with the switches [mtcc="visits"] and
// [mtcc="profile"] and a [mtcc="close"]. Any link to #cookies opens the
// pop-up. A switch that is on carries the class "on", and so does its knob.

(function () {
  var COOKIE_NAME = 'moorishcookie';
  var COOKIE_DAYS = 365;
  var ACCEPTED = 'accepted';
  var VISITS = 'visits';
  var REFUSED = 'no';
  var REFUSED_BEFORE = 'refused';
  var CHOICE = /^(accepted|visits|no)$/;
  var ANALYTICS_ID = 'G-V4X4EZ9LGQ';
  var ANALYTICS_COOKIE = /^_ga(_|$)/;
  var ASKED_KEY = 'mtcc-asked';
  var DISMISSED_DAYS = 30;
  var ASK_AFTER = 8000; // ms before the banner shows to a reader who hasn't scrolled a third of a screen
  var STAY = 20000; // ms before an unanswered banner leaves
  var MOVE = 'transform .4s ease-out, opacity .4s ease-out';
  var EXIT_HIDE_AFTER = 450; // ms before display:none, lets the slide-out finish
  var timer = null;
  var choice = null;
  var counted = false;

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

  function startsOn() {
    return document.documentElement.hasAttribute('data-counted');
  }

  function profileOn() {
    return choice ? choice === ACCEPTED : startsOn();
  }

  function visitsOn() {
    return choice ? choice !== REFUSED : startsOn();
  }

  function tagLoaded() {
    return !!(window.google_tag_manager || {})[ANALYTICS_ID];
  }

  function updateConsent() {
    var visits = visitsOn() ? 'granted' : 'denied';
    var profile = profileOn() ? 'granted' : 'denied';
    gtagCall('consent', 'update', {
      ad_storage: profile,
      analytics_storage: visits,
      ad_user_data: profile,
      ad_personalization: profile
    });
    window.dataLayer.push({ event: visitsOn() ? 'mtcc-allow' : 'mtcc-deny' });
    // Google does not send the page view again after a yes, and the page a
    // reader arrives on is the one that says where they came from. Before its
    // tag has loaded there is nothing to repeat: the view will leave with the yes.
    if (visitsOn() && !counted) {
      counted = true;
      if (tagLoaded()) gtagCall('event', 'page_view', { send_to: ANALYTICS_ID });
    }
    // A no before the tag has loaded: the view will leave uncounted.
    if (!visitsOn() && !tagLoaded()) counted = false;
  }

  function find(role) {
    return document.querySelector('[mtcc="' + role + '"]');
  }

  function reducedMotion() {
    return window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // One question a visit: a banner that left unanswered stays away until the
  // reader's next one.
  function askedAlready() {
    if (getCookie(ASKED_KEY)) return true;
    try { return sessionStorage.getItem(ASKED_KEY) === '1'; } catch (e) { return false; }
  }

  function rememberAsked() {
    try { sessionStorage.setItem(ASKED_KEY, '1'); } catch (e) { /* asked again on the next page */ }
  }

  function showBanner() {
    var el = find('banner');
    if (!el || askedAlready()) return;
    var shown = false;
    function show() {
      if (shown || choice) return;
      if (document.hidden) { // a tab nobody is looking at yet
        clearTimeout(timer);
        timer = setTimeout(show, ASK_AFTER);
        return;
      }
      shown = true;
      window.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
      if (!reducedMotion()) {
        el.style.transition = 'none';
        el.style.transform = 'translate3d(0, 20px, 0)';
        el.style.opacity = '0';
      }
      el.style.display = 'flex';
      void el.offsetWidth; // the start is drawn before the slide begins
      el.style.transition = reducedMotion() ? 'none' : MOVE;
      el.style.transform = 'none';
      el.style.opacity = '1';
      timer = setTimeout(leave, STAY);
    }
    function onScroll() {
      if (window.pageYOffset > window.innerHeight / 3) show();
    }
    function leave() {
      var panel = find('panel');
      if (document.hidden || el.matches(':hover, :focus-within') || (panel && panel.open)) {
        timer = setTimeout(leave, STAY / 4);
        return;
      }
      rememberAsked();
      dismissBanner();
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    timer = setTimeout(show, ASK_AFTER);
  }

  function hideBanner() {
    var el = find('banner');
    if (el) el.style.display = 'none';
  }

  function dismissBanner() {
    var el = find('banner');
    clearTimeout(timer);
    if (!el || el.style.display !== 'flex') return;
    if (reducedMotion()) { hideBanner(); return; }
    el.style.transition = MOVE;
    el.style.transform = 'translate3d(0, 20px, 0)';
    el.style.opacity = '0';
    timer = setTimeout(hideBanner, EXIT_HIDE_AFTER);
  }

  function stored() {
    var value = getCookie(COOKIE_NAME);
    if (value === REFUSED_BEFORE) return REFUSED;
    return CHOICE.test(value) ? value : null;
  }

  function apply(value) {
    choice = value;
    updateConsent();
    if (!visitsOn()) clearAnalyticsCookies();
    dismissBanner();
    drawSwitches();
  }

  function choose(value) {
    setCookie(COOKIE_NAME, value, COOKIE_DAYS);
    apply(value);
  }

  // A page brought back by the browser, or left open in another tab, follows
  // the choice made since.
  function catchUp() {
    var value = stored();
    if (value && value !== choice) apply(value);
  }

  function drawSwitch(role, on) {
    var el = find(role);
    if (!el) return;
    el.setAttribute('aria-checked', on ? 'true' : 'false');
    [el, el.firstElementChild].forEach(function (part) {
      if (part) part.classList[on ? 'add' : 'remove']('on');
    });
  }

  function drawSwitches() {
    drawSwitch('visits', visitsOn());
    drawSwitch('profile', profileOn());
  }

  function openPanel(panel) {
    catchUp();
    drawSwitches();
    if (panel.open) return;
    if (panel.showModal) panel.showModal();
    else panel.setAttribute('open', '');
  }

  function closePanel(panel) {
    if (panel.close) panel.close();
    else panel.removeAttribute('open');
  }

  function onClick(selector, handler) {
    [].forEach.call(document.querySelectorAll(selector), function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        handler();
      });
      if (el.tagName === 'A' && el.getAttribute('role') === 'button') {
        el.addEventListener('keydown', function (e) {
          if (e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) el.click();
        });
      }
    });
  }

  function initPanel() {
    var panel = find('panel');
    if (!panel) return;
    onClick('a[href$="#cookies"]', function () { openPanel(panel); });
    onClick('[mtcc="close"]', function () { closePanel(panel); });
    // Age and interests are read from the visits, so they go on and off together.
    onClick('[mtcc="visits"]', function () { choose(visitsOn() ? REFUSED : VISITS); });
    onClick('[mtcc="profile"]', function () { choose(profileOn() ? VISITS : ACCEPTED); });
    panel.addEventListener('click', function (e) {
      if (e.target !== panel) return;
      var box = panel.getBoundingClientRect();
      var inside = e.clientX >= box.left && e.clientX <= box.right
        && e.clientY >= box.top && e.clientY <= box.bottom;
      if (!inside) closePanel(panel);
    });
    if (location.hash === '#cookies') openPanel(panel);
  }

  function init() {
    choice = stored();
    counted = visitsOn(); // the head snippet let this page's own view through

    onClick('[mtcc="allow"]', function () { choose(ACCEPTED); });
    onClick('[mtcc="deny"]', function () { choose(REFUSED); });
    onClick('[mtcc="dismiss"]', function () {
      setCookie(ASKED_KEY, '1', DISMISSED_DAYS);
      dismissBanner();
    });
    initPanel();

    if (!visitsOn()) clearAnalyticsCookies();
    if (choice || startsOn()) hideBanner();
    else showBanner();

    window.addEventListener('pageshow', function (e) { if (e.persisted) catchUp(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) catchUp(); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
