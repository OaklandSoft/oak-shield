// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Builds the static declarativeNetRequest rulesets in extension/rules/ from public block lists.
//
//   npm run lists                 download every source and rebuild (fails if one is unreachable)
//   npm run lists -- --allow-missing   rebuild with the sources that could be downloaded
//   npm run lists -- --from <dir>      use files already downloaded (<dir>/<source id>.txt)
//
// Output (committed; lists are updated together with extension versions):
//   extension/rules/malware.json  malware + phishing + scam domains
//   extension/rules/ads.json      reduced list of pop-under / aggressive ad domains
//   extension/rules/meta.json     counts and date, shown in the settings page
//   extension/rules/SOURCES.md    sources, licences and attribution
//
// Each domain list is packed into a few rules with `requestDomains` (which also matches
// subdomains), so hundreds of thousands of domains use a handful of the extension's rule quota.
// Every rule redirects with `&src=<source id>` so the warning page can send "Is this a mistake?"
// to whoever maintains the list that blocked the site.
//
// Only sources whose licence allows redistributing the data are used (the generated lists are
// published with the extension). URLhaus was removed in 0.2.22: its terms reserve the data to
// registered users and forbid derivative works without abuse.ch's consent.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import '../extension/shared/site.js';
import {
  NEVER_BLOCK_SITES, HOSTING_SUFFIXES, isNeverBlocked, isListDomain, buildRules, RESOURCE_TYPES, CHUNK,
} from '../extension/background/list-format.js';

// Shared with the extension's updater (extension/background/list-format.js).
export { NEVER_BLOCK_SITES, HOSTING_SUFFIXES, isNeverBlocked, buildRules, RESOURCE_TYPES, CHUNK };

const { site } = globalThis.__oakShared;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'extension', 'rules');

// In priority order: a domain listed by several sources is attributed to the first one.
export const SOURCES = [
  {
    id: 'phishing-database', ruleset: 'malware', format: 'domains',
    name: 'Phishing.Database – active phishing domains (Mitchell Krog)',
    url: 'https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt',
    license: 'MIT', home: 'https://github.com/Phishing-Database/Phishing.Database',
  },
  {
    id: 'phishdestroy', ruleset: 'malware', format: 'domains',
    name: 'PhishDestroy destroylist – primary active (phishing, scams, crypto drainers, malware)',
    url: 'https://raw.githubusercontent.com/phishdestroy/destroylist/main/rootlist/formats/primary_active/domains.txt',
    license: 'MIT', home: 'https://github.com/phishdestroy/destroylist',
  },
  {
    id: 'shadowwhisperer-malware', ruleset: 'malware', format: 'domains',
    name: 'ShadowWhisperer BlockLists – Malware (malware, phishing, PUPs, remote scammers)',
    url: 'https://raw.githubusercontent.com/ShadowWhisperer/BlockLists/master/RAW/Malware',
    license: 'Unlicense (public domain)', home: 'https://github.com/ShadowWhisperer/BlockLists',
  },
  {
    // Data usage policy (https://cert.pl/en/warning-list/): any use, including commercial; attribution
    // optional and must not suggest cooperation with or endorsement by NASK-PIB / CERT Polska.
    id: 'certpl', ruleset: 'malware', format: 'domains',
    name: 'CERT Polska Warning List – active domains (phishing and fraud)',
    url: 'https://hole.cert.pl/domains/v2/domains.txt',
    license: 'CERT Polska data usage policy (any purpose, including commercial; no endorsement implied)',
    home: 'https://cert.pl/en/warning-list/',
  },
  {
    id: 'easylist-popup', ruleset: 'ads', format: 'abp-popup',
    name: 'EasyList – pop-up ad servers (easylist_adservers_popup.txt)',
    url: 'https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_adservers_popup.txt',
    license: 'CC BY-SA 3.0 (EasyList is dual-licensed CC BY-SA 3.0 / GPL 3.0; used here under CC BY-SA 3.0)',
    home: 'https://easylist.to/',
  },
];

// popularFilter: drop listed domains that are popular sites (see filterPopular). Not for `ads`:
// pop-under ad networks are popular precisely because they are everywhere.
export const RULESETS = {
  malware: { page: '/blocked/blocked.html?list=malware', maxDomains: 900000, popularFilter: true },
  ads: { page: '/blocked/blocked.html?list=ads', maxDomains: 20000 },
};

// Popularity ranking, used only while building (never shipped): the Tranco top sites list.
export const POPULAR_TOP = 100000;
export const FEW_SUBDOMAINS = 3;
const TRANCO_ID_URL = 'https://tranco-list.eu/top-1m-id';
const trancoUrl = (id) => `https://tranco-list.eu/download/${id}/${POPULAR_TOP}`;
// Hand review (scripts/list-review.json): `block` (popular listed domains that are malicious: blocked
// although popular), `allow` (legitimate, never blocked, subdomains included) and `reported`
// (reported by users and reviewed as malicious: blocked even when no source lists them).
const REVIEW_FILE = join(root, 'scripts', 'list-review.json');

// The pseudo-source of reported domains that no source lists. Always last, so a domain a source also
// lists keeps that source (its maintainers are who can fix a mistake there).
export const REVIEW_SOURCE = Object.freeze({
  id: 'oakshield-review', ruleset: 'malware', format: 'review',
  name: 'OakShield review – domains reported by users and reviewed by hand (scripts/list-review.json)',
  license: 'GPL-3.0-or-later (part of OakShield)',
  home: 'https://github.com/OaklandSoft/oak-shield/blob/main/scripts/list-review.json',
});

// "0.0.0.0forum.example.net", "0.0.0assets.example.net": hosts-file lines that lost their space
// (and sometimes a character). The address is dropped and the domain kept.
const GLUED_ADDRESS = /^(?:(?:0\.){1,3}0|127\.0\.0\.1)(?=[a-z])/;

export function normalizeDomain(raw) {
  let d = String(raw || '').trim().toLowerCase().replace(/\.$/, '').replace(GLUED_ADDRESS, '');
  if (d.startsWith('www.')) d = d.slice(4);
  if (!isListDomain(d) || site.isIpHost(d)) return '';
  return d;
}

/** Extracts domains from one source's text. Returns { domains: string[], skipped: number }. */
export function parseSource(text, format) {
  const domains = [];
  let skipped = 0;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!') || line.startsWith('[')) continue;
    let candidate = '';
    if (format === 'hosts') {
      const parts = line.split(/\s+/);
      candidate = parts.length >= 2 && /^(0\.0\.0\.0|127\.0\.0\.1)$/.test(parts[0]) ? parts[1] : '';
    } else if (format === 'domains') {
      candidate = line.split(/\s+/)[0];
    } else if (format === 'abp-popup') {
      // Only plain host rules: ||example.com^ with optional $popup / $third-party-like options.
      const m = /^\|\|([^/^$*|]+)\^(\$[a-z0-9,~=_-]*)?$/i.exec(line);
      candidate = m && !/domain=/i.test(m[2] || '') ? m[1] : '';
    }
    const d = normalizeDomain(candidate);
    if (d) domains.push(d);
    else skipped++;
  }
  return { domains, skipped };
}

/** Dedupes, drops never-blocked domains and entries already covered by a listed parent domain. */
export function reduceDomains(list) {
  const set = new Set();
  let excluded = 0;
  for (const d of list) {
    if (isNeverBlocked(d)) { excluded++; continue; }
    set.add(d);
  }
  const out = [];
  for (const d of set) {
    const labels = d.split('.');
    let covered = false;
    for (let i = 1; i < labels.length - 1 && !covered; i++) covered = set.has(labels.slice(i).join('.'));
    if (!covered) out.push(d);
  }
  out.sort();
  return { domains: out, excluded };
}

/** Tranco CSV ("rank,domain" per line) → Map(domain → rank), up to POPULAR_TOP. */
export function parseRanking(csv) {
  const ranking = new Map();
  for (const line of String(csv).split(/\r?\n/)) {
    const [r, d] = line.trim().split(',');
    const rank = Number(r);
    if (d && rank >= 1 && rank <= POPULAR_TOP) ranking.set(d.toLowerCase(), rank);
  }
  return ranking;
}

/**
 * Reported domains (review.reported) that no source lists, normalised, sorted and without
 * duplicates: they go into the malware list under REVIEW_SOURCE. `listed` is anything with has().
 */
export function reportedOnly(review, listed) {
  const out = new Set();
  for (const raw of (review && review.reported) || []) {
    const d = normalizeDomain(raw);
    if (d && !listed.has(d)) out.add(d);
  }
  return [...out].sort();
}

const ancestors = (d) => { const l = d.split('.'); return l.slice(1, -1).map((_, i) => l.slice(i + 1).join('.')); };

/**
 * Keeps block lists from breaking popular sites. A listed domain is popular when it is ranked
 * itself, or when it is one of at most FEW_SUBDOMAINS listed subdomains of a ranked domain (a
 * company's own subdomain, like cdn.ampproject.org). Many listed subdomains of a ranked domain mean
 * a hosting service, whose customers' sites are blocked as usual; so are HOSTING_SUFFIXES.
 * Popular domains are not blocked unless reviewed as malicious (review.block); domains reviewed as
 * legitimate (review.allow) are never blocked. Both are exact domains: allowing a hosting service's
 * own domain (pastebin.com) still blocks the listed pages of its customers. Popular domains nobody
 * has reviewed yet are left out and returned in `unreviewed`, so a list can never break a popular
 * site before someone looks at it. Runs before reduceDomains: once a listed parent is left out, its
 * listed subdomains must still be there to be judged on their own.
 */
export function filterPopular(list, ranking, review = {}) {
  const block = new Set(review.block || []);
  const allow = new Set(review.allow || []);
  const domains = [...new Set(list)];
  const listedSubs = new Map(); // ranked ancestor -> listed subdomains
  for (const d of domains) {
    const p = ancestors(d).find((a) => ranking.has(a));
    if (p && !HOSTING_SUFFIXES.has(p)) listedSubs.set(p, (listedSubs.get(p) || 0) + 1);
  }
  const out = [];
  const unreviewed = [];
  let allowed = 0, popular = 0, reviewedBlock = 0;
  for (const d of domains) {
    if (isNeverBlocked(d)) { out.push(d); continue; } // reduceDomains drops these anyway
    if (allow.has(d)) { allowed++; continue; }
    if (ancestors(d).some((a) => block.has(a))) { out.push(d); continue; } // covered by a blocked parent
    let parent = '';
    let rank = ranking.get(d) || 0;
    if (!rank) {
      parent = ancestors(d).find((a) => ranking.has(a)) || '';
      if (parent && !HOSTING_SUFFIXES.has(parent) && listedSubs.get(parent) <= FEW_SUBDOMAINS) rank = ranking.get(parent);
    }
    if (rank && !block.has(d)) { popular++; unreviewed.push({ domain: d, rank, parent }); continue; }
    if (rank) reviewedBlock++;
    out.push(d);
  }
  return { domains: out, allowed, popular, reviewedBlock, unreviewed };
}

export const pageFor = (page, src) => `${page}&src=${src}`;

/**
 * Rules for one ruleset whose domains come from several sources: `srcOf` maps each domain to the
 * first source that listed it; domains are grouped by source (in `sourceIds` order) so each rule's
 * redirect names its source. Returns { rules, bySource: { id: count } }.
 */
export function buildSourceRules(domains, srcOf, sourceIds, page) {
  const groups = new Map(sourceIds.map((id) => [id, []]));
  for (const d of domains) groups.get(srcOf.get(d)).push(d);
  const rules = [];
  const bySource = {};
  for (const [id, list] of groups) {
    if (!list.length) continue;
    bySource[id] = list.length;
    rules.push(...buildRules(list, pageFor(page, id), rules.length + 1));
  }
  return { rules, bySource };
}

// One domain per line, so regenerating a list gives a readable, compact git diff.
export function serializeRules(rules) {
  const out = rules.map((r) => {
    const { requestDomains, ...cond } = r.condition;
    const head = JSON.stringify({ ...r, condition: { ...cond, requestDomains: [] } });
    const doms = requestDomains.map((d) => JSON.stringify(d)).join(',\n');
    return head.replace('"requestDomains":[]', '"requestDomains":[\n' + doms + '\n]');
  });
  return '[\n' + out.join(',\n') + '\n]\n';
}

/** Lines of list-review-pending.txt: domain, rank, parent, source. */
export const formatUnreviewed = (unreviewed, srcOf) =>
  unreviewed.map((u) => `${u.domain}\t#${u.rank}${u.parent ? ` (subdomain of ${u.parent})` : ''}\t${srcOf.get(u.domain)}`).join('\n') + '\n';

async function download(src) {
  let res;
  try {
    res = await fetch(src.url, { headers: { 'user-agent': 'oakshield-list-builder' } });
  } catch (_) {
    throw new Error(`${src.id}: network error`);
  }
  if (!res.ok) throw new Error(`${src.id}: HTTP ${res.status}`);
  return res.text();
}

/** Tranco top POPULAR_TOP as { id, csv } (from <fromDir>/tranco.csv when building offline). */
export async function getRanking(fromDir) {
  if (fromDir) return { id: 'local file', csv: await readFile(join(fromDir, 'tranco.csv'), 'utf8') };
  const get = async (url) => {
    const res = await fetch(url, { headers: { 'user-agent': 'oakshield-list-builder' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  };
  const id = (await get(TRANCO_ID_URL)).trim();
  if (!/^[A-Z0-9]{3,10}$/.test(id)) throw new Error('unexpected list id');
  return { id, csv: await get(trancoUrl(id)) };
}

/**
 * Downloads every source and the popularity ranking and builds the domain lists, without writing
 * anything. Used by `npm run lists` (rules shipped inside the extension) and by
 * scripts/publish-lists.mjs (lists downloaded by the extension every day).
 *
 *   fromDir       read <fromDir>/<source id>.txt and tranco.csv instead of downloading
 *   allowMissing  skip unreachable sources (and build without the ranking) instead of failing
 *   fallback      { sourceId: domains[] } used for a source that cannot be downloaded (the
 *                 publisher passes the last published domains, so a source that is down for a day
 *                 keeps its domains instead of disappearing from the list)
 *   requireRanking  fail without the ranking even with allowMissing
 *   log           progress messages (console.log by default)
 *   review        the hand review to use (scripts/list-review.json by default)
 *
 * Returns { lists: { <ruleset>: { domains (sorted), srcOf: Map(domain → source), sourceIds,
 * excluded, truncated, pop } }, report, rankingId, review }.
 */
export async function collectLists({ fromDir = '', allowMissing = false, fallback = {}, requireRanking = false, log = console.log, review: given } = {}) {
  const review = given || JSON.parse(await readFile(REVIEW_FILE, 'utf8'));
  let ranking = null;
  let rankingId = '';
  try {
    const r = await getRanking(fromDir);
    ranking = parseRanking(r.csv);
    rankingId = r.id;
    if (ranking.size < POPULAR_TOP / 2) throw new Error(`only ${ranking.size} ranked domains`);
    log(`Tranco list ${rankingId}: top ${ranking.size} sites`);
  } catch (e) {
    if (!allowMissing || requireRanking) throw new Error(`could not get the Tranco ranking (${e.message}); use --allow-missing to build without the popularity filter`);
    log(`! no popularity filter (Tranco: ${e.message}); only the reviewed lists apply`);
    ranking = new Map();
  }
  const perRuleset = Object.fromEntries(Object.keys(RULESETS).map((k) => [k, []]));
  const srcOf = Object.fromEntries(Object.keys(RULESETS).map((k) => [k, new Map()])); // per ruleset: domain -> first source
  const report = [];

  for (const src of SOURCES) {
    let domains;
    let skipped = 0;
    let carried = false;
    try {
      const text = fromDir ? await readFile(join(fromDir, `${src.id}.txt`), 'utf8') : await download(src);
      ({ domains, skipped } = parseSource(text, src.format));
    } catch (e) {
      if (Array.isArray(fallback[src.id]) && fallback[src.id].length) {
        log(`! ${src.id}: ${e.message}; keeping its ${fallback[src.id].length} domains from the last published list`);
        domains = fallback[src.id];
        carried = true;
      } else {
        if (!allowMissing) throw new Error(`could not get ${src.id} (${e.message}); use --allow-missing to skip it`);
        log(`! skipped ${src.id}: ${e.message}`);
        report.push({ ...src, included: false, error: e.message });
        continue;
      }
    }
    for (const d of domains) {
      perRuleset[src.ruleset].push(d);
      if (!srcOf[src.ruleset].has(d)) srcOf[src.ruleset].set(d, src.id);
    }
    report.push({ ...src, included: true, domains: domains.length, skipped, carried });
    if (!carried) log(`${src.id}: ${domains.length} domains (${skipped} lines skipped)`);
  }

  const reported = reportedOnly(review, srcOf[REVIEW_SOURCE.ruleset]);
  if (reported.length) {
    for (const d of reported) {
      perRuleset[REVIEW_SOURCE.ruleset].push(d);
      srcOf[REVIEW_SOURCE.ruleset].set(d, REVIEW_SOURCE.id);
    }
    report.push({ ...REVIEW_SOURCE, included: true, domains: reported.length, skipped: 0, carried: false });
    log(`${REVIEW_SOURCE.id}: ${reported.length} reported domains that no source lists`);
  }
  // A reported domain was reviewed as malicious, so the popularity filter keeps it, like `block`.
  const popularReview = { ...review, block: [...(review.block || []), ...(review.reported || [])] };

  const lists = {};
  for (const [id, cfg] of Object.entries(RULESETS)) {
    const pop = cfg.popularFilter ? filterPopular(perRuleset[id], ranking, popularReview) : null;
    let { domains, excluded } = reduceDomains(pop ? pop.domains : perRuleset[id]);
    const truncated = Math.max(0, domains.length - cfg.maxDomains);
    if (truncated) domains = domains.slice(0, cfg.maxDomains);
    const sourceIds = report.filter((r) => r.ruleset === id && r.included).map((r) => r.id);
    lists[id] = { domains, srcOf: srcOf[id], sourceIds, excluded, truncated, pop };
  }
  return { lists, report, rankingId, review };
}

async function main(argv) {
  const allowMissing = argv.includes('--allow-missing');
  const fromIdx = argv.indexOf('--from');
  const fromDir = fromIdx >= 0 ? argv[fromIdx + 1] : '';
  const { lists, report, rankingId } = await collectLists({ fromDir, allowMissing });

  await mkdir(outDir, { recursive: true });
  const meta = { generated: new Date().toISOString().slice(0, 10), rulesets: {} };
  for (const [id, cfg] of Object.entries(RULESETS)) {
    const { domains, srcOf, sourceIds, excluded, truncated, pop } = lists[id];
    const { rules, bySource } = buildSourceRules(domains, srcOf, sourceIds, cfg.page);
    await writeFile(join(outDir, `${id}.json`), serializeRules(rules), 'utf8');
    meta.rulesets[id] = { domains: domains.length, rules: rules.length, excluded, truncated, sources: sourceIds, bySource };
    console.log(`${id}.json: ${domains.length} domains in ${rules.length} rules (${excluded} never-block, ${truncated} over the cap)`);
    console.log(`  by source: ${Object.entries(bySource).map(([s, n]) => `${s} ${n}`).join(', ')}`);
    if (pop) {
      Object.assign(meta.rulesets[id], { reviewedAllow: pop.allowed, reviewedBlock: pop.reviewedBlock, popularUnreviewed: pop.popular });
      console.log(`  popular sites: ${pop.allowed} reviewed as legitimate, ${pop.reviewedBlock} reviewed as malicious (still blocked), ${pop.popular} not reviewed (left out)`);
      const file = join(root, 'list-review-pending.txt');
      await rm(file, { force: true });
      if (pop.unreviewed.length) {
        await writeFile(file, formatUnreviewed(pop.unreviewed, srcOf), 'utf8');
        console.log(`  REVIEW: ${pop.unreviewed.length} popular domains are not blocked until reviewed; list in list-review-pending.txt`);
        console.log('  (add each one to "block" or "allow" in scripts/list-review.json and run again)');
      }
    }
  }
  await writeFile(join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

  const lines = [
    '# Block list sources',
    '',
    `Generated by \`npm run lists\` (scripts/build-lists.mjs) on ${meta.generated}. Domains only;`,
    'popular sites and shared hosting suffixes are never blocked (see `NEVER_BLOCK_SITES` and `HOSTING_SUFFIXES`).',
    '',
    `Popular sites are also left out of the malware list unless reviewed by hand as malicious: the`,
    `filter uses the top ${POPULAR_TOP} sites of the Tranco ranking (https://tranco-list.eu/, list ${rankingId || 'not available'};`,
    'Le Pochat et al., NDSS 2019) only while building; the ranking is not distributed with the extension.',
    'The hand review is in `scripts/list-review.json`; its `reported` domains (reported by users and',
    'reviewed by hand) are blocked even when no source lists them, under the `oakshield-review` source.',
    '',
    '| Ruleset | Source | Licence | Included |',
    '|---|---|---|---|',
    ...report.map((r) => `| ${r.ruleset} | [${r.name}](${r.home}) | ${r.license} | ${r.included ? `yes, ${r.domains} domains` : `**no** (${r.error})`} |`),
    '',
    'The `ads` ruleset is derived from EasyList and is distributed under CC BY-SA 3.0',
    '(https://creativecommons.org/licenses/by-sa/3.0/), attribution: The EasyList authors (https://easylist.to/).',
    'Phishing.Database: MIT License, Copyright (c) Mitchell Krog. PhishDestroy destroylist: MIT License,',
    'Copyright (c) 2019 PhishDestroy. ShadowWhisperer BlockLists: The Unlicense (public domain).',
    'CERT Polska Warning List: used under its data usage policy (https://cert.pl/en/warning-list/), which',
    'allows any use including commercial; this does not imply any cooperation with or endorsement by',
    'NASK-PIB or the CERT Polska team.',
    '',
    'URLhaus (abuse.ch) is no longer used: its terms of use reserve the data to registered users and do',
    'not allow redistributing derived lists without abuse.ch\'s consent.',
    '',
  ];
  await writeFile(join(outDir, 'SOURCES.md'), lines.join('\n'), 'utf8');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
