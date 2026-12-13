// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: block-list updates. A local server stands in for the GitHub release, and a copy
// of the extension points at it and trusts a key made for this test (the real key never leaves the
// GitHub secret). Releases are made with the same code the workflow runs (scripts/publish-lists.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, mkdir, cp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, waitFor, sleep, extPath } from './harness.mjs';
import { planRelease, signIndex, publicKeyBase64 } from '../../scripts/publish-lists.mjs';

const ORDERS = { malware: ['phishing-database', 'phishdestroy', 'shadowwhisperer-malware'], ads: ['easylist-popup'] };
const key = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const testKey = key();

let h;
let tmp;
let rel; // the "release" folder the server serves
let server;
let requests = [];
let prevIndex = null;
let prevMaps = {};
let optionsUrl;
let staticDomain;

async function makeExtension(dir, port, delayMin) {
  await cp(extPath, dir, { recursive: true });
  await writeFile(join(dir, 'background', 'list-config.js'), [
    `export const LISTS_URL = 'http://127.0.0.1:${port}/';`,
    `export const LISTS_PUBLIC_KEY = '${publicKeyBase64(testKey)}';`,
    `export const FIRST_CHECK_DELAY_MIN = ${delayMin};`, '',
  ].join('\n'));
}

/** Publishes { list: [[domain, source]…] } like the workflow does. `base` fakes the previous lists. */
async function publish(lists, { signWith = testKey, base = null } = {}) {
  const nextLists = Object.fromEntries(Object.entries(lists).map(([id, pairs]) => [id, { map: new Map(pairs), order: ORDERS[id] }]));
  const plan = planRelease({ prevIndex, prevMaps: base || prevMaps, nextLists });
  for (const f of plan.files) await writeFile(join(rel, f.name), f.data);
  await writeFile(join(rel, 'index.json'), signIndex(plan.index, signWith));
  if (signWith === testKey) {
    prevIndex = plan.index;
    prevMaps = Object.fromEntries(Object.entries(nextLists).map(([k, v]) => [k, v.map]));
  }
  return plan;
}

// Enough domains that a day's patch is much smaller than the whole list, as with the real lists.
const FILL = Array.from({ length: 3000 }, (_, i) => [`oak-fill-${i}.com`, 'shadowwhisperer-malware']);
const V1 = {
  malware: [['oak-dyn-one.com', 'phishdestroy'], ['oak-dyn-two.com', 'phishdestroy'], ['oak-dyn-src.com', 'phishing-database'], ...FILL],
  ads: [['oak-dyn-ad.com', 'easylist-popup']],
};

before(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'oakshield-lists-'));
  rel = join(tmp, 'release');
  await mkdir(rel);
  server = createServer(async (req, res) => {
    const name = decodeURIComponent(req.url.slice(1));
    requests.push(name);
    if (!/^[\w.-]+$/.test(name) || name.startsWith('.')) { res.writeHead(404); res.end(); return; }
    try {
      const body = await readFile(join(rel, name));
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': body.length });
      res.end(body);
    } catch (_) {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const ext = join(tmp, 'ext');
  // No automatic check during these tests: they press the button.
  await makeExtension(ext, server.address().port, 600);
  h = await launch({ extension: ext });
  // Hosts on the lists are unresolvable here; without this the HTTPS upgrade would answer first.
  await h.storage(() => chrome.storage.local.set({ toggles: { httpsUpgrade: false } }));
  optionsUrl = h.sw.url().replace(/background\/service-worker\.js$/, 'options/options.html#protection');
  const rules = JSON.parse(await readFile(join(extPath, 'rules', 'malware.json'), 'utf8'));
  staticDomain = rules[0].condition.requestDomains[0];
});

after(async () => {
  await h?.close();
  server?.closeAllConnections();
  server?.close();
  if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => {});
});

const blockedPage = (list, src) => (u) => u.includes(`/blocked/blocked.html?list=${list}&src=${src}`);

async function opens(domain) {
  const page = await h.context.newPage();
  await page.goto(`http://${domain}/page`).catch(() => {});
  await sleep(300);
  const url = page.url();
  await page.close();
  return url;
}

/** Opens the settings page, presses "Check for updates now" and returns every progress text shown. */
async function checkNow(until) {
  const page = await h.context.newPage();
  await page.goto(optionsUrl);
  await page.waitForSelector('#list-check');
  await page.evaluate(() => {
    window.__texts = [];
    const el = document.getElementById('list-progress-text');
    new MutationObserver(() => { if (window.__texts.at(-1) !== el.textContent) window.__texts.push(el.textContent); })
      .observe(el, { childList: true, characterData: true, subtree: true });
  });
  requests = [];
  await page.click('#list-check');
  await page.waitForFunction((re) => new RegExp(re).test(document.getElementById('list-progress-text').textContent), until.source, { timeout: 30000 });
  const texts = await page.evaluate(() => window.__texts);
  return { page, texts };
}

const enabledRulesets = () => h.storage(() => chrome.declarativeNetRequest.getEnabledRulesets());
const dynamicIds = () => h.storage(async () => (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id));

test('list updates: first download replaces the bundled lists, with live progress', { timeout: 60000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ userBlocked: { 'oak-mine.com': true } }));
  await waitFor(async () => (await dynamicIds()).includes(1));
  const plan = await publish(V1);

  const { page, texts } = await checkNow(/Lists updated/);
  assert.ok(texts.some((x) => /^Downloading .+ of .+…$/.test(x)), 'download progress shown: ' + texts.join(' | '));
  assert.ok(texts.some((x) => /Verifying/.test(x)), 'verification shown');
  assert.match(texts.at(-1), /Lists updated: \+3,004 −0 domains/);
  assert.deepEqual(requests.sort(), ['index.json', plan.index.lists.ads.file.name, plan.index.lists.malware.file.name].sort());
  await page.waitForFunction(() => /3,003 domains/.test(document.getElementById('prot-lists').textContent));
  assert.match(await page.locator('#prot-lists').innerText(), /Last checked:/);
  await page.close();

  assert.deepEqual(await enabledRulesets(), [], 'bundled rulesets switched off');
  const ids = await dynamicIds();
  assert.ok(ids.includes(1), "the user's own list is untouched");
  assert.ok(ids.includes(1000) && ids.includes(3000));
  assert.ok(blockedPage('malware', 'phishdestroy')(await opens('oak-dyn-one.com')));
  assert.ok(blockedPage('malware', 'phishing-database')(await opens('www.oak-dyn-src.com')), 'subdomains too');
  assert.ok(blockedPage('ads', 'easylist-popup')(await opens('oak-dyn-ad.com')));
  assert.ok((await opens('oak-mine.com')).includes('/blocked/blocked.html?list=user'), "the user's own list still blocks");
  assert.ok(!(await opens(staticDomain)).includes('/blocked/'), 'a domain only on the bundled list is no longer blocked');
});

test('list updates: the next day only the patch is downloaded', { timeout: 60000 }, async () => {
  const plan = await publish({ ...V1, malware: [['oak-dyn-one.com', 'phishdestroy'], ['oak-dyn-src.com', 'phishing-database'], ['oak-dyn-three.com', 'phishdestroy'], ...FILL] });
  const { page, texts } = await checkNow(/Lists updated/);
  await page.close();
  assert.match(texts.at(-1), /\+1 −1 domains/);
  assert.deepEqual(requests, ['index.json', plan.index.lists.malware.patches.at(-1).name]);
  assert.ok(blockedPage('malware', 'phishdestroy')(await opens('oak-dyn-three.com')));
  assert.ok(!(await opens('oak-dyn-two.com')).includes('/blocked/'));
});

test('list updates: nothing new means nothing downloaded', { timeout: 60000 }, async () => {
  const { page, texts } = await checkNow(/up to date/);
  await page.close();
  assert.match(texts.at(-1), /The lists are up to date/);
  assert.deepEqual(requests, ['index.json']);
});

test('list updates: an index signed with another key is refused and the lists stay', { timeout: 60000 }, async () => {
  const good = await readFile(join(rel, 'index.json'));
  await publish({ ...V1, malware: [['oak-evil-swap.com', 'phishdestroy']] }, { signWith: key() });
  const { page, texts } = await checkNow(/Could not update/);
  assert.match(texts.at(-1), /the signature is not valid/);
  await page.waitForFunction(() => /failed: the signature is not valid/.test(document.getElementById('prot-lists').textContent));
  await page.close();
  assert.deepEqual(requests, ['index.json'], 'nothing else is downloaded');
  assert.ok(blockedPage('malware', 'phishdestroy')(await opens('oak-dyn-three.com')), 'the current lists keep working');
  await writeFile(join(rel, 'index.json'), good);
});

test('list updates: a patch that does not fit falls back to the whole list', { timeout: 60000 }, async () => {
  const next = { ...V1, malware: [['oak-dyn-one.com', 'phishdestroy'], ['oak-dyn-four.com', 'phishdestroy'], ...FILL] };
  // The patch is made against a list the extension does not have.
  const plan = await publish(next, { base: { malware: new Map([['oak-other.com', 'phishdestroy'], ...FILL]), ads: prevMaps.ads } });
  const { page, texts } = await checkNow(/Lists updated/);
  await page.close();
  assert.match(texts.at(-1), /\+1 −2 domains/);
  assert.deepEqual(requests, ['index.json', plan.index.lists.malware.patches.at(-1).name, plan.index.lists.malware.file.name]);
  assert.ok(blockedPage('malware', 'phishdestroy')(await opens('oak-dyn-four.com')));
  assert.ok(!(await opens('oak-dyn-src.com')).includes('/blocked/'));
});

test('list updates: switching a list off and on swaps its downloaded rules, not the bundled ones', { timeout: 60000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ toggles: { httpsUpgrade: false, listMalware: false } }));
  await waitFor(async () => !(await dynamicIds()).includes(1000));
  assert.deepEqual(await enabledRulesets(), []);
  assert.ok((await dynamicIds()).includes(3000), 'ads list still on');
  assert.ok(!(await opens('oak-dyn-four.com')).includes('/blocked/'));

  await h.storage(() => chrome.storage.local.set({ toggles: { httpsUpgrade: false } }));
  await waitFor(async () => (await dynamicIds()).includes(1000));
  assert.deepEqual(await enabledRulesets(), []);
  assert.ok(blockedPage('malware', 'phishdestroy')(await opens('oak-dyn-four.com')));
});

test('list updates: checked automatically after install, without asking', { timeout: 90000 }, async () => {
  const ext = join(tmp, 'ext-auto');
  await makeExtension(ext, server.address().port, 0.02); // about a second (unpacked extensions may use short alarms)
  const auto = await launch({ extension: ext });
  try {
    await waitFor(async () => !!(await auto.storage(async () => (await chrome.storage.local.get('listUpdate')).listUpdate?.lists?.malware)), 30000);
    // The download is recorded first and the rules applied right after: wait for both lists' rules.
    const ruleIds = () => auto.storage(async () => (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id));
    await waitFor(async () => { const ids = await ruleIds(); return ids.includes(1000) && ids.includes(3000); }, 15000);
    // …and the bundled lists switched off in the same step.
    await waitFor(async () => (await auto.storage(() => chrome.declarativeNetRequest.getEnabledRulesets())).length === 0, 15000);
    assert.equal(await auto.storage(async () => (await chrome.alarms.get('oak-lists'))?.periodInMinutes), 360, '6-hour alarm set');
  } finally {
    await auto.close();
  }
});
