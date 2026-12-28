// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
/*
 * OakShield — anti-malware heuristics (pure functions, phase 3).
 *
 * Classic script with no imports, like site.js: runs in the page's main world (bundled into
 * generated/safety-guard.js, captured and removed from the global before page scripts run), in
 * the isolated content script, in the background and in Node unit tests.
 */
(() => {
  const G = globalThis;
  if (G.__oakSafety) return;

  // ---- ClickFix: commands a page tries to put on the clipboard ---------------------------------
  // Obfuscation used in these attacks: cmd's ^ escapes, PowerShell backticks, odd spacing/quotes.
  function normalizeCommand(text) {
    return String(text || '').slice(0, 20000).toLowerCase()
      .replace(/[\^`]/g, '')
      .replace(/["']\s*\+\s*["']/g, '') // 'pow'+'ershell'
      .replace(/\s+/g, ' ');
  }

  const PS = /\b(powershell|pwsh)(\.exe)?\b/;
  const PS_BAD = /(\s-(e|ec|en|enc|enco|encodedcommand)\s|\s-w(indowstyle)?\s+(h|hidden)\b|\biex\b|invoke-expression|\biwr\b|invoke-webrequest|\birm\b|invoke-restmethod|downloadstring|downloadfile|start-bitstransfer|net\.webclient|frombase64string|start-process|\s-nop\b|\s-noprofile\b|executionpolicy\s+bypass|\s-ep\s+bypass|https?:\/\/)/;
  const ALWAYS = [
    /\bmshta(\.exe)?\b/,
    /\bcmd(\.exe)?\s+\/[ck]\b/,
    /(^|[\s;|(&])(iex|invoke-expression)\b/,
    /\brundll32(\.exe)?\b/,
    /\bregsvr32(\.exe)?\b/,
    /\bcertutil(\.exe)?\b/,
    /\bbitsadmin(\.exe)?\b/,
    /\b[wc]script(\.exe)?\b\s+\S/,
    /\bmsiexec(\.exe)?\b[^\n]*https?:\/\//,
    /\bconhost(\.exe)?\b[^\n]*(--headless|powershell|cmd)/,
    /\bforfiles(\.exe)?\b[^\n]*\/c\b/,
    /\bfinger(\.exe)?\s+\S+@\S+\s*\|/,
  ];
  // Unix-style one-liners are common on legitimate docs ("curl … | sh"), so they only count with
  // decoding tricks or the "I am not a robot" bait that ClickFix pages add as a comment.
  const UNIX_PIPE = /\b(curl|wget)\b[^\n|]*\|\s*(ba|z)?sh\b/;
  // `bash -c "$(curl …)"`: how Homebrew installs, and how fake macOS installers imitate it.
  const UNIX_SUBST = /\b(ba|z)?sh\s+-c\s+["']?\$\(\s*(curl|wget)\b/;
  const DECODE_RUN = /\bbase64\s+(-d|-D|--decode)\b[^\n]*\|\s*(ba|z)?sh\b|echo\s+[a-z0-9+/=]{40,}\s*\|\s*base64|\beval\b[^\n]*\bbase64\s+(-d|--decode)\b/;
  const BAIT = /(#|rem\s|::).{0,80}(recaptcha|captcha|i am not a robot|i'm not a robot|no soy un robot|verification|verificaci[oó]n|cloudflare|human check|ray id)/;
  // A script fetched from a bare IP address: legitimate install guides use a domain.
  const IP_URL = /https?:\/\/\d{1,3}(\.\d{1,3}){3}(:\d+)?\//;
  // macOS: AppleScript running shell commands, and a download into a temporary folder that is then
  // made executable, stripped of its quarantine flag or opened.
  const MAC = [
    /\bosascript\b[^\n]*(do shell script|\bcurl\b|\bwget\b|https?:\/\/)/,
    /\b(curl|wget)\b[^\n]*(\/tmp\/|\/private\/tmp\/|\$tmpdir|\/users\/shared\/)[^\n]*(&&|;)\s*(chmod\s+\+?[0-7x]+|xattr\s+-[cdr]|open\s|\.\/|\/tmp\/|\/private\/tmp\/|\/users\/shared\/)/,
  ];

  /** True when `text` looks like a command meant to be pasted into Win+R, PowerShell or a terminal. */
  function isDangerousCommand(text) {
    const s = normalizeCommand(text);
    if (s.length < 4) return false;
    if (PS.test(s) && PS_BAD.test(s)) return true;
    for (const re of ALWAYS) if (re.test(s)) return true;
    for (const re of MAC) if (re.test(s)) return true;
    if (DECODE_RUN.test(s)) return true;
    if ((UNIX_PIPE.test(s) || UNIX_SUBST.test(s)) && (BAIT.test(s) || IP_URL.test(s))) return true;
    if (BAIT.test(s) && (PS.test(s) || /\bcmd(\.exe)?\b|\bstart\s+\S|\bcurl\b|\bwget\b|https?:\/\//.test(s))) return true;
    return false;
  }

  // ---- ClickFix lures: pages that tell the user to run a command themselves ---------------------
  // Some pages no longer copy the command (which the clipboard guard catches): they show a fake
  // "verify you are human" check with keyboard steps to open Run / a terminal, paste and press
  // Enter. Instructions alone are ordinary help pages, a fake check alone is ordinary too: only the
  // combination counts.
  const KEY = '(?:\\+|and|y|&|plus|m[aá]s)';
  const OPEN_SURFACE = [
    new RegExp(`(?:\\bwin(?:dows)?|⊞|❖)\\s*(?:logo\\s*)?(?:key|tecla|button|bot[oó]n)?\\s*["'“”]?\\s*[⊞❖]?\\s*["'“”]?\\s*${KEY}\\s*["'“”‘’]?\\s*[rx]\\b`),
    new RegExp(`\\b(?:tecla\\s+(?:de\\s+)?windows|windows\\s+key)\\s*${KEY}\\s*["'“”‘’]?\\s*[rx]\\b`),
    new RegExp(`(?:\\b(?:cmd|command|comando)|⌘)\\s*${KEY}\\s*(?:space|espacio|barra espaciadora)\\b`),
    /\b(?:open|launch|start|abr[ae]|abre|abrir|inicia|ejecuta)\b[^.!?\n]{0,40}\b(?:terminal|powershell|command prompt|s[ií]mbolo del sistema|run dialog|cuadro (?:de di[aá]logo )?ejecutar|ventana ejecutar)\b/,
    /\b(?:file explorer|explorador de archivos)\b[^.!?\n]{0,80}\b(?:address bar|barra de (?:direcciones|direcci[oó]n))\b/,
  ];
  const PASTE_STEP = new RegExp(`(?:\\b(?:ctrl|control|cmd|command)|⌘)\\s*${KEY}\\s*["'“”‘’]?\\s*v\\b|\\b(?:paste|pega|pegar|pegue|pegarlo|p[eé]galo)\\b`);
  const ENTER_STEP = /\b(?:press|hit|tap|pulsa|pulse|presiona|presione|oprime|oprima|toca)\b[^.!?\n]{0,20}\b(?:enter|intro|return|entrar)\b/;
  // Phrases of the fake check itself, addressed to the user. Not the bare words "CAPTCHA" or
  // "Cloudflare": help articles about those mention keyboard steps too.
  const FAKE_CHECK = /i(?: am|'m|’m) not a robot|no soy un robot|verify (?:that )?you(?: are|'re|’re) (?:a )?human|verifica(?:r)? que (?:eres|es) (?:un )?humano|human verification|verificaci[oó]n humana|verification (?:steps|id)\b|pasos de verificaci[oó]n|id de verificaci[oó]n|complete (?:the )?verification|completa(?:r)? la verificaci[oó]n|bot verification/;

  // The fake check and the steps sit together in one small box; a help article that happens to have
  // a CAPTCHA form somewhere else on the page does not count. reCAPTCHA's required legal line
  // ("protected by reCAPTCHA") is not a check at all.
  const NEAR = 400;
  const STEP_SPAN = 300;
  const LEGAL = /(?:protected by|protegido por|usa) (?:google )?(?:re)?captcha/g;
  function positions(re, s) {
    const g = new RegExp(re.source, 'g');
    const out = [];
    let m;
    while ((m = g.exec(s)) && out.length < 50) {
      out.push(m.index);
      if (m.index === g.lastIndex) g.lastIndex++;
    }
    return out;
  }

  /** True when visible page text walks the user through running a command to "verify" them. */
  function looksLikeCommandLure(text) {
    const s = String(text || '').slice(0, 50000).toLowerCase()
      .replace(/[＋﹢➕]/g, '+')
      .replace(/\s+/g, ' ')
      .replace(LEGAL, ' ');
    const checks = positions(FAKE_CHECK, s);
    if (!checks.length) return false;
    for (const re of OPEN_SURFACE) {
      for (const p of positions(re, s)) {
        if (!checks.some((c) => Math.abs(c - p) <= NEAR)) continue;
        const steps = s.slice(p, p + STEP_SPAN);
        if (PASTE_STEP.test(steps) || ENTER_STEP.test(steps)) return true;
      }
    }
    return false;
  }

  // ---- protocols that launch Windows components abused by malware -------------------------------
  const DANGEROUS_SCHEMES = new Set([
    'ms-msdt', 'search-ms', 'search', 'ms-officecmd', 'ms-appinstaller', 'ms-cxh', 'ms-cxh-full',
    'hcp', 'its', 'ms-its', 'mk', 'vbscript', 'shell', 'ms-search', 'ms-word-ofe', 'mhtml',
  ]);

  function schemeOf(url) {
    const m = /^\s*([a-z][a-z0-9+.-]*):/i.exec(String(url || ''));
    return m ? m[1].toLowerCase() : '';
  }

  function isDangerousScheme(url) {
    return DANGEROUS_SCHEMES.has(schemeOf(url));
  }

  // ---- fake tech-support pages ------------------------------------------------------------------
  const SCAM_PHRASES = [
    /windows defender|defender de windows|microsoft defender/,
    /(microsoft|windows|apple|mac) (support|security|tech(nical)? support|helpline)|soporte (t[eé]cnico )?(de )?(microsoft|windows|apple)/,
    /(your|this) (computer|pc|device|mac|system|iphone) (has been|is|was) (blocked|locked|infected|compromised|hacked)/,
    /(su|tu) (computadora|ordenador|equipo|pc|dispositivo|sistema) (ha sido|est[aá]|fue) (bloquead|infectad|comprometid|hackead)/,
    /access to this (pc|computer|device) has been blocked|acceso a (este|esta) (pc|equipo|computadora) (ha sido )?bloquead/,
    /\b(trojan|spyware|malware|virus|ransomware|zeus|adware)\b.{0,60}\b(detected|found|alert|infect|detectad|encontrad)/,
    /do not (close|restart|shut ?down|turn off)|no (cierre|cierres|reinicie|reinicies|apague|apagues)/,
    /call (us|now|immediately|microsoft|apple|support|the (toll[- ]free )?number)|ll[aá]m(e|enos|a) (ahora|inmediatamente|al|a soporte)/,
    /toll[- ]free|l[ií]nea gratuita|n[uú]mero gratuito/,
    /(error|c[oó]digo de error|error code)\s*[#:]?\s*(0x[0-9a-f]{4,}|dw\d+|#?\d{4,})/,
    /(firewall|registry|registro) (has been |is )?(compromised|failure|damaged|da[nñ]ad)|(your|su) (personal|banking|bank|credit card) (data|information|details) (is|are|may be) (at risk|stolen)/,
    /(pornographic|pornogr[aá]fic)\w* (spyware|virus|malware)/,
  ];
  const PHONE = /(\+?\d{1,3}[\s.-]?)?\(?\b(8(00|33|44|55|66|77|88))\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/;

  function scamTextScore(text) {
    const s = String(text || '').slice(0, 50000).toLowerCase().replace(/\s+/g, ' ');
    let score = 0;
    for (const re of SCAM_PHRASES) if (re.test(s)) score++;
    return { score, phone: PHONE.test(s) };
  }

  /**
   * Fake tech-support verdict. Text alone is never enough (legitimate support articles have phone
   * numbers and the word "virus"): the page must also be trapping the user.
   * @param {string} text  visible page text
   * @param {{ fullscreen?: boolean, keyboardLock?: boolean, pointerLock?: boolean, beforeunload?: boolean,
   *   alertLoop?: boolean, historySpam?: boolean, audio?: boolean }} [sig]  what the page is doing to trap the user
   */
  function isTechScam(text, sig = {}) {
    const { score, phone } = scamTextScore(text);
    const traps = ['fullscreen', 'keyboardLock', 'pointerLock', 'beforeunload', 'alertLoop', 'historySpam']
      .filter((k) => sig[k]).length;
    if (!phone || score < 2) return false;
    if (traps >= 1 && score >= 2) return true;
    return !!sig.audio && score >= 3;
  }

  // ---- fake browser updates ---------------------------------------------------------------------
  const FAKE_UPDATE = [
    /update (your )?(browser|chrome|edge|brave|firefox|opera|safari)\b/,
    /(chrome|browser|edge|brave|firefox|flash( player)?) (is )?(out of date|outdated|needs (to be updated|an update))/,
    /(critical|urgent|required|important) (security )?(browser |chrome |edge )?update/,
    /your (browser|chrome|edge) (version )?(is|has) (out of date|outdated|expired|not supported)/,
    /actualiz(a|ar|e) (tu|su) (navegador|chrome|edge|brave|firefox)/,
    /(navegador|chrome|edge|brave|firefox) (est[aá] )?(desactualizad|obsolet)/,
    /actualizaci[oó]n (cr[ií]tica|urgente|obligatoria|necesaria|de seguridad) (del |de su |de tu )?(navegador|chrome|edge)/,
  ];
  const VENDOR_SITES = new Set(['google.com', 'microsoft.com', 'mozilla.org', 'brave.com', 'opera.com', 'apple.com',
    'adobe.com', 'microsoftedge.com', 'chromium.org', 'firefox.com', 'windowsupdate.com', 'live.com']);

  /** @param {string} text page text (title + body) @param {string} siteKey registrable domain */
  function looksLikeFakeUpdate(text, siteKey) {
    if (VENDOR_SITES.has(String(siteKey || ''))) return false;
    const s = String(text || '').slice(0, 50000).toLowerCase().replace(/\s+/g, ' ');
    return FAKE_UPDATE.some((re) => re.test(s));
  }

  // ---- downloaded files -------------------------------------------------------------------------
  const DANGEROUS_EXT = new Set([
    'exe', 'msi', 'msix', 'msixbundle', 'appx', 'appxbundle', 'scr', 'com', 'pif', 'cpl', 'bat', 'cmd',
    'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'lnk', 'url', 'scf', 'inf', 'reg', 'jar',
    'iso', 'img', 'vhd', 'vhdx', 'dll', 'application', 'gadget', 'msc', 'chm', 'library-ms', 'search-ms',
    'settingcontent-ms', 'appref-ms', 'xll', 'dmg', 'pkg', 'command', 'sh',
    // macOS and Linux installers and programs.
    'mpkg', 'appimage', 'deb', 'rpm', 'run',
    // Office files with macros, and OneNote files: common ways to slip malware in a "document".
    'docm', 'xlsm', 'pptm', 'one',
    // Reviewed for 1.9.0 against Chromium's list of dangerous download types
    // (components/safe_browsing/…/download_file_types.asciipb, version 70) and Microsoft Threat
    // Intelligence: only types that run code or have been used in real attacks, not every type the
    // browser warns about (plain .xml, .eml or certificates would make "Ask" pop up for ordinary files).
    // Office templates and add-ins with macros, Access databases.
    'dotm', 'xltm', 'xlam', 'ppam', 'potm', 'ppsm', 'sldm', 'accdb', 'accde', 'mdb', 'mde',
    // Windows installers, patches and app installers (App Installer abuse, Dec. 2023); ActiveX, XAML
    // browser apps and Java Web Start.
    'msp', 'mst', 'appinstaller', 'ocx', 'xbap', 'jnlp',
    // Scripts: Windows Script and scriptlets (run by regsvr32), PowerShell console and format files,
    // Python.
    'ws', 'wsc', 'sct', 'vb', 'vbscript', 'ps1xml', 'psc1', 'py', 'pyw', 'pyz', 'pyzw',
    // Remote Desktop connections that hand your computer to someone else's server (campaigns since
    // Oct. 2024), troubleshooting packs, Excel web queries and SYLK files used in phishing.
    'rdp', 'diagcab', 'diagcfg', 'diagpkg', 'iqy', 'slk',
    // macOS scripts, Automator workflows, configuration profiles and signed archives; Linux launchers;
    // Android apps (they install on ChromeOS).
    'applescript', 'scpt', 'scptd', 'workflow', 'action', 'mobileconfig', 'xip', 'desktop', 'apk',
  ]);
  const ARCHIVE_EXT = new Set(['zip', 'rar', '7z', 'cab', 'gz', 'tar', 'tgz', 'xz', 'bz2', 'arj', 'ace']);
  const DECOY_EXT = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'jpg', 'jpeg', 'png',
    'gif', 'bmp', 'webp', 'mp3', 'mp4', 'avi', 'mkv', 'mov', 'wav', 'csv', 'html', 'htm', 'odt', 'zip', 'rar']);

  function baseName(name) {
    return String(name || '').split(/[\\/]/).pop().trim().replace(/[\s.]+$/, '');
  }

  /**
   * @returns {{ ext: string, dangerous: boolean, archive: boolean, doubleExt: boolean }}
   */
  function classifyFile(name) {
    const base = baseName(name).toLowerCase().replace(/[‎‏‪-‮⁦-⁩]/g, '');
    const parts = base.split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1] : '';
    const prev = parts.length > 2 ? parts[parts.length - 2] : '';
    const dangerous = DANGEROUS_EXT.has(ext);
    // "invoice.pdf.exe", "photo.jpg      .scr", or a right-to-left override hiding the real type.
    const rlo = /[‮‭]/.test(String(name || ''));
    const doubleExt = dangerous && (DECOY_EXT.has(prev.trim()) || rlo);
    return { ext, dangerous, archive: ARCHIVE_EXT.has(ext), doubleExt };
  }

  /** "Ask before downloading": only programs (default), every file, or never. */
  const DOWNLOAD_ASK = Object.freeze(['programs', 'all', 'never']);

  /**
   * What to do with a download: a block reason (stopped, the page shows a notice with "Download
   * anyway"), 'ask' (the user is asked first), or null to let it through.
   * Disguised files, programs made inside the page and fake updates are blocked whatever `ask` is.
   * @param {object} p
   * @param {string} p.name      file name chosen by the browser
   * @param {string} p.url       download URL
   * @param {boolean} p.fromPage the download came from a web page (not typed / a bookmark)
   * @param {boolean} p.clicked  the user clicked on that site shortly before
   * @param {boolean} p.fakeUpdatePage that page looks like a fake "update your browser" page
   * @param {string} [p.ask]     'programs' (default), 'all' or 'never'
   * @param {boolean} [p.fakeUpdate] "Fake browser updates" is on (default true)
   * @returns {string|null}
   */
  function decideDownload({ name, url, fromPage, clicked, fakeUpdatePage, ask = 'programs', fakeUpdate = true }) {
    const f = classifyFile(name);
    const scheme = schemeOf(url);
    if (f.doubleExt) return 'double-extension';
    if (f.dangerous && (scheme === 'blob' || scheme === 'data')) return 'html-smuggling';
    if (fakeUpdate && fakeUpdatePage && (f.dangerous || f.archive)) return 'fake-update';
    if (ask === 'all' || (ask !== 'never' && f.dangerous)) return 'ask';
    // "Never ask": programs that start by themselves are still stopped.
    if (f.dangerous && fromPage && !clicked) return 'download-no-click';
    return null;
  }

  G.__oakSafety = Object.freeze({
    normalizeCommand, isDangerousCommand, looksLikeCommandLure, isDangerousScheme, schemeOf, scamTextScore, isTechScam,
    looksLikeFakeUpdate, classifyFile, decideDownload, DOWNLOAD_ASK, baseName, DANGEROUS_SCHEMES, DANGEROUS_EXT,
  });
})();
