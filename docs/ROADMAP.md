# OakShield – hoja de ruta

## Hecho (versión 1.6.0)
- **Fase 1** – bloqueo de pop-ups en dos capas (guard de página + guard de fondo), popup con modo
  por sitio y registro de bloqueos.
- **Fase 2** – redirecciones en la misma pestaña (Navigation API), tab-under, capas invisibles, truco
  "/go" (pop-up del mismo sitio que salta a otro); aviso en la página con "Permitir una vez" /
  "Permitir siempre este destino", agrupado y con reglas de silencio.
- **Extras** – botón "Quitar capa y desbloquear scroll", retirada automática de capas trampa tras un
  bloqueo, modo **Preguntar** (retiene todo, también lo que pulsa el usuario, y pregunta).

- **Fase 1 (0.2.6)** – página de configuración (`options/`): modo por defecto y de avisos, sitios con
  modo propio (añadir/cambiar/quitar), sitios silenciados, destinos permitidos de todos los sitios,
  estado del acceso a archivos locales, exportar/importar JSON validado (en el fondo) y restablecer;
  botón ⚙ en el popup.
- **Fase 2 (0.2.7)** – listas de red con `declarativeNetRequest`: rulesets estáticos `malware`
  (malware + phishing) y `ads` (pop-under/anuncios agresivos), generados con `npm run lists`;
  página de aviso propia con "Volver" y "Continuar bajo mi riesgo" (regla de sesión); cubre
  redirecciones automáticas sin clic; interruptores y excepciones de sesión en la configuración.
  Las fuentes cambiaron en 0.2.22 (ver decisiones).
- **Fase 3 (0.2.8)** – anti-malware: ClickFix (copias por script de comandos peligrosos →
  aviso en el portapapeles), descargas peligrosas (sin clic, blob:/data:, doble extensión → se
  cancelan con "Descargar de todos modos"), protocolos peligrosos (enlaces, scripts, marcos),
  falso soporte técnico (deshace pantalla completa/teclado/beforeunload/audio y ofrece salir),
  falsas actualizaciones (al descargar desde páginas "actualiza tu navegador") y bloqueo de
  solicitudes de notificaciones (con lista de sitios permitidos). Interruptores en la configuración.
- **Fase 4 (0.2.9)** – anti-phishing local: dominios que imitan ~75 marcas (homoglifos y punycode,
  la marca real dentro de otro dominio, marca + palabras de phishing, erratas de una letra). Las
  imitaciones claras avisan al cargar; las dudosas, al enfocar un campo de contraseña. Aviso con
  "Salir de esta página", "Cerrar" y "Confío en este sitio" (lista editable en la configuración).
- **Fase 5 (0.2.10)** – limpieza: se ocultan los recuadros de redes de anuncios agresivas
  (ExoClick, A-ADS, JuicyAds, MGID, Adsterra…) en todos los sitios salvo los que están en Apagado;
  casilla "Quitar capas automáticamente en este sitio" en el popup (muros anti-bloqueador, scroll
  bloqueado), con lista editable en la configuración.
- **Fase 6 (0.2.11)** – conexiones: las páginas `http://` se cargan con `https://` (activado por
  defecto); si el sitio no tiene versión segura, aviso con "Continuar con HTTP" (excepción hasta
  cerrar el navegador) y excepciones permanentes en la configuración. Interruptor "Ocultar mi IP
  local a WebRTC" (apagado por defecto; pide el permiso opcional "privacy" al activarlo).
- **Fase 7 (0.2.12)** – PIN opcional (sección "PIN" de la configuración): protege todos los cambios
  de ajustes y "Continuar" en la página de aviso; se pide en un diálogo de la propia extensión
  (popup, configuración, aviso) y desbloquea 5 minutos. PBKDF2-SHA256 con 600 000 iteraciones y
  sal aleatoria, bloqueo de 30 s tras 5 fallos que se duplica (máx. 1 h) y código de recuperación
  mostrado una sola vez.
- **Fase 8 (0.2.13)** – centro de navegación segura (`center/`, enlazado desde la configuración):
  estado de las protecciones de OakShield, guía paso a paso del DNS seguro en Brave y Edge
  (AdGuard DNS recomendado, Quad9 alternativa, botones de copiar y de abrir la página de ajustes)
  y ajustes recomendados de cada navegador.
- **Fase 9 (0.2.14)** – revisión de seguridad: protección anti-clickjacking del aviso, ajustes
  validados también al leerlos, diálogo del PIN sin `innerHTML`, README con tabla de permisos y
  privacidad. Detalle en "Decisiones tomadas".
- **0.2.15** – nota en el centro: las direcciones DNS no se abren en una pestaña; se pegan en el
  ajuste de DNS seguro del navegador.
- **0.2.16** – lista de bloqueo propia ("Bloquear este sitio" en el popup, gestionable en
  Configuración → Protección), enlaces "Reportar" a formularios oficiales y "¿Es un error?" en la
  página de aviso; diseño sin franjas de color arriba y con el logo centrado.
- **0.2.17** – página de aviso con color según la gravedad: rojo (malware/phishing), ámbar (anuncios,
  sin HTTPS) y neutro (tu lista); fondo teñido, borde completo y "!" en el escudo.
- **0.2.18** – configuración: cada lista muestra sus fuentes y la fecha de actualización (sin calcular
  antigüedad ni avisar de listas viejas, por decisión del proyecto). Listas actualizadas el 12/12/2026
  con URLhaus incluida (con una clave de abuse.ch que nunca estuvo en el repo).
- **0.2.19–0.2.21** – se probó un cambio rápido por sitio (menú del icono y `Alt+Shift+O`) y se quitó:
  otros bloqueadores no lo tienen y el botón "Apagado" del popup basta.
- **0.2.22** – fuentes de la lista de malware/phishing: fuera URLhaus (sus condiciones no permiten
  redistribuir), entran PhishDestroy y ShadowWhisperer Malware; filtro de popularidad con revisión a
  mano para no romper sitios populares; "¿Es un error?" lleva al formulario de la lista que bloqueó.
  ~520 000 dominios en 54 reglas (~15 MB).
- **0.2.23** – arreglo: las cargas en un marco con nombre de la propia página (`window.open(url,
  "nombre")`, `document.open` con 3 argumentos, formularios y enlaces con `target="nombre"`) ya no
  se tratan como pop-ups. Era el fallo del menú de la cuenta de Google (punto 10).
- **0.2.24** – el aviso que ClickFix deja en el portapapeles sale en el idioma de la extensión (antes
  seguía el idioma preferido de las webs, y en un Brave en español con webs en inglés salía en
  inglés). El fondo añade `content/flags/lang-es.js` antes del guard cuando la interfaz es española.
- **0.2.25** – icono nuevo: la hoja del escudo es ahora la "hoja-circuito" de OaklandSoft (nervios
  como pistas que terminan en nodos y tallo con conector). El maestro sigue en
  `assets/logo/oak-a-verde-hoja.svg`; el logo de la organización está en
  `assets/logo/oaklandsoft-hoja-circuito.svg`.
- **0.2.26** – el logo de la cabecera del popup toma el color del modo del sitio, igual que el icono de
  la barra (verde Inteligente, ámbar Estricto, morado Preguntar, gris Apagado) y cambia al pulsar
  otro modo. `npm run icons` genera también `icons/state/*-64.png` para que se vea nítido.
- **0.2.27** – licencia: GPL-3.0-or-later (`LICENSE`), con términos adicionales de marca y origen y
  la exención de garantía en `NOTICE.md`, política de marca en `TRADEMARKS.md` y guía de
  contribución con DCO en `CONTRIBUTING.md`. Cada archivo de código lleva la cabecera SPDX (también
  los bundles de `generated/`). Sin cambios de funcionamiento.
- **0.2.28** – nombre "OakShield by OaklandSoft – Popup & Malware Blocker" y `homepage_url` al repositorio
  de la organización (github.com/OaklandSoft/oak-shield). Primera versión del repositorio público.
- **0.2.29** – actualización diaria de las listas (punto 11): la Action `lists.yml` publica cada día
  en la release `lists` el índice firmado, las listas completas y los parches de 14 días; la
  extensión descarga solo los cambios, verifica firma y huellas y aplica las listas como reglas
  dinámicas (las incluidas quedan de respaldo). En Configuración: "Actualizar listas
  automáticamente" (activado, con PIN), "Buscar actualizaciones ahora" con barra de progreso y la
  fecha de la última comprobación. Permiso nuevo `alarms`. El generador repara líneas como
  `0.0.0.0forum.cryptonight.net` (se queda el dominio) y las listas incluidas se regeneraron.
- **0.2.30** – las listas se publican cada 6 horas (00:17, 06:17, 12:17 y 18:17 UTC) en vez de una
  vez al día, y la extensión comprueba también cada 6 horas (y al arrancar si la última comprobación
  buena tiene más de 6 horas). La alarma de 12 horas de la 0.2.29 se sustituye sola.
- **0.2.31** – presentación más seria y general: la introducción del README (inglés y español) habla
  de trampas que aparecen en todo tipo de sitios; las capturas usan un periódico local ficticio
  (`maple-harbor-times.example`), y la de Configuración muestra la
  actualización de listas. Captura nueva de ClickFix (`clickfix.png`): una falsa casilla de "no soy
  un robot" en una panadería ficticia, con el aviso "Dangerous command blocked", marcadores numerados
  y una franja que explica la trampa (el comando tachado y lo que se pegaría en su lugar, leído del
  portapapeles real). En el README va en su propia sección: primero la trampa, luego la imagen y
  después lo que hizo OakShield. El texto de ayuda de
  "Limpieza" ya no menciona tipos de sitios.
- **1.0.0** – material para publicar en la Chrome Web Store y Microsoft Edge Add-ons:
  `npm run package` (zip de `extension/` en `dist/`, con comprobaciones de versión, `key`,
  `update_url` y la URL de las listas; el mismo commit da siempre el mismo zip y su SHA-256),
  política de privacidad (`PRIVACY.md` y `PRIVACY.es.md`), guía y textos de la ficha en
  `docs/store/README.md` (descripción en inglés y español, propósito único, justificación de cada
  permiso, notas para quien revisa) e imágenes de tienda con `npm run store-images` (capturas de
  1280×800 en inglés y en español, estas con OakShield en español, mosaicos de 440×280 y 1400×560 y logo de 300×300 para Edge). Sin cambios de
  funcionamiento.
- **1.0.1** – WebRTC: explicación breve de qué es en la configuración y botón **Comprobar**, que dice
  en palabras claras qué puede ver una web ("✓ Protegido" o "⚠ Sin proteger: … conexiones de red /
  tus direcciones IP") y en qué sitio se comprobó. La prueba se hace en la pestaña web usada más
  recientemente (mundo aislado de OakShield, sin servidor, no sale nada del equipo), porque el
  navegador no aplica el ajuste de WebRTC a las páginas de la propia extensión. Sin pestaña web
  abierta, pide abrir una. Si sale protegido con el interruptor apagado, dice "✓ Protegido por tu
  navegador" (el ajuste propio de Brave, por ejemplo). browserleaks no servía para verlo: el navegador ya disfraza las IP locales
  como `…local`.
- **1.1.0** – desde esta versión, las novedades suben el segundo número y los arreglos el tercero.
  - **Quitar capas automáticamente avisa y deja deshacer**: en los sitios elegidos vigila mientras la
    página está abierta (ya no se detiene en el primer clic) y cada capa que quita sale en el aviso
    de la página, "Capa flotante quitada", con **Mostrarla** (vuelve como estaba y no se toca más en
    esa página; su bloqueo del scroll también se respeta) y **Permitir en este sitio** (desactiva la
    opción para el sitio y devuelve todas las capas quitadas en la página; con PIN no se ofrece).
    Cerrar el aviso no silencia nada; con "Avisos en la página: ninguno" se quita igual y queda en
    el registro. Como mucho 20 avisos por página y un barrido cada 200 ms.
  - **Arreglo**: las capas que la página muestra quitando el atributo `hidden` (popupcheck.com) no
    se detectaban; ahora la vigilancia también mira ese atributo (también tras el botón manual).
  - **Robustez**: al cambiar un modo o un ajuste, las protecciones se actualizan sin quitarlas antes
    (`updateContentScripts`; primero las nuevas, al final las que sobran). Antes había unos
    milisegundos sin protección de página; una prueba e2e lo comprueba sondeando el registro.
- **1.2.0** – sección **Acerca de** en la configuración (último elemento del menú; el número de
  versión de arriba también lleva a ella): nombre, versión, © OaklandSoft, proyecto original, un
  recuadro "¿Vas a publicar tu propia versión?" con los tres requisitos (otro nombre y logo,
  conservar "Basado en OakShield de OaklandSoft" con el enlace, copyright y misma licencia), aviso
  de licencia GPL y de ausencia de garantía, texto completo de la licencia incluido en la extensión
  (`extension/legal/LICENSE.txt`, copia exacta de `LICENSE`), enlaces al código, NOTICE, marcas,
  privacidad, reportes y contacto, y créditos de las listas con sus licencias (EasyList, CC BY-SA
  3.0). Son los "avisos legales apropiados" de la sección 5(d) de la GPL; NOTICE.md añade el término
  3 (sección 7(b)): una versión modificada que se distribuya debe seguir mostrándolos y decir
  "Basado en OakShield de OaklandSoft" con enlace al proyecto original.
- **1.3.0** – sección **Novedades** en la configuración (antes de "Acerca de"): la versión que
  tienes y las últimas 5 versiones, de la más nueva a la más antigua, con fecha y cambios agrupados
  en Añadido / Cambiado / Corregido (frases cortas para el usuario; el detalle sigue en
  `CHANGELOG.md`, enlazado al final). Las notas van dentro de la extensión
  (`options/news-data.js` + `_locales`): no se descarga nada. Tras una actualización real
  (`runtime.onInstalled` con `reason: update` y otra versión anterior; no al instalar ni al recargar
  la misma versión) el popup muestra "Actualizado a la X · Ver novedades" y el menú un punto verde
  junto a Novedades; se quitan al abrir la sección o a los 7 días (`background/news-core.js`, puro).
  No es un ajuste: sin PIN, fuera de las copias. Sin pestaña automática ni notificaciones (pedirían
  un permiso). Una prueba unitaria falla si la versión del manifest no tiene entrada en Novedades
  ni en los dos changelog.
  - **Pestañas en la configuración**: cada apartado del menú es una pestaña con su propia dirección
    (`#general`, `#pin`, `#news`…; sin dirección o con una desconocida, General), así que los enlaces,
    atrás/adelante y "Ver novedades" del popup llevan a la pestaña correcta. La activa se marca en el
    menú con fondo y negrita (sin barra lateral), con `aria-current` y en el título de la pestaña del
    navegador (`options/tabs.js`). El **Centro de navegación segura** pasa a ser una pestaña más
    (`options/center-section.js`, su estado sale del mismo `oak:getOptions` que el resto);
    `center/center.html` solo redirige a `options.html#center` y ya no puede enviar mensajes de ajustes.
    Arreglo en las pruebas: `h.setSiteModes` espera también a las exclusiones del guard por defecto
    (al apagar un sitio solo cambian sus `excludeMatches`, con el mismo id), que hacía fallar a veces
    "off mode: the site may open popups".
- **1.4.0** – **Centro: Google Chrome y otros navegadores Chromium**. Guía propia de Chrome (DNS
  seguro en `chrome://settings/security`, Navegación segura mejorada o estándar, "Usar siempre
  conexiones seguras", actualizaciones) y una guía general para el resto (Opera, Vivaldi…) sin rutas
  de menú exactas: buscar "DNS" o "seguridad" en la configuración. La detección pasa a
  `options/browser-detect.js` (pura, `browser-detect.test.mjs`): Brave por `navigator.brave`, Edge,
  Opera (guía general) y Chrome por las marcas de `userAgentData`; si no lo sabe (Chromium, Vivaldi,
  que se hace pasar por Chromium) muestra la guía general en vez de la de Brave.
  **Arreglo en Microsoft Edge**: las pestañas que abren la página de nueva pestaña y las tiendas
  de extensiones ya no se cierran. Lógica en `background/protected-pages.js` y `tab-guard.js`;
  pruebas en `protected-pages.test.mjs` y `protected-opener.test.mjs`. Además `update.test.mjs`:
  una actualización conserva todos los ajustes.
- **1.4.1** – Arreglo: en casos poco frecuentes una pestaña podía recargarse en bucle tras un
  bloqueo. Prueba: `revert-loop.test.mjs`. La página `protected-opener.html` del laboratorio solo
  acepta destinos de su lista (avisos de CodeQL).
- **1.5.0** – **Reportar un sitio a OakShield**. "Reportar…" del popup abre otra pantalla (← Volver):
  primero "¿A quién quieres avisar?" (Google phishing, Google malware, Microsoft y OakShield el último,
  sin nada marcado; el botón se activa al elegir). Google/Microsoft siguen como antes (formulario
  oficial + dirección copiada). OakShield pasa a "¿Qué pasa con este sitio?" (peligroso / seguro
  bloqueado por error), muestra lo único que llega (nombre del sitio, la elección y la versión) y
  abre el formulario de GitHub `5-report-dangerous.yml` o `6-report-safe.yml` con el nombre escrito
  con `[.]` (`oakReportUrl` en `ui/report.js`, sin `labels` en la dirección: daría 404). No se ofrece
  para IPs ni localhost (`reportDomain`). "¿Es un error?" de la página de aviso lleva al formulario
  de OakShield si el sitio lo bloqueó la revisión (`src=oakshield-review`). "Revisión de OakShield" en
  Ajustes → Protección y en Acerca de. `review-domains.mjs` acepta los nombres con `[.]`. Pruebas:
  `report.test.mjs`, `review-domains.test.mjs`, e2e en `userlist.test.mjs` y `lists.test.mjs`.
- **1.6.0** – Aviso ante páginas de verificación falsas que piden ejecutar un comando (lógica en
  `shared/safety.js` y `content/isolated.js`; desde ese momento se sustituye lo que copie la página en
  toda la pestaña). Más comandos peligrosos reconocidos en Mac. Aviso en las páginas oficiales de
  Microsoft, Google y GitHub donde se escribe un código para conectar un dispositivo
  (`shared/lookalike.js`, `background/phishing.js`). La fuente CERT Polska ya tiene nombre en Ajustes
  y Acerca de, y su "¿Es un error?" lleva al formulario de OakShield. Pruebas: `safety.test.mjs`,
  `lookalike.test.mjs`, `report.test.mjs`, e2e en `malware.test.mjs` y `devicecode.test.mjs`;
  laboratorio `clickfix-lure.html` y `run-guide.html`.
- **CERT Polska en las listas** (19/12/2026, antes de publicar la 1.6.0): ~100 000 dominios nuevos
  (`certpl` en `build-lists.mjs`, después de ShadowWhisperer). Política de uso: cualquier propósito,
  también comercial; atribución opcional, sin sugerir respaldo. Quien tenga la 1.5.0 ve "certpl" en
  Ajustes y su "¿Es un error?" va a Phishing.Database hasta actualizar a la 1.6.0.

## Pendiente, en este orden

### ~~1. Página de configuración (`options_page`)~~ ✅ hecha en 0.2.6
- General: modo por defecto, modo de avisos.
- Sitios: lista de sitios con modo propio (cambiar/quitar) y sitios silenciados (reactivar).
- Destinos permitidos de todos los sitios (borrar).
- Archivos locales: estado de `chrome.extension.isAllowedFileSchemeAccess()` y cómo activarlo.
- Copia de seguridad: exportar / importar JSON (validando todo lo importado), restablecer.
- Enlace ⚙ desde el popup; huecos para las secciones de las fases siguientes.

### ~~2. Listas de red (`declarativeNetRequest`)~~ ✅ hecha en 0.2.7
- Rulesets estáticos: malware/phishing + lista reducida de dominios de pop-under/anuncios agresivos.
- Script de generación desde listas con licencia compatible (deduplicar, respetar límites de reglas).
- Bloqueo de página principal → página de aviso propia con "Volver" y "Continuar bajo mi riesgo"
  (excepción temporal de sesión). Cubre las redirecciones automáticas sin clic.
- Interruptores en la configuración. Las listas se actualizan con las versiones de la extensión.

### ~~3. Anti-malware~~ ✅ hecha en 0.2.8
- **ClickFix**: interceptar en el mundo de la página escrituras al portapapeles
  (`clipboard.writeText`, `execCommand('copy')`, `setData`) con comandos peligrosos (powershell,
  mshta, `cmd /c`, iex/Invoke-Expression, `-enc`, rundll32, certutil, regsvr32, bitsadmin,
  `curl|iex`) → bloquear, sustituir por un aviso y notificar.
- **Descargas peligrosas** (permiso `downloads`): ejecutables/scripts (.exe .msi .scr .js .vbs .hta
  .lnk .iso .img .bat .cmd .ps1, dobles extensiones) sin clic o desde `blob:`/`data:` (HTML
  smuggling) → pausar/cancelar y avisar, con opción de permitir.
- **Protocolos peligrosos** (ms-msdt:, search-ms:, ms-officecmd:, ms-appinstaller:…) desde sitios no
  confiables, también en la misma pestaña e iframes.
- **Falso soporte técnico**: pantalla completa forzada + bloqueo de teclado + bucles de
  `beforeunload` + audio + textos tipo "Windows Defender"/teléfono → salir, bloquear, avisar.
- **Falsas actualizaciones** ("actualiza tu navegador" que lleva a una descarga): heurística + aviso.
- **Notificaciones push abusivas**: denegar `Notification.requestPermission` /
  `PushManager.subscribe` salvo sitios permitidos (`contentSettings` por sitio).

### ~~4. Anti-phishing (todo local)~~ ✅ hecha en 0.2.9
- Dominios que imitan marcas (homoglifos, punycode, distancia de edición contra una lista incluida).
- Aviso al escribir una contraseña en un dominio sospechoso.

### ~~5. Limpieza cosmética~~ ✅ hecha en 0.2.10
- Ocultado de anuncios con un subconjunto de listas cosméticas de redes de anuncios agresivos.
- Quitar automáticamente muros anti-bloqueador y capas que congelan el scroll en sitios listados;
  opción por sitio "Quitar capas automáticamente".

### ~~6. HTTPS y WebRTC~~ ✅ hecha en 0.2.11
- Mejora a HTTPS de páginas principales (regla `upgradeScheme`) con excepciones.
- `webRTCIPHandlingPolicy = default_public_interface_only` (permiso `privacy`) con interruptor;
  explicar que Brave tiene su propio ajuste.

### ~~7. PIN~~ ✅ hecha en 0.2.12
- PBKDF2-SHA256 (WebCrypto, sal, muchas iteraciones), bloqueo progresivo tras 5 fallos, código de
  recuperación mostrado una sola vez.
- Protege cambios de modo/configuración y desactivar la protección. Explicar que no puede impedir
  desinstalar la extensión desde el navegador.

### ~~8. Centro de navegación segura~~ ✅ hecha en 0.2.13
- Guía paso a paso del DNS seguro en Brave (`brave://settings/security`) y Edge
  (`edge://settings/privacy`): AdGuard DNS `https://dns.adguard-dns.com/dns-query` (recomendado),
  Quad9 `https://dns.quad9.net/dns-query` (alternativa).
- Recomendaciones: Brave Shields activado, Navegación segura activada.

### ~~9. Revisión de seguridad final~~ ✅ hecha en 0.2.14
- `/security-review`: límites de confianza en la mensajería, CSP, permisos justificados, validación
  de todo lo guardado y de lo que llega de la página. Actualizar el README.
- Opcional (si se publica): política de privacidad, capturas, ficha de la tienda, paquete.

### ~~10. Cargas en un marco con nombre~~ ✅ hecha en 0.2.23
**Fallo (detectado en Brave, 12/12/2026)**: en google.com, al pulsar el avatar, el menú de
la cuenta dice "Something went wrong. Refresh to try again…". El popup de OakShield muestra
`ogs.google.com/u/0/widget/account` bloqueado con "Se abrió sin un clic". Pasa en todos los modos
salvo Apagado (`no-user-gesture` se decide antes de mirar el modo).

**Causa (comprobada con un Chromium temporal, sin tocar el repo)**: `window.open(url, "nombre")` y
los formularios/enlaces con `target="nombre"` cargan la dirección **en el marco con ese nombre** si
existe en la página; no abren ventana. `guardedOpen` (`content/main-world.js`) ignora el segundo
argumento y `opensNewWindow()` trata cualquier nombre como ventana nueva, así que se bloquea y el
marco se queda en `about:blank`. Hubo clic, pero el guard solo cuenta clics del mismo marco y de
menos de 1,5 s, y Google carga el menú después o desde otro marco suyo. Es probable que también
rompa la verificación de pagos 3-D Secure (formularios enviados por script a un marco interno).

**Arreglo propuesto (alcance acordado)**: tratar como carga dentro de la página, **sin** juzgarla
como pop-up, solo cuando el nombre corresponde a un marco que **ya existe dentro de la misma
página** (`window.open`, `document.open` con 3 argumentos, `form.submit/requestSubmit` y clics en
enlaces). Siguen igual: nombres que no existen (abrirían ventana), nombres de otra pestaña o
ventana, y `_top` / `_parent` (cambian la página entera: reglas de redirección). No da poder nuevo a
los anuncios: una página ya puede cargar cualquier cosa en su marco con `iframe.src`; las listas de
red siguen bloqueando marcos y el guard sigue activo dentro del marco.

**Descartado**: apagar OakShield en "sitios de confianza" (ya existe el modo Apagado por sitio;
quita toda la protección de pop-ups en ese sitio y no cubre las tiendas con 3-D Secure).

**Pruebas a añadir**: página de laboratorio con un marco con nombre → `window.open` y formulario sin
clic cargan en el marco (Inteligente, Estricto y Preguntar); siguen bloqueados nombre inexistente,
nombre de otra pestaña y `_top`. En Brave/Edge: menú de la cuenta de Google con google.com en
Preguntar. Prueba manual previa (fuera del repo): `named-frame.mjs` creaba un iframe `oakframe` y
comprobaba que hoy ambos caminos lo dejan en `about:blank`.

### ~~11. Actualización automática de las listas~~ ✅ hecha en 0.2.29
Antes las listas iban dentro de la extensión y solo cambiaban con cada versión (`npm run lists`).
Decisiones (12/12/2026), tal como quedaron implementadas:
- **Publicación en GitHub, directa**: la Action `.github/workflows/lists.yml` (cada 6 horas desde la
  0.2.30; antes, una vez al día) ejecuta
  `scripts/publish-lists.mjs` (mismo generador y filtros que `npm run lists`) y actualiza los
  archivos de la release fija `lists` (no van al historial de git): `index.json` firmado (ECDSA
  P-256; la clave privada es el secreto `LISTS_SIGNING_KEY` y la pública va en
  `background/list-config.js`), las listas completas `<lista>-<versión>.txt.gz` (un dominio por
  línea, agrupados por fuente) y los parches `<lista>-<de>-<a>.patch.gz` de los últimos 14 días
  (`+fuente dominio` / `-fuente dominio`). No publica si nada cambió, ni si una lista encoge más del
  30 % o crece más del 50 % de golpe (abre un issue; se puede forzar a mano con "force"). Si una
  fuente no responde un día, se conservan sus dominios de la última publicación. También se ejecuta
  al subir a main cambios del generador o de `list-review.json`.
- **Clave de firma**: hay una copia de seguridad fuera del repo. Si se perdieran el secreto y la
  copia, habría que crear otra clave y publicar una versión nueva de la extensión con la clave
  pública nueva.
- **El número de serie del índice nunca baja** (como mínimo, los minutos desde 1970): la extensión
  rechaza un índice más viejo que el último que aceptó.
- **La extensión solo descarga datos** (dominios), **nunca código**, y no envía nada del usuario.
  Comprueba el índice cada 6 h desde la 0.2.30 (y al arrancar si pasaron más de 6 h); si le faltan 1–14 días
  aplica los parches y comprueba que la lista resultante tiene la huella firmada de la completa;
  si no, descarga la completa. Construye ella misma las reglas (solo bloqueo hacia la página de
  aviso, respetando "nunca bloquear") y las cambia en una sola operación de DNR; si algo falla se
  queda con las que tenía o vuelve a las incluidas. Activada por defecto, con interruptor (PIN).
- **Ajustes**: fecha de cada lista, "Buscar actualizaciones ahora" con barra de progreso en vivo
  (comprobar, descargar, verificar, aplicar, resultado con +N / −N dominios).
- **Filtro de popularidad**: un dominio popular sin revisar queda fuera
  (`list-review-pending.txt`, y la Action abre un issue), así que una actualización automática no
  rompe sitios conocidos. La decisión se registra con el botón "Review domains" de Actions (pegar
  los dominios y elegir block o allow): ordena y guarda `scripts/list-review.json` en main y
  desarrollo, lanza la publicación y actualiza el issue (título incluido), que se cierra solo cuando
  no queda nada pendiente.
- **Dominios reportados (2026-12-19, sin versión nueva)**: misma lista y mismo botón. "Review domains"
  tiene una tercera decisión, `reported`: se guarda en `reported` de `list-review.json` y se bloquea
  aunque ninguna lista lo traiga (`reportedOnly` en `build-lists.mjs`, origen `oakshield-review`, el
  último, así que un dominio que también trae una lista se queda con esa lista). `block` sigue igual (los
  ~900 populares solo se bloquean mientras una lista los traiga). Un dominio está en una sola de las tres
  listas. Seguridad: nada se bloquea sin revisión; se rechazan los sitios esenciales y los servicios de
  hosting enteros (`isNeverBlocked`); un sitio del top 100 000 de Tranco necesita `popular_ok`; un
  subdominio de un sitio popular o una página de un hosting se bloquean solos y el resumen lo explica.
  Con el número del issue (`issue`), lo cierra con un comentario. Pruebas: `review-domains.test.mjs` y
  `lists.test.mjs` (construcción con `--from` y revisión de prueba). La parte de la extensión llegó
  en la 1.5.0 (ver arriba).
- **Condición previa para la puesta en marcha**: repo público (las descargas anónimas no funcionan
  en un repo privado). Cumplida.
- **Pruebas**: unitarias (`tests/unit/list-update.test.mjs`: formato, parches, plan de publicación,
  firma comprobada con WebCrypto) y e2e (`tests/e2e/list-update.test.mjs`: servidor local en lugar
  de GitHub y una copia de la extensión con una clave de prueba; descarga completa con progreso,
  solo el parche al día siguiente, al día, firma falsa rechazada, parche que no encaja → lista
  completa, interruptores, comprobación automática tras instalar).

## Decisiones tomadas
Decisiones tomadas durante el desarrollo (diciembre de 2026). Se pueden revisar si algún caso lo
requiere.

- **Rama**: todo el trabajo va en `desarrollo` (creada desde `main`).
- **Versiones**: se sube el tercer número en cada fase (regla del proyecto): fase 1 = 0.2.6, etc.
- **Fase 1** – `options_page` (se abre en pestaña). La importación se analiza y valida en el
  service worker, no en la página: límite de 5 MB, solo claves conocidas, nombres de sitio válidos,
  modos válidos, máx. 5000 sitios y 200 destinos por sitio; lo inválido se omite y se cuenta. La
  copia no incluye contadores internos (cierres del aviso) y restablecer los borra también.
- Un sitio añadido con el mismo modo que el por defecto no se guarda (no haría nada); se avisa.
- **Fase 2 – fuentes** (cambiadas en 0.2.22, ver abajo): `malware` = Phishing.Database (dominios de
  phishing activos, MIT); `ads` = EasyList `easylist_adservers_popup.txt` (CC BY-SA 3.0, con
  atribución en `extension/rules/SOURCES.md`). Se descartaron listas GPL-only y fuentes con
  licencias dudosas (OpenPhish, PhishTank).
- **Tamaño**: ~375 000 dominios en 38 reglas (`requestDomains` agrupa 10 000 dominios por regla y
  cubre subdominios); `malware.json` pesa ~11 MB. Se aceptó por cobertura; un dominio por línea
  para que los diffs de git sean legibles. Si molesta, se puede limitar con `maxDomains`.
- **Nunca se bloquean** sitios muy populares (google.com, microsoft.com, github.com…) aunque una
  lista los incluya; en hostings compartidos (000webhostapp.com, github.io…) solo se protege el
  sufijo, de modo que `phishing.000webhostapp.com` sí se bloquea.
- Una sola regla de redirección por grupo de dominios para **todos** los tipos de petición: páginas
  y marcos muestran el aviso; un script o imagen redirigido a HTML simplemente no carga. Así cada
  dominio aparece una vez (archivo a la mitad de tamaño).
- La dirección bloqueada se obtiene con `webRequest.onBeforeRedirect` (solo observación; permiso
  `webRequest`) porque una redirección estática a la página de aviso pierde la URL original. La
  página de aviso nunca lee la URL de su propia dirección: se la da el fondo, por pestaña.
- "Continuar bajo mi riesgo" = regla `allow` de sesión para ese host (prioridad 100), que dura
  hasta cerrar el navegador; en malware pide confirmación. No hay excepciones permanentes en esta
  fase (se pueden quitar las de sesión en la configuración).
- La página de aviso tiene que ser `web_accessible_resources` (para poder redirigir a ella), así
  que no funciona dentro de un marco y solo puede enviar sus dos mensajes desde el marco
  principal; los mensajes de configuración solo se aceptan desde el popup y la página de opciones.
- Las pruebas e2e arrancan Chromium sin proxy y con todos los hosts sin resolver (salvo el
  laboratorio), para no contactar nunca dominios reales de las listas.
- **Fase 3 – arquitectura**: un segundo guard en el mundo de la página
  (`generated/safety-guard.js` = `shared/safety.js` + `content/safety-main.js`) registrado en
  **todos** los sitios, también los que están en modo Apagado (el modo es solo para pop-ups). Las
  protecciones desactivadas se marcan con archivos `content/flags/safety-off-*.js` inyectados
  antes. Las notificaciones push van en otro script (`content/push-guard.js`) para poder excluir
  los sitios permitidos.
- **ClickFix**: solo se interceptan copias hechas por scripts (`clipboard.writeText/write`,
  `execCommand('copy')`, `setData`); lo que copia el usuario con Ctrl+C nunca se toca. Los
  instaladores legítimos que se copian con botón (Scoop/Chocolatey: `irm … | iex`) también se
  bloquean: el aviso dice que, si confías en el sitio, selecciones y copies el texto tú. No hay
  botón "copiar de todos modos" porque una página podría falsificar el aviso y usarlo para que
  copies su comando. `curl … | sh` solo cuenta con trucos de decodificación o el cebo
  "I am not a robot / reCAPTCHA" (es habitual en documentación legítima).
- **Descargas**: se deciden en `downloads.onDeterminingFilename` (antes de escribir nada) y se
  **cancelan**; "Descargar de todos modos" vuelve a descargar la misma URL (marcada como de
  OakShield). Para blob:/data: no hay botón (el archivo vive solo en la página; casi siempre es
  malicioso). "Sin clic" = sin clic real en esa pestaña en los 10 s anteriores (las cuentas atrás
  de 5 s pasan). Descargas sin página de origen (URL escrita a mano) no se tocan. Los .zip solo se
  paran en páginas de falsa actualización. Permiso nuevo: `downloads`.
- **Protocolos**: se bloquean desde cualquier página web (no hay lista de sitios de confianza);
  si algún sitio legítimo lo necesita, se apaga el interruptor. Lista: ms-msdt, search-ms, search,
  ms-officecmd, ms-appinstaller, ms-cxh(-full), hcp, its/ms-its/mk, vbscript, shell, ms-search,
  mhtml. No se incluyen ms-word:/ms-excel: (SharePoint los usa) ni ms-settings:.
- **Falso soporte técnico**: hace falta texto de estafa (≥2 frases típicas en inglés/español),
  un número de teléfono **y** una trampa (pantalla completa, bloqueo de teclado/puntero,
  beforeunload, bucle de alertas, spam de historial; o audio con ≥3 frases). Al detectarlo se
  deshace todo y "Salir de esta página" lleva la pestaña a una pestaña nueva.
- **Notificaciones push**: se responden "denied" sin mostrar el aviso del navegador. Los sitios
  que ya tenían permiso lo conservan (no se usa el permiso `contentSettings`, que cambiaría ajustes
  del navegador; se gestionan en la configuración de sitios del navegador).
- **Avisos de seguridad** (portapapeles, protocolos, descargas): siempre se muestran salvo con
  avisos en "Ninguno", no cuentan para silenciar el sitio y nunca ofrecen "Permitir siempre".
- Las e2e de descargas usan CDP crudo: Playwright renombra las descargas sin extensión.
- **Fase 4 – sin red**: la comparación es 100 % local contra una lista incluida de ~75 marcas muy
  imitadas (`shared/lookalike.js`); nunca se consulta ningún servicio. Una marca que no está en la
  lista no se protege con esta heurística (las listas de red de la fase 2 cubren phishing conocido).
- **Quién decide**: el script de la página solo hace un filtro previo barato y dice "cargó" o "se
  enfocó una contraseña"; el fondo vuelve a comprobar con la URL del marco que da el navegador
  (`sender.url`), así una página no puede inventarse el dominio ni forzar avisos de otro sitio.
- **Dos niveles**: *fuerte* (homoglifos/punycode, `paypal.com.algo.net`) avisa al cargar la página
  principal; *medio* (erratas tipo `paypa1.com`, `paypal-login.top`, marca en un subdominio) solo
  al enfocar un campo de contraseña (también en marcos), para no molestar en sitios legítimos con
  nombres parecidos. Un aviso por página y tipo. Los dominios propios de cada marca (y para marcas
  con dominios por país, `amazon.de`, `google.com.mx`…) nunca avisan.
- El aviso de phishing **no bloquea** la página (podría ser un falso positivo): explica, ofrece
  salir y "Confío en este sitio" lo recuerda para ese dominio registrable. Se muestra con los avisos
  en "Inteligente" o "Todos"; con "Ninguno" solo queda en el registro y el contador (igual que los
  demás avisos de seguridad).
- Las e2e hacen que tres dominios de prueba (`paypa1.com`, `paypal.com.secure-login.test`,
  `xn--pypal-4ve.com`) resuelvan al laboratorio; todo lo demás sigue sin resolver.
- **Fase 5 – lista cosmética propia y pequeña** (`content/cosmetic.css`, ~25 selectores) en vez de
  un subconjunto de EasyList: solo selectores ligados a una red de anuncios concreta (dirección del
  iframe o ids/clases propios), nunca palabras genéricas (`.ad`, `.banner`) que rompen contenido.
  **No** se ocultan los anuncios de Google (`.adsbygoogle`) ni las clases "cebo": los scripts
  anti-bloqueador comprueban justo esas, y ocultarlas provoca los muros de "desactiva tu
  bloqueador". Es una hoja CSS registrada (sin JavaScript), en todos los marcos.
- La limpieza cosmética respeta el modo **Apagado** del sitio (es una molestia, no seguridad: si
  rompe algo, Apagado lo quita), a diferencia de los guards anti-malware.
- **Quitar capas automáticamente** reutiliza el botón del popup (`content/unblock.js`) como content
  script en los sitios elegidos: vigila mientras la página está abierta (los muros suelen llegar
  tarde y volver). Desde 1.1.0 ya no se detiene en el primer clic: quita también lo que abres tú,
  pero cada capa sale en el aviso con **Mostrarla** y **Permitir en este sitio**, así que una
  galería, un menú o un inicio de sesión se recupera con un clic. Solo el marco principal. No se
  activa en ningún sitio por defecto ni hay lista incluida de sitios: lo decides tú desde el popup.
- Los muros que no son capas fijas (p. ej. que sustituyen el contenido de la página) no se quitan.
- **Fase 6 – HTTPS activado por defecto** (opción más segura), solo para la página principal
  (`main_frame`): mejorar marcos o recursos rompería páginas http antiguas sin ganar mucho. Nunca se
  tocan IPs, nombres sin punto (`router`, `nas`) ni dominios locales/reservados (`localhost`,
  `.local`, `.lan`, `.home`, `.home.arpa`, `.internal`, `.corp`, `.test`, `.example`…).
- La regla es una **regla de sesión** reconstruida al arrancar el navegador desde los ajustes, así
  las excepciones de sesión ("Continuar con HTTP") desaparecen solas al cerrarlo. Prioridad 1; las
  listas de bloqueo pasan a prioridad 2 para que un sitio listado vaya directo al aviso (en DNR, a
  igual prioridad gana `upgradeScheme`). `scripts/build-lists.mjs` ya genera prioridad 2.
- Si la versión https falla (conexión rechazada, error TLS, tiempo agotado…) se muestra la página de
  aviso de OakShield, no se pasa a HTTP en silencio. No se ofrece HTTP cuando HTTP también fallaría
  (dominio inexistente, sin internet) ni si el sitio ya es una excepción (evita bucles con HSTS).
  "Volver" en ese aviso salta también la página de error del navegador.
- **WebRTC apagado por defecto** y con permiso **opcional** `privacy`: es un ajuste global del
  navegador, puede romper videollamadas con algunas redes y Brave ya tiene el suyo. Al apagarlo se
  restaura el valor del navegador (`clear`) y se devuelve el permiso. **No se pudo probar
  automáticamente**: el navegador pide confirmación del permiso y Playwright no puede aceptarla.
- Las e2e de phishing apagan la mejora a HTTPS (sus sitios de prueba solo sirven http); las de
  HTTPS crean un certificado autofirmado temporal con `openssl` y usan `--ignore-certificate-errors`.
- **Fase 7 – qué protege el PIN**: todo mensaje que cambia ajustes (modos, avisos, sitios
  silenciados, destinos permitidos, interruptores, listas de sitios, excepciones, importar,
  restablecer) y "Continuar" en la página de aviso (listas y HTTPS). **No** pide PIN: leer el
  estado, el botón de quitar capas, "Abrir una vez" del registro del popup, "Permitir una vez" y
  "Descargar de todos modos" del aviso (son decisiones puntuales que ya exigen un clic real).
- Mientras haya PIN, los avisos dentro de páginas **no muestran** "Permitir siempre" ni
  "Confío en este sitio" (cambios permanentes), y el fondo los ignora aunque una página los
  falsificara. El PIN **nunca se pide dentro de una página web** (podría leer las teclas): solo en
  páginas de la extensión.
- Desbloqueo de 5 minutos guardado en `chrome.storage.session` (los content scripts no lo leen y
  se borra al cerrar el navegador). "Bloquear ya" lo termina.
- El recuento de fallos se guarda en `storage.local` (reiniciar no lo borra) y es común al PIN y al
  código de recuperación. Los intentos se procesan de uno en uno.
- El código de recuperación (20 símbolos, ~100 bits) solo **quita** el PIN; los ajustes se quedan.
  El PIN y el contador no forman parte de la copia de seguridad, y "Restablecer" no quita el PIN.
- Límite explicado en la página: no impide desactivar ni desinstalar la extensión, y alguien con
  acceso a las herramientas de desarrollador de la extensión podría borrar los datos.
- **Fase 8 – solo guía**: ninguna API de extensión puede leer ni cambiar el DNS seguro, Shields,
  Navegación segura o SmartScreen, así que el centro explica y abre la página de ajustes
  (`chrome://settings/...`, que Brave y Edge redirigen a `brave://`/`edge://`); no pide permisos
  nuevos. Detecta Brave con `navigator.brave.isBrave()` y Edge por la marca del navegador; si no lo
  sabe, muestra la guía de Brave y deja elegir. (Desde 1.4.0 también Chrome, y una guía general para
  el resto de navegadores Chromium, que es la que sale si no lo sabe.)
- Recomendaciones elegidas: AdGuard DNS (bloquea anuncios, rastreadores y malware) y Quad9 (solo
  malware, sin filtrar anuncios); Shields en Estándar, Navegación segura estándar y política WebRTC
  en Brave; SmartScreen + aplicaciones no deseadas + protección contra errores tipográficos +
  prevención de seguimiento Equilibrada en Edge; navegador actualizado; un solo bloqueador de
  pop-ups. Los nombres exactos de los menús pueden variar con la versión del navegador.
- **Fase 9 – revisión de seguridad (hecha a mano, sin subagentes)**. Revisado: fronteras de
  confianza de la mensajería (página → script aislado → fondo; páginas de la extensión; página de
  aviso accesible desde la web), CSP, permisos, validación de lo guardado y de lo que llega de la
  página, inserción de texto (solo `textContent`), código remoto (ninguno) y peticiones de red
  propias (ninguna). Cambios hechos:
  - **Clickjacking del aviso** (riesgo real): una página podía abrir su propio popover o pantalla
    completa encima del aviso, transparente al ratón, y disfrazar "Permitir siempre". Ahora el aviso
    ignora clics durante 500 ms cada vez que aparece o cambia, y si la página abrió algo en la capa
    superior después que él y lo tapa, se vuelve a subir y ese clic no cuenta. Prueba:
    `tests/lab/pages/clickjack.html` + `tests/e2e/clickjack.test.mjs`.
  - Los modos por sitio se validan también **al leer** (un nombre inválido metido a mano en el
    almacenamiento hacía fallar todo el registro de scripts).
  - El diálogo del PIN se construye con DOM en vez de `innerHTML` (era una cadena fija, pero así no
    hay ni un `innerHTML` en las páginas de la extensión).
- **Riesgos aceptados** (documentados): los informes de bloqueo del guard de página se pueden
  falsificar desde la página, pero solo alimentan el registro, el contador y avisos cuyo único
  efecto requiere un clic real del usuario (y "Permitir siempre" solo afecta a ese mismo sitio);
  una página puede detectar que OakShield está instalado (p. ej. probando la página de aviso, que
  debe ser accesible para las redirecciones); un `dialog` modal de la página vuelve inerte el aviso
  (molestia, no riesgo); quien tenga acceso a las herramientas de desarrollador de la extensión
  puede saltarse el PIN.
- **Material de tienda**: preparado en 1.0.0. Todo está en [store/README.md](store/README.md):
  paquete (`npm run package`), política de privacidad (`PRIVACY.md`), textos de la ficha,
  justificación de permisos e imágenes (`npm run store-images`). Primera publicación como "no
  listada" y después pública.

- **0.2.16 – lista propia**: una regla dinámica de DNR (`background/user-list.js`, id 1, prioridad 2,
  como las listas) con los sitios de `userBlocked`; bloquea también subdominios y todo lo que sirvan.
  Entra en la copia de seguridad y la protege el PIN. En la página de aviso no hay "Continuar bajo mi
  riesgo" sino "Desbloquear y abrir" (quita de la lista toda entrada que cubra esa dirección).
- **Reportar sin enviar nada**: OakShield nunca rellena ni manda la dirección. El botón copia la
  dirección al portapapeles y abre el formulario oficial (Google Safe Browsing para phishing y
  malware, Microsoft para Edge); "¿Es un error?" lleva a Phishing.Database (se mudó a la organización
  `Phishing-Database` en GitHub) o a EasyList, que piden cuenta de GitHub. Direcciones comprobadas a
  mano en diciembre de 2026 (`ui/report.js`).
- **URLhaus (0.2.18, retirada en 0.2.22)**: desde el 21 de octubre de 2026 abuse.ch exige una clave gratuita (Auth-Key);
  la dirección antigua responde 410. `build-lists.mjs` la lee de la variable de entorno
  `OAK_ABUSECH_KEY` (en Windows también del registro del usuario) y descarga
  `urlhaus-api.abuse.ch/v2/files/exports/<clave>/hostfile.txt` (~480 dominios activos). La clave
  nunca va al repo ni se imprime. Sin clave, `npm run lists -- --allow-missing` la omite (como en
  la nube). Condiciones: ya no es CC0; gratis para uso no comercial con uso razonable — revisarlas
  antes de publicar en una tienda. Phishing.Database se descarga de su organización nueva
  (`Phishing-Database`).
- **Fechas de las listas (0.2.18)**: la configuración muestra fuentes y fecha de actualización de
  cada lista, sin "hace N días" ni avisos de lista vieja (decisión del proyecto).
- **Fuentes (0.2.22)**. Licencias comprobadas en las páginas oficiales en
  diciembre de 2026, pensando en publicar el repo y la extensión:
  - Se usan: Phishing.Database (MIT), PhishDestroy destroylist "primary active" (MIT; phishing,
    estafas, drainers cripto), ShadowWhisperer `RAW/Malware` (Unlicense; malware, PUP, falso
    soporte) y EasyList pop-ups (CC BY-SA 3.0). Un dominio en varias fuentes se atribuye a la primera.
  - **Se quitó URLhaus**: las condiciones de abuse.ch reservan los datos a usuarios registrados
    (§2.1) y prohíben obras derivadas sin su consentimiento (§7.3). Ya no hace falta `OAK_ABUSECH_KEY`.
  - **ShadowWhisperer Scam no se usa**: marca como estafa tiendas reales con malas reseñas (Xoom,
    Grailed…) y aportaba solo ~6 000 dominios (1,2 %).
  - Descartadas: OpenPhish (todos los derechos reservados), PhishTank/PhishStats (condiciones
    restrictivas o poco claras), Phishing Army (deriva de esas), Hagezi y jarelllama (GPL), Maltrail
    (licencia restrictiva), The Block List Project (archivado), DigitalSide (sin actualizar desde
    2024), GlobalAntiScamOrg (derechos de los datos sin verificar).
  - **CERT Polska (diciembre de 2026)**: su política de uso permite cualquier uso, también comercial;
    no tiene formulario para quitar un dominio, así que su "¿Es un error?" va al de OakShield.
    Revisadas y descartadas en diciembre de 2026: Hagezi TIF (GPL y en parte de PhishTank),
    PhishIndex (en parte de PhishTank), ScamSniffer (GPL), Dandelion Sprout (licencia propia, fuentes
    sin indicar), Big List of Hacked Malware Sites (sin actualizar desde 2021).
- **Filtro de popularidad (0.2.22)**: las listas bloquean también imágenes,
  vídeos y scripts, así que un falso positivo rompe sitios sin aviso (la 0.2.21 bloqueaba
  `nflxvideo.net` de Netflix, gravatar.com, mercadolibre.*, `cdn.ampproject.org`…). Al generar, se
  descarga el top 100 000 de Tranco (solo para construir; no se distribuye). Un dominio listado es
  "popular" si está en el ranking o si es uno de como mucho 3 subdominios listados de un dominio del
  ranking (subdominio propio de una empresa); muchos subdominios listados = servicio de alojamiento,
  y esos se siguen bloqueando, igual que `HOSTING_SUFFIXES`. Los populares solo se bloquean si están
  en `block` de `scripts/list-review.json`; los de `allow` nunca (dominio exacto: permitir
  pastebin.com no desbloquea sus páginas de phishing). Los populares sin revisar quedan fuera y se
  listan en `list-review-pending.txt` hasta que alguien los revise. Revisión inicial a mano: 898
  maliciosos (publicidad maliciosa, push, PUP, imitaciones) y 583 legítimos. No se aplica a `ads`
  (las redes de pop-under son populares precisamente por estar en todas partes).
- **Marcos con nombre (0.2.23)**: el marco se busca desde la parte superior de la página hacia
  abajo, solo entre marcos hijos (nunca la propia página), con el acceso por nombre de la ventana
  (funciona entre orígenes distintos) y, en marcos del mismo origen, también con su `name`.
  Nombres inexistentes, `_blank`, `_top`/`_parent` y nombres de otras pestañas se juzgan como antes.
  Los nombres distinguen mayúsculas (antes se pasaban a minúsculas); `_self`, `_blank`, `_top` y
  `_parent` no. Una página puede falsear el `name` de un marco suyo del mismo origen (comprobado:
  `Object.defineProperty` funciona): por eso `window.open` comprueba qué ventana devolvió y, si se
  abrió una nueva que se habría bloqueado, la cierra al momento y la registra. En formularios y
  enlaces no hay esa doble comprobación: queda el guard de fondo, que juzga toda pestaña nueva.
  No se toca cómo se cuentan los clics.
- **"¿Es un error?" por fuente (0.2.22)**: cada regla lleva `&src=<fuente>` en la dirección de la
  página de aviso; el fondo la guarda junto a la dirección bloqueada. PhishDestroy → su formulario
  de apelación (sin cuenta), ShadowWhisperer → issue en GitHub, Phishing.Database y EasyList como antes.


## Qué probar en Brave y Edge (tras `git pull`)

Preparación, en cada navegador:
1. `brave://extensions` o `edge://extensions` → ↻ en OakShield → comprueba que pone **1.6.0**.
   Si no aparece "Permitir acceso a URL de archivos", actívalo para probar páginas `file://`.
2. Cierra y vuelve a abrir las pestañas de prueba. Desactiva otras extensiones anti pop-ups.
3. En una terminal del proyecto: `npm run lab` y abre http://localhost:8787 (índice de páginas).
4. Para actualizar las listas: `npm run lists` (no necesita claves; fuentes y licencias en `extension/rules/SOURCES.md`).

Actualización de listas (0.2.29, cuando la Action haya publicado la release `lists`):
- [ ] Configuración → Protección → "Listas de bloqueo de red": aparece "Actualizar listas
  automáticamente" (activado) con "Última comprobación…" o "Aún no se ha comprobado".
- [ ] "Buscar actualizaciones ahora": la barra avanza (Comprobando → Descargando X de Y → Verificando
  la firma → Aplicando) y termina en "✓ Listas actualizadas: +N −N dominios". La lista de malware
  muestra la fecha de hoy.
- [ ] Pulsarlo otra vez: "✓ Las listas están al día." (solo descarga el índice).
- [ ] Un dominio de la lista sigue mostrando la página roja.
- [ ] Con un PIN puesto, apagar "Actualizar listas automáticamente" pide el PIN.

Arreglo de 0.2.23 (marcos con nombre):
- [ ] Si pusiste google.com en Apagado como parche, vuelve a ponerlo en Inteligente.
- [ ] google.com → avatar de la cuenta: el menú carga, sin "Something went wrong" y sin bloqueo en
  el popup de OakShield. Repite con google.com en modo Preguntar.
- [ ] `named-frame.html` del laboratorio: los botones cargan dentro del marco; "nosuch" se bloquea.
- [ ] Si pagas en una tienda con verificación 3-D Secure, comprueba que la ventana del banco carga.

Pop-ups y avisos (ya probados antes, repaso rápido):
- [ ] https://testpages.kzar.co.uk/popups/ y las páginas `popup-*` del laboratorio: se bloquean;
  el aviso aparece arriba a la derecha; "Permitir una vez" abre; ✕ silencia.
- [ ] **Clickjacking** (`clickjack.html`): pulsa "Watch"; al pulsar el aviso justo cuando aparece no
  pasa nada; un momento después sí funciona. Con el señuelo (`decoy()` en la consola) el primer
  clic se ignora y el aviso vuelve a quedar encima.

Listas de red:
- [ ] Un dominio de la lista (ver `extension/rules/malware.json`, sin visitarlo de verdad si dudas)
  muestra la página roja; "Volver" y "Continuar bajo mi riesgo" funcionan.
- [ ] (0.2.22) Configuración → Protección: la lista de malware dice ~519 964 dominios y "Fuentes:
  Phishing.Database, PhishDestroy, ShadowWhisperer".
- [ ] (0.2.22) Netflix reproduce vídeo, los avatares de Gravatar se ven y mercadolibre.com.ar abre (antes
  se bloqueaban).

Lista propia y reportes (0.2.16):
- [ ] En un sitio cualquiera, popup → "Bloquear este sitio" → pide confirmar → "Bloquear": la pestaña
  muestra "Bloqueado por ti". "Desbloquear y abrir" vuelve a cargar el sitio.
- [ ] Configuración → Protección → "Tu propia lista de bloqueo": añade y quita un sitio.
- [ ] Popup → "Reportar…" → cada enlace abre el formulario oficial y la dirección queda copiada.
- [ ] En la página de aviso de una lista, "¿Es un error?" abre la página de la lista correspondiente.

Anti-malware (páginas del laboratorio):
- [ ] `clickfix.html`: lo copiado es el aviso de OakShield, no el comando.
- [ ] `downloads.html` / `download-auto.html`: las descargas sin clic o disfrazadas se cancelan y el
  aviso ofrece "Descargar de todos modos". **En Edge**, SmartScreen puede intervenir además: anota
  quién bloquea qué.
- [ ] `protocols.html`, `fake-support.html`, `fake-update.html`, `push.html` según su descripción.

Anti-phishing:
- [ ] `login.html` en localhost **no** avisa. Para ver el aviso hace falta un dominio imitador: en
  Windows, como administrador, añade `127.0.0.1 paypa1.com` a
  `C:\Windows\System32\drivers\etc\hosts`, abre http://paypa1.com:8787/login.html con la
  **mejora a HTTPS apagada** en la configuración, pulsa en "Password": debe avisar. Luego quita esa
  línea del archivo hosts.

Limpieza:
- [ ] `cosmetic.html`: los recuadros "should be hidden" no se ven; los "must stay visible" sí.
- [ ] `adblock-wall.html` en localhost: activa en el popup "Quitar capas automáticamente en este
  sitio", recarga: el muro desaparece solo y vuelve el scroll. Pulsa "Open gallery": la galería
  también se quita y sale el aviso "Capa flotante quitada"; pulsa **Mostrarla** y la galería vuelve
  y se queda. Pruébalo también en un sitio real con muro anti-bloqueador.
- [ ] (1.1.0) En https://www.popupcheck.com/ con "Quitar capas automáticamente" activado: pulsa
  "Show a floating popup": se quita y sale el aviso. **Mostrarla** la devuelve; vuelve a abrirla y
  cerrarla con su botón "Close it" y comprueba que ya no se quita. Recarga y prueba **Permitir en
  este sitio**: la capa vuelve y la casilla del popup aparece desmarcada.

Conexiones:
- [ ] Escribe `http://example.com`: debe acabar en `https://`.
- [ ] Abre `http://neverssl.com` (sitio que solo usa HTTP): debe salir el aviso "Este sitio no tiene
  versión segura"; "Continuar con HTTP" lo abre; "Volver" regresa a la página anterior. En la
  configuración (Conexiones) aparece como excepción "hasta cerrar el navegador".
- [ ] El router (`http://192.168.1.1` o similar) **no** se cambia a https.
- [ ] Ojo: Brave (Shields → "Actualizar conexiones a HTTPS") y Edge ("HTTPS automático") tienen su
  propia mejora a HTTPS y pueden actuar antes que OakShield; si ves su página de error en vez de la
  de OakShield, apunta cuál salió.
- [ ] Interruptor WebRTC (1.0.1): con alguna web abierta en otra pestaña, pulsa **Comprobar** con el
  interruptor apagado: "⚠ Sin proteger…". Actívalo (el navegador **pide el permiso** la primera
  vez) y pulsa **Comprobar**: "✓ Protegido…". Apágalo y vuelve a comprobar. Sin ninguna web
  abierta, pide abrir una. En Brave puede salir "✓ Protegido por tu navegador" con el interruptor
  apagado si su propio ajuste ya está activado; mira si `brave://settings/privacy` muestra que una
  extensión controla el ajuste.

PIN:
- [ ] Configuración → PIN: pon un PIN, anota el código de recuperación. "Bloquear ya". Cambia un modo
  desde el popup y desde la configuración: pide el PIN en un diálogo de OakShield. 5 PIN erróneos →
  espera de 30 s. "¿Has olvidado el PIN?" con el código lo quita.
- [ ] Con PIN, el aviso de pop-up no ofrece "Permitir siempre"; la página roja pide el PIN al
  continuar.

Centro de navegación segura:
- [ ] Configuración → pestaña "Centro de navegación segura" (1.3.0: ya no abre otra página): detecta tu navegador (Brave/Edge/Chrome; Opera y el resto → "Otro navegador Chromium"); los botones
  "Abrir brave://…/edge://…/chrome://…" abren la página correcta; "Copiar" copia la dirección DNS.
- [ ] Sigue la guía de DNS seguro con AdGuard DNS y comprueba que los nombres de los menús
  coinciden con tu versión del navegador (si no, abre un issue).
- [ ] (1.4.0) En el Centro, pulsa "Google Chrome" y "Otro navegador Chromium": cada uno muestra
  sus pasos y sus botones; en Brave y en Edge sigue saliendo "Detectado: …" con tu navegador.

General:
- [ ] Popup y configuración en español (idioma del navegador en español) y en inglés.
- [ ] (1.2.0) Configuración → **Acerca de** (y el número de versión de arriba): sale la versión
  correcta; "Licencia Pública General GNU" abre el texto completo; los demás enlaces abren GitHub,
  la política de privacidad en tu idioma y el correo.
- [ ] (1.3.0) Configuración: cada apartado del menú abre su pestaña y solo se ve ese apartado; la
  pestaña actual sale marcada (fondo y negrita) y en el título; atrás/adelante del navegador cambian
  de pestaña.
- [ ] (1.3.0) Configuración → **Novedades**: sale "Tienes la versión 1.3.0", las 5 últimas versiones
  con fecha y "Ver todos los cambios" abre el changelog en tu idioma. El aviso del popup solo sale
  tras una actualización real desde la tienda (al recargar la versión desempaquetada no sale).
- [ ] (1.4.0) En **Edge**, en la página de nueva pestaña, pulsa varios accesos (y uno de MSN): se
  abren todos. En Chrome Web Store / Edge Add-ons, los enlaces que abren pestaña nueva también.
- [ ] (1.5.0) Popup → "Reportar…": se abre otra pantalla sin nada marcado y "Reportar" desactivado;
  "← Volver" devuelve al menú. Google/Microsoft abren su formulario. OakShield → "¿Qué pasa con este
  sitio?" → "Abrir el aviso en GitHub" abre el formulario con el sitio escrito con [.] (no lo envíes).
- [ ] (1.6.0) Laboratorio `clickfix-lure.html`: marca "I'm not a robot" → aparece el aviso "Esta página te
  pide ejecutar un comando"; luego "Verify" copia el aviso de OakShield, no el texto. También con
  `?framed=1` (casilla dentro del marco, botón de copiar fuera). `run-guide.html`: ningún aviso y
  "Copy" copia `cmd`.
- [ ] (1.6.0) Abre https://microsoft.com/devicelogin y https://www.google.com/device: sale el aviso del
  código con "Entendido" (no escribas ningún código). Con Anti-phishing apagado no sale.
- [ ] Navega un rato por tus sitios habituales: anota cualquier cosa rota
  (vídeo que no arranca, botón que no responde) y en qué sitio.
