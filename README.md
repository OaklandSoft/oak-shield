<p align="center">
  <img src="assets/logo/oak-a-verde-hoja.svg" width="112" alt="OakShield logo">
</p>

<h1 align="center">OakShield</h1>

<p align="center">
  <b>by <a href="https://oaklandsoft.com">OaklandSoft</a></b><br>
  Free and open-source popup, malware and phishing blocker for Chromium browsers.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/oakshield-by-oaklandsoft/bhliikmfhaoickfdhfldafkohcfimncm"><img src="https://img.shields.io/badge/Chrome%20Web%20Store-install-4285F4?logo=chromewebstore&logoColor=white" alt="Chrome Web Store"></a>
  <a href="https://github.com/OaklandSoft/oak-shield/actions/workflows/tests.yml"><img src="https://github.com/OaklandSoft/oak-shield/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/github/manifest-json/v/OaklandSoft/oak-shield?filename=extension%2Fmanifest.json&label=version&color=16a34a" alt="Version">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue" alt="License: GPL-3.0-or-later"></a>
  <img src="https://img.shields.io/badge/telemetry-none-16a34a" alt="No telemetry">
  <img src="https://img.shields.io/badge/manifest-v3-64748b" alt="Manifest V3">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Brave-supported-FB542B?logo=brave&logoColor=white" alt="Brave">
  <img src="https://img.shields.io/badge/Microsoft%20Edge-supported-0078D7?logo=microsoftedge&logoColor=white" alt="Microsoft Edge">
  <img src="https://img.shields.io/badge/Google%20Chrome-supported-4285F4?logo=googlechrome&logoColor=white" alt="Google Chrome">
</p>

<p align="center">
  <b>English</b> · <a href="README.es.md">Español</a>
  &nbsp;|&nbsp;
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="docs/HOW-IT-WORKS.md">How it works</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <img src="docs/images/notice.png" width="860" alt="On a news site, OakShield blocks the window an ad tries to open and shows a small notice">
</p>

---

Pop-ups you never asked for. An "I'm not a robot" check that asks you to paste a command into
Windows. A download that starts on its own. A page that imitates your bank. These tricks show up on
all kinds of sites, including legitimate ones with a malicious ad or a hacked page.

**OakShield stops them before they reach you.** What you choose to open, opens. What a page tries to
do behind your back doesn't.

Everything runs in your browser: no account, no tracking, and nothing about your browsing leaves your
computer.

## Features

| | |
|---|---|
| 🚫 **Popups and redirects** | Blocks popups, pop-unders and tab-under redirects you did not ask for. A link you really clicked still opens. |
| 🧭 **Modes per site** | **Smart** (default), **Strict**, **Ask** (asks before any new tab) or **Off**, chosen per site from the toolbar. |
| 🛡️ **Malware and phishing lists** | Over 500,000 dangerous domains are stopped before the page loads, with a clear warning page. Updated every 6 hours. |
| 🧪 **Anti-malware** | Stops ClickFix attacks (fake CAPTCHAs that make you paste commands), dangerous downloads, fake browser updates and fake tech-support pages. |
| 🎣 **Anti-phishing** | Warns you on look-alike sites that imitate well-known brands (`paypa1.com`, `micros0ft-login…`). |
| 🧹 **Cleanup** | Hides ad-network boxes and removes overlays that lock the page or the scroll. |
| 🔒 **Connections** | Upgrades sites to HTTPS and can hide your local IP address from WebRTC. |
| 📌 **Your own block list** | Block any site with one click; report dangerous sites or mistakes to OakShield or to the list maintainers. |
| 🔑 **Optional PIN** | Keeps the settings safe from other people using the same computer. |

## Screenshots

<p align="center">
  <img src="docs/images/popup.png" height="360" alt="Toolbar popup">
  &nbsp;&nbsp;
  <img src="docs/images/blocked.png" height="360" alt="Warning page">
</p>
<p align="center"><sub>Left: the toolbar popup, with the mode per site and what was blocked. Right: the warning page for a dangerous site.</sub></p>

<p align="center">
  <img src="docs/images/options.png" width="760" alt="Settings page">
</p>
<p align="center"><sub>Settings: block lists, anti-malware and more</sub></p>

## Example: a fake "I'm not a robot" check (ClickFix)

**The trap.** A hacked or malicious page shows what looks like an ordinary CAPTCHA. When you tick
the box, the page secretly copies a command to your clipboard and tells you to press
<kbd>Win</kbd>+<kbd>R</kbd>, <kbd>Ctrl</kbd>+<kbd>V</kbd> and <kbd>Enter</kbd>. Those three keys
paste the command into Windows and run it, and it downloads malware, often a program that steals
passwords and bank details. This attack is known as **ClickFix**.

<p align="center">
  <img src="docs/images/clickfix.png" width="760" alt="A fake &quot;I'm not a robot&quot; check on a hacked site; OakShield blocks the command it tries to copy">
</p>
<p align="center"><sub>The numbers and the yellow band were added to the screenshot to explain it.</sub></p>

**What OakShield did.**

1. **The page showed its fake check.** Nothing stops you from seeing it or clicking it.
2. **OakShield blocked the copy.** When the page tried to put a dangerous command on the
   clipboard, OakShield stopped it and showed the notice *Dangerous command blocked*.
3. **It left a warning in its place.** If you follow the steps anyway, what gets pasted is
   OakShield's warning, not the command, so nothing runs.

Text you select and copy yourself is never changed. Everything happens in your browser and
nothing is sent anywhere.

## Install

**[Install OakShield from the Chrome Web Store](https://chromewebstore.google.com/detail/oakshield-by-oaklandsoft/bhliikmfhaoickfdhfldafkohcfimncm)**.
It works in Google Chrome, Brave and other Chromium browsers. In Microsoft Edge, allow extensions
from other stores when Edge asks. Microsoft Edge Add-ons: coming soon.

### From the source code

For developers, or to try changes before they reach the store. Remove the store version first:
two copies of OakShield at the same time get in each other's way.

1. Download this repository (**Code → Download ZIP**) and unzip it, or clone it with git.
2. Open the extensions page: `brave://extensions`, `edge://extensions` or `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `extension/` folder.
5. Pin the OakShield icon to the toolbar.

**Brave users:** keep Brave Shields on. They block trackers and ads; OakShield adds protection
against popups, scams and malware.

## Privacy

- **No data collection.** OakShield has no analytics, no telemetry and no account.
- **No remote code.** Everything the extension runs is in this repository.
- **One download, nothing sent.** The only thing OakShield fetches on its own is the update of
  its block lists, from this repository's
  [GitHub releases](https://github.com/OaklandSoft/oak-shield/releases/tag/lists). The lists are
  signed, and nothing about you or the pages you visit goes with the request. You can turn it off;
  the lists bundled with the extension keep working. The look-alike check uses a built-in list of brands.
- **Settings stay on your computer.** They are stored locally and never synced.

Read the full [privacy policy](PRIVACY.md). Each permission and why it is needed is explained in
[How it works → Permissions and privacy](docs/HOW-IT-WORKS.md#permissions-and-privacy).

## How it works

A real click is not enough: ad scripts reuse your genuine click to open their own windows. OakShield
lets a popup through only when your click shows intent for **that** destination, and it enforces
this in two independent layers: a guard inside the page, and a background guard that page scripts
cannot reach.

Read the full technical description in **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)**.

## Development

Requires Node.js 22 or later.

```sh
npm install          # development tools only (nothing from npm ships in the extension)
npm run browser      # install the Chromium used by the tests
npm test             # unit tests
npm run test:e2e     # end-to-end tests: the extension against a lab of real attack techniques
npm run lab          # the attack lab at http://localhost:8787, for manual testing
npm run package      # the zip for the Chrome Web Store and Edge Add-ons, in dist/
```

More commands and details in [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md#development-and-tests).

## Contributing

OakShield is developed by OaklandSoft and does not accept code contributions (pull requests). Bug
reports, wrong blocks, missed threats and ideas are very welcome: open an issue and choose the form
that fits. Read **[CONTRIBUTING.md](CONTRIBUTING.md)** to see how. Security problems: please follow
**[SECURITY.md](SECURITY.md)** and do not open a public issue.

## Credits

The network block lists are built from
[Phishing.Database](https://github.com/Phishing-Database/Phishing.Database),
[PhishDestroy](https://github.com/phishdestroy/destroylist),
[ShadowWhisperer BlockLists](https://github.com/ShadowWhisperer/BlockLists),
[CERT Polska](https://cert.pl/en/warning-list/) and
[EasyList](https://easylist.to/). Thank you to their authors. Licenses and attributions are in
[extension/rules/SOURCES.md](extension/rules/SOURCES.md).

## License

Copyright (C) 2026 OaklandSoft.

OakShield is free software, released under the **GNU General Public License v3.0 or later**
([LICENSE](LICENSE)), with the additional terms in [NOTICE.md](NOTICE.md). We work hard to make it
effective and safe, but no protection is perfect: it is provided **as is, without any warranty**, and
you use it at your own risk.

The names "OakShield" and "OaklandSoft" and their logos are trademarks of OaklandSoft and are not
covered by the license: see [TRADEMARKS.md](TRADEMARKS.md).
