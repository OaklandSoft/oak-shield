// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Packs extension/ into dist/oakshield-<version>.zip for the Chrome Web Store and Microsoft Edge
// Add-ons (npm run package). Checks the release first and writes the same bytes on every run for
// the same commit, so anyone can rebuild the zip and compare its SHA-256.
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, sep } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ext = join(root, 'extension');

// Files Chromium or the operating system leave in the folder; never part of a release.
const SKIP_DIRS = new Set(['_metadata']);
const SKIP_FILES = new Set(['Thumbs.db', 'desktop.ini', 'ehthumbs.db']);

async function listFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) out.push(...(await listFiles(full)));
    } else if (entry.isFile() && !SKIP_FILES.has(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

// Release checks: a mistake here would ship to every user.
export function checkRelease({ manifest, pkg, listConfig }) {
  const problems = [];
  if (manifest.version !== pkg.version) {
    problems.push(`manifest.json is ${manifest.version} but package.json is ${pkg.version}`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) problems.push(`version ${manifest.version} is not X.Y.Z`);
  if ('key' in manifest) problems.push('manifest.json has a "key" field (only for local testing)');
  if ('update_url' in manifest) problems.push('manifest.json has an "update_url" (the stores update it)');
  const listsUrl = (/LISTS_URL\s*=\s*'([^']*)'/.exec(listConfig) || [])[1];
  if (listsUrl !== 'https://github.com/OaklandSoft/oak-shield/releases/download/lists/') {
    problems.push('background/list-config.js does not point at the public lists release');
  }
  if (/localhost|127\.0\.0\.1/.test(listConfig)) problems.push('background/list-config.js points at a local server');
  return problems;
}

// Time stored in the zip: the last commit, so the same commit always gives the same zip.
function commitTime() {
  try {
    return new Date(Number(execFileSync('git', ['log', '-1', '--format=%ct'], { cwd: root }).toString().trim()) * 1000);
  } catch {
    return new Date(Date.UTC(2026, 0, 1));
  }
}

function dosDateTime(d) {
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
  const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  return { time, date };
}

// Minimal ZIP writer (deflate, no extras): enough for the stores and every unzip tool.
export function buildZip(entries, when) {
  const { time, date } = dosDateTime(when);
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

async function main() {
  const manifest = JSON.parse(await readFile(join(ext, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const listConfig = await readFile(join(ext, 'background', 'list-config.js'), 'utf8');
  const problems = checkRelease({ manifest, pkg, listConfig });
  if (problems.length) {
    for (const p of problems) console.error('✗ ' + p);
    process.exit(1);
  }

  const files = (await listFiles(ext)).map((full) => ({ full, name: relative(ext, full).split(sep).join('/') }));
  files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const entries = [];
  for (const f of files) entries.push({ name: f.name, data: await readFile(f.full) });

  const zip = buildZip(entries, commitTime());
  await mkdir(join(root, 'dist'), { recursive: true });
  const out = join(root, 'dist', `oakshield-${manifest.version}.zip`);
  await writeFile(out, zip);
  const sha = createHash('sha256').update(zip).digest('hex');
  console.log(`dist/oakshield-${manifest.version}.zip: ${files.length} files, ${(zip.length / 1048576).toFixed(2)} MB`);
  console.log(`SHA-256 ${sha}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
