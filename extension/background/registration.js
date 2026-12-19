// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — registers the main-world guard per site mode (the default mode everywhere, the other
// modes where chosen, nothing on sites switched off). Changes apply to pages loaded after the change,
// and are made without taking the guards away first (see doSync).
import { getSettings, getToggles, getPushAllowed, getAutoOverlay } from './settings.js';

// One bundled file (see scripts/build.mjs): Chrome would skip shared files already injected in the isolated world.
const GUARD = 'generated/page-guard.js';
const IDS = Object.freeze({ smart: 'oak-main', strict: 'oak-main-strict', ask: 'oak-main-ask' });
// Anti-malware guards (phase 3): every site, whatever its popup mode.
const SAFETY_ID = 'oak-safety';
const PUSH_ID = 'oak-push';
// Cleanup (phase 5): ad-box hiding everywhere except sites switched off; automatic overlay
// removal only on the sites the user picked.
const COSMETIC_ID = 'oak-cosmetic';
const AUTO_OVERLAY_ID = 'oak-auto-overlay';
const OUR_IDS = new Set([...Object.values(IDS), SAFETY_ID, PUSH_ID, COSMETIC_ID, AUTO_OVERLAY_ID]);
const SAFETY_FLAGS = Object.freeze({ clickfix: 'clickfix', protocols: 'protocols', techScam: 'scam' });
const JS = Object.freeze({
  smart: [GUARD],
  strict: ['content/flag-strict.js', GUARD],
  ask: ['content/flag-ask.js', GUARD],
});
function patternsFor(keys) {
  const out = [];
  for (const k of keys) {
    out.push(`*://${k}/*`);
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(k)) out.push(`*://*.${k}/*`);
  }
  return out;
}

let chain = Promise.resolve();

// Serialised so rapid mode changes never interleave register/unregister calls.
export function syncMainWorldScripts() {
  chain = chain.then(doSync, doSync);
  return chain;
}

async function doSync() {
  const { defaultMode, siteModes } = await getSettings();
  const groups = { smart: [], strict: [], ask: [], off: [] };
  for (const [k, m] of Object.entries(siteModes)) if (groups[m]) groups[m].push(k);

  // The default mode covers every site except those with their own mode; each other mode is
  // registered for its own sites only. Sites switched off get no page-level guard.
  const base = /** @type {const} */ ({ runAt: 'document_start', allFrames: true, world: 'MAIN', persistAcrossSessions: true });
  const others = Object.keys(groups).filter((m) => m !== defaultMode).flatMap((m) => groups[m]);
  /** @type {chrome.scripting.RegisteredContentScript[]} */
  const wanted = [{ ...base, id: IDS[defaultMode], js: JS[defaultMode], matches: ['<all_urls>'], excludeMatches: patternsFor(others) }];
  for (const m of Object.keys(IDS)) {
    if (m !== defaultMode && groups[m].length) wanted.push({ ...base, id: IDS[m], js: JS[m], matches: patternsFor(groups[m]) });
  }

  const toggles = await getToggles();
  const offFlags = Object.entries(SAFETY_FLAGS).filter(([key]) => !toggles[key]).map(([, f]) => `content/flags/safety-off-${f}.js`);
  // The page world has no chrome.i18n: texts it writes (the ClickFix clipboard warning) follow the
  // extension's interface language through a flag file, not the page's language settings.
  const langFlags = /^es/i.test(chrome.i18n.getMessage('@@ui_locale')) ? ['content/flags/lang-es.js'] : [];
  if (offFlags.length < Object.keys(SAFETY_FLAGS).length) {
    wanted.push({ ...base, id: SAFETY_ID, js: [...offFlags, ...langFlags, 'generated/safety-guard.js'], matches: ['<all_urls>'] });
  }
  if (toggles.blockPush) {
    wanted.push({ ...base, id: PUSH_ID, js: ['content/push-guard.js'], matches: ['<all_urls>'], excludeMatches: patternsFor(await getPushAllowed()) });
  }

  if (toggles.cosmetic) {
    wanted.push({ id: COSMETIC_ID, css: ['content/cosmetic.css'], matches: ['<all_urls>'], excludeMatches: patternsFor(groups.off), runAt: 'document_start', allFrames: true, persistAcrossSessions: true });
  }
  const auto = await getAutoOverlay();
  if (auto.length) {
    wanted.push({ id: AUTO_OVERLAY_ID, js: ['content/flags/unblock-auto.js', 'content/unblock.js'], matches: patternsFor(auto), runAt: 'document_idle', allFrames: false, persistAcrossSessions: true });
  }

  for (const w of wanted) if (w.excludeMatches && !w.excludeMatches.length) delete w.excludeMatches;
  const existing = (await chrome.scripting.getRegisteredContentScripts()).filter((s) => OUR_IDS.has(s.id));
  const have = new Map(existing.map((s) => [s.id, s]));
  const add = wanted.filter((w) => !have.has(w.id));
  const change = wanted.filter((w) => have.has(w.id) && !sameScript(have.get(w.id), w));
  const drop = existing.map((s) => s.id).filter((id) => !wanted.some((w) => w.id === id));

  // New and changed scripts first, the ones no longer wanted last, so a page that loads meanwhile
  // is never left without its guard. If two registrations overlap for a moment (the default mode
  // just changed), Chrome injects the shared guard file only once per frame: one mode applies.
  if (add.length) await register(add);
  if (change.length) await update(change);
  if (drop.length) await chrome.scripting.unregisterContentScripts({ ids: drop });
}

const list = (v) => JSON.stringify(v || []);
function sameScript(cur, w) {
  return list(cur.js) === list(w.js) && list(cur.css) === list(w.css) && list(cur.matches) === list(w.matches) &&
    list(cur.excludeMatches) === list(w.excludeMatches);
}

async function register(scripts) {
  try {
    await chrome.scripting.registerContentScripts(scripts.map((w) => ({ ...w, matchOriginAsFallback: true })));
  } catch (err) {
    // Older Chromium builds without matchOriginAsFallback for dynamic scripts.
    console.warn('OakShield: registering without matchOriginAsFallback:', err);
    await chrome.scripting.registerContentScripts(scripts);
  }
}

// An update keeps what it is not given, so an exclusion list that is now empty is passed as [].
async function update(scripts) {
  try {
    await chrome.scripting.updateContentScripts(scripts.map((w) => ({ ...w, excludeMatches: w.excludeMatches || [] })));
  } catch (err) {
    // Not possible on this browser: replace those scripts instead (the old way, a short gap).
    console.warn('OakShield: replacing content scripts instead of updating them:', err);
    await chrome.scripting.unregisterContentScripts({ ids: scripts.map((w) => w.id) });
    await register(scripts);
  }
}
