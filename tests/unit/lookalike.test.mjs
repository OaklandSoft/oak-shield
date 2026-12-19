// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/shared/site.js';
import '../../extension/shared/lookalike.js';

const { lookalike } = globalThis.__oakShared;
const host = (u) => new URL(u).hostname; // the browser's form (punycode for IDN)

test('lookalike: punycode decoding', () => {
  assert.equal(lookalike.toUnicode('xn--mnchen-3ya'), 'münchen');
  assert.equal(lookalike.toUnicode('xn--pypal-4ve'), 'p\u0430ypal'); // Cyrillic а
  assert.equal(lookalike.toUnicode('plain'), 'plain');
  assert.equal(lookalike.toUnicode(host('https://аpple.com/').split('.')[0]), 'аpple');
});

test('lookalike: strong signals (warn on load)', () => {
  const strong = [
    ['https://раypal.com/', 'paypal', 'homoglyph'],        // Cyrillic р and а
    ['https://аpple.com/', 'apple', 'homoglyph'],
    ['https://www.nеtflix.com/login', 'netflix', 'homoglyph'],
    ['https://gοοgle.com/', 'google', 'homoglyph'],         // Greek omicrons
    ['https://paypal.com.secure-login.net/', 'paypal', 'brand-in-subdomain'],
    ['https://accounts.google.com.verify-session.top/', 'google', 'brand-in-subdomain'],
    ['https://login.microsoftonline.com.auth-check.ru/', 'microsoft', 'brand-in-subdomain'],
  ];
  for (const [u, brand, reason] of strong) {
    const v = lookalike.check(host(u));
    assert.equal(v.suspicious, true, u);
    assert.equal(v.level, 'strong', u);
    assert.equal(v.reason, reason, u);
    assert.ok(v.brand.startsWith(brand), `${u}: ${v.brand}`);
  }
});

test('lookalike: medium signals (warn when typing a password)', () => {
  const medium = [
    ['https://paypal-secure-login.com/', 'brand-words'],
    ['https://secure-netflix.top/', 'brand-words'],
    ['https://appleid-verify.net/', 'brand-words'],
    ['https://paypallogin.com/', 'brand-words'],
    ['https://paypa1.com/', 'lookalike'],
    ['https://arnazon.com/', 'lookalike'],
    ['https://g00gle.com/', 'lookalike'],
    ['https://netfflix.com/', 'typo'],
    ['https://paypall.com/', 'typo'],
    ['https://bankofamercia.com/', 'typo'],
    ['https://steamcommunlty.com/', 'typo'],
    ['https://santander.cuenta-verificar.com/', 'brand-in-subdomain'],
  ];
  for (const [u, reason] of medium) {
    const v = lookalike.check(host(u));
    assert.equal(v.suspicious, true, u);
    assert.equal(v.level, 'medium', u);
    assert.equal(v.reason, reason, u);
  }
});

test('lookalike: real sites and ordinary domains are fine', () => {
  const ok = [
    'https://www.paypal.com/signin', 'https://accounts.google.com/', 'https://mail.google.com/', 'https://www.google.com.mx/',
    'https://www.amazon.de/', 'https://www.amazon.com.mx/', 'https://login.microsoftonline.com/', 'https://outlook.live.com/',
    'https://appleid.apple.com/', 'https://www.icloud.com/', 'https://steamcommunity.com/', 'https://www.bbva.mx/',
    'https://www.mercadolibre.com.mx/', 'https://www.santander.com.mx/', 'https://github.com/login',
    'https://apple-pie-recipes.com/', 'https://applebees.com/', 'https://googlefonts.example/', 'https://manga.example/',
    'https://www.münchen.de/', 'https://ebay-fan-blog.example/', 'https://example.com/', 'http://localhost:3000/',
    'http://192.168.1.1/', 'https://chaseoutdoors.com/', 'https://zoominfo.com/', 'https://docs.github.io/',
  ];
  for (const u of ok) assert.equal(lookalike.check(host(u)).suspicious, false, u);
});

test('lookalike: distance', () => {
  assert.equal(lookalike.distance('paypal', 'paypal'), 0);
  assert.equal(lookalike.distance('paypla', 'paypal'), 1); // transposition
  assert.equal(lookalike.distance('pypal', 'paypal'), 1);
  assert.ok(lookalike.distance('abcdefgh', 'paypal') > 2);
});

test('device code pages: the official pages only, over https', () => {
  const yes = [
    'https://login.microsoftonline.com/common/oauth2/deviceauth',
    'https://login.microsoftonline.com/contoso.onmicrosoft.com/oauth2/deviceauth?x=1',
    'https://login.microsoftonline.com/organizations/oauth2/v2.0/deviceauth',
    'https://login.live.com/oauth20_remoteconnect.srf',
    'https://www.microsoft.com/devicelogin',
    'https://www.microsoft.com/en-us/link',
    'https://accounts.google.com/o/oauth2/device/usercode',
    'https://www.google.com/device',
    'https://github.com/login/device',
    'https://github.com/login/device/select_account',
    'https://login.microsoftonline.com:8443/common/oauth2/deviceauth', // port: still the same host
  ];
  const no = [
    'http://login.microsoftonline.com/common/oauth2/deviceauth', // not https
    'https://login.microsoftonline.com/common/oauth2/authorize',
    'https://login.microsoftonline.com.evil.example/common/oauth2/deviceauth',
    'https://evil.example/common/oauth2/deviceauth',
    'https://www.microsoft.com/en-us/windows',
    'https://www.google.com/search?q=device',
    'https://github.com/login',
    'https://github.com/someone/device',
    'not a url', '',
  ];
  for (const u of yes) assert.ok(lookalike.isDeviceCodePage(u), u);
  for (const u of no) assert.ok(!lookalike.isDeviceCodePage(u), u);
});
