// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — a Map keyed by tabId that survives service-worker restarts via chrome.storage.session
// (memory-only storage that Chrome clears when the browser closes; content scripts cannot read it).
export function sessionMap(storageKey) {
  const map = new Map();
  let timer = null;

  const ready = chrome.storage.session.get(storageKey).then((r) => {
    const saved = r[storageKey] || {};
    for (const [k, v] of Object.entries(saved)) {
      const id = Number(k);
      if (!map.has(id)) map.set(id, v);
    }
  }).catch(() => {});

  function save() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      chrome.storage.session.set({ [storageKey]: Object.fromEntries(map) }).catch(() => {});
    }, 250);
  }

  return { map, ready, save };
}
