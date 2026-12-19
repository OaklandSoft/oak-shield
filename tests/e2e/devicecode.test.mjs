// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// End-to-end: the reminder on the official pages where a device sign-in code is typed. Those hosts
// resolve to a local https server (harness DEVICE_CODE_HOSTS, self-signed certificate).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, sleep, readNotice, waitNotice, clickNotice, waitFor } from './harness.mjs';

let h;
let tls;
let tlsDir;
const page = (title) => `<!DOCTYPE html><meta charset="utf-8"><title>${title}</title>
<h1>Enter code</h1><p>Enter the code displayed on your app or device.</p><input id="code"><button>Next</button>`;
const url = (host, path) => `https://${host}:${tls.address().port}${path}`;

before(async () => {
  tlsDir = await mkdtemp(join(tmpdir(), 'oakshield-tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=login.microsoftonline.com',
    '-keyout', join(tlsDir, 'key.pem'), '-out', join(tlsDir, 'cert.pem')], { stdio: 'ignore' });
  tls = createServer({ key: await readFile(join(tlsDir, 'key.pem')), cert: await readFile(join(tlsDir, 'cert.pem')) },
    (req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(page(req.url)));
  await new Promise((r) => tls.listen(0, '127.0.0.1', r));
  h = await launch({ args: ['--ignore-certificate-errors'] });
});
after(async () => {
  await h?.close();
  tls?.close();
  if (tlsDir) await rm(tlsDir, { recursive: true, force: true });
});
beforeEach(async () => { await h.storage(() => chrome.storage.local.remove(['toggles', 'noticeMode'])); });

async function open(u) {
  const p = await h.context.newPage();
  await p.goto(u);
  await p.waitForLoadState('load');
  return p;
}

test('device code: a reminder on the official Microsoft and Google pages', { timeout: 40000 }, async () => {
  for (const u of [url('login.microsoftonline.com', '/common/oauth2/deviceauth'), url('accounts.google.com', '/o/oauth2/device/usercode')]) {
    const p = await open(u);
    const n = await waitNotice(p, 6000);
    assert.match(n.text, /Only enter a code here if you started the sign-in/, u);
    assert.deepEqual(Object.keys(n.buttons), ['dismiss']);
    await clickNotice(p, n, 'dismiss');
    await waitFor(async () => (await readNotice(p)) === null, 3000);
    // A reminder, not a block: nothing is logged or counted.
    assert.equal(((await h.blockLogFor(p)) || { log: [] }).log.length, 0);
    await p.close();
  }
});

test('device code: other pages of the same sites show nothing', { timeout: 30000 }, async () => {
  const p = await open(url('login.microsoftonline.com', '/common/oauth2/authorize'));
  await sleep(1500);
  assert.equal(await readNotice(p), null);
  await p.close();
});

test('device code: a single-page site that moves to the code page', { timeout: 30000 }, async () => {
  const p = await open(url('github.com', '/login'));
  await sleep(800);
  assert.equal(await readNotice(p), null);
  await p.evaluate(() => history.pushState({}, '', '/login/device'));
  const n = await waitNotice(p, 6000);
  assert.match(n.text, /Only enter a code here/);
  await n.cdp.detach();
  await p.close();
});

test('device code: nothing with the anti-phishing switch off', { timeout: 30000 }, async () => {
  await h.storage(() => chrome.storage.local.set({ toggles: { phishing: false } }));
  await sleep(300);
  const p = await open(url('login.microsoftonline.com', '/common/oauth2/deviceauth'));
  await sleep(2000);
  assert.equal(await readNotice(p), null);
  await p.close();
});
