// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield — where the block lists come from (published every 6 hours by
// .github/workflows/lists.yml).
// The lists are data, never code: they are accepted only when the index is signed with the
// private key that matches LISTS_PUBLIC_KEY (ECDSA P-256, SPKI in base64), and every file must
// match the hash the signed index gives for it.
export const LISTS_URL = 'https://github.com/OaklandSoft/oak-shield/releases/download/lists/';
export const LISTS_PUBLIC_KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE5g27Tb+DZJNyLRFMxe1F3mqgfsywR1RQSHXLOyhXB9awlromCgpkLcgVZdwOP/wuq7vxFexAa3rese4P0BxvNw==';
// First automatic check after the browser starts or the extension is installed (minutes).
export const FIRST_CHECK_DELAY_MIN = 1;
