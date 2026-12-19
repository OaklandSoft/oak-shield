// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  reportDomain, defang, oakReportUrl, mistakeReport, OAK_REPORT_TEMPLATES, REPORT_MISTAKE,
} from '../../extension/ui/report.js';
import { splitDomains } from '../../scripts/review-domains.mjs';
import { REVIEW_SOURCE } from '../../scripts/build-lists.mjs';

test('report: only the site name of a public http(s) page is reported', () => {
  assert.equal(reportDomain('https://www.Estafa.example.com/login?user=ana#x'), 'estafa.example.com');
  assert.equal(reportDomain('http://shop.net./'), 'shop.net');
  for (const url of ['http://localhost:8080/', 'https://192.168.1.1/', 'http://[::1]/', 'file:///C:/a.html',
    'chrome://settings', 'about:blank', '', 'not an address', 'https://intranet/']) {
    assert.equal(reportDomain(url), '', url);
  }
});

test('report: the name is written with [.] and the review script reads it back', () => {
  assert.equal(defang('a.b.com'), 'a[.]b[.]com');
  assert.deepEqual(splitDomains(defang('estafa.example.com')), ['estafa.example.com']);
});

test('report: the form address holds only the template, the site name and the version', () => {
  const u = new URL(oakReportUrl('dangerous', 'estafa.example.com', '1.5.0'));
  assert.equal(u.origin + u.pathname, 'https://github.com/OaklandSoft/oak-shield/issues/new');
  assert.deepEqual([...u.searchParams.keys()].sort(), ['domain', 'template', 'title', 'version']);
  assert.equal(u.searchParams.get('template'), '5-report-dangerous.yml');
  assert.equal(u.searchParams.get('title'), '[Report] estafa[.]example[.]com');
  assert.equal(u.searchParams.get('domain'), 'estafa[.]example[.]com');
  assert.equal(u.searchParams.get('version'), '1.5.0');
  const safe = new URL(oakReportUrl('safe', 'shop.net', '1.5.0'));
  assert.equal(safe.searchParams.get('template'), '6-report-safe.yml');
  assert.equal(safe.searchParams.get('title'), '[Safe site] shop[.]net');
  // "labels" would need permission to label: GitHub answers 404 to everyone else.
  assert.equal(safe.searchParams.has('labels'), false);
  assert.throws(() => oakReportUrl('other', 'shop.net', '1'));
  assert.throws(() => oakReportUrl('safe', 'localhost', '1'));
});

test('report: each form exists with the fields the address fills in', async () => {
  for (const file of Object.values(OAK_REPORT_TEMPLATES)) {
    const yml = await readFile(new URL(`../../.github/ISSUE_TEMPLATE/${file}`, import.meta.url), 'utf8');
    assert.match(yml, /^\s+id: domain$/m, file);
    assert.match(yml, /^\s+id: version$/m, file);
  }
});

test('report: a site blocked by OakShield\'s own review is reported to OakShield', () => {
  assert.deepEqual(mistakeReport('malware', REVIEW_SOURCE.id), { label: 'reportMistakeOakShield', oak: true });
  // CERT Polska has no public form for wrongly listed sites: OakShield reviews them.
  assert.deepEqual(mistakeReport('malware', 'certpl'), { label: 'reportMistakeOakShield', oak: true });
  assert.equal(mistakeReport('malware', 'unknown-source'), REPORT_MISTAKE.malware);
});
