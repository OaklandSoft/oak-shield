# Publicar OakShield en las tiendas

Todo lo necesario para enviar OakShield a la **Chrome Web Store** y a **Microsoft Edge Add-ons**:
el paquete, los textos para copiar en cada campo (en inglés y español) y las imágenes.

## 1. Preparar el paquete

```sh
npm test            # pruebas unitarias
npm run test:e2e    # pruebas en Chromium con la extensión cargada
npm run package     # dist/oakshield-<versión>.zip
```

`npm run package` regenera los guards, comprueba la versión (manifest = package.json), que no haya
`key` ni `update_url` en el manifest y que las listas apunten a la release pública, y escribe el zip
con su SHA-256. El mismo commit da siempre el mismo zip.

Las imágenes se regeneran con `npm run screenshots` y luego `npm run store-images`. Este último
hace primero las capturas con OakShield en español (`docs/store/shots/es/`) y deja todo en
`docs/store/images/`.

## 2. Datos generales (las dos tiendas)

| Campo | Valor |
|---|---|
| Nombre | Sale del manifest: `OakShield by OaklandSoft – Popup & Malware Blocker` |
| Resumen corto | Sale del manifest (`extDescription`, máx. 132 caracteres) |
| Idiomas | Inglés (predeterminado) y español |
| Categoría | Chrome: **Privacy & Security**. Edge: la más cercana que ofrezca (**Productivity** si no hay de seguridad) |
| Sitio web | `https://github.com/OaklandSoft/oak-shield` |
| Soporte | `https://github.com/OaklandSoft/oak-shield/issues` |
| Política de privacidad | `https://github.com/OaklandSoft/oak-shield/blob/main/PRIVACY.md` |
| Visibilidad inicial | **No listada** (solo con enlace); pasar a pública tras comprobar la versión de la tienda |
| Precio | Gratis, sin compras dentro |

## 3. Descripción

### Inglés

```text
Pop-ups you never asked for. An "I'm not a robot" check that asks you to paste a command into Windows. A download that starts on its own. A page that imitates your bank. These tricks show up on all kinds of sites, including legitimate ones with a malicious ad or a hacked page.

OakShield stops them before they reach you. What you choose to open, opens. What a page tries to do behind your back doesn't.

WHAT IT DOES
• Pop-ups and redirects: blocks pop-ups, pop-unders and tab-under redirects you did not ask for.
• Malware and phishing lists: over 500,000 dangerous domains are stopped before the page loads, with a clear warning page. The lists are updated every 6 hours.
• Anti-malware: stops ClickFix attacks (fake CAPTCHAs that make you paste commands), dangerous downloads, fake browser updates and fake tech-support pages.
• Anti-phishing: warns you on look-alike sites that imitate well-known brands.
• Cleanup: hides boxes from aggressive ad networks and removes overlays that lock the page or the scroll.
• Connections: upgrades sites to HTTPS and can hide your local IP address from WebRTC.
• Your own block list: block any site with one click.
• Optional PIN: keeps the settings safe from other people using the same computer.

PROTECTION MODES
Choose a mode for each site from the toolbar icon, or change the default mode in Settings:
• Smart (default): blocks everything a page opens on its own. Pop-ups and links you open with your own click still open, so sites keep working as usual.
• Strict: also blocks pop-ups from the same site that were not started by a button or link.
• Ask: the strongest. Every new tab or window is held, even the ones from your own clicks, and OakShield asks you first. Middle-click or Ctrl+click on a link opens it directly.
• Off: no pop-up blocking on that site.
For maximum protection, set Ask as the default mode in Settings. The malware, phishing and download protections work in every mode.

PRIVACY
• No account, no analytics, no tracking, no ads.
• Everything runs in your browser. Nothing about you or the pages you visit is ever sent.
• The only download OakShield makes on its own is its signed block lists, from its public GitHub page. You can turn it off.

OPEN SOURCE
OakShield is free software (GPL-3.0-or-later) by OaklandSoft. The code, how each protection works and the privacy policy are public: https://github.com/OaklandSoft/oak-shield
```

### Español

```text
Ventanas que no pediste. Una casilla de "no soy un robot" que te pide pegar un comando en Windows. Una descarga que empieza sola. Una página que imita a tu banco. Estas trampas aparecen en todo tipo de sitios, también en páginas legítimas con un anuncio malicioso o una web hackeada.

OakShield las detiene antes de que lleguen a ti. Lo que tú decides abrir, se abre. Lo que una página intenta hacer a tus espaldas, no.

QUÉ HACE
• Pop-ups y redirecciones: bloquea pop-ups, pop-unders y redirecciones de pestaña que no pediste.
• Listas de malware y phishing: más de 500 000 dominios peligrosos se detienen antes de cargar la página, con una página de aviso clara. Las listas se actualizan cada 6 horas.
• Anti-malware: frena ataques ClickFix (falsos CAPTCHA que te hacen pegar comandos), descargas peligrosas, falsas actualizaciones del navegador y páginas de falso soporte técnico.
• Anti-phishing: te avisa en sitios que imitan a marcas conocidas.
• Limpieza: oculta recuadros de redes de anuncios agresivos y quita capas que bloquean la página o el desplazamiento.
• Conexiones: cambia los sitios a HTTPS y puede ocultar tu IP local a WebRTC.
• Tu propia lista: bloquea cualquier sitio con un clic.
• PIN opcional: protege los ajustes de otras personas que usen la misma computadora.

MODOS DE PROTECCIÓN
Elige un modo para cada sitio desde el icono de la barra, o cambia el modo por defecto en los Ajustes:
• Inteligente (predeterminado): bloquea todo lo que la página abre por su cuenta. Los pop-ups y enlaces que abres con tu propio clic se abren, así los sitios siguen funcionando con normalidad.
• Estricto: además bloquea los pop-ups del mismo sitio que no salen de un botón o enlace.
• Preguntar: el más fuerte. Retiene cada pestaña o ventana nueva, incluso las que abres con tu clic, y OakShield te pregunta primero. Con clic central o Ctrl+clic en un enlace se abre directamente.
• Apagado: no bloquea pop-ups en ese sitio.
Para la máxima protección, elige Preguntar como modo por defecto en los Ajustes. Las protecciones contra malware, phishing y descargas funcionan en todos los modos.

PRIVACIDAD
• Sin cuentas, sin analíticas, sin rastreo y sin anuncios.
• Todo funciona en tu navegador. Nunca se envía nada sobre ti ni sobre las páginas que visitas.
• Lo único que OakShield descarga por su cuenta son sus listas de bloqueo firmadas, desde su página pública de GitHub. Puedes desactivarlo.

CÓDIGO ABIERTO
OakShield es software libre (GPL-3.0-or-later) de OaklandSoft. El código, cómo funciona cada protección y la política de privacidad son públicos: https://github.com/OaklandSoft/oak-shield
```

## 4. Prácticas de privacidad (Chrome Web Store → pestaña "Privacy")

### Propósito único

```text
OakShield protects the user while browsing: it blocks unwanted pop-ups and redirects, and stops malicious pages, scams and dangerous downloads (malware, phishing, ClickFix). Every feature serves that single purpose of protecting the user from what web pages try to do without their consent.
```

### Justificación de permisos

| Permiso | Texto |
|---|---|
| `storage` | `Stores the user's settings (modes per site, allowed destinations, their own block list) locally, and the per-tab list of what was blocked while the browser is open. Nothing is synced or sent.` |
| `scripting` | `Registers the page guards that stop pop-ups, redirects and ClickFix according to the mode the user chose for each site, injects the "Remove overlay" tool only when the user presses it in the toolbar popup, and runs the local WebRTC check in an open web page only when the user presses "Check" in the settings.` |
| `webNavigation` | `Sees new tabs and navigations so OakShield can close pop-ups and undo redirects a page opened without a real click. This backstop works even when a page tries to bypass the in-page guard.` |
| `declarativeNetRequest` | `Blocks known malware and phishing domains and aggressive ad servers with the browser's own rule engine (the page is replaced by OakShield's warning page), applies the user's own block list, and upgrades connections to HTTPS.` |
| `webRequest` | `Observe-only (no blocking): remembers, per tab, which address a block list stopped or an HTTPS upgrade changed, so the warning page and the toolbar popup can show it and let the user continue if they choose.` |
| `downloads` | `Cancels dangerous downloads (executables that start without a click, HTML smuggling, disguised double extensions, fake browser updates) before anything is saved, and lets the user download anyway.` |
| `alarms` | `Checks every 6 hours for newer signed block lists (data only, no code) from the project's public GitHub page. The user can turn it off.` |
| `privacy` (opcional) | `Requested only when the user turns on "Hide my local IP from WebRTC", to set the WebRTC IP handling policy. It is given back when the user turns the option off.` |
| Acceso a sitios (`<all_urls>`) | `Pop-ups, malicious redirects, fake CAPTCHAs (ClickFix) and scam pages appear on any site, including legitimate sites with a malicious ad or a hacked page. The guards have to run on every page to stop them before they act. Page content is processed locally only; nothing is collected or sent.` |

### ¿Código remoto?

**No, no uso código remoto.** Si piden explicación:

```text
All code is included in the package. OakShield only downloads data: signed block lists of domains (verified with ECDSA P-256 before use) that become declarativeNetRequest rules. No downloaded content is ever executed.
```

### Uso de datos

- No marcar **ninguna** categoría de datos (no se recoge nada).
- Marcar las tres certificaciones: no se venden ni transfieren datos a terceros fuera de los casos
  permitidos; no se usan para fines ajenos al propósito único; no se usan para determinar
  solvencia ni para préstamos.

## 5. Notas para quien revisa

Chrome: campo "Additional instructions" (máx. 500 caracteres):

```text
Modes are chosen per site in the toolbar popup (reload after changing):
- Smart (default): blocks pop-ups and redirects a page opens on its own. A pop-up you click still opens (by design).
- Strict: also blocks same-site pop-ups not started by a button or link.
- Ask: holds every new tab, even from your clicks, and asks first.
- Off: no pop-up blocking on that site.
Test on https://testpages.kzar.co.uk/popups/ with the automatic and delayed pop-ups. No account needed; nothing is sent.
```

Versión larga, para Edge o si piden más detalles:

```text
No account or setup is needed. To see OakShield work:
1. Open https://testpages.kzar.co.uk/popups/ and use the buttons that open pop-ups automatically or after a delay: they are blocked and a small notice appears in the top-right corner. A pop-up opened by a real click is allowed.
2. Click the OakShield icon in the toolbar: it shows what was blocked and the mode for the site (Smart by default). Set it to Ask and reload: every new tab, even from your own clicks, is held and OakShield asks first.
3. Open the settings (gear icon in the popup) to see every protection, the block lists and the privacy options.
OakShield sends no data. Its only network request is the download of its signed block lists from https://github.com/OaklandSoft/oak-shield/releases/tag/lists. The full source code is public at https://github.com/OaklandSoft/oak-shield.
```

## 6. Imágenes

Generadas por `npm run store-images` en `docs/store/images/`:

| Archivo | Tamaño | Dónde |
|---|---|---|
| `en/screenshot-1.png` … `en/screenshot-5.png` | 1280×800 | Capturas (Chrome y Edge), idioma inglés |
| `es/screenshot-1.png` … `es/screenshot-5.png` | 1280×800 | Capturas, idioma español (OakShield en español) |
| `en/promo-small.png`, `es/promo-small.png` | 440×280 | Chrome: imagen promocional pequeña; Edge: mosaico pequeño |
| `en/promo-marquee.png`, `es/promo-marquee.png` | 1400×560 | Chrome: imagen de marquesina; Edge: mosaico grande (opcional) |
| `logo-300.png` | 300×300 | Edge: logotipo de la extensión |
| `extension/icons/icon-128.png` | 128×128 | Chrome: icono de la tienda |

## 7. Edge: términos de búsqueda

Hasta 7, cada uno corto:

```text
popup blocker, malware, phishing, ClickFix, ad blocker, security, privacy
```

## 8. Lista antes de enviar

- [ ] Pruebas manuales en Brave y Edge (lista en [MANUAL-TESTS.md](../MANUAL-TESTS.md)).
- [ ] `npm test` y `npm run test:e2e` en verde.
- [ ] `npm run package` sin errores; guardar el SHA-256 que imprime.
- [ ] Cuenta de desarrollador de Chrome (pago único) y de Microsoft Partner Center a nombre de
      OaklandSoft, con la verificación que pida cada una.
- [ ] Subir el zip, rellenar los campos de este documento y las imágenes.
- [ ] Publicar como **no listada**; instalar desde la tienda y comprobar que funciona.
- [ ] Pasar a **pública**.
