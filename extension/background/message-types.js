// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — every message the parts of the extension send each other, in one place. Each entry
// says who sends it (from), who answers it (to), the data it carries besides "type", and whether it
// needs the PIN (pin). tests/unit/messages.test.mjs checks the code against this list: every message
// used is here, is sent and answered where it says, and carries only the data listed. The background
// takes the PIN rule from here (messaging.js), so the two can never disagree.
//
// Parts: popup (toolbar popup), options (settings page), blocked (warning page), ask (the "Ask before
// downloading" window), pin (the PIN dialog, ui/pin.js, on those pages), content (content scripts in
// web pages), background (service worker).

/**
 * @typedef {'popup'|'options'|'blocked'|'ask'|'pin'|'content'|'background'} Part
 * @typedef {object} MessageType
 * @property {Part[]} from     who sends it
 * @property {Part[]} to       who answers it
 * @property {string[]} data   what it carries besides "type"
 * @property {boolean} [pin]   with a PIN set, needs the unlock window
 * @property {string} what     what it is for
 */

const m = (from, to, data, what, pin = false) => Object.freeze({ from, to, data, what, ...(pin ? { pin: true } : {}) });
const PAGES = ['popup', 'options'];

/** @type {Readonly<Record<string, MessageType>>} */
export const MESSAGES = Object.freeze({
  // Toolbar popup and settings page → background.
  'oak:getState': m(['popup'], ['background'], ['tabId'], 'Everything the popup shows for a tab'),
  'oak:allowOnce': m(['popup'], ['background'], ['tabId', 'id'], 'Open a blocked popup or redirect once'),
  'oak:blockTabSite': m(['popup'], ['background'], ['tabId'], 'Add the tab\'s site to the own block list', true),
  'oak:removeOverlays': m(['popup'], ['background'], ['tabId'], '"Remove overlay and unlock scroll"'),
  'oak:setMode': m(PAGES, ['background'], ['site', 'mode'], 'Mode of one site', true),
  'oak:setDefaultMode': m(PAGES, ['background'], ['mode'], 'Default mode', true),
  'oak:setNoticeMode': m(PAGES, ['background'], ['noticeMode'], 'When to show notices', true),
  'oak:setMuted': m(PAGES, ['background'], ['site', 'muted'], 'Silence or unsilence a site\'s notices', true),
  'oak:removeAllowed': m(PAGES, ['background'], ['site', 'dest'], 'Remove an "always allow" destination', true),
  'oak:setAutoOverlay': m(PAGES, ['background'], ['site', 'on'], 'Remove overlays automatically on a site', true),
  'oak:newsSeen': m(PAGES, ['background'], [], '"What\'s new" was opened'),
  'oak:getOptions': m(['options'], ['background'], [], 'Everything the settings page shows'),
  'oak:clearSiteMode': m(['options'], ['background'], ['site'], 'A site goes back to the default mode', true),
  'oak:setToggle': m(['options'], ['background'], ['key', 'value'], 'A protection switch', true),
  'oak:setDownloadAsk': m(['options'], ['background'], ['value'], '"Ask before downloading": programs, all or never', true),
  'oak:checkWebRtc': m(['options'], ['background'], [], 'Run the WebRTC check'),
  'oak:setHttpsException': m(['options'], ['background'], ['site', 'on'], 'A site that stays on http://', true),
  'oak:removeHttpsSession': m(['options'], ['background'], ['host'], 'Remove a "continue on http" for this session', true),
  'oak:exportSettings': m(['options'], ['background'], [], 'Backup of the settings'),
  'oak:importSettings': m(['options'], ['background'], ['text'], 'Restore a backup (validated)', true),
  'oak:resetSettings': m(['options'], ['background'], [], 'Restore the defaults', true),
  'oak:setPhishingTrusted': m(['options'], ['background'], ['site', 'trusted'], 'A site trusted by the look-alike check', true),
  'oak:setPushAllowed': m(['options'], ['background'], ['site', 'allowed'], 'A site allowed to ask for notifications', true),
  'oak:setUserBlocked': m(['options'], ['background'], ['site', 'on'], 'The own block list', true),
  'oak:checkLists': m(['options'], ['background'], [], '"Check for updates now" of the block lists'),
  'oak:getListExceptions': m(['options'], ['background'], [], 'Sites opened with "continue" this session'),
  'oak:removeListException': m(['options'], ['background'], ['id'], 'Remove one of them', true),
  // PIN (the dialog on extension pages, and its section in the settings).
  'oak:pinStatus': m(['options', 'pin'], ['background'], [], 'Is there a PIN, is it unlocked'),
  'oak:unlock': m(['pin'], ['background'], ['pin'], 'Unlock with the PIN'),
  'oak:lock': m(['options'], ['background'], [], 'Lock again'),
  'oak:setPin': m(['options'], ['background'], ['pin'], 'Set or change the PIN'),
  'oak:removePin': m(['options'], ['background'], [], 'Remove the PIN'),
  'oak:recoverPin': m(['options'], ['background'], ['code'], 'Remove the PIN with the recovery code'),
  // Warning page of the block lists (web-accessible: only these three, from a tab's top frame).
  'oak:blockedInfo': m(['blocked'], ['background'], [], 'The blocked address, its list and its source'),
  'oak:blockedContinue': m(['blocked'], ['background'], [], '"Continue at my own risk"'),
  'oak:blockedUnblockUser': m(['blocked'], ['background'], [], '"Unblock and open" (own list)'),

  // "Ask before downloading" window → background.
  'oak:getDownloadAsks': m(['ask'], ['background'], [], 'The downloads waiting for an answer'),
  'oak:answerDownload': m(['ask'], ['background'], ['id', 'allow'], '"Download" or "Cancel" for one of them'),
  // Content scripts in web pages → background (never trusted: checked there).
  'oak:click': m(['content'], ['background'], ['click'], 'The user\'s real click'),
  'oak:blocked': m(['content'], ['background'], ['url', 'reason', 'kind'], 'Something the page guard blocked'),
  'oak:phishCheck': m(['content'], ['background'], ['trigger'], 'Check this page for a look-alike domain'),
  'oak:cloneCheck': m(['content'], ['background'], ['brand'], 'A copy of a brand\'s sign-in page'),
  'oak:deviceCodeCheck': m(['content'], ['background'], ['url'], 'A device sign-in code page'),
  'oak:noticeAction': m(['content'], ['background'], ['action', 'id'], 'A button of the notice'),
  'oak:overlayHidden': m(['content'], ['background'], ['token'], 'Automatic overlay removal took a layer away'),
  // Background → content scripts.
  'oak:notice': m(['background'], ['content'], ['notice'], 'Show or update the notice'),
  'oak:scamWarning': m(['background'], ['content'], ['id', 'variant'], 'Fake support or fake verification warning'),
  'oak:deviceCodeNotice': m(['background'], ['content'], [], 'Device sign-in code warning'),
  'oak:phishingWarning': m(['background'], ['content'], ['warning'], 'Look-alike domain warning'),
  'oak:overlayShow': m(['background'], ['content'], ['token', 'stop'], 'Put back a layer taken away'),
  'oak:neutralizeOverlay': m(['background'], ['content'], [], 'Take away the layer over the page'),
  'oak:pageSignals': m(['background'], ['content'], [], 'Does the page look like a fake update'),
  'oak:lureMode': m(['background'], ['content'], [], 'Page scripts may no longer copy anything'),
  // Background → settings page.
  'oak:listProgress': m(['background'], ['options'], ['progress'], 'Progress of a block list update'),
});

/** Messages that need the unlock window when a PIN is set. */
export const NEEDS_PIN = new Set(Object.keys(MESSAGES).filter((type) => MESSAGES[type].pin));
