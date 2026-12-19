// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Records a hand review in scripts/list-review.json (run by the "Review domains" workflow,
// .github/workflows/review-domains.yml, or by hand).
//
//   node scripts/review-domains.mjs --decision block|reported|allow --domains "a.com b.com"
//        [--popular-ok] [--issue 12] [--message <file>] [--from <dir with tranco.csv>]
//
//   --decision    block: a popular domain found in the block lists, malicious (blocked although
//                 popular, while a list has it). reported: reported by a user and malicious (blocked
//                 even when no list has it). allow: legitimate, never blocked.
//   --domains     domains separated by spaces, commas or new lines
//   --popular-ok  report a domain that is itself a popular site anyway (refused without it)
//   --issue       the GitHub issue of the report, named in the commit message
//   --message     also write a commit message for the change to this file
//   --from        read the popularity ranking from <dir>/tranco.csv instead of downloading it
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  normalizeDomain, isNeverBlocked, HOSTING_SUFFIXES, getRanking, parseRanking,
} from './build-lists.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REVIEW_FILE = join(root, 'scripts', 'list-review.json');
// Each decision is a list of the review file; a domain is in one of them at most.
export const DECISIONS = ['block', 'reported', 'allow'];

/**
 * "a.com, b[.]com\nhxxps://c[.]com/page" → ['a.com', 'b.com', 'c.com']. Reports write the site's
 * name with [.] (extension/ui/report.js), so it is undone here, with any scheme and path a person
 * pasted; anything else stays as typed (applyReview rejects what is not a domain).
 */
export function splitDomains(text) {
  return String(text || '').split(/[\s,;]+/).filter(Boolean).map((d) => d
    .replace(/\[\.\]|\(\.\)|\{\.\}/g, '.')
    .replace(/^h(?:xx|tt)ps?(?:\[:\]|:)\/\//i, '')
    .replace(/[/?#].*$/, ''));
}

/**
 * Adds the domains to review[decision] and takes them out of the other lists. Every list stays
 * sorted and without duplicates. Throws, changing nothing, when a domain is not valid, or when a
 * domain to block is one OakShield never blocks (an essential site, or a shared hosting service as a
 * whole: its customer's subdomain is what to block). Returns { review, added, moved, already }.
 */
export function applyReview(review, decision, typed) {
  if (!DECISIONS.includes(decision)) throw new Error(`Unknown decision "${decision}": use ${DECISIONS.join(', ')}.`);
  const invalid = typed.filter((t) => !normalizeDomain(t));
  if (invalid.length) throw new Error(`Not valid domains: ${invalid.join(', ')}`);
  const domains = [...new Set(typed.map(normalizeDomain))];
  if (!domains.length) throw new Error('No domains given.');
  if (decision !== 'allow') {
    const never = domains.filter(isNeverBlocked);
    if (never.length) {
      throw new Error(`OakShield never blocks ${never.join(', ')}: essential sites (with their subdomains) and `
        + 'shared hosting services as a whole are never blocked. For a page on a hosting service, block its '
        + 'own subdomain (for example estafa.github.io).');
    }
  }

  const sets = Object.fromEntries(DECISIONS.map((k) => [k, new Set(review[k] || [])]));
  const added = [];
  const moved = [];
  const already = [];
  for (const d of domains) {
    if (sets[decision].has(d)) { already.push(d); continue; }
    let was = false;
    for (const k of DECISIONS) if (k !== decision && sets[k].delete(d)) was = true;
    sets[decision].add(d);
    (was ? moved : added).push(d);
  }
  const next = { ...review };
  for (const k of DECISIONS) next[k] = [...sets[k]].sort();
  return { review: next, added, moved, already };
}

const parents = (d) => { const l = d.split('.'); return l.slice(1, -1).map((_, i) => l.slice(i + 1).join('.')); };

/**
 * What blocking each reported domain would reach, from the popularity ranking (Map domain → rank):
 *   popular  the domain is itself a popular site: refused unless confirmed (--popular-ok)
 *   partOf   a subdomain of a popular site: only that subdomain is blocked, the site stays open
 *   hosted   a customer page of a shared hosting service: only that page is blocked
 * A rule matches subdomains too, so the exact reported subdomain is what should be blocked.
 */
export function reachOf(domains, ranking) {
  const popular = [];
  const partOf = [];
  const hosted = [];
  for (const d of domains) {
    if (ranking.has(d)) { popular.push({ domain: d, rank: ranking.get(d) }); continue; }
    const host = parents(d).find((p) => HOSTING_SUFFIXES.has(p));
    if (host) { hosted.push({ domain: d, parent: host }); continue; }
    const site = parents(d).find((p) => ranking.has(p));
    if (site) partOf.push({ domain: d, parent: site, rank: ranking.get(site) });
  }
  return { popular, partOf, hosted };
}

/** Lines explaining reachOf's result, for the run's summary. */
export function reachReport({ popular, partOf, hosted }) {
  return [
    ...popular.map((p) => `! ${p.domain} is a popular site (#${p.rank} in the Tranco ranking): the whole site and its subdomains are blocked.`),
    ...partOf.map((p) => `  ${p.domain}: only this subdomain is blocked; ${p.parent} (#${p.rank}) stays open.`),
    ...hosted.map((p) => `  ${p.domain}: only this page is blocked; the other customers of ${p.parent} stay open.`),
  ];
}

/** Commit message for a review, or '' when nothing changed. */
export function commitMessage(decision, { added, moved }, issue = '') {
  const changed = [...added, ...moved].sort();
  if (!changed.length) return '';
  const n = changed.length;
  const title = {
    block: `Block ${n} reviewed popular ${n === 1 ? 'domain' : 'domains'}`,
    reported: `Block ${n} reported ${n === 1 ? 'domain' : 'domains'}`,
    allow: `Allow ${n} reviewed ${n === 1 ? 'domain' : 'domains'}`,
  }[decision];
  const lines = [title, '', ...changed];
  if (moved.length) lines.push('', `Moved from another list of the review: ${moved.sort().join(', ')}`);
  if (issue) lines.push('', `Reported in #${issue}`);
  return lines.join('\n') + '\n';
}

async function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const decision = arg('--decision');
  const issue = arg('--issue') || '';
  if (issue && !/^\d{1,7}$/.test(issue)) throw new Error(`Not an issue number: ${issue}`);
  const review = JSON.parse(await readFile(REVIEW_FILE, 'utf8'));
  const res = applyReview(review, decision, splitDomains(arg('--domains')));

  let reach = [];
  if (decision === 'reported') {
    let ranking;
    try {
      ranking = parseRanking((await getRanking(arg('--from') || '')).csv);
    } catch (e) {
      throw new Error(`Could not check whether the domains are popular sites (${e.message}); nothing was changed. Try again later.`);
    }
    const found = reachOf([...res.added, ...res.moved, ...res.already], ranking);
    if (found.popular.length && !argv.includes('--popular-ok')) {
      throw new Error([
        'Nothing was changed. Popular sites:',
        ...reachReport({ ...found, partOf: [], hosted: [] }),
        'Block only the exact subdomain that was reported, or run again with "popular_ok" if the whole site is malicious.',
      ].join('\n'));
    }
    reach = reachReport(found);
  }

  await writeFile(REVIEW_FILE, JSON.stringify(res.review, null, 2) + '\n');
  const report = [
    `${decision}: ${res.added.length} added, ${res.moved.length} moved from another list, ${res.already.length} already there.`,
    ...res.added.map((d) => `  + ${d}`),
    ...res.moved.map((d) => `  ~ ${d}`),
    ...res.already.map((d) => `  = ${d}`),
    ...(reach.length ? ['', ...reach] : []),
  ].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `### Review domains\n\n\`\`\`\n${report}\n\`\`\`\n`, { flag: 'a' });
  }
  const file = arg('--message');
  if (file) await writeFile(file, commitMessage(decision, res, issue));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
