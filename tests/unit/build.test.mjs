// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildBundle, BUNDLES } from '../../scripts/build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

for (const output of Object.keys(BUNDLES)) {
  test(`generated ${output} is up to date with its sources (run \`npm run build\`)`, async () => {
    const onDisk = await readFile(join(root, 'extension', output), 'utf8');
    assert.equal(onDisk, await buildBundle(output));
  });
}
