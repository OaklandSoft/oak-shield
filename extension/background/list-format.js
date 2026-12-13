// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — block list format. Pure module (no chrome.* calls): shared by the list builder and
 * publisher (scripts/) and the extension's updater, so both sides read and write exactly the same
 * text and compute the same hashes.
 *
 * A list is a set of domains, each attributed to the source that listed it. Its canonical text is
 *
 *   @phishing-database
 *   bad-site.com
 *   other-bad-site.net
 *   @phishdestroy
 *   …
 *
 * sources in a fixed order (the index names it), domains sorted, one per line, "\n" at the end of
 * every line. The published list file is exactly this text (gzipped) and its sha256 is signed.
 *
 * A patch turns one version of a list into the next: "-<source> <domain>" lines (removed), then
 * "+<source> <domain>" lines (added). A domain that moves to another source is removed and added.
 */

export const RESOURCE_TYPES = Object.freeze(['main_frame', 'sub_frame', 'script', 'xmlhttprequest', 'image', 'media',
  'object', 'websocket', 'stylesheet', 'font', 'ping', 'other']);
export const CHUNK = 10000; // domains per rule
export const LIST_PRIORITY = 2; // above the HTTPS upgrade (1), below "continue" exceptions (100)
export const LIST_IDS = Object.freeze(['malware', 'ads']);

// Never blocked by a list, whatever a source says. Two kinds:
//  - very popular sites: the domain and all its subdomains (a false positive would break the web);
//  - shared hosting suffixes: only the suffix itself (blocking it would block every customer), so
//    phishing pages on customer subdomains (evil.000webhostapp.com) are still blocked.
export const NEVER_BLOCK_SITES = new Set([
  'google.com', 'googleapis.com', 'gstatic.com', 'googleusercontent.com', 'googlevideo.com', 'google.com.mx',
  'youtube.com', 'ytimg.com', 'gmail.com', 'blogger.com', 'goo.gl', 'g.page', 'android.com', 'chrome.com',
  'microsoft.com', 'microsoftonline.com', 'live.com', 'office.com', 'office365.com', 'outlook.com', 'bing.com',
  'msn.com', 'azure.com', 'azureedge.net', 'skype.com', 'xbox.com', 'windowsupdate.com',
  'apple.com', 'icloud.com', 'amazon.com', 'amazon.es', 'amazon.com.mx', 'media-amazon.com',
  'facebook.com', 'fbcdn.net', 'instagram.com', 'whatsapp.com', 'whatsapp.net', 'messenger.com', 'meta.com',
  'twitter.com', 'x.com', 'twimg.com', 't.co', 'linkedin.com', 'reddit.com', 'redd.it', 'pinterest.com',
  'tiktok.com', 'snapchat.com', 'telegram.org', 't.me', 'discord.com', 'discord.gg', 'discordapp.com', 'twitch.tv',
  'github.com', 'githubusercontent.com', 'gitlab.com', 'bitbucket.org', 'npmjs.com',
  'cloudflare.com', 'akamaihd.net', 'akamai.net', 'fastly.net', 'jsdelivr.net', 'cdnjs.com', 'unpkg.com',
  'wikipedia.org', 'wikimedia.org', 'mozilla.org', 'firefox.com', 'brave.com', 'opera.com', 'yahoo.com', 'duckduckgo.com',
  'paypal.com', 'stripe.com', 'netflix.com', 'spotify.com', 'adobe.com', 'dropbox.com', 'zoom.us', 'wordpress.org',
  'wix.com', 'squarespace.com', 'shopify.com', 'medium.com', 'notion.so', 'canva.com', 'bit.ly', 'tinyurl.com',
  'mercadolibre.com', 'mercadolibre.com.mx', 'ebay.com', 'aliexpress.com', 'booking.com', 'airbnb.com', 'uber.com',
  'steamcommunity.com', 'steampowered.com', 'epicgames.com', 'roblox.com', 'samsung.com', 'baidu.com', 'yandex.ru',
  'vk.com', 'mail.ru', 'ok.ru', 'archive.org', 'imgur.com', 'forms.gle',
]);
export const HOSTING_SUFFIXES = new Set([
  'github.io', 'gitlab.io', 'pages.dev', 'workers.dev', 'r2.dev', 'blogspot.com', 'wordpress.com', 'tumblr.com',
  'herokuapp.com', 'netlify.app', 'vercel.app', 'web.app', 'firebaseapp.com', 'appspot.com', 'cloudfront.net',
  'azurewebsites.net', 'windows.net', 'blob.core.windows.net', 'sharepoint.com', 'amazonaws.com', 'onrender.com',
  'fly.dev', 'glitch.me', 'surge.sh', 'neocities.org', '000webhostapp.com', 'weebly.com', 'weeblysite.com',
  'wixsite.com', 'wixstudio.com', 'myshopify.com', 'notion.site', 'canva.site', 'translate.goog', 'sites.google.com',
  'webflow.io', 'framer.app', 'framer.website', 'replit.app', 'repl.co', 'godaddysites.com', 'square.site',
  'mystrikingly.com', 'jimdosite.com', 'webnode.page', 'carrd.co', 'ipfs.io', 'dweb.link', 'ngrok.io', 'ngrok-free.app',
  'trycloudflare.com', 'duckdns.org', 'no-ip.com', 'ddns.net',
  'localhost',
]);

export function isNeverBlocked(domain) {
  if (HOSTING_SUFFIXES.has(domain)) return true;
  const labels = domain.split('.');
  for (let i = 0; i < labels.length - 1; i++) if (NEVER_BLOCK_SITES.has(labels.slice(i).join('.'))) return true;
  return false;
}

const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;
const SRC_RE = /^[a-z0-9-]{1,40}$/;
export const isListDomain = (d) => DOMAIN_RE.test(d) && !/^\d+(\.\d+)*$/.test(d);
export const isSourceId = (s) => SRC_RE.test(s);

/** Sources in the given order first, then any others alphabetically. */
function sourceOrder(groups, order) {
  const known = order.filter((s) => groups.has(s));
  const rest = [...groups.keys()].filter((s) => !order.includes(s)).sort();
  return [...known, ...rest];
}

function groupBySource(map) {
  const groups = new Map();
  for (const [d, src] of map) {
    let g = groups.get(src);
    if (!g) groups.set(src, (g = []));
    g.push(d);
  }
  return groups;
}

/** Map(domain → source) → canonical text (see the top of this file). */
export function serializeList(map, order = []) {
  const groups = groupBySource(map);
  const parts = [];
  for (const src of sourceOrder(groups, order)) {
    const list = groups.get(src).sort();
    parts.push('@' + src + '\n' + list.join('\n') + '\n');
  }
  return parts.join('');
}

/** Canonical text → { map: Map(domain → source), order: sources as they appear }. Throws on bad input. */
export function parseList(text) {
  const map = new Map();
  const order = [];
  let src = '';
  const lines = String(text).split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  for (const line of lines) {
    if (line.startsWith('@')) {
      src = line.slice(1);
      if (!isSourceId(src) || order.includes(src)) throw new Error('bad list: source ' + src);
      order.push(src);
      continue;
    }
    if (!src || !isListDomain(line) || map.has(line)) throw new Error('bad list: line ' + line.slice(0, 80));
    map.set(line, src);
  }
  return { map, order };
}

/** What changed between two lists: { removed: [[domain, source]], added: [[domain, source]] }, sorted. */
export function diffLists(prev, next) {
  const removed = [];
  const added = [];
  for (const [d, src] of prev) if (next.get(d) !== src) removed.push([d, src]);
  for (const [d, src] of next) if (prev.get(d) !== src) added.push([d, src]);
  const by = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  return { removed: removed.sort(by), added: added.sort(by) };
}

export function serializePatch({ removed, added }) {
  return removed.map(([d, s]) => `-${s} ${d}\n`).join('') + added.map(([d, s]) => `+${s} ${d}\n`).join('');
}

/**
 * Applies a patch to `map` in place. Throws if the patch does not fit (a removed domain that is not
 * there with that source, an added one that already is): the list is then downloaded whole.
 * Returns { added, removed } counts.
 */
export function applyPatch(map, text) {
  const lines = String(text).split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  const parsed = lines.map((line) => {
    const m = /^([+-])([a-z0-9-]{1,40}) (\S+)$/.exec(line);
    if (!m || !isListDomain(m[3])) throw new Error('bad patch line');
    return m;
  });
  let added = 0, removed = 0;
  for (const [, op, src, d] of parsed) {
    if (op !== '-') continue;
    if (map.get(d) !== src) throw new Error('patch does not fit');
    map.delete(d);
    removed++;
  }
  for (const [, op, src, d] of parsed) {
    if (op !== '+') continue;
    if (map.has(d)) throw new Error('patch does not fit');
    map.set(d, src);
    added++;
  }
  return { added, removed };
}

/** Patches that take version `from` to `entry.version`, in order, or null if the chain is broken. */
export function patchChain(entry, from) {
  const chain = [];
  let at = from;
  const patches = entry.patches || [];
  while (at !== entry.version) {
    const next = patches.find((p) => p.from === at && p.to > at);
    if (!next) return null;
    chain.push(next);
    at = next.to;
  }
  return chain;
}

export const listPage = (list, src) => `/blocked/blocked.html?list=${list}&src=${src}`;

/**
 * One redirect rule per CHUNK domains covers every request type: pages and frames show the warning
 * page; a script, image or request redirected to an HTML page simply fails, which blocks it.
 */
export function buildRules(domains, extensionPath, firstId = 1) {
  const rules = [];
  for (let i = 0; i < domains.length; i += CHUNK) {
    rules.push({
      id: firstId + rules.length, priority: LIST_PRIORITY,
      action: { type: 'redirect', redirect: { extensionPath } },
      condition: { requestDomains: domains.slice(i, i + CHUNK), resourceTypes: [...RESOURCE_TYPES] },
    });
  }
  return rules;
}

/**
 * Rules for a downloaded list, grouped by source so each redirect names it (&src=<id>), with ids
 * from `firstId`. Never-blocked and malformed domains are skipped again here, whatever the list says.
 */
export function buildListRules(map, order, list, firstId) {
  const groups = groupBySource(map);
  const rules = [];
  for (const src of sourceOrder(groups, order)) {
    if (!isSourceId(src)) continue;
    const domains = groups.get(src).filter((d) => isListDomain(d) && !isNeverBlocked(d)).sort();
    if (domains.length) rules.push(...buildRules(domains, listPage(list, src), firstId + rules.length));
  }
  return rules;
}
