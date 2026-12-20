// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Minimal raw Chrome DevTools Protocol helper (no Playwright).
// Used where Playwright's popup auto-attach interferes: Playwright pauses every new window until it
// attaches, and a window our background guard closes during that pause leaves Playwright waiting.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { containerArgs } from '../../scripts/find-chromium.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

export function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  };
  const ready = new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  // A target that goes away (a closed window, a stopped worker) never answers: say so instead of
  // leaving the test waiting until its own timeout.
  ws.onclose = () => {
    for (const [i, resolve] of pending) resolve({ id: i, error: { message: 'target closed' } });
    pending.clear();
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    const timer = setTimeout(() => {
      if (pending.delete(i)) reject(new Error(`CDP ${method} got no answer in 20 s`));
    }, 20000);
    pending.set(i, (m) => { clearTimeout(timer); resolve(m); });
    if (ws.readyState !== WebSocket.OPEN) { pending.get(i)({ id: i, error: { message: 'target closed' } }); pending.delete(i); return; }
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  return { ready, send, evaluate, close: () => ws.close() };
}

export async function launchRaw(chromePath, extPath, extraArgs = [], { prefs } = {}) {
  const port = await freePort();
  const userDir = await mkdtemp(join(tmpdir(), 'oakshield-raw-'));
  if (prefs) {
    // Profile preferences written before start (e.g. a temporary download folder).
    await mkdir(join(userDir, 'Default'), { recursive: true });
    await writeFile(join(userDir, 'Default', 'Preferences'), JSON.stringify(prefs));
  }
  const proc = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
    `--disable-extensions-except=${extPath}`, `--load-extension=${extPath}`,
    '--no-first-run', '--no-default-browser-check', '--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
    ...containerArgs(), ...extraArgs, 'about:blank',
  ], { stdio: 'ignore' });

  const list = async () => (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const isOurWorker = (t) => t.type === 'service_worker' && t.url.endsWith('/background/service-worker.js');
  const end = Date.now() + 20000;
  let extId = '';
  for (;;) {
    try {
      const targets = await list();
      const w = targets.find(isOurWorker);
      if (w && targets.some((t) => t.type === 'page')) { extId = new URL(w.url).host; break; }
    } catch (_) { /* not up yet */ }
    if (Date.now() > end) throw new Error('Chromium/extension did not start');
    await sleep(200);
  }

  return {
    list,
    extId,
    port,
    userDir,
    // Opens a new tab at `url` and returns a CDP connection to it.
    async open(url) {
      const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${url}`, { method: 'PUT' })).json();
      const c = connect(t.webSocketDebuggerUrl);
      await c.ready;
      await c.send('Page.enable');
      c.targetId = t.id;
      return c;
    },
    closeTarget: (id) => fetch(`http://127.0.0.1:${port}/json/close/${id}`).catch(() => {}),
    // Simulate the browser putting our idle service worker to sleep.
    async stopWorker() {
      const w = (await list()).find(isOurWorker);
      if (w) await fetch(`http://127.0.0.1:${port}/json/close/${w.id}`).catch(() => {});
      await sleep(800);
    },
    // MV3 workers stop when idle; opening an extension page wakes ours if it is not listed.
    async serviceWorker() {
      const until = Date.now() + 15000;
      let woke = false;
      for (;;) {
        const t = (await list()).find(isOurWorker);
        if (t) {
          const c = connect(t.webSocketDebuggerUrl);
          await c.ready;
          return c;
        }
        if (!woke) {
          woke = true;
          await fetch(`http://127.0.0.1:${port}/json/new?chrome-extension://${extId}/popup/popup.html`, { method: 'PUT' }).catch(() => {});
        }
        if (Date.now() > until) throw new Error('extension service worker not found');
        await sleep(200);
      }
    },
    async firstPage() {
      const t = (await list()).find((x) => x.type === 'page');
      const c = connect(t.webSocketDebuggerUrl);
      await c.ready;
      await c.send('Page.enable');
      return c;
    },
    async close() {
      proc.kill();
      await sleep(500);
      await rm(userDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

// A real (trusted) mouse click at the centre of the element matching `selector`.
export async function clickCenter(page, selector) {
  const r = JSON.parse(await page.evaluate(`JSON.stringify(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`));
  const x = r.x + r.width / 2;
  const y = r.y + r.height / 2;
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
