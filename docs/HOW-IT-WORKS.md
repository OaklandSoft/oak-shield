# How OakShield works

Technical details of each protection layer. For an overview, see the [README](../README.md).

## Permissions and privacy

| Permission | Why |
|---|---|
| `storage` | Your settings (local only, never synced) and per-tab state while the browser is open. |
| `scripting` | Registers the page guards per site mode and injects "Remove overlay" when you press it. |
| `webNavigation` | Background popup/redirect guard: sees new tabs and navigations to undo unwanted ones. |
| `declarativeNetRequest` | Block lists (warning page instead of the site) and the HTTPS upgrade rule. |
| `webRequest` | Observe-only: remembers the address a block list stopped / an upgrade changed, per tab. |
| `downloads` | Cancels dangerous downloads before anything is saved; "Download anyway". |
| `alarms` | Checks for new block lists every 6 hours ([List updates](#list-updates)). |
| Host access (`<all_urls>`) | The guards must run on every site where popups and scams appear. |
| `privacy` (optional) | Only if you turn on "Hide my local IP from WebRTC"; given back when you turn it off. |

No remote code (`script-src 'self'`), no analytics. The only request OakShield makes on its own is
the download of its block lists (every 6 hours) from this repository's GitHub releases (data, signed, and
nothing about you is sent; it can be turned off). The look-alike check compares against a built-in
list. Web pages
cannot message the extension (no `externally_connectable`); content-script messages can only feed
the block log and the user's choices on notices, and settings change only from OakShield's own
pages (behind the PIN, if set).

## How it decides

A real click is not enough: ad scripts reuse your genuine click from a listener on the whole page.
A popup is allowed only when the click shows intent for **that** destination:

- you clicked a link or form pointing to it (href captured at pointer-down, so swapped links are caught),
- it stays on the same site (in Strict mode, only from a button/link),
- or it goes to a known sign-in / payment / share endpoint (exact host match, HTTPS only).

Clicks on invisible full-page layers never count. Two independent layers enforce this:

| Layer | Where | What it stops |
|---|---|---|
| Page-level guard | `content/main-world.js` (page JS world, `document_start`) | `window.open`, `document.open(url,…)`, script clicks on links/submit buttons, `form.submit()` into new windows, the "fresh iframe" trick. Blocked calls get a stand-in window so pages don't fall back to redirecting the tab. |
| Page-level redirect guard | `content/main-world.js` (Navigation API, top frame) | Same-tab redirects to another site after a click on page text, invisible same-tab links, links swapped on mouse-down; in Strict mode, button scripts that send the tab to another site. |
| Background tab guard | `background/tab-guard.js` | Any page-opened tab/window that slipped through, about:blank popups pointed at ads later, tab-under redirects, invisible-layer redirects. Page scripts cannot reach this layer. |

Shared policy: `shared/policy.js` (unit-tested). Click intent comes from `content/isolated.js`, which
ignores synthetic (untrusted) events.

The page-level guard is loaded as one generated file, `generated/page-guard.js` (site + dom + policy
+ main-world, concatenated by `scripts/build.mjs`). Chrome injects a given script file only once per
frame even across worlds, so the isolated world's copies of the shared files would otherwise make
Chrome skip them in the page world. A unit test fails if the generated file is stale.

### Site modes (toolbar popup)

- **Smart** (default): blocks popups you did not ask for.
- **Strict**: also blocks same-site popups not started from a button or link.
- **Ask**: holds every new tab or window the site opens, even from your own clicks on links, and
  asks with the notice (Allow once / Always allow this destination; ✕ = no). Middle-click,
  Ctrl/Shift+click, "Open in new tab" from the context menu and the browser's own "Search the web
  for…" / "Search image with…" (a known search engine searching the selected text or the
  right-clicked image) open directly in every mode; sign-in and payment
  popups open normally (they must talk back to the page). Same-tab redirects follow Strict rules.
- **Off**: OakShield does not block popups on that site.

The popup also offers "Use … on all sites" to make the chosen mode the default.

Mode changes apply after reloading the page.

### On-page notice

When something is blocked that you might have wanted (you clicked a real button or link and it
tried to open or go to another site), a small notice appears in the top-right corner:

- **Allow once** (popups) / **Continue** (redirects) opens it this time only.
- **Always allow this destination** remembers that destination **for this site only**; next time
  it opens directly after your click (never without one). Manage the list in the toolbar popup.
- Tricks (no click, invisible layers, swapped links, tab-under, dangerous address types) are blocked
  silently: they only raise the toolbar counter.
- One notice per tab: further blocks update it (×N, "+N more destinations") instead of stacking.
- Closing it (✕) silences that page; closing it on 3 page loads mutes the site (undo in the popup).
- Notice setting in the popup: **Smart** (default), **All blocks** or **None** (counter only).

The notice lives in a closed shadow root in the browser's top layer: page scripts cannot read it
or click it, and clicks on it never reach the page. Against clickjacking, clicks during its first
half second are ignored, and if the page opens something of its own over it (popover, modal,
full screen), the notice is raised back on top and that click is ignored. The choice is carried out
by the background, which checks it against its own block log.

### Network block lists

Two static `declarativeNetRequest` rulesets, generated by `npm run lists` (sources and licences in
`extension/rules/SOURCES.md`): **malware & phishing** and a reduced list of **pop-under / aggressive
ad servers**. Requests to a listed domain never leave the browser: pages and frames show OakShield's
warning page (with **Go back** and **Continue at my own risk**, which allows that host until the
browser closes), scripts and images from it fail. This also stops automatic redirects without a
click. Each list can be turned off in the settings page.

Sources (only licences that allow redistribution): Phishing.Database and PhishDestroy (MIT),
ShadowWhisperer Malware (public domain), the CERT Polska Warning List (its data usage policy allows
any use) and EasyList's pop-up servers (CC BY-SA 3.0). To avoid
breaking popular sites, a listed domain that is among the 100,000 most visited (Tranco ranking, used
only when building the lists) is left out unless it was reviewed by hand as malicious
(`scripts/list-review.json`). When popular domains wait for review, the list workflow opens an
issue; the "Review domains" workflow (Actions → Run workflow: paste the domains, choose block or
allow) records the decision, publishes the lists and closes the issue when nothing is left.
Domains reported by users go through the same review: `reported` blocks them even when no list has
them (source `oakshield-review`). Nothing is blocked without a person reviewing it; essential sites
and whole hosting services are refused, and a popular site needs an explicit confirmation, so only the
exact subdomain that was reported is blocked.
"Is this a mistake?" on the warning page opens the form of the list
that blocked the site (OakShield's own form when it was `oakshield-review`). Users report through
"Report…" in the popup: it opens a GitHub issue form (`5-report-dangerous.yml` or
`6-report-safe.yml`) with only the site's name, written with `[.]`, and the version; the review
script reads names written that way.

#### List updates

The lists bundled with the extension are the starting point. Every 6 hours a GitHub Actions workflow
(`.github/workflows/lists.yml`, `scripts/publish-lists.mjs`) rebuilds them from the same sources
with the same filters and publishes them as files of the release
[`lists`](https://github.com/OaklandSoft/oak-shield/releases/tag/lists):

| File | What it is |
|---|---|
| `index.json` | What is published: versions, sizes and SHA-256 of every file, **signed** (ECDSA P-256). |
| `<list>-<version>.txt.gz` | A whole list: one domain per line, grouped by source. |
| `<list>-<from>-<to>.patch.gz` | One day's changes (`+source domain` / `-source domain`), kept 14 days. |

Nothing is published when no list changed, and a list that shrinks more than 30 % or grows more
than 50 % is held back (usually a broken source): the workflow opens an issue instead. Popular
domains nobody has reviewed yet stay out of the list, and an issue lists them.

The extension (`background/list-update.js`) checks every 6 hours (`alarms`), and soon after the
browser starts if the last good check is older than that. It downloads `index.json` and accepts it only if
the signature matches the public key built into the extension (`background/list-config.js`) and it
is not older than the last one accepted. If its copy of a list is at most 14 days old it downloads
just the patches, applies them and checks the result against the signed hash of the whole list;
otherwise, or if anything does not match, it downloads the whole list. Every file must match its
signed hash. The new lists replace the bundled rulesets as dynamic rules (built by the extension
itself, never-block list applied again), and are kept in the extension's IndexedDB for the next
patch. The update is all or nothing: if anything fails the current lists keep working.

The requests carry no cookies and nothing about the user or the pages they visit; GitHub sees the
download like any other. Automatic updates can be turned off in the settings page, which also has
**Check for updates now** with a live progress bar.

### Anti-malware

Works on every site, whatever its popup mode; each part can be turned off in the settings page.

- **ClickFix** (fake CAPTCHAs that make you paste a command into Win+R / PowerShell): when a page
  script copies a dangerous command (`clipboard.writeText/write`, `execCommand('copy')`,
  `setData`), a warning is copied instead and a notice explains it. Your own Ctrl+C is never touched.
  This covers Windows and macOS Terminal commands. Pages that show fake verification steps asking you
  to run a command get a warning dialog, and from then on anything they copy, in any frame of the
  tab, is replaced by the warning.
- **Dangerous downloads**: programs/scripts that start without a click, files built inside the page
  (`blob:`/`data:`, HTML smuggling) and disguised types (`invoice.pdf.exe`) are cancelled before
  anything is saved; the notice offers **Download anyway** (http/https downloads).
- **What counts as a program** (for "Ask before downloading" and disguised types): programs and
  installers for Windows, macOS, Linux and Android, scripts, shortcuts, disk images, Office files and
  add-ins with macros, Remote Desktop connection files and the other types that run code or have been
  used in attacks. Reviewed against Chromium's own list of dangerous download types, leaving out
  ordinary files the browser also warns about (.xml, .eml, certificates). The full list is
  `DANGEROUS_EXT` in `extension/shared/safety.js`.
- **Fake browser updates**: programs and archives offered by "update your browser" pages that are
  not the browser maker's site are cancelled.
- **Dangerous protocols**: `ms-msdt:`, `search-ms:`, `ms-officecmd:`, `ms-appinstaller:`… cannot be
  launched from web pages (links, scripts, frames).
- **Fake tech support**: a scam text with a phone number plus a screen trap (full screen, keyboard
  lock, "Leave site?" loops, alert loops) → the traps are undone and a dialog offers **Leave this page**.
- **Notification requests** are answered "denied" without the browser's prompt, except on sites you
  allow in the settings page.

### Anti-phishing (look-alike domains)

Everything is local: the address is compared with a built-in list of ~75 frequently imitated brands
(PayPal, Microsoft, Google, Apple, Amazon, banks, streaming…); no URL ever leaves the browser.

- **Clear imitations** — look-alike letters / punycode (`раypal.com`) or the real domain inside
  another one (`paypal.com.secure-login.net`) — show a warning as soon as the page loads.
- **Weaker signs** — one-letter typos (`paypa1.com`), brand + "login"/"secure" words — warn only when
  you are about to type a password there.
- **Fake sign-in pages** — a copy of the Microsoft, Google or Apple sign-in page on another domain
  (man-in-the-middle kits such as Evilginx pass the real page through their own domain, so the
  password and the two-step code reach the real service and the attacker keeps the session). The
  domain need not look like the brand; the official page's own form fields (`loginfmt`/`PPFT`,
  `identifierId`/`Passwd`, Apple's sign-in widget) or Microsoft's sign-in images linked from its
  servers next to a sign-in field give the copy away. Looked for when the page loads, a little later
  and when a field gets focus; only the brand is sent to the background, which checks the domain
  from the address the browser reports. The warning covers the page before anything is typed.
- The page is not blocked: **Leave this page**, **Close** or **I trust this site** (remembered;
  editable in the settings page).
- **Device sign-in codes**: on the official Microsoft, Google and GitHub pages where you type a code
  to connect a TV, a console or an app, a reminder says to enter a code only if you started that
  sign-in yourself (scammers send real codes from these pages). Nothing is blocked or logged.

### Cleanup

- **Aggressive ad boxes** (ExoClick, A-ADS, JuicyAds, MGID, Adsterra…) are hidden on every site
  except those switched **Off**. Google ads and the usual "bait" elements are left alone on purpose,
  so sites don't throw "disable your ad blocker" walls.
- **Remove overlays automatically on this site** (checkbox in the toolbar popup): while the page is
  open, screen-covering layers and scroll locks (anti-adblock walls, floating popups…) are removed,
  also the ones you open yourself. Each one shows the on-page notice "Floating layer removed" with
  **Show it** (the layer comes back and is left alone on that page) and **Allow on this site**
  (turns the option off for the site and brings back what was removed).

### Connections

- **HTTPS upgrade** (on by default): pages opened with `http://` load over `https://`. If the site has
  no secure version, a warning page offers **Continue over HTTP** (until the browser closes);
  permanent exceptions are set in the settings page. Local addresses (IPs, `localhost`, `router`,
  `*.local`, `*.lan`…) are never changed.
- **Hide my local IP from WebRTC** (off by default): asks for the optional `privacy` permission and
  sets WebRTC to use only the default public interface. Brave has its own setting for this.
  **Check** runs, in OakShield's isolated world of the most recently used web tab, what any website
  could run (a WebRTC connection with no server, so nothing leaves the computer) and says how many
  network connections, or which IP addresses, a page can see. It runs in a web page because the
  browser does not apply the WebRTC setting to the extension's own pages.

### PIN (optional)

Set in the settings page. While a PIN is set, every settings change (site modes, switches,
exceptions, import, reset) and **Continue** on the warning page ask for it — always in an
OakShield page, never inside a website — and stay unlocked for 5 minutes. Notices inside pages no
longer offer **Always allow** / **I trust this site**. The PIN is stored as a PBKDF2-SHA256 hash
(600,000 iterations); 5 wrong attempts lock it for 30 s, doubling each time; a recovery code shown
once removes a forgotten PIN. It cannot stop anyone from disabling or removing the extension.

### Safe browsing center

Linked from the settings page: OakShield's protection status, a step-by-step guide to turn on
secure DNS in Brave, Edge and Chrome, with general steps for the other Chromium browsers
(AdGuard DNS recommended, Quad9 as an alternative, with copy buttons and a button that opens the
right settings page), and the browser settings worth turning on (Brave Shields, Safe Browsing,
SmartScreen, typo protection…). Extensions cannot change those
settings, so the page only explains them.

**Protect your sessions** (1.9.0): a stolen session cookie gets into an account without the
password or two-step verification. The card shows OakShield's part (fake sign-in warning, "Ask
before downloading", ClickFix; a link to Protection if one is off) and five steps with buttons:
passkeys (Google, Microsoft and Apple pages), signing out of unknown sessions (Google devices,
Microsoft activity), updating the browser, reviewing extensions (the browser's own pages) and never
pasting commands a website asks for. Pages open only when a button is pressed.

### Settings page

The ⚙ button in the toolbar popup (or *Extension options*) opens the settings page: default mode
and notice mode, sites with their own mode (add / change / remove), muted sites, every allowed
destination, protection switches and their site lists (lists, anti-malware, phishing, cleanup,
connections), local-file access status, backup (export to JSON, import — validated by the
background, invalid entries skipped — and reset) and the PIN.

### Remove overlay & unlock scroll (toolbar popup)

For pages that cover the content with a layer and freeze scrolling. Runs only when you press it,
on the current page only (`content/unblock.js`, injected into the top frame):

- hides fixed layers covering most of the screen **with page content underneath** (an app whose
  whole interface is one fixed container is left alone), including stacked invisible traps;
- closes the site's modal dialogs and popovers;
- undoes scroll locks: `overflow: hidden` on html/body, `body { position: fixed }` (restoring the
  reading position), `pointer-events: none`;
- keeps watching for 10 seconds and re-applies if the page puts the layer back.

On local `file://` pages this needs "Allow access to file URLs" turned on for OakShield.

## Development and tests

Requires Node.js 22+.

```sh
npm install          # dev tooling only (playwright-core); no npm package ships in the extension
npm run browser      # install Playwright's Chromium (needed by tests and icon rendering)
npm run build        # regenerate extension/generated/*.js after editing shared/, content/main-world.js or content/safety-main.js
npm test             # unit tests (popup + navigation policy, site logic, generated file up to date)
npm run test:e2e     # loads the extension in Chromium and runs it against the attack lab
npm run lab          # serve the attack lab at http://localhost:8787 for manual testing
npm run icons        # re-render PNG icons from assets/logo/oak-a-verde-hoja.svg
npm run lists        # regenerate extension/rules/ from the public block lists (needs internet)
npm run screenshots  # re-render the README screenshots in docs/images/
npm run store-images # Spanish shots, then store screenshots, tiles and logo in docs/store/images/
npm run package      # check the release and write dist/oakshield-<version>.zip for the stores
```

E2E tests use Playwright's Chromium (Windows, Linux or macOS cache, or `PLAYWRIGHT_BROWSERS_PATH`),
a system Chromium, or the browser at `OAK_CHROMIUM` if set. Branded Google Chrome cannot be used
(it ignores `--load-extension`). On Linux as root (containers/CI) `--no-sandbox` is added
automatically. Tests run with a temporary profile and never touch your browser profiles.

### Attack lab

`tests/lab/pages/` holds one page per technique. Pages are served on one port as two different
sites: `localhost` (the page) and `127.0.0.1` (the "ad" site).

## Known limits

- Don't run another popup blocker at the same time: whichever wraps `window.open` last catches the
  popup first, so OakShield may never see it (its counter stays at 0).

- The HTTPS upgrade covers the page itself, not the resources inside an http:// page.
- Ad hiding uses a short built-in list of ad networks; it is not a full cosmetic filter list.
- The fake-verification warning reads the page's visible text: steps shown only as a picture are
  not recognised (dangerous commands copied by the page are still replaced).
- Anti-phishing only knows the brands on its built-in list, and a site with a confusingly similar
  but legitimate name may get a password warning (use **I trust this site**). The fake sign-in check
  knows the Microsoft, Google and Apple pages only; a copy that renames the official form fields and
  does not link Microsoft's images is not recognised.
- Automatic redirects without any click (e.g. a timer) are only blocked when the destination is on
  a network block list.
- The block lists stop every request to a listed domain, but Chromium may still open a speculative
  connection (DNS/TCP) to it before the request is cancelled; no page content is ever loaded.
- In Smart mode a button whose script goes to another site is allowed (many sites do this for real
  navigation); Strict mode holds it and shows **Continue**.
- Turning a site **Off** disables the page-level guard for that site's own frames; third-party
  iframes inside it keep their own protection.
- A page-level guard can always be raced in exotic cases; the background guard then closes the tab
  a moment after it opens.
- Some pages let no extension in: Microsoft Edge's new tab page (`ntp.msn.com/edge/ntp`) and the
  extension stores. OakShield cannot see clicks there, so tabs they open are not judged "opened
  without a click" (`background/protected-pages.js`). Only from those exact https pages, only from
  their main frame, only if that page was already shown before the new tab opened, and only when the
  browser confirms that OakShield cannot script it: a site that opens an ad and jumps to a store at
  the same moment is still blocked. Nothing inside those pages is watched; the block lists still
  stop dangerous sites they link to.
