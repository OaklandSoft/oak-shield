# OakShield privacy policy

*[Español](PRIVACY.es.md)*

**Effective date:** December 13, 2026 · **Applies to:** the OakShield browser extension by
OaklandSoft, in every store and when installed from this repository.

## In short

OakShield does not collect, sell or share any data about you. It has no account, no analytics, no
telemetry and no ads. Everything it does happens inside your browser. The only request it makes on
its own is to download its block lists, and nothing about you or the pages you visit goes with it.

## What OakShield handles, and where it stays

To protect you, OakShield has to look at what pages do. All of it is processed **on your computer**
and never sent anywhere:

| What | Why | Where it is kept |
|---|---|---|
| The address of the page and of new tabs, windows and downloads | To decide whether a pop-up, redirect, download or site is unwanted or dangerous | Not stored, except as below |
| What was blocked in each tab (address, reason, time) | So the toolbar popup can show it and you can allow it | Browser session memory, cleared when you close the browser |
| Your settings: modes per site, allowed destinations, muted sites, your own block list, switches | So OakShield works the way you chose | Your browser's local extension storage, never synced |
| Your PIN, if you set one | To protect the settings | Only a salted hash (PBKDF2-SHA256), never the PIN itself |
| The downloaded block lists | To block dangerous domains | Your browser's local extension storage |

You can reset your settings at any time from **Settings → Backup → Reset all settings**.
Removing the extension deletes everything it stored.

## The one network request

Every 6 hours (and when you press **Check for updates now**), OakShield downloads its block lists
from this project's public GitHub page:
`https://github.com/OaklandSoft/oak-shield/releases/tag/lists`.

- The request asks for the same public files for everyone. It contains no identifier, no settings
  and no information about the pages you visit.
- As with any download, GitHub receives your IP address and browser version. GitHub's
  [privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)
  covers that. OaklandSoft has no access to it.
- The lists are digitally signed, and OakShield rejects any list that does not match the signature.
- You can turn this off in **Settings → Network block lists → Update the lists automatically**. The lists
  included with the extension keep working.

## Things that happen only when you click

- **Report links** (on the warning page and in the popup) copy the address to your clipboard and
  open the official form of that service (for example Google Safe Browsing or the list's authors)
  in a new tab. Nothing is sent unless you paste it and submit the form yourself, and then it goes
  directly to that service under its own privacy policy.
- **Report to OakShield** (in the popup's "Report…" screen, and "Is this a mistake?" on a site blocked
  by OakShield's own review) opens OakShield's form on GitHub in a new tab, with only the site's name
  (not the exact page), what you chose and the OakShield version already written. Nothing is sent
  unless you submit it there with your GitHub account; it is then public on GitHub, under GitHub's
  privacy policy, and OaklandSoft uses it only to review that site.
- **Check** (next to the WebRTC switch) runs a test inside one of your open web pages to see what
  that page could learn about your network connections. It uses no server and sends nothing; the
  result is only shown to you.
- **Links to help pages** (for example the safe-DNS guide) open the page in a new tab, like any
  link.

## Permissions

Each permission and why it is needed is listed in
[How it works → Permissions and privacy](docs/HOW-IT-WORKS.md#permissions-and-privacy). The
optional `privacy` permission is requested only if you turn on **Hide my local IP from WebRTC**,
and is given back when you turn it off.

## Chrome Web Store user data policy

OakShield's use of information complies with the
[Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq),
including the Limited Use requirements. Information is used only to provide OakShield's
protection features, is never transferred to anyone, and is never used for advertising, credit or
any purpose unrelated to that single purpose.

## Children

OakShield collects no data from anyone, including children.

## Changes to this policy

Any change is published in this file, and its full history is public in this repository. If
OakShield ever needed to send any data, it would ask you first, and this policy would be updated
before that version is released.

## Contact

Questions about privacy: open an issue at
[github.com/OaklandSoft/oak-shield/issues](https://github.com/OaklandSoft/oak-shield/issues).
Security problems: report them privately as explained in [SECURITY.md](SECURITY.md).
