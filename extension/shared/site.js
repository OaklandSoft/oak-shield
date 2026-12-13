// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — site helpers (registrable domain / "same site" checks).
 *
 * Classic script with no imports so the same file runs in three places:
 *   - the page's main world (captured and removed from the global before page scripts run),
 *   - the isolated content-script world,
 *   - the background service worker (imported for its side effect) and Node unit tests.
 */
(() => {
  const ns = (globalThis.__oakShared = globalThis.__oakShared || {});
  if (ns.site) return;

  const URLCtor = URL;

  // Compact subset of the Public Suffix List: common two-label suffixes (country
  // second-level domains and shared hosting platforms). Hosts under these suffixes
  // keep three labels as their "site", so a.github.io and b.github.io are different sites.
  const MULTI_LABEL_SUFFIXES = new Set([
    // UK / Commonwealth
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk', 'net.uk', 'sch.uk',
    'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au', 'co.nz', 'org.nz', 'net.nz', 'govt.nz',
    'co.za', 'org.za', 'gov.za', 'co.in', 'net.in', 'org.in', 'gov.in', 'firm.in', 'gen.in',
    // Latin America / Spain / Portugal
    'com.mx', 'org.mx', 'gob.mx', 'net.mx', 'edu.mx', 'com.ar', 'org.ar', 'gob.ar', 'net.ar',
    'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br', 'com.co', 'net.co', 'org.co', 'gov.co',
    'com.pe', 'org.pe', 'gob.pe', 'net.pe', 'com.ve', 'co.ve', 'gob.ve', 'com.ec', 'gob.ec',
    'com.uy', 'gub.uy', 'com.py', 'gov.py', 'com.bo', 'gob.bo', 'gob.cl', 'com.do', 'gob.do',
    'com.gt', 'gob.gt', 'com.hn', 'com.ni', 'com.pa', 'com.sv', 'co.cr', 'com.cu', 'com.pr',
    'com.es', 'org.es', 'gob.es', 'nom.es', 'com.pt', 'gov.pt',
    // Asia / Middle East / Africa / Europe
    'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'go.jp', 'co.kr', 'or.kr', 'ne.kr', 'go.kr',
    'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'com.tw', 'org.tw', 'net.tw', 'com.hk', 'org.hk',
    'com.sg', 'com.my', 'co.id', 'or.id', 'co.th', 'in.th', 'com.ph', 'com.vn', 'com.pk',
    'co.il', 'org.il', 'com.tr', 'gov.tr', 'org.tr', 'com.sa', 'com.eg', 'com.ng', 'co.ke',
    'com.ua', 'com.ru', 'com.pl', 'co.at', 'or.at', 'co.hu',
    // Shared hosting / CDN platforms (each customer subdomain is its own site)
    'github.io', 'gitlab.io', 'blogspot.com', 'wordpress.com', 'tumblr.com', 'herokuapp.com',
    'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com',
    'appspot.com', 'cloudfront.net', 'azurewebsites.net', 'onrender.com', 'fly.dev', 'glitch.me',
    'surge.sh', 'neocities.org', 'weebly.com', 'wixsite.com', '000webhostapp.com', 'r2.dev',
    'blob.core.windows.net', 'amazonaws.com', 'googleusercontent.com', 'translate.goog',
  ]);

  function hostOf(url) {
    try {
      return new URLCtor(String(url)).hostname.toLowerCase().replace(/\.$/, '');
    } catch (_) {
      return '';
    }
  }

  function isIpHost(host) {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[') || host.includes(':');
  }

  function registrable(host) {
    if (!host) return '';
    host = String(host).toLowerCase().replace(/\.$/, '');
    if (isIpHost(host) || !host.includes('.')) return host;
    const parts = host.split('.');
    for (let take = 4; take >= 2; take--) {
      // Check the longest known multi-label suffix first (e.g. blob.core.windows.net).
      if (parts.length > take) {
        const suffix = parts.slice(-take).join('.');
        if (MULTI_LABEL_SUFFIXES.has(suffix)) return parts.slice(-(take + 1)).join('.');
      }
    }
    return parts.slice(-2).join('.');
  }

  function originOfBlob(url) {
    // blob:https://example.com/uuid -> https://example.com/
    try {
      const inner = String(url).slice(5);
      const u = new URLCtor(inner);
      return u.origin + '/';
    } catch (_) {
      return '';
    }
  }

  function siteOf(url) {
    const s = String(url || '');
    if (/^blob:/i.test(s)) return registrable(hostOf(originOfBlob(s)));
    return registrable(hostOf(s));
  }

  function sameSite(a, b) {
    const x = siteOf(a);
    return !!x && x === siteOf(b);
  }

  function isWebUrl(url) {
    return /^https?:\/\//i.test(String(url || ''));
  }

  ns.site = Object.freeze({ hostOf, isIpHost, registrable, siteOf, sameSite, isWebUrl });
})();
