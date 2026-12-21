# Contributing to OakShield

Thank you for your interest in OakShield! OakShield is developed by OaklandSoft. **We do not accept
code from outside OaklandSoft**, but your reports and ideas are very welcome and they shape what we
build next.

## How you can help

Open an issue (Issues → New issue) and choose the form that fits:

- **Site blocked by mistake:** a site or a window that OakShield blocked when it should not.
- **Dangerous site or trick not blocked:** a pop-up, redirect, fake check or download that
  OakShield did not stop.
- **Bug report:** something that does not work as expected.
- **Feature request:** an idea for a new feature or an improvement.
- **Report a dangerous site / Report a safe site blocked by mistake:** for the block lists.

Please include your browser and the OakShield version (shown on the extensions page).

**Security vulnerabilities:** do not open a public issue. Report them privately (Security tab →
"Report a vulnerability"), as explained in [SECURITY.md](SECURITY.md).

## Ideas and suggestions

Describe your idea in words: what problem it solves and how you would like OakShield to handle it.
Please **do not paste code** in an issue: we cannot use code from outside OaklandSoft. We read
every idea and answer it. If we build it, OaklandSoft writes the code and we thank you in the
changelog.

Every idea is checked against the project's principles: no data sent anywhere, no remote code,
only the permissions that are really needed, and the user stays in control.

## Why we do not accept code contributions

- OakShield is a security extension: every line is written and reviewed by the team that answers
  for it.
- OaklandSoft holds the rights to all of the code, so the project's license stays clear and simple.

Pull requests from outside OaklandSoft are closed automatically with a short message that explains
how to send your idea instead. This is not a judgment of your work.

## Forks

The code is free software under the GNU GPL version 3 or later (see [NOTICE.md](NOTICE.md)): you
may study it, change it and share your own version under the same license. A modified version must
use its own name and logo, not "OakShield" or "OaklandSoft" (see [TRADEMARKS.md](TRADEMARKS.md)).

## Working on the code

Notes for the OaklandSoft team and for anyone who builds OakShield from source:

1. Install the development tools: `npm install`, then `npm run browser`.
2. Every new user-facing text goes in `extension/_locales/en` **and** `extension/_locales/es`.
3. After you edit `extension/shared/`, `extension/content/main-world.js` or
   `extension/content/safety-main.js`, run `npm run build`.
4. Run the checks and the tests: `npm run lint`, `npm run typecheck`, `npm test` and
   `npm run test:e2e`. A new protection technique needs a test page in `tests/lab/pages/` and an
   end-to-end test.
   - The code is plain JavaScript, checked by TypeScript (`tsconfig.json`): describe what a
     function takes and returns with JSDoc comments (`/** @param {string} url */`) where it helps.
     Browser features missing from the standard types go in `types/browser.d.ts`.
   - The linter refuses code that could turn a page's text into code or HTML (`innerHTML`,
     `eval`, `document.write`…): build elements and use `textContent`.
   - Messages between the parts of the extension are listed in
     `extension/background/message-types.js`; add a new one there.
5. Keep the project's rules: no remote code, no telemetry, no data sent anywhere, and only the
   permissions that are really needed.
