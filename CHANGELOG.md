# Changelog

*[Español](CHANGELOG.es.md)*

What changes for you in each version of OakShield. New features raise the second number of the
version (1.2.0 → 1.3.0) and fixes the third (1.2.0 → 1.2.1). The block lists update on their own
every 6 hours, without a new version, so they are not listed here.

## [Unreleased]

## [1.7.0] – 2026-12-19

### Changed
- Settings are easier to understand: each protection has a plain title, one short line, a
  "Recommended" mark and its details under "More details". Technical words such as "overlay" or
  "destination" are replaced by everyday ones.
- The exceptions of "Open websites in their secure version (HTTPS)" now sit right under that switch,
  with a line that says when to use them.
- "Off" now says that protection against malware, phishing and dangerous sites stays on, and the
  notices setting in the toolbar menu says that it applies to all sites.

### Fixed
- "Reset every setting" now lists everything it deletes, including your own block list.
- The Protection tab no longer says that block lists, malware and phishing protection are coming
  in future versions: they are already there.

## [1.6.1] – 2026-12-19

### Changed
- Behind the scenes: OakShield's code is now checked automatically for type mistakes, for unsafe
  ways of handling a page's text, and for messages between its parts that do not match. Nothing
  changes in how it works.

## [1.6.0] – 2026-12-19

### Added
- New warning on fake verification pages that ask you to run a command on your computer.
- More protection against dangerous commands on Mac.
- A notice on the Microsoft, Google and GitHub pages where you enter a code to connect a device.
- New source in the malware and phishing list: CERT Polska.

## [1.5.0] – 2026-12-19

### Added
- **Report a site to OakShield.** "Report…" in the toolbar popup opens its own screen: choose
  Google, Microsoft or **OakShield**. For OakShield, say whether the site is dangerous or was blocked
  by mistake; GitHub opens with the report already written. Only the site's name is sent (never the
  exact page or anything of yours), and only when you submit it there. A person reviews every report.
- "Is this a mistake?" on the warning page goes to OakShield's form when the site was blocked by
  OakShield's own review, shown as "OakShield review" in Settings and in About.

## [1.4.1] – 2026-12-18

### Fixed
- In rare cases, a tab could keep reloading over and over after OakShield blocked
  something. It now stays stable.

## [1.4.0] – 2026-12-18

### Added
- The **Safe browsing center** has a guide for **Google Chrome** (secure DNS, Safe Browsing,
  secure connections) and one with general steps for the **other Chromium browsers** (Opera,
  Vivaldi…). It recognizes Chrome and Opera, and when it cannot tell the browser it shows the
  general steps instead of the Brave guide.

### Fixed
- On **Microsoft Edge**, the shortcuts on the new tab page were closed as if they were
  pop-ups. They now open normally, as do links in the extension stores.

## [1.3.0] – 2026-12-16

### Added
- **What's new** section in the settings with the changes of the latest versions, and a
  notice in the OakShield menu after each update ("Updated to 1.3.0 · See what's new"). Nothing
  is downloaded: the notes ship with the extension.

### Changed
- The settings are split into **tabs**: each section on its own page, with the current one
  marked in the menu. The **Safe browsing center** is one more tab instead of a separate page.

## [1.2.0] – 2026-12-16

### Added
- **About** section in the settings (also opened from the version number at the top): version,
  license, credits of the block lists and links to the source code, the privacy policy and
  support.

### Changed
- The block lists bundled with the extension, used until the first automatic update, are up to
  date (over 521,000 dangerous domains).

## [1.1.0] – 2026-12-15

### Changed
- **Remove overlays automatically** keeps watching while the page is open, not only until the
  first click. Each layer it removes shows a notice with **Show it** (the layer comes back and is
  left alone on that page) and **Allow on this site** (turns the option off for the site).
- Changing a mode or a setting no longer leaves the page without protection for a moment.

### Fixed
- Overlays that a page shows by removing the `hidden` attribute were not removed.

## [1.0.1] – 2026-12-13

### Added
- WebRTC: a plain explanation in the settings and a **Check** button that tells you whether
  websites can see your network connections.

## [1.0.0] – 2026-12-13

First version published in the Chrome Web Store:
- Blocks pop-ups, pop-unders and redirects you did not ask for, with four modes per site (Smart,
  Strict, Ask and Off).
- Malware and phishing lists with over 500,000 dangerous domains, updated every 6 hours.
- Stops ClickFix attacks, dangerous downloads, fake browser updates and fake tech-support pages.
- Warns on look-alike sites that imitate well-known brands.
- Hides boxes from aggressive ad networks and removes overlays that lock the page.
- Upgrades sites to HTTPS and can hide your local IP address from WebRTC.
- Your own block list, an optional PIN and backup of the settings.

[Unreleased]: https://github.com/OaklandSoft/oak-shield/compare/v1.7.0...HEAD
[1.7.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/OaklandSoft/oak-shield/releases/tag/v1.0.0
