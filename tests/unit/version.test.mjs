// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// scripts/version.mjs: every place shows the same version, and "npm run set-version" changes them right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  FILES, versionMismatches, setJsonVersion, setLockVersion, setRoadmapVersion, setHistoryVersion, setManualTestsVersion,
  releaseChangelog, changelogKinds, addNews, newsKey,
} from '../../scripts/version.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('version: every place shows the version of the manifest', async () => {
  const texts = {};
  for (const [k, p] of Object.entries(FILES)) texts[k] = await readFile(join(root, p), 'utf8');
  assert.deepEqual(versionMismatches(texts), [], 'run "npm run set-version X.Y.Z" or fix these by hand');
});

test('version: manifest, package, lock, roadmap, history and manual tests get the new version', () => {
  assert.equal(setJsonVersion('{\n  "name": "x",\n  "version": "1.0.0",\n  "dependencies": { "a": { "version": "2.0.0" } }\n}', '1.1.0'),
    '{\n  "name": "x",\n  "version": "1.1.0",\n  "dependencies": { "a": { "version": "2.0.0" } }\n}');
  const lock = JSON.parse(setLockVersion(JSON.stringify({ version: '1.0.0', packages: { '': { version: '1.0.0' }, 'node_modules/a': { version: '2.0.0' } } }), '1.1.0'));
  assert.deepEqual([lock.version, lock.packages[''].version, lock.packages['node_modules/a'].version], ['1.1.0', '1.1.0', '2.0.0']);
  assert.equal(setHistoryVersion('# H\n\n## Hecho (versión 1.0.0)\n- a', '1.1.0'), '# H\n\n## Hecho (versión 1.1.0)\n- a');
  assert.equal(setManualTestsVersion('1. ↻ → comprueba que pone **1.0.0**.', '1.1.0'), '1. ↻ → comprueba que pone **1.1.0**.');
  assert.equal(setRoadmapVersion('Versión actual: **1.0.0**. Todo hecho.', '1.1.0'), 'Versión actual: **1.1.0**. Todo hecho.');
  assert.throws(() => setHistoryVersion('nothing here', '1.1.0'));
});

const CHANGELOG = `# Changelog

## [Unreleased]

### Added
- New thing.

### Fixed
- Old bug.

## [1.0.0] – 2026-12-01

### Added
- First.

[Unreleased]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/OaklandSoft/oak-shield/releases/tag/v1.0.0
`;

test('version: the changelog\'s unreleased changes become the new version, with its links', () => {
  const out = releaseChangelog(CHANGELOG, '1.1.0', '2026-12-20', 'Unreleased');
  assert.equal(out, `# Changelog

## [Unreleased]

## [1.1.0] – 2026-12-20

### Added
- New thing.

### Fixed
- Old bug.

## [1.0.0] – 2026-12-01

### Added
- First.

[Unreleased]: https://github.com/OaklandSoft/oak-shield/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/OaklandSoft/oak-shield/releases/tag/v1.0.0
`);
  assert.deepEqual(changelogKinds(out, '1.1.0'), ['added', 'fixed']);
  assert.throws(() => releaseChangelog(out, '1.1.0', '2026-12-20', 'Unreleased'), /already/);
  assert.throws(() => releaseChangelog(out, '1.2.0', '2026-12-20', 'Unreleased'), /nothing under/);
});

test("version: What's new gets the new version first, with one key per kind of change", () => {
  const news = "export const NEWS = [\n  { version: '1.0.0', date: '2026-12-01', added: ['news100Added1'] },\n];\n";
  const out = addNews(news, '1.1.0', '2026-12-20', ['added', 'fixed']);
  assert.equal(out, "export const NEWS = [\n  { version: '1.1.0', date: '2026-12-20', added: ['news110Added1'], fixed: ['news110Fixed1'] },\n"
    + "  { version: '1.0.0', date: '2026-12-01', added: ['news100Added1'] },\n];\n");
  assert.equal(addNews(out, '1.1.0', '2026-12-20', ['added']), out, 'only once');
  assert.equal(newsKey('1.10.2', 'security'), 'news1102Security1');
});
