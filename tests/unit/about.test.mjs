// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// The "About" section (the GPL's Appropriate Legal Notices) stays in step with the repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p) => readFile(join(root, ...p), 'utf8');
const lf = (s) => s.replace(/\r\n/g, '\n');

test('the license shipped in the extension is an exact copy of LICENSE', async () => {
  assert.equal(lf(await read('extension', 'legal', 'LICENSE.txt')), lf(await read('LICENSE')));
});

test('About credits every block list source the extension ships', async () => {
  const html = await read('extension', 'options', 'options.html');
  const meta = JSON.parse(await read('extension', 'rules', 'meta.json'));
  const sources = Object.values(meta.rulesets).flatMap((r) => r.sources);
  assert.ok(sources.length > 0);
  for (const id of sources) assert.match(html, new RegExp(`data-source="${id}"`), id);
});

test('About shows the attribution that NOTICE.md requires modified versions to keep', async () => {
  const html = await read('extension', 'options', 'options.html');
  const notice = await read('NOTICE.md');
  assert.match(notice, /section 7\(b\)/);
  assert.match(notice, /Based on OakShield by OaklandSoft/);
  assert.match(html, /id="about-attribution"[\s\S]*?https:\/\/github\.com\/OaklandSoft\/oak-shield/);
  assert.match(html, /Copyright © 2026 OaklandSoft/);
});
