// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// Locate a Chromium build for tooling/tests (Windows, Linux, macOS).
// Order: OAK_CHROMIUM=<path> → Playwright's Chromium (PLAYWRIGHT_BROWSERS_PATH or the default cache)
// → a system Chromium. Branded Google Chrome is not used: it ignores --load-extension since v137.
// Install Playwright's Chromium with `npm run browser`.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function playwrightRoots() {
  const roots = [];
  const custom = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (custom && custom !== '0') roots.push(custom);
  if (process.platform === 'win32') roots.push(join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'ms-playwright'));
  else if (process.platform === 'darwin') roots.push(join(homedir(), 'Library', 'Caches', 'ms-playwright'));
  else roots.push(join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ms-playwright'));
  return roots;
}

// Executable inside one Playwright "chromium-<rev>" folder, per platform / folder layout.
const EXECUTABLES = {
  win32: [['chrome-win64', 'chrome.exe'], ['chrome-win', 'chrome.exe']],
  linux: [['chrome-linux64', 'chrome'], ['chrome-linux', 'chrome']],
  darwin: [
    ['chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'],
    ['chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'],
  ],
};

const SYSTEM_CHROMIUM = {
  linux: ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'],
  darwin: ['/Applications/Chromium.app/Contents/MacOS/Chromium'],
  win32: [],
};

export function findChromium() {
  if (process.env.OAK_CHROMIUM) return process.env.OAK_CHROMIUM;
  const layouts = EXECUTABLES[process.platform] || EXECUTABLES.linux;
  for (const root of playwrightRoots()) {
    if (!existsSync(root)) continue;
    const dirs = readdirSync(root)
      .map((d) => /^chromium-(\d+)$/.exec(d))
      .filter(Boolean)
      .sort((a, b) => Number(b[1]) - Number(a[1])) // newest revision first
      .map((m) => m[0]);
    for (const d of dirs) {
      for (const parts of layouts) {
        const exe = join(root, d, ...parts);
        if (existsSync(exe)) return exe;
      }
    }
  }
  for (const exe of SYSTEM_CHROMIUM[process.platform] || []) if (existsSync(exe)) return exe;
  throw new Error('No Chromium found. Run `npm run browser` (installs Playwright\'s Chromium) or set OAK_CHROMIUM to a Chromium executable.');
}

// Extra flags for containers / CI (Linux as root, and CI runners such as GitHub's Ubuntu images,
// have no usable sandbox; /dev/shm is often tiny). Playwright already disables the sandbox itself;
// this matters for the browsers the tests start directly (tests/e2e/cdp.mjs).
export function containerArgs() {
  const args = [];
  if (process.platform === 'linux') {
    const root = typeof process.getuid === 'function' && process.getuid() === 0;
    if (root || process.env.CI) args.push('--no-sandbox');
    args.push('--disable-dev-shm-usage');
  }
  return args;
}
