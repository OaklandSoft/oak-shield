# Changelog

*[Español](CHANGELOG.es.md)*

What changes for you in each version of OakShield. New features raise the second number of the
version (1.2.0 → 1.3.0) and fixes the third (1.2.0 → 1.2.1). The block lists update on their own
every 6 hours, without a new version, so they are not listed here.

## [Unreleased]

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

[Unreleased]: https://github.com/OaklandSoft/oak-shield/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/OaklandSoft/oak-shield/releases/tag/v1.0.0
