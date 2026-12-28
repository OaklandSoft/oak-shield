# OakShield – historial de desarrollo

Qué se hizo en cada versión y en cada fase, con los detalles técnicos (archivos, pruebas). Lo que
cambia para quien usa OakShield está en [CHANGELOG.es.md](../CHANGELOG.es.md); lo pendiente, en
[ROADMAP.md](ROADMAP.md).

## Hecho (versión 1.9.0)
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
- **1.6.1** – Mantenimiento, sin cambios visibles (decisión en [DECISIONS.md](DECISIONS.md)):
  - `npm run lint` (ESLint 10, `eslint.config.mjs`): errores comunes en todo el proyecto y, en la
    extensión, nada de `eval`, `new Function`, `setTimeout` con texto, `innerHTML`/`outerHTML`/`srcdoc`,
    `insertAdjacentHTML`, `document.write` ni atributos de eventos.
  - `npm run typecheck` (TypeScript 7 sobre JavaScript, `tsconfig.json`, modo básico): toda la
    extensión, 0 avisos. Tipos en JSDoc donde hacía falta; `types/browser.d.ts` para `navigator.brave`,
    `userAgentData` y `keyboard`. Corregidas las descripciones desactualizadas de `decidePopup`,
    `decideNavigation` (`shared/policy.js`, con los campos reales del clic: `mod`, `button`),
    `decideDownload` e `isTechScam` (`shared/safety.js`).
  - `background/message-types.js`: los 51 mensajes con remitente, destinatario, datos y PIN;
    `messaging.js` toma de ahí la lista del PIN. `messages.test.mjs` compara el código con la lista.
    Quitado `oak:noticeHide`, que nada enviaba.
  - `npm run set-version X.Y.Z` (`scripts/version.mjs`) para lo mecánico de cada versión;
    `version.test.mjs` comprueba que todos los sitios dicen la misma versión e `i18n.test.mjs` que
    cada texto usado existe en los dos idiomas con los mismos `$1`, `$2`…
  - La hoja de ruta se separó en ROADMAP, HISTORY, DECISIONS y MANUAL-TESTS.
  - Las tres comprobaciones corren en GitHub (workflow Tests) antes de las pruebas.
- **1.7.0** – Textos más claros (revisión de toda la interfaz, sin cambios en la protección):
  - Protección: cada interruptor tiene título llano, una línea corta (`opt…Short`), marca
    "Recomendado" (`rec` en `GROUPS` de `options/protection.js`; WebRTC: "si usas VPN") y el texto
    largo de antes en un `<details>` "Más detalles" fuera de la etiqueta (abrirlo no cambia el
    interruptor; se mantiene abierto al redibujar).
  - Las excepciones de HTTPS van debajo de su interruptor (`after: httpsExceptionsBox`, ocultas si
    está apagado) con el título "Sitios que se abren siempre sin HTTPS" y una línea de ayuda.
  - Quitado `optComingSoon` (decía que listas, malware y phishing llegaban en próximas versiones).
  - `optResetConfirm` enumera todo lo que borra `RESET_KEYS` (también la lista propia).
  - "Apagado" aclara que malware, phishing y listas siguen activos; el popup dice que los avisos son
    para todos los sitios (`noticesLabelAll`); ayuda nueva para el modo de avisos
    (`noticeModeHelp`, "Ninguno" oculta también los de seguridad) y para los sitios silenciados.
  - Palabras: "capa" → "lo que tapa la página", "destinos permitidos" → "pop-ups permitidos",
    "Permitir siempre este destino" → "Permitir siempre este sitio"; en español siempre "equipo"
    (antes se mezclaban "ordenador" y "computadora"). PIN: una línea y el resto en "Más detalles".
- **1.8.0** – Preguntar antes de descargar y avisos graves que tapan la página:
  - `downloadAsk` (`programs` por defecto / `all` / `never`) sustituye al interruptor `downloads`; la
    clave vieja solo se lee para pasar "apagado" a `never` (`getDownloadAsk` en `settings.js`). Va en
    copias de seguridad y restablecer; mensaje `oak:setDownloadAsk` (con PIN).
  - `decideDownload` (`shared/safety.js`) devuelve un motivo de bloqueo, `ask` o null. Siempre se
    bloquean doble extensión, programa creado en la página y falsa actualización; con `never`, también
    el programa sin clic.
  - `background/download-ask.js` + ventana `ask/ask.html` (tipo popup, no accesible desde webs). La
    descarga se retiene en `onDeterminingFilename` hasta 8 s (`HOLD_MS`): medido, el navegador guarda
    el archivo por su cuenta a los ~15 s; pausarla no sirve (un archivo pequeño termina igual). Sin
    respuesta se cancela y la pregunta sigue: "Descargar" la pide de nuevo (`chrome.downloads.download`,
    marcada como nuestra) o, si no se puede (blob:/data: o error), deja pasar ese archivo de ese sitio
    durante 1 minuto. Cerrar la ventana cancela todo; máximo 20 preguntas a la vez.
  - Sin referrer (`no-referrer`) no se sabe la pestaña: se pregunta igual, sin "Página:".
  - Clic del mismo sitio: `noteClick` guarda el sitio de la página y `clickedRecently` lo compara (antes
    un clic en la página anterior de la pestaña autorizaba la descarga de la siguiente).
  - Tipos nuevos: `.mpkg`, `.appimage`, `.deb`, `.rpm`, `.run`, `.docm`, `.xlsm`, `.pptm`, `.one`.
  - `content/notice.js`: falso soporte, verificación falsa y sitio imitador con contraseña tapan la
    página (el propio host ocupa toda la pantalla con fondo oscuro); el de código de dispositivo no.
    `styleHost` vuelve a poner el estilo del host en cada aviso.
  - Laboratorio: `download-noreferrer.html`, `download-from-other-site.html`. e2e: 9 pruebas de
    descargas nuevas o reescritas y una del fondo del aviso de falso soporte.
- **1.9.0** – Inicios de sesión falsos (protección de sesiones, nivel 1; estudio en el documento
  "OakShield: protección contra el robo de cookies y sesiones"):
  - `shared/lookalike.js`: `CLONE_SIGNS` (Microsoft, Google, Apple: campos propios de la página
    oficial, servidores de imágenes de Microsoft y dominios oficiales), `cloneBrand(doc)` (solo lee
    campos y direcciones de imágenes/scripts/estilos, nunca lo escrito; las imágenes cuentan solo junto
    a un campo de acceso), `isOfficialFor` (dominio registrable; `google.<país>` pero no
    `google.<servicio de hosting>`) y `cloneSign`.
  - `content/isolated.js`: busca la copia al cargar, a los 1,5 y 4 s y al enfocar un campo (todos los
    marcos); manda `oak:cloneCheck` con la marca, una vez por documento.
  - `background/phishing.js` `onCloneCheck`: vuelve a comprobar el dominio con `sender.url`, respeta el
    interruptor de Anti-phishing, "Confío en este sitio" y el modo de avisos; una vez por página;
    motivo nuevo `cloned-login` (tipo phishing) y aviso `oak:phishingWarning` con `clone: true`, que
    tapa la página. "Salir" y "Confío" (`notices.js`) funcionan igual que en el de imitadores.
  - Textos `cloneTitle`, `cloneText1`, `cloneText2`, `reason_cloned_login`; ayuda de Anti-phishing.
  - Pruebas: unitarias (`lookalike.test.mjs`: campos, imágenes, formularios normales, dominios
    oficiales y falsos) y e2e `cloned-login.test.mjs` con `clone-login.html?brand=…` (cada marca,
    formulario que aparece tarde, dentro de un marco de otro sitio, dominio oficial sin aviso,
    "Confío" e interruptor).
  - Tipos de archivo (`shared/safety.js` `DANGEROUS_EXT`): revisados con la lista de Chromium
    (`components/safe_browsing/content/resources/download_file_types/download_file_types.asciipb`,
    versión 70: 228 tipos con aviso, 54 nuestros) y con Microsoft Threat Intelligence (`.rdp`, oct.
    2024; App Installer, dic. 2023). Se añaden 43 (97 en total) que ejecutan código o se han usado en ataques
    (plantillas y complementos de Office con macros, Access, .msp/.mst/.appinstaller/.ocx/.xbap/.jnlp,
    .ws/.wsc/.sct/.vb/.vbscript/.ps1xml/.psc1, Python, .rdp, .diagcab/.diagcfg/.diagpkg, .iqy/.slk,
    scripts/flujos/perfiles de macOS, .desktop, .apk). Quedan fuera a propósito los archivos normales
    que Chromium también marca (.xml, .eml, certificados, .mht, .svg…), para que "Preguntar" no salga con
    descargas corrientes. Prueba unitaria en `safety.test.mjs` (los nuevos y los que quedan fuera).
  - Guía "Protege tus sesiones" en el Centro (`options.html` `#sessions`, `center-section.js`
    `SESSION_STEPS`): estado de lo que hace OakShield (Anti-phishing, "Preguntar antes de descargar" y
    ClickFix; enlace a Protección si algo está apagado) y 5 pasos con botones: llaves de acceso
    (Google `myaccount.google.com/signinoptions/passkeys`, Microsoft `account.microsoft.com/security`,
    Apple `support.apple.com/102195`), cerrar sesiones (Google `device-activity`, Microsoft
    `account.live.com/Activity`), actualizar el navegador y revisar extensiones (páginas propias del
    navegador detectado; genérico en otros Chromium) y no pegar comandos. Sin permisos nuevos; las
    páginas solo se abren al pulsar. Textos `sess*`. e2e en `center.test.mjs` (pasos, botones y
    páginas que abren, otro navegador, interruptores apagados).
- **1.8.1** – "Buscar en la web" / "Buscar imagen con…" del menú contextual del navegador (Edge abría
  `www.bing.com/search` como pestaña abierta desde la página y `tab-guard` la cerraba con
  `context-menu-mismatch`):
  - `content/isolated.js`: en el clic derecho guarda el texto seleccionado (también en campos de texto,
    nunca en contraseñas; máx. `policy.SELECTION_MAX` = 1000) y si fue sobre una imagen; `noteClick`
    lo copia solo para `contextmenu`. Queda en memoria, en el registro del clic.
  - `shared/policy.js`: `isContextSearch` → `allow` / `context-search` si el destino es https, en un
    buscador conocido (host y ruta exactos: Bing, Google, DuckDuckGo, Yahoo, Ecosia, Brave Search,
    Startpage, Qwant, Yandex, Baidu) y la búsqueda es el texto seleccionado (sin mayúsculas ni espacios
    de más; prefijo si es muy largo), o una búsqueda por imagen (Lens, Bing, Yandex, TinEye) tras clic
    derecho en una imagen. También en modo Preguntar. Todo lo demás sigue en `context-menu-mismatch`;
    el guard de página no cambia (un `window.open` de la propia página tras el clic derecho sigue
    bloqueado, porque su registro no lleva la selección).
  - "Traducir" de Edge/Chrome traduce dentro de la página y no abre pestañas: sin cambios.
  - Pruebas: unitarias (`policy.test.mjs`, `ask-mode.test.mjs`) y e2e `context-search.test.mjs`
    (sin el guard de página, como `backstop`; la página `context-search.html` abre la pestaña tras un
    clic derecho real), que falla con el código de la 1.8.0.
- **Sin aportaciones de código de fuera (2026-12-20, sin versión nueva)**: el código lo escribe solo
  OaklandSoft; se siguen recibiendo reportes, ideas y avisos de seguridad. `CONTRIBUTING.md` reescrito
  (sin DCO; cómo reportar y sugerir; por qué; forks con otro nombre), README y README.es, nota en el
  formulario de ideas ("no pegues código"), plantilla de pull request sin la casilla del DCO y la
  Action `close-external-prs.yml`: cierra con un mensaje (inglés y español) los pull requests desde
  forks de quien no es de OaklandSoft (`author_association`), sin tocar ramas del propio repositorio
  ni Dependabot; usa `pull_request_target` sin descargar ni ejecutar el código del pull request. Los
  pilares quedan al principio de `docs/DECISIONS.md`.

## Fases del plan inicial (todas hechas)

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
