// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  parseSource, normalizeDomain, isNeverBlocked, reduceDomains, buildRules, serializeRules, RULESETS, SOURCES,
  buildSourceRules, pageFor, parseRanking, filterPopular, FEW_SUBDOMAINS, POPULAR_TOP, REVIEW_SOURCE,
  reportedOnly, collectLists,
} from '../../scripts/build-lists.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = async (p) => JSON.parse(await readFile(join(root, p), 'utf8'));

test('lists: domain normalisation', () => {
  assert.equal(normalizeDomain('WWW.Evil.COM.'), 'evil.com');
  assert.equal(normalizeDomain('xn--pypal-4ve.com'), 'xn--pypal-4ve.com');
  for (const bad of ['', 'localhost', '1.2.3.4', 'a b.com', '*.evil.com', 'evil', '-a.com', 'http://x.com', 'x_y.com']) {
    assert.equal(normalizeDomain(bad), '', bad);
  }
});

test('lists: source formats', () => {
  const hosts = parseSource('# c\n127.0.0.1 localhost\n127.0.0.1\tbad.example\n0.0.0.0 other.example # x\n1.2.3.4 nope.example\n', 'hosts');
  assert.deepEqual(hosts.domains, ['bad.example', 'other.example']);
  const plain = parseSource('a.example\n\n# x\nb.example extra\n1.2.3.4\n', 'domains');
  assert.deepEqual(plain.domains, ['a.example', 'b.example']);
  assert.equal(plain.skipped, 1);
  const abp = parseSource('[Adblock Plus]\n! c\n||pop.example^$popup\n||ok.example^\n||10.0.0.1^$popup\n||x.example^$popup,domain=y.com\n||path.example/ad^\n/regex/\n', 'abp-popup');
  assert.deepEqual(abp.domains, ['pop.example', 'ok.example']);
});

test('lists: never-block rules keep phishing on shared hosting', () => {
  assert.ok(isNeverBlocked('google.com'));
  assert.ok(isNeverBlocked('docs.google.com'));
  assert.ok(isNeverBlocked('000webhostapp.com'));
  assert.ok(isNeverBlocked('github.io'));
  assert.ok(!isNeverBlocked('evil.000webhostapp.com'));
  assert.ok(!isNeverBlocked('paypal-login.github.io'));
  assert.ok(!isNeverBlocked('g00gle.com'));
});

test('lists: reduce dedupes, excludes and drops covered subdomains', () => {
  const { domains, excluded } = reduceDomains(['b.evil.com', 'evil.com', 'evil.com', 'x.y.other.com', 'google.com', 'a.github.io']);
  assert.deepEqual(domains, ['a.github.io', 'evil.com', 'x.y.other.com']);
  assert.equal(excluded, 1);
});

test('lists: rules and serialisation round trip', () => {
  const domains = Array.from({ length: 25001 }, (_, i) => `d${i}.example`);
  const rules = buildRules(domains, '/blocked/blocked.html?list=ads');
  assert.equal(rules.length, 3);
  assert.deepEqual(rules.map((r) => r.id), [1, 2, 3]);
  assert.equal(rules[2].condition.requestDomains.length, 5001);
  assert.ok(rules[0].condition.resourceTypes.includes('main_frame'));
  assert.deepEqual(JSON.parse(serializeRules(rules)), rules);
});

test('lists: shipped rulesets are valid and match the manifest and meta.json', async () => {
  const manifest = await readJson('extension/manifest.json');
  const meta = await readJson('extension/rules/meta.json');
  const resources = manifest.declarative_net_request.rule_resources;
  assert.deepEqual(resources.map((r) => r.id).sort(), Object.keys(RULESETS).sort());
  let total = 0;
  for (const res of resources) {
    const rules = await readJson('extension/' + res.path);
    total += rules.length;
    const ids = new Set();
    let domains = 0;
    for (const r of rules) {
      assert.ok(Number.isInteger(r.id) && r.id > 0 && !ids.has(r.id), `${res.id}: unique id`);
      ids.add(r.id);
      assert.equal(r.action.type, 'redirect');
      // Each rule names its source, so "Is this a mistake?" goes to that list's maintainers.
      const src = new URL('x:' + r.action.redirect.extensionPath).searchParams.get('src');
      assert.ok(meta.rulesets[res.id].sources.includes(src), `${res.id}: source ${src}`);
      assert.equal(r.action.redirect.extensionPath, pageFor(RULESETS[res.id].page, src));
      assert.ok(r.condition.requestDomains.length > 0);
      for (const d of r.condition.requestDomains) {
        if (normalizeDomain(d) !== d || isNeverBlocked(d)) assert.fail(`${res.id}: bad domain ${d}`);
      }
      domains += r.condition.requestDomains.length;
    }
    assert.equal(domains, meta.rulesets[res.id].domains, `${res.id}: meta count`);
    const bySource = Object.values(meta.rulesets[res.id].bySource).reduce((a, b) => a + b, 0);
    assert.equal(bySource, domains, `${res.id}: meta count by source`);
  }
  // Well inside the 30,000 static rules every extension is guaranteed.
  assert.ok(total < 1000, `total rules ${total}`);
});

test('lists: rules grouped by source, each domain attributed to the first source', () => {
  const srcOf = new Map([['a.example', 'one'], ['b.example', 'two'], ['c.example', 'one']]);
  const { rules, bySource } = buildSourceRules(['a.example', 'b.example', 'c.example'], srcOf, ['one', 'two', 'three'], '/p?list=x');
  assert.deepEqual(bySource, { one: 2, two: 1 });
  assert.deepEqual(rules.map((r) => [r.id, r.action.redirect.extensionPath, r.condition.requestDomains]), [
    [1, '/p?list=x&src=one', ['a.example', 'c.example']],
    [2, '/p?list=x&src=two', ['b.example']],
  ]);
});

test('lists: every source has a known ruleset and a unique id', () => {
  const ids = new Set();
  for (const s of SOURCES) {
    assert.ok(RULESETS[s.ruleset], s.id);
    assert.match(s.id, /^[a-z0-9-]{1,40}$/);
    assert.ok(!ids.has(s.id), s.id);
    ids.add(s.id);
  }
});

test('lists: popularity ranking parser', () => {
  const r = parseRanking('1,google.com\r\n2,Example.ORG\nbad line\n0,zero.com\n');
  assert.deepEqual([...r], [['google.com', 1], ['example.org', 2]]);
});

test('lists: popular sites are left out unless reviewed', () => {
  const ranking = new Map([['popular.com', 10], ['host.com', 20], ['malvert.com', 30], ['ok.com', 40], ['github.io', 50]]);
  const hostSubs = Array.from({ length: FEW_SUBDOMAINS + 1 }, (_, i) => `phish${i}.host.com`);
  const list = ['evil.com', 'popular.com', 'cdn.popular.com', 'malvert.com', 'x.malvert.com', 'ok.com', 'login.ok.com',
    'paypal.github.io', ...hostSubs, 'host.com', 'evil.com'];
  const res = filterPopular(list, ranking, { block: ['malvert.com'], allow: ['ok.com', 'host.com'] });
  // Not popular, a hosting customer, many customers of a ranked domain, reviewed as malicious (and
  // what it covers): blocked. Ranked or a ranked company's own subdomain: left out until reviewed.
  assert.deepEqual(res.domains.sort(), ['evil.com', 'malvert.com', 'paypal.github.io', ...hostSubs, 'x.malvert.com'].sort());
  assert.deepEqual(res.unreviewed.map((u) => u.domain).sort(), ['cdn.popular.com', 'login.ok.com', 'popular.com']);
  assert.equal(res.unreviewed.find((u) => u.domain === 'cdn.popular.com').parent, 'popular.com');
  // Allowing a hosting service's own domain keeps its customers' pages blocked.
  assert.equal(res.allowed, 2);
  assert.equal(res.reviewedBlock, 1);
});

test('lists: reported domains that no source lists are added under the review source', () => {
  const listed = new Map([['listed.com', 'phishdestroy']]);
  const review = { reported: ['WWW.Estafa-Ejemplo.com', 'listed.com', 'estafa-ejemplo.com', 'not a domain', 'b.net'] };
  assert.deepEqual(reportedOnly(review, listed), ['b.net', 'estafa-ejemplo.com']);
  assert.deepEqual(reportedOnly({ block: ['x.com'] }, listed), []);
  assert.equal(REVIEW_SOURCE.ruleset, 'malware');
  assert.match(REVIEW_SOURCE.id, /^[a-z0-9-]{1,40}$/);
  assert.ok(!SOURCES.some((s) => s.id === REVIEW_SOURCE.id));
});

test('lists: a reported domain is blocked even if no list has it; the rest of the review is unchanged', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oak-lists-'));
  try {
    await writeFile(join(dir, 'phishdestroy.txt'), 'listed.com\nold-popular.com\nreported-too.com\n');
    // A ranking big enough to be used: popular-site.com and old-popular.com are popular.
    const ranked = ['popular-site.com', 'old-popular.com', ...Array.from({ length: POPULAR_TOP / 2 }, (_, i) => `rank${i}.example`)];
    await writeFile(join(dir, 'tranco.csv'), ranked.map((d, i) => `${i + 1},${d}`).join('\n'));
    const review = {
      block: ['old-popular.com', 'gone-from-the-lists.com'],
      reported: ['estafa-ejemplo.com', 'reported-too.com', 'popular-site.com', 'tienda.popular-site.com', 'google.com'],
      allow: [],
    };
    const { lists, report } = await collectLists({ fromDir: dir, allowMissing: true, review, log: () => {} });
    const m = lists.malware;
    const blocked = new Set(m.domains); // exact domains
    // Reported, nobody lists it: blocked under the review source, listed last.
    assert.equal(m.srcOf.get('estafa-ejemplo.com'), 'oakshield-review');
    assert.ok(blocked.has('estafa-ejemplo.com'));
    assert.equal(m.sourceIds.at(-1), 'oakshield-review');
    // Reported and listed: keeps the list that has it.
    assert.equal(m.srcOf.get('reported-too.com'), 'phishdestroy');
    // Reported although popular (confirmed by hand): kept by the popularity filter.
    assert.ok(blocked.has('popular-site.com'));
    // A subdomain is covered by its blocked parent; an essential site is never blocked.
    assert.ok(!blocked.has('tienda.popular-site.com'));
    assert.ok(!blocked.has('google.com'));
    // `block` keeps working as before: blocked while a list has it, nothing added on its own.
    assert.ok(blocked.has('old-popular.com'));
    assert.ok(!blocked.has('gone-from-the-lists.com'));
    const row = report.find((r) => r.id === 'oakshield-review');
    assert.equal(row.domains, 4);

    const none = await collectLists({ fromDir: dir, allowMissing: true, review: { block: [], allow: [] }, log: () => {} });
    assert.ok(!none.lists.malware.sourceIds.includes('oakshield-review'), 'no reported domains: no review source');
    assert.ok(!none.report.some((r) => r.id === 'oakshield-review'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('lists: hand review is clean and applied to the shipped list', async () => {
  const review = await readJson('scripts/list-review.json');
  for (const key of ['block', 'reported', 'allow']) {
    assert.ok(Array.isArray(review[key]), key);
    assert.deepEqual(review[key], [...new Set(review[key])].sort(), `${key}: sorted, no duplicates`);
    for (const d of review[key]) assert.equal(normalizeDomain(d), d, `${key}: ${d}`);
  }
  for (const d of review.reported) assert.ok(!isNeverBlocked(d), `reported: ${d} is never blocked`);
  const lists = ['block', 'reported', 'allow'];
  for (const a of lists) {
    for (const b of lists) {
      if (a >= b) continue;
      const other = new Set(review[b]);
      assert.deepEqual(review[a].filter((d) => other.has(d)), [], `a domain is in one list at most (${a}, ${b})`);
    }
  }
  const rules = await readJson('extension/rules/malware.json');
  // A rule also matches subdomains, so neither the domain nor any of its parents may be listed.
  const listed = new Set(rules.flatMap((r) => r.condition.requestDomains));
  const covered = review.allow.filter((d) => d.split('.').some((_, i, l) => listed.has(l.slice(i).join('.'))));
  assert.deepEqual(covered, [], 'reviewed as legitimate but blocked');
});
