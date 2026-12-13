// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync, crc32 } from 'node:zlib';
import { buildZip, checkRelease } from '../../scripts/package.mjs';

// Reads a zip through its central directory, as the stores do.
function readZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const files = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    assert.equal(crc32(data), crc, name);
    files[name] = data.toString('utf8');
    p += 46 + nameLen;
  }
  return files;
}

test('the zip holds every file, compressed or stored, and is the same on every run', () => {
  const when = new Date(Date.UTC(2026, 11, 13, 12, 0, 0));
  const entries = [
    { name: 'manifest.json', data: Buffer.from('{"version":"1.0.0"}') },
    { name: 'rules/malware.json', data: Buffer.from('x'.repeat(5000)) },
    { name: '_locales/es/messages.json', data: Buffer.from('{"a":"Configuración"}') },
  ];
  const zip = buildZip(entries, when);
  assert.deepEqual(readZip(zip), {
    'manifest.json': '{"version":"1.0.0"}',
    'rules/malware.json': 'x'.repeat(5000),
    '_locales/es/messages.json': '{"a":"Configuración"}',
  });
  assert.ok(zip.length < 1000, 'repetitive files are compressed');
  assert.ok(buildZip(entries, when).equals(zip));
});

test('release checks catch what must never ship', () => {
  const listConfig = "export const LISTS_URL = 'https://github.com/OaklandSoft/oak-shield/releases/download/lists/';";
  const ok = { manifest: { version: '1.0.0' }, pkg: { version: '1.0.0' }, listConfig };
  assert.deepEqual(checkRelease(ok), []);
  assert.equal(checkRelease({ ...ok, pkg: { version: '1.0.1' } }).length, 1);
  assert.equal(checkRelease({ ...ok, manifest: { version: '1.0.0', key: 'abc' } }).length, 1);
  assert.equal(checkRelease({ ...ok, manifest: { version: '1.0.0', update_url: 'https://x' } }).length, 1);
  assert.equal(checkRelease({ ...ok, listConfig: "const LISTS_URL = 'http://127.0.0.1:8080/';" }).length, 2);
});
