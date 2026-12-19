# Contributing to OakShield

Thank you for your interest in OakShield! You can help by reporting bugs, reporting sites that are
blocked by mistake (or dangerous sites that are not), suggesting improvements, or contributing
code and translations.

## Reporting

- **Security vulnerabilities:** do not open a public issue. Use the repository's private
  vulnerability reporting (Security tab → "Report a vulnerability").
- **Wrong blocks:** open an issue with the site's address, your browser and the OakShield version
  (shown on the extensions page).
- **Bugs:** say what you did, what you expected and what happened, with your browser and version.

## Contributing code

1. Install the development tools: `npm install`, then `npm run browser`.
2. Make your change. Every new user-facing text goes in `extension/_locales/en` **and**
   `extension/_locales/es`.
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
6. Sign off every commit (see below) and open a pull request.

## License of contributions

OakShield is licensed under the GNU GPL version 3 or later (see [NOTICE.md](NOTICE.md)). Your
contributions are accepted under the same license. They are voluntary and receive no payment or
compensation of any kind.

## Developer Certificate of Origin (DCO)

Every commit must be signed off. Signing off means that you agree to the Developer Certificate of
Origin below: you wrote the contribution, or you have the right to submit it under the project's
open source license.

Add the sign-off with `git commit -s`. It adds a line like this to the commit message, with your
name and email:

```
Signed-off-by: Your Name <your.email@example.com>
```

You may use your GitHub "noreply" email address if you prefer to keep your email private.

```
Developer Certificate of Origin
Version 1.1

Copyright (C) 2004, 2006 The Linux Foundation and its contributors.

Everyone is permitted to copy and distribute verbatim copies of this
license document, but changing it is not allowed.


Developer's Certificate of Origin 1.1

By making a contribution to this project, I certify that:

(a) The contribution was created in whole or in part by me and I
    have the right to submit it under the open source license
    indicated in the file; or

(b) The contribution is based upon previous work that, to the best
    of my knowledge, is covered under an appropriate open source
    license and I have the right under that license to submit that
    work with modifications, whether created in whole or in part
    by me, under the same open source license (unless I am
    permitted to submit under a different license), as indicated
    in the file; or

(c) The contribution was provided directly to me by some other
    person who certified (a), (b) or (c) and I have not modified
    it.

(d) I understand and agree that this project and the contribution
    are public and that a record of the contribution (including all
    personal information I submit with it, including my sign-off) is
    maintained indefinitely and may be redistributed consistent with
    this project or the open source license(s) involved.
```
