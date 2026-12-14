// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Records a hand review of popular domains in scripts/list-review.json (run by the "Review domains"
// workflow, .github/workflows/review-domains.yml, or by hand).
//
//   node scripts/review-domains.mjs --decision block|allow --domains "a.com b.com" [--message <file>]
//
//   --decision  block: malicious, blocked although popular. allow: legitimate, never blocked.
//   --domains   domains separated by spaces, commas or new lines
//   --message   also write a commit message for the change to this file
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeDomain } from './build-lists.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REVIEW_FILE = join(root, 'scripts', 'list-review.json');
export const DECISIONS = ['block', 'allow'];

/** "a.com, b.com\nc.com" → ['a.com', 'b.com', 'c.com'] (as typed, not normalised). */
export function splitDomains(text) {
  return String(text || '').split(/[\s,;]+/).filter(Boolean);
}

/**
 * Adds the domains to review[decision] and takes them out of the other list. Both lists stay sorted
 * and without duplicates. Throws, changing nothing, when a domain is not valid.
 * Returns { review, added, moved, already }.
 */
export function applyReview(review, decision, typed) {
  if (!DECISIONS.includes(decision)) throw new Error(`Unknown decision "${decision}": use block or allow.`);
  const other = decision === 'block' ? 'allow' : 'block';
  const invalid = typed.filter((t) => !normalizeDomain(t));
  if (invalid.length) throw new Error(`Not valid domains: ${invalid.join(', ')}`);
  const domains = [...new Set(typed.map(normalizeDomain))];
  if (!domains.length) throw new Error('No domains given.');

  const target = new Set(review[decision]);
  const away = new Set(review[other]);
  const added = [];
  const moved = [];
  const already = [];
  for (const d of domains) {
    if (target.has(d)) { already.push(d); continue; }
    target.add(d);
    (away.delete(d) ? moved : added).push(d);
  }
  const next = { ...review, [decision]: [...target].sort(), [other]: [...away].sort() };
  return { review: next, added, moved, already };
}

/** Commit message for a review, or '' when nothing changed. */
export function commitMessage(decision, { added, moved }) {
  const changed = [...added, ...moved].sort();
  if (!changed.length) return '';
  const what = decision === 'block' ? 'Block' : 'Allow';
  const noun = changed.length === 1 ? 'popular domain' : 'popular domains';
  const lines = [`${what} ${changed.length} reviewed ${noun}`, '', ...changed];
  if (moved.length) lines.push('', `Moved from ${decision === 'block' ? 'allow' : 'block'}: ${moved.sort().join(', ')}`);
  return lines.join('\n') + '\n';
}

async function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const decision = arg('--decision');
  const review = JSON.parse(await readFile(REVIEW_FILE, 'utf8'));
  const res = applyReview(review, decision, splitDomains(arg('--domains')));
  await writeFile(REVIEW_FILE, JSON.stringify(res.review, null, 2) + '\n');
  const report = [
    `${decision}: ${res.added.length} added, ${res.moved.length} moved from the other list, ${res.already.length} already there.`,
    ...res.added.map((d) => `  + ${d}`),
    ...res.moved.map((d) => `  ~ ${d}`),
    ...res.already.map((d) => `  = ${d}`),
  ].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `### Review domains\n\n\`\`\`\n${report}\n\`\`\`\n`, { flag: 'a' });
  }
  const file = arg('--message');
  if (file) await writeFile(file, commitMessage(decision, res));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
