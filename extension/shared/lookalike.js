// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — look-alike domain detection (phase 4, everything local).
 *
 * Classic script (needs site.js first). Compares the visited host with a built-in list of
 * frequently imitated brands:
 *   - homoglyphs / punycode: раypal.com (Cyrillic р, а) → "paypal"            strong
 *   - the brand's real domain inside another domain: paypal.com.secure-x.net   strong
 *   - brand + phishing words: paypal-login-secure.com, secure-netflix.top       medium
 *   - one-letter typos and digit swaps: paypa1.com, netfflix.com, arnazon.com   medium
 * "strong" warns as soon as the page loads; "medium" only when you type a password there.
 */
(() => {
  const ns = (globalThis.__oakShared = globalThis.__oakShared || {});
  if (ns.lookalike) return;
  const site = ns.site;
  if (!site) throw new Error('OakShield: site.js must load before lookalike.js');

  // label: what imitations are compared with. domains: the brand's own registrable domains.
  // anyTld: the brand uses its name under many country domains (amazon.de, google.com.mx…).
  const BRANDS = [
    { label: 'google', domains: ['google.com', 'gmail.com', 'youtube.com', 'googleusercontent.com', 'withgoogle.com', 'g.co'], anyTld: true },
    { label: 'gmail', domains: ['gmail.com', 'google.com'] },
    { label: 'youtube', domains: ['youtube.com', 'youtu.be', 'google.com'] },
    { label: 'microsoft', domains: ['microsoft.com', 'live.com', 'outlook.com', 'office.com', 'microsoftonline.com', 'microsoft365.com', 'xbox.com', 'bing.com', 'windows.com', 'azure.com', 'msn.com'], anyTld: true },
    { label: 'microsoftonline', domains: ['microsoftonline.com', 'microsoft.com'] },
    { label: 'outlook', domains: ['outlook.com', 'live.com', 'office.com', 'microsoft.com'] },
    { label: 'office365', domains: ['office.com', 'microsoft.com', 'office365.com'] },
    { label: 'onedrive', domains: ['onedrive.com', 'live.com', 'microsoft.com'] },
    { label: 'hotmail', domains: ['hotmail.com', 'live.com', 'outlook.com'], anyTld: true },
    { label: 'sharepoint', domains: ['sharepoint.com', 'microsoft.com'] },
    { label: 'apple', domains: ['apple.com', 'icloud.com', 'apple.news', 'apps.apple.com'], anyTld: true },
    { label: 'icloud', domains: ['icloud.com', 'apple.com'] },
    { label: 'appleid', domains: ['apple.com'] },
    { label: 'amazon', domains: ['amazon.com', 'amazon.co.uk', 'amazon.com.mx', 'amazonaws.com', 'media-amazon.com', 'amazon.dev'], anyTld: true },
    { label: 'paypal', domains: ['paypal.com', 'paypal.me', 'paypalobjects.com'], anyTld: true },
    { label: 'netflix', domains: ['netflix.com', 'nflxext.com', 'nflximg.net'], anyTld: true },
    { label: 'facebook', domains: ['facebook.com', 'fb.com', 'messenger.com', 'meta.com', 'fbcdn.net'], anyTld: true },
    { label: 'instagram', domains: ['instagram.com', 'cdninstagram.com', 'facebook.com'] },
    { label: 'whatsapp', domains: ['whatsapp.com', 'whatsapp.net', 'wa.me'] },
    { label: 'twitter', domains: ['twitter.com', 'x.com', 't.co', 'twimg.com'] },
    { label: 'linkedin', domains: ['linkedin.com', 'licdn.com'] },
    { label: 'tiktok', domains: ['tiktok.com', 'tiktokv.com'] },
    { label: 'spotify', domains: ['spotify.com', 'scdn.co'] },
    { label: 'steampowered', domains: ['steampowered.com', 'steamcommunity.com'] },
    { label: 'steamcommunity', domains: ['steamcommunity.com', 'steampowered.com'] },
    { label: 'discord', domains: ['discord.com', 'discord.gg', 'discordapp.com', 'discord.media', 'discordapp.net'] },
    { label: 'roblox', domains: ['roblox.com', 'rbxcdn.com'] },
    { label: 'epicgames', domains: ['epicgames.com', 'unrealengine.com'] },
    { label: 'dropbox', domains: ['dropbox.com', 'dropboxusercontent.com'] },
    { label: 'adobe', domains: ['adobe.com', 'adobelogin.com', 'typekit.net'] },
    { label: 'docusign', domains: ['docusign.com', 'docusign.net'] },
    { label: 'wellsfargo', domains: ['wellsfargo.com'] },
    { label: 'chase', domains: ['chase.com', 'jpmorganchase.com'] },
    { label: 'bankofamerica', domains: ['bankofamerica.com', 'bofa.com'] },
    { label: 'citibank', domains: ['citibank.com', 'citi.com', 'citibanamex.com'] },
    { label: 'americanexpress', domains: ['americanexpress.com', 'aexp.com'] },
    { label: 'coinbase', domains: ['coinbase.com'] },
    { label: 'binance', domains: ['binance.com', 'binance.us'] },
    { label: 'metamask', domains: ['metamask.io'] },
    { label: 'blockchain', domains: ['blockchain.com'] },
    { label: 'trustwallet', domains: ['trustwallet.com'] },
    { label: 'kraken', domains: ['kraken.com'] },
    { label: 'ledger', domains: ['ledger.com'] },
    { label: 'ebay', domains: ['ebay.com'], anyTld: true },
    { label: 'walmart', domains: ['walmart.com', 'walmart.com.mx'] },
    { label: 'aliexpress', domains: ['aliexpress.com', 'aliexpress.us', 'alibaba.com'] },
    { label: 'dhl', domains: ['dhl.com'], anyTld: true },
    { label: 'fedex', domains: ['fedex.com'] },
    { label: 'usps', domains: ['usps.com'] },
    { label: 'correos', domains: ['correos.es', 'correos.cl', 'correos.go.cr'], anyTld: true },
    { label: 'mercadolibre', domains: ['mercadolibre.com', 'mercadolibre.com.mx', 'mercadolibre.com.ar', 'mercadolibre.com.co', 'mercadolibre.cl', 'mercadolivre.com.br'], anyTld: true },
    { label: 'mercadopago', domains: ['mercadopago.com', 'mercadopago.com.mx', 'mercadopago.com.ar', 'mercadopago.cl', 'mercadopago.com.br'], anyTld: true },
    { label: 'santander', domains: ['santander.com', 'santander.com.mx', 'bancosantander.es', 'santander.co.uk', 'santander.cl', 'santander.com.br'], anyTld: true },
    { label: 'bbva', domains: ['bbva.com', 'bbva.mx', 'bbva.es', 'bbva.com.co', 'bbva.pe', 'bbva.com.ar'], anyTld: true },
    { label: 'banamex', domains: ['banamex.com', 'citibanamex.com'] },
    { label: 'banorte', domains: ['banorte.com'] },
    { label: 'bancolombia', domains: ['bancolombia.com', 'grupobancolombia.com'] },
    { label: 'caixabank', domains: ['caixabank.es', 'caixabank.com'] },
    { label: 'bancoestado', domains: ['bancoestado.cl'] },
    { label: 'itau', domains: ['itau.com.br', 'itau.cl', 'itau.com'] },
    { label: 'nubank', domains: ['nubank.com.br', 'nu.com.mx', 'nubank.com'] },
    { label: 'revolut', domains: ['revolut.com'] },
    { label: 'yahoo', domains: ['yahoo.com'], anyTld: true },
    { label: 'github', domains: ['github.com', 'githubusercontent.com', 'github.io'] },
    { label: 'gitlab', domains: ['gitlab.com', 'gitlab.io'] },
    { label: 'zoom', domains: ['zoom.us', 'zoom.com'] },
    { label: 'telegram', domains: ['telegram.org', 't.me', 'telegram.me'] },
    { label: 'booking', domains: ['booking.com'] },
    { label: 'airbnb', domains: ['airbnb.com'], anyTld: true },
    { label: 'okta', domains: ['okta.com', 'oktacdn.com'] },
    { label: 'salesforce', domains: ['salesforce.com', 'force.com'] },
    { label: 'shopify', domains: ['shopify.com', 'myshopify.com'] },
  ];
  const LEGIT = new Set(BRANDS.flatMap((b) => b.domains));
  const PHISHY_WORDS = new Set(['login', 'log', 'signin', 'sign', 'secure', 'security', 'verify', 'verification',
    'account', 'accounts', 'update', 'support', 'billing', 'wallet', 'auth', 'confirm', 'recover', 'recovery',
    'unlock', 'locked', 'id', 'help', 'service', 'services', 'center', 'centre', 'pay', 'payment', 'bank',
    'online', 'web', 'portal', 'alert', 'notice', 'claim', 'reward', 'gift', 'refund', 'invoice', 'check',
    'cuenta', 'verificar', 'seguro', 'acceso', 'soporte', 'pago', 'banca', 'actualizar', 'desbloqueo', 'ayuda']);

  // Characters that look like Latin letters (Cyrillic, Greek, Latin variants) and digit swaps.
  const CONFUSABLE = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ԁ': 'd',
    'һ': 'h', 'ӏ': 'l', 'ѕ': 's', 'ԛ': 'q', 'ԝ': 'w', 'ɡ': 'g', 'ɑ': 'a', 'ı': 'i', 'ł': 'l', 'ƚ': 'l',
    'ο': 'o', 'α': 'a', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'κ': 'k', 'ι': 'i', 'υ': 'u', 'χ': 'x', 'ϲ': 'c',
    'в': 'b', 'м': 'm', 'н': 'h', 'т': 't', 'к': 'k', 'ь': 'b', 'п': 'n', 'ү': 'y', 'ɩ': 'i', 'ʟ': 'l',
    'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'đ': 'd', 'ħ': 'h', 'ŧ': 't',
  };
  const DIGITS = { '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g' };

  // ---- RFC 3492 punycode decoding (labels starting with xn--) ----
  function punyDecode(input) {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    const out = [];
    let i = 0, n = 128, bias = 72;
    let b = input.lastIndexOf('-');
    if (b < 0) b = 0;
    for (let j = 0; j < b; j++) out.push(input.charCodeAt(j));
    const adapt = (delta, num, first) => {
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / num);
      let k = 0;
      while (delta > ((base - tMin) * tMax) >> 1) { delta = Math.floor(delta / (base - tMin)); k += base; }
      return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
    };
    for (let idx = b > 0 ? b + 1 : 0; idx < input.length;) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        if (idx >= input.length) return null;
        const c = input.charCodeAt(idx++);
        const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base) return null;
        i += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
        if (w > 1e9) return null;
      }
      bias = adapt(i - oldi, out.length + 1, oldi === 0);
      n += Math.floor(i / (out.length + 1));
      i %= out.length + 1;
      if (n > 0x10ffff) return null;
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint(...out);
  }

  function toUnicode(label) {
    if (!label.startsWith('xn--')) return label;
    try { return punyDecode(label.slice(4)) || label; } catch (_) { return label; }
  }

  function skeleton(label, digits) {
    let s = String(label).normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = Array.from(s, (ch) => CONFUSABLE[ch] || (digits && DIGITS[ch]) || ch).join('');
    return s.replace(/rn/g, 'm').replace(/vv/g, 'w');
  }

  // Damerau-Levenshtein (optimal string alignment), stops early above `max`.
  function distance(a, b, max = 2) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let rowMin = Infinity;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        rowMin = Math.min(rowMin, d[i][j]);
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  }

  const verdict = (brand, reason, level) => ({ suspicious: true, brand: brand.label, legit: brand.domains[0], reason, level });
  const SAFE = Object.freeze({ suspicious: false });

  /**
   * @param {string} host  hostname as in URL.hostname (punycode for IDN)
   * @returns {{suspicious:boolean, brand?:string, legit?:string, reason?:string, level?:'strong'|'medium'}}
   */
  function check(host) {
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    if (!host || site.isIpHost(host) || !host.includes('.')) return SAFE;
    const reg = site.registrable(host);
    if (LEGIT.has(reg)) return SAFE;
    const regLabels = reg.split('.');
    const label = regLabels[0];
    const suffix = regLabels.slice(1).join('.');
    const uni = toUnicode(label);
    const nonAscii = /[^\x00-\x7f]/.test(uni);

    for (const brand of BRANDS) {
      // The brand's own name under another country domain (amazon.de, google.com.mx).
      if (label === brand.label && brand.anyTld) return SAFE;
    }

    // 1. Homoglyphs (IDN): the label only differs from a brand by look-alike characters.
    if (nonAscii) {
      const sk = skeleton(uni, true);
      for (const brand of BRANDS) {
        if (brand.label.length >= 4 && (sk === brand.label || sk.split(/[-.]/).includes(brand.label))) return verdict(brand, 'homoglyph', 'strong');
      }
    }

    // 2. The brand's real domain at the start of the host: paypal.com.secure-login.net
    const sub = host.slice(0, Math.max(0, host.length - reg.length - 1));
    if (sub) {
      for (const brand of BRANDS) {
        for (const d of brand.domains) {
          if (sub === d || sub.endsWith('.' + d) || sub.startsWith(d + '.') || sub.includes('.' + d + '.')) return verdict(brand, 'brand-in-subdomain', 'strong');
        }
      }
    }

    const tokens = label.split('-').filter(Boolean);
    const subTokens = sub.split(/[.-]/).filter(Boolean);
    for (const brand of BRANDS) {
      const L = brand.label;
      if (L.length < 4) continue;
      // 3. Brand + phishing words in the domain: paypal-secure-login.com, login.paypal-help.xyz
      if (label !== L && tokens.includes(L) && tokens.some((t) => PHISHY_WORDS.has(t))) return verdict(brand, 'brand-words', 'medium');
      if (tokens.length === 1 && label !== L && label.startsWith(L) && PHISHY_WORDS.has(label.slice(L.length))) return verdict(brand, 'brand-words', 'medium');
      if (subTokens.includes(L) && (tokens.some((t) => PHISHY_WORDS.has(t)) || subTokens.some((t) => PHISHY_WORDS.has(t)))) return verdict(brand, 'brand-in-subdomain', 'medium');
      // 4. Digit swaps and "rn"→"m": paypa1, arnazon, g00gle
      if (label !== L && skeleton(label, true) === L) return verdict(brand, 'lookalike', 'medium');
      // 5. One-letter typos (two for long names): netfflix, paypall, bankofamercia
      const max = L.length >= 9 ? 2 : L.length >= 5 ? 1 : 0;
      if (max && label !== L && distance(label, L, max) <= max && !(suffix && LEGIT.has(label + '.' + suffix))) {
        return verdict(brand, 'typo', 'medium');
      }
    }
    return SAFE;
  }

  // Official pages where a code is typed to sign a device in (OAuth device flow). Phishing kits send
  // victims to these real pages with a code of their own, which signs the attacker's device in, so
  // block lists and look-alike checks cannot help: OakShield only reminds the user what the code is
  // for. https only; the background checks the origin the browser reports, never what the page says.
  const DEVICE_CODE_PAGES = [
    { hosts: ['login.microsoftonline.com', 'login.microsoftonline.us', 'login.microsoft.com'], path: /^\/[^/]+\/oauth2\/(?:v2\.0\/)?deviceauth\b/i },
    { hosts: ['login.live.com'], path: /^\/oauth20_remoteconnect\.srf\b/i },
    { hosts: ['www.microsoft.com', 'microsoft.com'], path: /^\/(?:[a-z]{2}-[a-z]{2}\/)?(?:devicelogin|link)\/?$/i },
    { hosts: ['accounts.google.com'], path: /^\/o\/oauth2\/(?:device\/usercode|device)\b/i },
    { hosts: ['www.google.com', 'google.com'], path: /^\/device\/?$/i },
    { hosts: ['github.com'], path: /^\/login\/device\b/i },
  ];

  /** True for the official "enter the code shown on your device" pages. */
  function isDeviceCodePage(url) {
    let u;
    try { u = new URL(String(url)); } catch (_) { return false; }
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return DEVICE_CODE_PAGES.some((p) => p.hosts.includes(host) && p.path.test(u.pathname));
  }

  // ---- cloned sign-in pages ----------------------------------------------------------------------
  // Session theft with a man-in-the-middle sign-in page (Evilginx and similar kits): the victim's
  // browser shows the real sign-in page passed through another domain, so the password and the
  // two-step code reach the real service and the attacker keeps the session cookie. The domain need
  // not look like the brand at all, but the official page's own form fields come along with it.
  // Those fields (or the brand's sign-in images, linked from its servers, next to a sign-in field)
  // on a domain that is not the brand's mean a copy. Checked in the page by the content script; the
  // background checks the domain again from the address the browser reports.
  // fields: selectors only the brand's sign-in page uses (attribute values are case-sensitive).
  // cdn: the brand's sign-in image/script servers. official: registrable domains; googleTld: any
  // google.<country> domain.
  const CLONE_SIGNS = [
    {
      brand: 'microsoft', name: 'Microsoft',
      fields: ['input[name="loginfmt"]', 'input[name="PPFT"]'],
      cdn: ['aadcdn.msftauth.net', 'aadcdn.msauth.net', 'logincdn.msauth.net', 'acctcdn.msauth.net', 'acctcdn.msftauth.net'],
      official: ['microsoft.com', 'microsoftonline.com', 'microsoftonline.us', 'microsoftonline.cn', 'microsoftonline-p.com',
        'live.com', 'live.net', 'windows.net', 'office.com', 'office365.com', 'microsoft365.com', 'outlook.com',
        'hotmail.com', 'onedrive.com', 'sharepoint.com', 'azure.com', 'azure.us', 'azure.cn', 'windowsazure.com',
        'chinacloudapi.cn', 'msauth.net', 'msftauth.net', 'xbox.com', 'skype.com', 'bing.com', 'msn.com'],
    },
    {
      brand: 'google', name: 'Google',
      fields: ['input#identifierId', 'input[name="Passwd"]'],
      cdn: [],
      official: ['gmail.com', 'youtube.com'], googleTld: true,
    },
    {
      brand: 'apple', name: 'Apple',
      fields: ['input#account_name_text_field', 'input#password_text_field', 'iframe#aid-auth-widget-iFrame'],
      cdn: [],
      official: ['apple.com', 'icloud.com', 'apple.com.cn', 'icloud.com.cn'],
    },
  ];
  const CREDENTIAL_FIELD = 'input[type="password"], input[type="email"], input[name="loginfmt"]';

  /** @param {string} brand */
  function cloneSign(brand) {
    return CLONE_SIGNS.find((s) => s.brand === brand) || null;
  }

  /** Is `host` one of the brand's own domains? (IPs, localhost and unknown brands: no.) */
  function isOfficialFor(brand, host) {
    const sign = cloneSign(brand);
    const h = String(host || '').toLowerCase().replace(/\.$/, '');
    if (!sign || !h || site.isIpHost(h)) return false;
    const reg = site.registrable(h);
    if (!reg) return false;
    if (sign.official.includes(reg)) return true;
    // google.com, google.de, google.co.uk, google.com.mx… but not google.<hosting service>.
    return !!sign.googleTld && /^google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(reg);
  }

  /**
   * Which brand's sign-in page does this document copy? '' when none. Reads only the form fields
   * and the addresses of images, scripts and style sheets; never what is typed.
   * @param {{ querySelector(sel: string): unknown }} doc
   */
  function cloneBrand(doc) {
    for (const sign of CLONE_SIGNS) {
      if (doc.querySelector(sign.fields.join(', '))) return sign.brand;
      if (sign.cdn.length) {
        const linked = sign.cdn.flatMap((h) => [`img[src*="//${h}/"]`, `script[src*="//${h}/"]`, `link[href*="//${h}/"]`]);
        if (doc.querySelector(linked.join(', ')) && doc.querySelector(CREDENTIAL_FIELD)) return sign.brand;
      }
    }
    return '';
  }

  ns.lookalike = Object.freeze({ check, toUnicode, skeleton, distance, isDeviceCodePage, BRANDS,
    cloneBrand, cloneSign, isOfficialFor });
})();
