// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBrowserProtectedPage } from '../../extension/background/protected-pages.js';

test('the pages browsers do not let extensions script', () => {
  for (const url of [
    'https://ntp.msn.com/edge/ntp?locale=es-ES&title=Nueva%20pesta%C3%B1a&dsp=1&sp=Bing',
    'https://ntp.msn.com/edge/ntp',
    'https://ntp.msn.cn/edge/ntp?locale=zh-CN',
    'https://chromewebstore.google.com/',
    'https://chromewebstore.google.com/detail/oakshield-by-oaklandsoft/bhliikmfhaoickfdhfldafkohcfimncm?hl=es',
    'https://CHROMEWEBSTORE.google.com/category/extensions',
    'https://chrome.google.com/webstore/detail/abc',
    'https://microsoftedge.microsoft.com/addons/detail/abc',
    'https://microsoftedge.microsoft.com/addons',
  ]) assert.equal(isBrowserProtectedPage(url), true, url);
});

test('look-alikes and tricks are not protected pages', () => {
  for (const url of [
    '', null, undefined, 'not a url', 'about:blank', 'data:text/html,hi', 'javascript:alert(1)',
    'edge://newtab/', 'chrome://newtab/', 'file:///C:/ntp.msn.com/edge/ntp',
    'http://chromewebstore.google.com/', // not https
    'http://ntp.msn.com/edge/ntp',
    'https://chromewebstore.google.com.evil.example/',
    'https://evil-chromewebstore.google.com.example/',
    'https://evil.example/chromewebstore.google.com/',
    'https://evil.example/?u=https://ntp.msn.com/edge/ntp',
    'https://evil.example/#https://chromewebstore.google.com/',
    'https://chromewebstore.google.com@evil.example/',
    'https://user:pass@chromewebstore.google.com/',
    'https://ntp.msn.com.evil.example/edge/ntp',
    'https://www.msn.com/edge/ntp', // another msn.com host
    'https://ntp.msn.com/', // msn, but not the Edge new tab page
    'https://ntp.msn.com/edge/ntpfake',
    'https://ntp.msn.com/edge/ntp.evil',
    'https://ntp.msn.com/other/edge/ntp',
    'https://chrome.google.com/', // Google, but not the store
    'https://chrome.google.com/webstorefake/',
    'https://microsoftedge.microsoft.com/addons-evil/',
    'https://microsoftedge.microsoft.com/',
    'https://xn--chromewebstre-nlb.google.com/', // IDN look-alike
    'blob:https://chromewebstore.google.com/0b1c',
    'chrome-extension://abc/ntp.msn.com/edge/ntp',
  ]) assert.equal(isBrowserProtectedPage(url), false, String(url));
});
