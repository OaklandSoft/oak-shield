// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — WebRTC IP protection (phase 6, off by default). With the optional "privacy"
 * permission, which the settings page asks for when the switch is turned on, WebRTC may only use
 * the default public network interface: pages can no longer learn the computer's local IP
 * addresses (and, behind a VPN, the real public one through other interfaces).
 * Brave has its own setting for this (brave://settings/privacy → "WebRTC IP handling policy").
 */
import { getToggles } from './settings.js';

const POLICY = 'default_public_interface_only';

const hasPermission = () => chrome.permissions.contains({ permissions: ['privacy'] }).catch(() => false);

export async function getWebRtcState() {
  const permission = await hasPermission();
  if (!permission || !chrome.privacy) return { permission: false };
  const d = await chrome.privacy.network.webRTCIPHandlingPolicy.get({});
  return { permission: true, value: d.value, control: d.levelOfControl };
}

export async function applyWebRtc() {
  if (!(await hasPermission()) || !chrome.privacy) return;
  const setting = chrome.privacy.network.webRTCIPHandlingPolicy;
  if ((await getToggles()).webrtc) await setting.set({ value: POLICY });
  else await setting.clear({});
}
