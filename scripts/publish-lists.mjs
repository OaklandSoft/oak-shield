// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Builds the block lists the extension downloads (every 6 hours) and prepares them for the GitHub
// release "lists" (run by .github/workflows/lists.yml; nothing is uploaded from here).
//
//   node scripts/publish-lists.mjs --prev <dir> --out <dir> [--force] [--from <dir>] [--key-file <pem>]
//
//   --prev      the release's current files (index.json and the files it names); may be empty
//   --out       where the new files go, with upload.txt (files to add), keep.txt (release files
//               still in use) and, when someone should look at something, gate.md / review.md
//   --force     publish even if a list shrinks or grows more than usual
//   --from      read the sources from files instead of downloading them (see build-lists.mjs)
//   --key-file  signing key (PEM); by default the LISTS_SIGNING_KEY environment variable
//
// Release files:
//   index.json                      { payload, signature }: the signed description of everything
//   <list>-<version>.txt.gz          a whole list (canonical text, see list-format.js)
//   <list>-<from>-<to>.patch.gz      the changes from one version to the next (last 14 days)
//
// Nothing is published when no list changed, or when a list shrinks more than 30 % or grows more
// than 50 % (a broken source or a bad day; an issue is opened instead, see the workflow).
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash, createPrivateKey, createPublicKey, sign, verify, KeyObject } from 'node:crypto';
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectLists, formatUnreviewed } from './build-lists.mjs';
import { serializeList, parseList, diffLists, serializePatch, LIST_IDS } from '../extension/background/list-format.js';

export const INDEX_FORMAT = 1;
export const PATCH_DAYS = 14;
export const MAX_SHRINK = 0.30;
export const MAX_GROWTH = 0.50;
const DAY_MS = 24 * 60 * 60 * 1000;

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** The extension's copy of the public key: SPKI DER in base64. */
export const publicKeyBase64 = (key) => createPublicKey(key).export({ type: 'spki', format: 'der' }).toString('base64');

/** ECDSA P-256 / SHA-256 over the payload text, in the IEEE P1363 form WebCrypto verifies. */
export function signIndex(payload, privateKey) {
  const text = JSON.stringify(payload);
  const signature = sign('sha256', Buffer.from(text), { key: createPrivateKey(privateKey), dsaEncoding: 'ieee-p1363' });
  return JSON.stringify({ payload: text, signature: signature.toString('base64') }) + '\n';
}

export function verifyIndex(fileText, publicKey) {
  const { payload, signature } = JSON.parse(fileText);
  const key = publicKey instanceof KeyObject && publicKey.type === 'public' ? publicKey : createPublicKey(publicKey);
  const ok = typeof payload === 'string' && typeof signature === 'string' &&
    verify('sha256', Buffer.from(payload), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64'));
  if (!ok) throw new Error('index.json: bad signature');
  return JSON.parse(payload);
}

/** Why a list should not be published as is (too big a change), or '' if it can be. */
export function gateReason(list, before, after) {
  if (!before) return '';
  if (after < before * (1 - MAX_SHRINK)) return `${list}: ${before} → ${after} domains (shrinks more than ${MAX_SHRINK * 100} %)`;
  if (after > before * (1 + MAX_GROWTH)) return `${list}: ${before} → ${after} domains (grows more than ${MAX_GROWTH * 100} %)`;
  return '';
}

const countBySource = (map) => {
  const out = {};
  for (const src of map.values()) out[src] = (out[src] || 0) + 1;
  return out;
};

/**
 * Works out the next release from the current one.
 *   prevIndex  the published index payload (or null)
 *   prevMaps   { list: Map(domain → source) } of the published lists (a list may be missing)
 *   nextLists  { list: { map, order } } just built
 * Returns { index, files: [{ name, data }], changed: [list], gates: [reason], diffs: { list: { added, removed } } }.
 * A list that did not change keeps its version and files; one that did gets the new serial as its
 * version, a new whole file and a patch from its previous version (when that version is known).
 */
export function planRelease({ prevIndex = null, prevMaps = {}, nextLists, now = new Date() }) {
  // Minutes since 1970 at least: the extension refuses an index older than the last one it took,
  // so the serial must keep growing even if the release is ever deleted and published again.
  const serial = Math.max(((prevIndex && prevIndex.serial) || 0) + 1, Math.floor(now.getTime() / 60000));
  const date = now.toISOString();
  const cutoff = now.getTime() - PATCH_DAYS * DAY_MS;
  const lists = {};
  const files = [];
  const changed = [];
  const gates = [];
  const diffs = {};
  for (const id of LIST_IDS) {
    const next = nextLists[id];
    if (!next) continue;
    const text = serializeList(next.map, next.order);
    const hash = sha256(text);
    const prev = prevIndex && prevIndex.lists && prevIndex.lists[id];
    const patches = ((prev && prev.patches) || []).filter((p) => Date.parse(p.date) >= cutoff);
    if (prev && prev.sha256 === hash) { lists[id] = { ...prev, patches }; continue; }

    const gate = gateReason(id, prev && prev.domains, next.map.size);
    if (gate) gates.push(gate);
    const gz = gzipSync(Buffer.from(text), { level: 9 });
    const file = { name: `${id}-${serial}.txt.gz`, sha256: sha256(gz), size: gz.length };
    files.push({ name: file.name, data: gz });
    const prevMap = prevMaps[id];
    let chain = [];
    if (prev && prevMap) {
      const d = diffLists(prevMap, next.map);
      diffs[id] = { added: d.added.length, removed: d.removed.length };
      const pgz = gzipSync(Buffer.from(serializePatch(d)), { level: 9 });
      const name = `${id}-${prev.version}-${serial}.patch.gz`;
      files.push({ name, data: pgz });
      chain = [...patches, { from: prev.version, to: serial, name, sha256: sha256(pgz), size: pgz.length, added: d.added.length, removed: d.removed.length, date }];
    } else {
      diffs[id] = { added: next.map.size, removed: prevMap ? prevMap.size : 0 };
    }
    lists[id] = {
      version: serial, published: date, domains: next.map.size, sha256: hash, sources: [...next.order],
      bySource: countBySource(next.map), file, patches: chain,
    };
    changed.push(id);
  }
  return { index: { format: INDEX_FORMAT, serial, published: date, lists }, files, changed, gates, diffs };
}

/** Release files the new index still needs, plus the whole lists of the previous one (a client
 * that read the old index a moment ago can still download them). */
export function filesToKeep(index, prevIndex) {
  const keep = new Set(['index.json']);
  for (const idx of [index, prevIndex]) {
    for (const l of Object.values((idx && idx.lists) || {})) {
      keep.add(l.file.name);
      if (idx === index) for (const p of l.patches || []) keep.add(p.name);
    }
  }
  return [...keep].sort();
}

/** The published lists, checked against their index; a list that does not check out is left out. */
async function readPrevious(dir, publicKey, log) {
  let text;
  try { text = await readFile(join(dir, 'index.json'), 'utf8'); } catch (_) { return { prevIndex: null, prevMaps: {} }; }
  const prevIndex = verifyIndex(text, publicKey);
  const prevMaps = {};
  for (const [id, l] of Object.entries(prevIndex.lists || {})) {
    try {
      const gz = await readFile(join(dir, l.file.name));
      if (sha256(gz) !== l.file.sha256) throw new Error('file hash differs');
      const listText = gunzipSync(gz).toString('utf8');
      if (sha256(listText) !== l.sha256) throw new Error('list hash differs');
      prevMaps[id] = parseList(listText).map;
    } catch (e) {
      log(`! previous ${id} list not usable (${e.message}); it is published whole, without a patch`);
    }
  }
  return { prevIndex, prevMaps };
}

async function setOutputs(values) {
  if (!process.env.GITHUB_OUTPUT) return;
  await appendFile(process.env.GITHUB_OUTPUT, Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join(''));
}

async function summary(text) {
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, text + '\n');
}

async function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : ''; };
  const prevDir = arg('--prev');
  const outDir = arg('--out');
  if (!prevDir || !outDir) throw new Error('usage: publish-lists.mjs --prev <dir> --out <dir> [--force] [--from <dir>] [--key-file <pem>]');
  const keyFile = arg('--key-file');
  const privateKey = keyFile ? await readFile(keyFile, 'utf8') : process.env.LISTS_SIGNING_KEY;
  if (!privateKey) throw new Error('no signing key (LISTS_SIGNING_KEY or --key-file)');
  const publicKey = createPublicKey(createPrivateKey(privateKey));
  const log = console.log;
  await mkdir(outDir, { recursive: true });

  const { prevIndex, prevMaps } = await readPrevious(prevDir, publicKey, log);
  log(prevIndex ? `published lists: serial ${prevIndex.serial} (${prevIndex.published})` : 'no lists published yet');

  // A source that cannot be downloaded today keeps the domains it had in the published list.
  const fallback = {};
  for (const map of Object.values(prevMaps)) {
    for (const [d, src] of map) (fallback[src] || (fallback[src] = [])).push(d);
  }
  const { lists, report } = await collectLists({ fromDir: arg('--from'), fallback, requireRanking: true, log });
  const nextLists = {};
  for (const id of LIST_IDS) {
    const l = lists[id];
    nextLists[id] = { map: new Map(l.domains.map((d) => [d, l.srcOf.get(d)])), order: l.sourceIds };
  }
  const plan = planRelease({ prevIndex, prevMaps, nextLists });
  const outputs = { changed: 'false', gate: 'false', review: 'false' };

  const unreviewed = lists.malware.pop ? lists.malware.pop.unreviewed : [];
  if (unreviewed.length) {
    outputs.review = 'true';
    await writeFile(join(outDir, 'review-title.txt'), `Block lists: ${unreviewed.length} popular domain${unreviewed.length === 1 ? '' : 's'} to review\n`);
    const repoUrl = `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY || 'OaklandSoft/oak-shield'}`;
    await writeFile(join(outDir, 'review.md'), [
      `The sources list ${unreviewed.length} domains that are popular sites. They are **not blocked** until someone reviews them.`,
      '',
      `To review them, open [Review domains](${repoUrl}/actions/workflows/review-domains.yml), choose **Run workflow**, ` +
        'paste the domains and pick **block** (malicious) or **allow** (legitimate). It records the decision in ' +
        '`scripts/list-review.json` and publishes the lists; this issue is updated, and closed when nothing is left.',
      '',
      'All of them, ready to paste:',
      '',
      '```', unreviewed.map((u) => u.domain).sort().join(' '), '```',
      '',
      'Domain, popularity rank and source:',
      '',
      '```', formatUnreviewed(unreviewed, lists.malware.srcOf).trimEnd(), '```', '',
    ].join('\n'));
  }

  const carried = report.filter((r) => r.carried).map((r) => r.id);
  const lines = [
    '### Block lists', '',
    ...LIST_IDS.map((id) => {
      const d = plan.diffs[id];
      return `- **${id}**: ${nextLists[id].map.size} domains` + (d ? ` (+${d.added} −${d.removed})` : ' (no change)');
    }),
    ...(carried.length ? ['', `Sources not reachable today (their last published domains are kept): ${carried.join(', ')}`] : []),
    ...(unreviewed.length ? ['', `${unreviewed.length} popular domains wait for review (left out).`] : []),
  ];

  if (plan.gates.length && !argv.includes('--force')) {
    outputs.gate = 'true';
    await writeFile(join(outDir, 'gate-title.txt'), 'Block lists: unusual change, not published\n');
    await writeFile(join(outDir, 'gate.md'), [
      'Today\'s block lists were **not published**: a list changed more than usual, which usually means a source is broken.',
      '', ...plan.gates.map((g) => `- ${g}`), '',
      'If the change is right, run the "Block lists" workflow by hand with **force** checked. Otherwise the next run tries again.', '',
    ].join('\n'));
    lines.push('', '**Not published:**', ...plan.gates.map((g) => `- ${g}`));
    log(lines.join('\n'));
    await summary(lines.join('\n'));
    await setOutputs(outputs);
    return;
  }
  if (!plan.changed.length) {
    lines.push('', 'Nothing changed: nothing published.');
    log(lines.join('\n'));
    await summary(lines.join('\n'));
    await setOutputs(outputs);
    return;
  }

  for (const f of plan.files) await writeFile(join(outDir, f.name), f.data);
  await writeFile(join(outDir, 'index.json'), signIndex(plan.index, privateKey));
  await writeFile(join(outDir, 'upload.txt'), plan.files.map((f) => f.name).join('\n') + '\n');
  await writeFile(join(outDir, 'keep.txt'), filesToKeep(plan.index, prevIndex).join('\n') + '\n');
  outputs.changed = 'true';
  lines.push('', `Published as serial ${plan.index.serial}.`);
  log(lines.join('\n'));
  await summary(lines.join('\n'));
  await setOutputs(outputs);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
