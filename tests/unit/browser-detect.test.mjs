// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Which guide the safe browsing center shows (options/browser-detect.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectFrom } from '../../extension/options/browser-detect.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const brands = (...names) => [{ brand: 'Not)A;Brand', version: '8' }, ...names.map((brand) => ({ brand, version: '140' }))];

test('each browser gets its own guide and name', () => {
  const cases = [
    [{ isBrave: true, brands: brands('Chromium', 'Brave'), ua: UA }, 'brave', 'Brave'],
    [{ brands: brands('Chromium', 'Microsoft Edge'), ua: `${UA} Edg/140.0.0.0` }, 'edge', 'Microsoft Edge'],
    [{ brands: [], ua: `${UA} Edg/140.0.0.0` }, 'edge', 'Microsoft Edge'],
    [{ brands: brands('Chromium', 'Google Chrome'), ua: UA }, 'chrome', 'Google Chrome'],
    [{ brands: brands('Chromium', 'Opera'), ua: `${UA} OPR/120.0.0.0` }, 'other', 'Opera'],
    [{ brands: brands('Chromium', 'Opera GX'), ua: UA }, 'other', 'Opera'],
    [{ brands: [], ua: `${UA} OPR/120.0.0.0` }, 'other', 'Opera'],
  ];
  for (const [agent, guide, name] of cases) assert.deepEqual(detectFrom(agent), { guide, name }, JSON.stringify(agent));
});

test('a browser that cannot be told apart gets the general guide, never the Brave one', () => {
  for (const agent of [
    { brands: brands('Chromium'), ua: UA }, // Chromium, Vivaldi
    { brands: [], ua: UA }, // no client hints: "Chrome/" is in every Chromium user agent
    { brands: null, ua: null },
    {},
    undefined,
    { brands: [{}, null, { brand: 'Google Chrome Beta' }], ua: UA },
    { brands: brands('Not Google Chrome'), ua: UA },
    { brands: brands('Chromium'), ua: `${UA} Medge/1.0` },
  ]) {
    assert.deepEqual(detectFrom(agent), { guide: 'other', name: '' }, JSON.stringify(agent));
  }
});

test('Edge and Opera are recognized before Chrome, which they may also claim', () => {
  assert.equal(detectFrom({ brands: brands('Google Chrome', 'Microsoft Edge'), ua: UA }).guide, 'edge');
  assert.equal(detectFrom({ brands: brands('Google Chrome', 'Opera'), ua: UA }).name, 'Opera');
  assert.equal(detectFrom({ isBrave: true, brands: brands('Google Chrome'), ua: `${UA} Edg/1` }).guide, 'brave');
  // The Brave brand alone is not trusted: only navigator.brave.isBrave() says Brave.
  assert.equal(detectFrom({ brands: brands('Brave'), ua: UA }).guide, 'other');
});
