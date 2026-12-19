// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// The mechanical part of a new version, in one command:
//
//   npm run set-version 1.7.0              writes 1.7.0 everywhere (date: today)
//   npm run set-version 1.7.0 -- --date 2026-12-20
//   npm run set-version -- --check         only checks that every place shows the same version
//
// It writes the version in the manifest, package.json and package-lock.json, the header of
// docs/HISTORY.md, the current version in docs/ROADMAP.md and the check in docs/MANUAL-TESTS.md; turns "Unreleased" of both changelogs into
// the new version (heading and compare links); and adds the version to What's new
// (extension/options/news-data.js) with one message key per kind of change found in the English
// changelog. The texts themselves are written by hand: the What's new texts in both _locales
// (npm test says which keys are missing), and the changes under "Unreleased" before running this.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'https://github.com/OaklandSoft/oak-shield';
const SEMVER = /^\d+\.\d+\.\d+$/;

export const FILES = Object.freeze({
  manifest: 'extension/manifest.json',
  package: 'package.json',
  lock: 'package-lock.json',
  roadmap: 'docs/ROADMAP.md',
  history: 'docs/HISTORY.md',
  manualTests: 'docs/MANUAL-TESTS.md',
  changelog: 'CHANGELOG.md',
  changelogEs: 'CHANGELOG.es.md',
  news: 'extension/options/news-data.js',
});
const UNRELEASED = { changelog: 'Unreleased', changelogEs: 'Sin publicar' };
// Changelog headings → What's new kinds (options/news-data.js NEWS_KINDS).
const KINDS = { Added: 'added', Changed: 'changed', Fixed: 'fixed', Removed: 'removed', Security: 'security' };

const replaceOnce = (text, re, to, what) => {
  if (!re.test(text)) throw new Error(`${what}: not found`);
  return text.replace(re, to);
};

/** "version" of manifest.json or package.json, keeping the file's layout. */
export const setJsonVersion = (text, v) => replaceOnce(text, /("version":\s*")[^"]*(")/, `$1${v}$2`, 'version');

/** package-lock.json: the top-level version and the one of the root package (""). */
export function setLockVersion(text, v) {
  const data = JSON.parse(text);
  data.version = v;
  if (data.packages && data.packages['']) data.packages[''].version = v;
  return JSON.stringify(data, null, 2) + '\n';
}

export const setRoadmapVersion = (text, v) => replaceOnce(text, /(Versión actual: \*\*)[\d.]+(\*\*)/, `$1${v}$2`, 'ROADMAP version');
export const setHistoryVersion = (text, v) => replaceOnce(text, /^(## Hecho \(versión )[\d.]+(\))/m, `$1${v}$2`, 'HISTORY header');
export const setManualTestsVersion = (text, v) => replaceOnce(text, /(comprueba que pone \*\*)[\d.]+(\*\*)/, `$1${v}$2`, 'MANUAL-TESTS check');

/**
 * Turns the changelog's "Unreleased" section into version v: a new heading under an empty
 * "Unreleased", and the compare links. Throws when v is already there or nothing is unreleased.
 */
export function releaseChangelog(text, v, date, unreleased) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  if (lines.some((l) => l.startsWith(`## [${v}]`))) throw new Error(`${v} is already in the changelog`);
  const head = lines.indexOf(`## [${unreleased}]`);
  if (head < 0) throw new Error(`no "## [${unreleased}]" heading`);
  let end = lines.findIndex((l, i) => i > head && /^## \[/.test(l));
  if (end < 0) end = lines.findIndex((l, i) => i > head && /^\[/.test(l));
  const body = lines.slice(head + 1, end).filter((l) => l.trim());
  if (!body.length) throw new Error(`nothing under "## [${unreleased}]": write the changes first`);
  const link = lines.findIndex((l) => l.startsWith(`[${unreleased}]: `));
  if (link < 0) throw new Error(`no "[${unreleased}]" link`);
  const prev = (lines[link].match(/compare\/v([\d.]+)\.\.\.HEAD$/) || [])[1];
  if (!prev) throw new Error(`the "[${unreleased}]" link does not compare with HEAD`);
  const out = [
    ...lines.slice(0, head + 1), '', `## [${v}] – ${date}`, '', ...trimBlank(lines.slice(head + 1, end)), '',
    ...lines.slice(end, link),
    `[${unreleased}]: ${REPO}/compare/v${v}...HEAD`, `[${v}]: ${REPO}/compare/v${prev}...v${v}`,
    ...lines.slice(link + 1),
  ];
  return out.join(nl);
}

function trimBlank(a) {
  let s = 0;
  let e = a.length;
  while (s < e && !a[s].trim()) s++;
  while (e > s && !a[e - 1].trim()) e--;
  return a.slice(s, e);
}

/** Kinds of change ("### Added"…) of version v in the English changelog, as What's new kinds. */
export function changelogKinds(text, v) {
  const lines = text.split(/\r?\n/);
  const head = lines.findIndex((l) => l.startsWith(`## [${v}]`));
  if (head < 0) return [];
  const kinds = [];
  for (let i = head + 1; i < lines.length && !/^## \[/.test(lines[i]) && !/^\[/.test(lines[i]); i++) {
    const m = lines[i].match(/^### (\w+)/);
    if (m && KINDS[m[1]] && !kinds.includes(KINDS[m[1]])) kinds.push(KINDS[m[1]]);
  }
  return kinds;
}

/** "1.7.0", "fixed" → "news170Fixed1" (the message key, written in both _locales). */
export const newsKey = (v, kind) => `news${v.replace(/\./g, '')}${kind[0].toUpperCase()}${kind.slice(1)}1`;

/** Adds version v first in What's new (news-data.js), unless it is already there. */
export function addNews(text, v, date, kinds) {
  if (text.includes(`version: '${v}'`)) return text;
  const fields = (kinds.length ? kinds : ['added']).map((k) => `${k}: ['${newsKey(v, k)}']`).join(', ');
  return replaceOnce(text, /^(export const NEWS = \[\r?\n)/m, `$1  { version: '${v}', date: '${date}', ${fields} },\n`, 'NEWS');
}

/** The version each place shows, to check they agree. */
export function versionsIn(texts) {
  const m = (t, re) => (String(t).match(re) || [])[1] || null;
  const lock = JSON.parse(texts.lock);
  return {
    manifest: JSON.parse(texts.manifest).version,
    package: JSON.parse(texts.package).version,
    lock: lock.version,
    lockRoot: lock.packages && lock.packages[''] ? lock.packages[''].version : null,
    roadmap: m(texts.roadmap, /Versión actual: \*\*([\d.]+)\*\*/),
    history: m(texts.history, /^## Hecho \(versión ([\d.]+)\)/m),
    manualTests: m(texts.manualTests, /comprueba que pone \*\*([\d.]+)\*\*/),
    changelog: m(texts.changelog, /^## \[(\d+\.\d+\.\d+)\]/m),
    changelogEs: m(texts.changelogEs, /^## \[(\d+\.\d+\.\d+)\]/m),
    news: m(texts.news, /version: '([\d.]+)'/),
  };
}

/** The places that do not show the manifest's version, as "place: version". */
export function versionMismatches(texts) {
  const found = versionsIn(texts);
  return Object.entries(found).filter(([, v]) => v !== found.manifest).map(([k, v]) => `${k}: ${v}`);
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function readAll() {
  const texts = {};
  for (const [k, p] of Object.entries(FILES)) texts[k] = await readFile(join(root, p), 'utf8');
  return texts;
}

async function main(argv) {
  const texts = await readAll();
  if (argv.includes('--check')) {
    const bad = versionMismatches(texts);
    if (bad.length) {
      console.error(`Not every place shows ${versionsIn(texts).manifest}:\n  ${bad.join('\n  ')}`);
      process.exit(1);
    }
    console.log(`Every place shows ${versionsIn(texts).manifest}.`);
    return;
  }
  const v = argv.find((a) => SEMVER.test(a));
  const di = argv.indexOf('--date');
  const date = di >= 0 ? argv[di + 1] : today();
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    console.error('Usage: npm run set-version X.Y.Z [-- --date YYYY-MM-DD]   or   npm run set-version -- --check');
    process.exit(2);
  }
  const out = {
    manifest: setJsonVersion(texts.manifest, v),
    package: setJsonVersion(texts.package, v),
    lock: setLockVersion(texts.lock, v),
    roadmap: setRoadmapVersion(texts.roadmap, v),
    history: setHistoryVersion(texts.history, v),
    manualTests: setManualTestsVersion(texts.manualTests, v),
    changelog: releaseChangelog(texts.changelog, v, date, UNRELEASED.changelog),
    changelogEs: releaseChangelog(texts.changelogEs, v, date, UNRELEASED.changelogEs),
  };
  const kinds = changelogKinds(out.changelog, v);
  out.news = addNews(texts.news, v, date, kinds);
  for (const [k, text] of Object.entries(out)) await writeFile(join(root, FILES[k]), text);
  console.log(`Version ${v} (${date}) written in ${Object.values(FILES).length} files.`);
  console.log(`Now write in both extension/_locales: ${(kinds.length ? kinds : ['added']).map((k) => newsKey(v, k)).join(', ')}`);
  console.log('Then: add what to test to docs/MANUAL-TESTS.md and docs/HISTORY.md, and run npm test.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
