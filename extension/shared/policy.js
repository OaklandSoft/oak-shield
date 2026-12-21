// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — popup decision policy (single source of truth).
 *
 * Shared by the main-world guard (first line of defence, stops the popup before it opens)
 * and the background tab guard (backstop that page scripts cannot touch).
 *
 * Core idea: a real click is not enough. Ad scripts reuse the user's genuine click from a
 * listener on the whole document, so a popup is allowed only when the click shows intent
 * for *that* destination: the user clicked a link (or form) pointing to it, the popup stays
 * on the same site, or it goes to a known login/payment/share endpoint.
 */
(() => {
  const ns = (globalThis.__oakShared = globalThis.__oakShared || {});
  if (ns.policy) return;
  const site = ns.site;
  if (!site) throw new Error('OakShield: site.js must load before policy.js');

  const URLCtor = URL;
  const CLICK_WINDOW_MS = 1500;          // a popup must follow the click this quickly
  const CONTEXT_MENU_WINDOW_MS = 60000;  // "Open link in new tab" from the context menu
  const CLOCK_SKEW_MS = 1000;            // click messages may arrive slightly after the popup

  // host or host/path-prefix. Only reachable after a fresh, non-overlay click.
  const TRUSTED_DESTINATIONS = [
    // Sign-in
    'accounts.google.com', 'login.microsoftonline.com', 'login.live.com', 'login.microsoft.com',
    'appleid.apple.com', 'github.com/login', 'gitlab.com/oauth', 'discord.com/oauth2',
    'discord.com/api/oauth2', 'id.twitch.tv', 'www.facebook.com/dialog', 'www.facebook.com/v',
    'm.facebook.com/dialog', 'www.linkedin.com/oauth', 'api.twitter.com/oauth', 'x.com/i/oauth2',
    'twitter.com/i/oauth2', 'www.amazon.com/ap/oa', 'oauth.vk.com', 'steamcommunity.com/openid',
    // Payments
    'www.paypal.com', 'paypal.com', 'www.sandbox.paypal.com', 'checkout.stripe.com', 'pay.google.com',
    // Share dialogs
    'www.facebook.com/sharer', 'facebook.com/sharer', 'twitter.com/intent', 'x.com/intent',
    'www.linkedin.com/sharing', 'www.linkedin.com/shareArticle', 'api.whatsapp.com/send', 'wa.me',
    't.me/share', 'telegram.me/share', 'www.pinterest.com/pin/create', 'pinterest.com/pin/create',
    'www.reddit.com/submit', 'reddit.com/submit',
  ];

  // "Search the web for <selected text>" from the browser's context menu: the browser opens the
  // default search engine in a new tab marked as opened by the page. Only these engines, on these
  // exact hosts and paths, and only when the search is the text the user selected.
  // [host pattern, path pattern, query parameters that hold the search]
  /** @type {Array<[RegExp, RegExp, string[]]>} */
  const SEARCH_ENGINES = [
    [/^(www\.)?bing\.com$/, /^\/search$/, ['q']],
    [/^(www\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/, /^\/search$/, ['q']],
    [/^(html\.)?duckduckgo\.com$/, /^\/(html\/?)?$/, ['q']],
    [/^([a-z]{2}\.)?search\.yahoo\.com$/, /^\/search/, ['p', 'q']],
    [/^www\.ecosia\.org$/, /^\/search$/, ['q']],
    [/^search\.brave\.com$/, /^\/search$/, ['q']],
    [/^(www\.)?startpage\.com$/, /^\/(do|sp)\/search$/, ['query', 'q']],
    [/^(www\.)?qwant\.com$/, /^\/$/, ['q']],
    [/^(www\.)?yandex\.(com|ru|com\.tr|kz|by)$/, /^\/search\/?$/, ['text']],
    [/^ya\.ru$/, /^\/search\/?$/, ['text']],
    [/^(www\.)?baidu\.com$/, /^\/s$/, ['wd', 'word']],
  ];
  // "Search image with..." / visual search on a right-clicked image: [host pattern, path pattern].
  const IMAGE_SEARCH = [
    [/^lens\.google\.com$/, /^\//],
    [/^(www\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/, /^\/searchbyimage/],
    [/^(www\.)?bing\.com$/, /^\/(images\/search|visualsearch)/],
    [/^(www\.)?yandex\.(com|ru|com\.tr|kz|by)$/, /^\/images\/search/],
    [/^(www\.)?tineye\.com$/, /^\/search/],
  ];
  const SELECTION_MAX = 1000; // characters of the selection the click record keeps
  const normText = (v) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();

  /**
   * Is targetUrl the browser's own search for what the user right-clicked (the selected text, or
   * the image)? The worst a page could do with this is open that same search itself.
   * @param {string} targetUrl
   * @param {Click} click  the context-menu click
   */
  function isContextSearch(targetUrl, click) {
    if (!click || click.kind !== 'contextmenu') return false;
    const u = parse(targetUrl);
    if (!u || u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    const host = u.hostname.toLowerCase();
    if (click.image === true && IMAGE_SEARCH.some(([h, p]) => h.test(host) && p.test(u.pathname))) return true;
    const sel = normText(click.selection);
    if (!sel) return false;
    const engine = SEARCH_ENGINES.find(([h, p]) => h.test(host) && p.test(u.pathname));
    if (!engine) return false;
    return engine[2].some((name) => {
      const q = normText(u.searchParams.get(name));
      if (!q) return false;
      if (q === sel) return true;
      // A very long selection may be cut short, by us or by the browser.
      const short = q.length < sel.length ? q : sel;
      return short.length >= 100 && (q.startsWith(sel) || sel.startsWith(q));
    });
  }

  const REASONS = Object.freeze([
    'no-user-gesture', 'invisible-overlay', 'swapped-link', 'context-menu-mismatch',
    'strict-same-site', 'cross-site-popup', 'unsafe-scheme', 'blank-popup', 'tab-under',
    'click-hijack', 'script-redirect', 'popup-redirect', 'ask-popup',
    // phase 3 (anti-malware): reported by the safety guard or the downloads module
    'clickfix', 'clickfix-lure', 'unsafe-protocol', 'tech-scam', 'push-blocked',
    'download-no-click', 'html-smuggling', 'double-extension', 'fake-update',
    'lookalike-domain', // phase 4
    'cloned-login', // a copy of a brand's sign-in page (session theft)
  ]);

  // Anti-malware blocks: what kind of thing was stopped.
  const SAFETY_KINDS = Object.freeze({
    'clickfix': 'clipboard', 'clickfix-lure': 'scam', 'unsafe-protocol': 'protocol', 'tech-scam': 'scam', 'push-blocked': 'push',
    'download-no-click': 'download', 'html-smuggling': 'download', 'double-extension': 'download', 'fake-update': 'download',
    'lookalike-domain': 'phishing', 'cloned-login': 'phishing',
  });

  // Blocks that might be something the user wanted (they clicked a real control). Only these
  // raise an on-page notice in the default "smart" notice mode; the rest are certain ads/tricks
  // and only bump the toolbar counter.
  const ASK_REASONS = Object.freeze(['cross-site-popup', 'strict-same-site', 'script-redirect', 'blank-popup', 'popup-redirect', 'ask-popup']);

  function verdict(v, reason) {
    return { verdict: v, reason };
  }

  function parse(url) {
    try { return new URLCtor(String(url)); } catch (_) { return null; }
  }

  function isTrustedDestination(url) {
    const u = parse(url);
    if (!u || u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    for (const entry of TRUSTED_DESTINATIONS) {
      const slash = entry.indexOf('/');
      const h = slash === -1 ? entry : entry.slice(0, slash);
      const p = slash === -1 ? '' : entry.slice(slash);
      if (host !== h) continue; // exact host only: subdomains may be user-controlled
      if (!p || u.pathname.startsWith(p)) return true;
    }
    return false;
  }

  // Do two URLs point to the same destination? (ignores #hash; same origin+path is enough)
  function urlMatches(a, b) {
    if (!a || !b) return false;
    const x = parse(a);
    const y = parse(b);
    if (!x || !y) return false;
    x.hash = '';
    y.hash = '';
    if (x.href === y.href) return true;
    return x.origin === y.origin && x.pathname === y.pathname;
  }

  function isFresh(click, now) {
    if (!click || typeof click.t !== 'number') return false;
    const age = now - click.t;
    const limit = click.kind === 'contextmenu' ? CONTEXT_MENU_WINDOW_MS : CLICK_WINDOW_MS;
    return age >= -CLOCK_SKEW_MS && age <= limit;
  }

  function schemeVerdict(targetUrl, sourceUrl) {
    const t = String(targetUrl);
    if (/^https?:/i.test(t)) return null;
    if (/^blob:/i.test(t)) {
      // Same-site blob popups (PDF/image viewers) are judged like same-site pages.
      return site.sameSite(t, sourceUrl) ? null : verdict('block', 'unsafe-scheme');
    }
    // javascript:, data:, file:, custom protocols... never in a popup.
    return verdict('block', 'unsafe-scheme');
  }

  /**
   * The user's last trusted click, as the page guard records it.
   * @typedef {object} Click
   * @property {string} [kind]          'click', 'auxclick', 'contextmenu'…
   * @property {number} [t]             when it happened (ms)
   * @property {string} [href]          link under the click, if any
   * @property {string} [hrefAtClick]   that link's address at the moment of the click
   * @property {boolean} [interactive]  on a button, link or other control
   * @property {boolean} [overlay]      on an invisible layer over the page
   * @property {boolean} [mod]         Ctrl, Shift or Cmd held ("open in a new tab")
   * @property {number} [button]        1 for the middle button
   * @property {string} [selection]     context menu: the text selected then
   * @property {boolean} [image]        context menu: on an image
   */
  /**
   * What a popup or navigation decision looks at.
   * @typedef {object} OpenInput
   * @property {string} mode        'smart', 'strict', 'ask' or 'off'
   * @property {string} sourceUrl   page that opens the popup or navigates
   * @property {string} [targetUrl] first URL of the new window/tab, or where the page goes
   * @property {Click} [click]      last trusted click
   * @property {number} now
   */

  // "Ask" mode: everything Strict allows is held for the user's OK too, except what needs the real
  // popup (sign-in / payment, which talk back to the opener) and explicit "open in a new tab"
  // gestures on the link itself: middle-click, Ctrl/Shift/Cmd+click, or the context menu.
  /**
   * @param {OpenInput} p
   * @returns {{verdict: string, reason: string}} verdict: 'allow', 'block' or 'defer'
   */
  function decidePopup(p) {
    if (p.mode !== 'ask') return decidePopupBase(p);
    const v = decidePopupBase({ ...p, mode: 'strict' });
    if (v.verdict !== 'allow' || v.reason === 'trusted-destination') return v;
    if (v.reason === 'clicked-link' && explicitNewTab(p.click)) return v;
    if (v.reason === 'context-search') return v; // chosen in the browser's own menu
    return verdict('block', 'ask-popup');
  }

  /** @param {Click} [click] */
  function explicitNewTab(click) {
    if (!click) return false;
    return click.kind === 'contextmenu' || (click.kind === 'auxclick' && click.button === 1) || click.mod === true;
  }

  /** @param {OpenInput} p */
  function decidePopupBase({ mode, sourceUrl, targetUrl, click, now }) {
    if (mode === 'off') return verdict('allow', 'site-off');
    const target = String(targetUrl || '');
    if (!target || /^about:/i.test(target)) return verdict('defer', 'blank-popup');

    const bad = schemeVerdict(target, sourceUrl);
    if (bad) return bad;

    if (!isFresh(click, now)) return verdict('block', 'no-user-gesture');

    const sameSite = site.sameSite(target, sourceUrl);
    if (click.overlay && !sameSite) return verdict('block', 'invisible-overlay');

    // href captured at pointerdown (before page scripts can swap it) vs. at click time.
    const downHref = click.href || '';
    const clickHref = click.hrefAtClick || '';
    if (downHref && urlMatches(target, downHref)) return verdict('allow', 'clicked-link');
    if (clickHref && urlMatches(target, clickHref)) {
      if (!downHref || site.sameSite(clickHref, downHref)) return verdict('allow', 'clicked-link');
      return verdict('block', 'swapped-link');
    }

    // The context menu only ever opens the link that was right-clicked, or the browser's search
    // for the selected text or the image.
    if (click.kind === 'contextmenu') {
      if (isContextSearch(target, click)) return verdict('allow', 'context-search');
      return verdict('block', 'context-menu-mismatch');
    }

    if (sameSite) {
      if (mode === 'strict' && !click.interactive) return verdict('block', 'strict-same-site');
      return verdict('allow', 'same-site');
    }
    if (!click.overlay && isTrustedDestination(target)) return verdict('allow', 'trusted-destination');
    return verdict('block', 'cross-site-popup');
  }

  /**
   * A popup that starts as about:blank (its real URL is set later by script).
   * @param {{ mode: string, click?: Click, now: number }} p
   */
  function decideBlankPopup({ mode, click, now }) {
    if (mode === 'off') return verdict('allow', 'site-off');
    if (mode === 'strict' || mode === 'ask') return verdict('block', 'blank-popup');
    if (!isFresh(click, now) || click.kind === 'contextmenu') return verdict('block', 'no-user-gesture');
    if (click.overlay || !click.interactive) return verdict('block', 'blank-popup');
    return verdict('allow', 'blank-interactive');
  }

  /**
   * Same-tab navigation of the top page to another site (phase 2).
   * @param {OpenInput & { userInitiated?: boolean, lastPopupAt?: number }} p
   *   userInitiated: the user activated a link / submitted a form natively;
   *   lastPopupAt: when this page last opened a popup (tab-under detection)
   */
  function decideNavigation({ mode: siteMode, sourceUrl, targetUrl, click, now, userInitiated, lastPopupAt }) {
    const mode = siteMode === 'ask' ? 'strict' : siteMode; // same-tab rules: Ask behaves like Strict
    if (mode === 'off') return verdict('allow', 'site-off');
    const target = String(targetUrl || '');
    if (!/^https?:/i.test(target)) return verdict('allow', 'not-web');
    if (site.sameSite(target, sourceUrl)) return verdict('allow', 'same-site');

    const fresh = isFresh(click, now) && click.kind !== 'contextmenu';
    const downHref = fresh ? click.href || '' : '';
    const clickHref = fresh ? click.hrefAtClick || '' : '';

    if (userInitiated) {
      // The browser followed a link/form the user activated: only catch the tricks.
      if (!fresh) return verdict('allow', 'user-navigation');
      if (clickHref && downHref && !site.sameSite(clickHref, downHref) && urlMatches(target, clickHref)) {
        return verdict('block', 'swapped-link');
      }
      if (click.overlay) return verdict('block', 'invisible-overlay');
      return verdict('allow', 'user-navigation');
    }

    // Script-initiated (location.href = ..., synthetic link clicks, form.submit()).
    if (!fresh) return verdict('allow', 'no-click'); // automatic redirects: out of scope here
    if (downHref && urlMatches(target, downHref)) return verdict('allow', 'clicked-link');
    if (clickHref && urlMatches(target, clickHref) && (!downHref || site.sameSite(clickHref, downHref))) {
      return verdict('allow', 'clicked-link');
    }
    if (click.overlay) return verdict('block', 'invisible-overlay');
    if (typeof lastPopupAt === 'number' && now - lastPopupAt >= 0 && now - lastPopupAt < 3000) {
      return verdict('block', 'tab-under');
    }
    if (!click.interactive) return verdict('block', 'click-hijack');
    if (isTrustedDestination(target)) return verdict('allow', 'trusted-destination');
    if (mode === 'strict') return verdict('block', 'script-redirect');
    return verdict('allow', 'interactive-click');
  }

  // Should this block raise an on-page notice in "smart" notice mode?
  function isAskWorthy(reason, click, now) {
    if (!ASK_REASONS.includes(reason)) return false;
    return isFresh(click, now) && click.kind !== 'contextmenu' && click.interactive === true && click.overlay !== true;
  }

  // Where a link/form target or window.open name sends the load. The keywords are ASCII
  // case-insensitive; any other name is a browsing-context name, which is case-sensitive:
  //   self  -> this frame ('' or _self)
  //   up    -> _parent / _top (replaces the page or a parent: navigation rules apply)
  //   blank -> a new window (_blank)
  //   named -> the frame with that name if one exists in the page, otherwise a new window
  function classifyTarget(raw) {
    const name = raw == null ? '' : String(raw);
    const k = name.toLowerCase();
    if (k === '' || k === '_self') return { kind: 'self', name: '' };
    if (k === '_parent' || k === '_top') return { kind: 'up', name: '' };
    if (k === '_blank') return { kind: 'blank', name: '' };
    return { kind: 'named', name };
  }

  ns.policy = Object.freeze({
    CLICK_WINDOW_MS, CONTEXT_MENU_WINDOW_MS, SELECTION_MAX, REASONS, ASK_REASONS, SAFETY_KINDS,
    decidePopup, decideBlankPopup, decideNavigation, isAskWorthy, isTrustedDestination, isContextSearch, urlMatches, isFresh,
    classifyTarget,
  });
})();
