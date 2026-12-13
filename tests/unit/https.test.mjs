// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UPGRADE_REGEX, buildUpgradeRule, LOCAL_SUFFIXES, HTTPS_RULE_ID } from '../../extension/background/https-rule.js';

// DNR regex filters are case-insensitive by default.
const re = new RegExp(UPGRADE_REGEX, 'i');

test('https: upgrades ordinary sites', () => {
  for (const url of ['http://example.com/', 'http://www.example.com:8080/a?b', 'http://manga-site.to/ch/1',
    'http://WWW.EXAMPLE.COM/', 'http://a1.b2.example.co.uk/', 'http://1.example.com/', 'http://example.123abc/']) {
    assert.ok(re.test(url), url);
  }
});

test('https: never upgrades IPs, single-label hosts or non-http URLs', () => {
  for (const url of ['http://192.168.1.1/', 'http://10.0.0.1:8080/admin', 'http://[::1]/', 'http://[fe80::1]:80/',
    'http://router/', 'http://nas:5000/', 'https://example.com/', 'ftp://example.com/', 'http://user@192.168.0.1/']) {
    assert.ok(!re.test(url), url);
  }
});

test('https: the rule excludes local names and the exceptions, without duplicates', () => {
  const r = buildUpgradeRule(['old.example.org', 'localhost']);
  assert.equal(r.id, HTTPS_RULE_ID);
  assert.equal(r.action.type, 'upgradeScheme');
  assert.deepEqual(r.condition.resourceTypes, ['main_frame']);
  for (const d of [...LOCAL_SUFFIXES, 'old.example.org']) assert.ok(r.condition.excludedRequestDomains.includes(d), d);
  assert.equal(new Set(r.condition.excludedRequestDomains).size, r.condition.excludedRequestDomains.length);
  assert.ok(r.priority < 2, 'below the block lists (priority 2), so listed sites go straight to the warning page');
});
