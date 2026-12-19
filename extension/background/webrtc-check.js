// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — "Check" button of the WebRTC switch. Runs, inside one of the user's open web pages
 * (OakShield's isolated world, invisible to the page), what any website could run: a WebRTC
 * connection with no server, and reads which network connections of this computer it reveals.
 * Nothing is sent anywhere (no STUN/TURN server, so no network traffic). It has to run in a web
 * page: the browser does not apply the WebRTC setting to the extension's own pages.
 */

/** Address part of ICE candidate strings ("candidate:… udp 2122… 192.0.2.10 49394 typ host"). */
export function candidateAddresses(candidates) {
  const out = [];
  for (const c of candidates) {
    const parts = String(c).trim().split(/\s+/);
    if (parts.length >= 8 && parts[6] === 'typ') out.push(parts[4]);
  }
  return [...new Set(out)];
}

/**
 * protected: a website sees no connection at all.
 * hidden:    it sees `count` connections, their addresses disguised by the browser (…local).
 * exposed:   it sees real addresses (`addresses`).
 */
export function classifyCandidates(candidates) {
  const addresses = candidateAddresses(candidates);
  if (!addresses.length) return { status: 'protected' };
  const real = addresses.filter((a) => !a.toLowerCase().endsWith('.local'));
  if (real.length) return { status: 'exposed', addresses: real };
  return { status: 'hidden', count: addresses.length };
}

// Injected into the page: must be self-contained. Returns the ICE candidate strings, or null.
async function probe(timeoutMs) {
  if (typeof RTCPeerConnection !== 'function') return null;
  const pc = new RTCPeerConnection({ iceServers: [] });
  const candidates = [];
  try {
    pc.createDataChannel('oakshield-check');
    pc.addEventListener('icecandidate', (e) => {
      if (e.candidate && e.candidate.candidate) candidates.push(e.candidate.candidate);
    });
    /** @type {Promise<void>} */
    const done = new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
      });
    });
    await pc.setLocalDescription(await pc.createOffer());
    await done;
    return candidates;
  } catch (_) {
    return null;
  } finally {
    pc.close();
  }
}

/** Runs the check in the most recently used web tab that accepts it. */
export async function checkWebRtc() {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'], discarded: false });
  tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  for (const tab of tabs.slice(0, 5)) {
    let candidates = null;
    try {
      const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: probe, args: [8000] });
      candidates = res && res.result;
    } catch (_) {
      continue; // a page the browser does not let extensions touch (store, error page…)
    }
    if (!Array.isArray(candidates)) continue;
    let host = '';
    try { host = new URL(tab.url).hostname; } catch (_) { host = ''; }
    return { ...classifyCandidates(candidates), host };
  }
  return { status: 'no-tab' };
}
