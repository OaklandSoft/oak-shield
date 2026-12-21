# OakShield – decisiones tomadas

Decisiones tomadas durante el desarrollo (diciembre de 2026). Se pueden revisar si algún caso lo
requiere, salvo los pilares, que no se reabren.

## Pilares (no se reabren)

1. **Privacidad**: nada sale del equipo. Sin cuentas, analíticas, telemetría ni anuncios. La única
   petición propia son las listas firmadas, sin identificadores y desactivable. Solo se envía algo
   cuando el usuario lo pulsa (por ejemplo, un enlace de reporte).
2. **Confianza**: sin código remoto, código abierto (GPL), permisos mínimos; lo que no necesita todo
   el mundo va como permiso opcional. Listas firmadas y paquete reproducible. El código lo escribe
   solo OaklandSoft (no se aceptan aportaciones de código de fuera, ver `CONTRIBUTING.md`).
3. **Protección en capas**: red → página → fondo → descargas → aviso. La página no puede tocar ni
   apagar a OakShield; las decisiones se toman en el fondo.
4. **El control es del usuario**: lo que abre con su clic se abre; cada sitio tiene su modo
   (Inteligente / Estricto / Preguntar / Apagado); los avisos dejan permitir una vez o siempre, y
   todo se puede deshacer. El PIN protege los ajustes de otras personas, no del propio usuario.
5. **Fiable y honesta**: varias señales antes de bloquear, sin falsos positivos en sitios
   populares, mensajes que no exageran ni asustan para vender, y nunca se promete lo que no se
   puede cumplir.

Cada función nueva, también las de una futura versión de pago, se comprueba contra estos pilares
antes de hacerla.

## Decisiones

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
- **Lenguaje (19/12/2026)**: se sigue en JavaScript. Reunión de roles (arquitectura, TypeScript,
  extensiones MV3, seguridad, pruebas, análisis, publicación, código abierto): el problema no es el
  lenguaje sino lo que no tiene red de seguridad. Lo que se ejecuta es lo que se escribe (más fácil
  de revisar en la tienda y de depurar), sin paso de compilación. En su lugar: comprobación de tipos
  con TypeScript sobre JavaScript (`npm run typecheck`, tipos en comentarios JSDoc), linter con reglas
  de seguridad (`npm run lint`: sin `innerHTML`, `eval`, `document.write`…), registro de mensajes
  (`background/message-types.js`) con prueba de que cada mensaje tiene quien lo responda, prueba de
  textos en los dos idiomas y `npm run set-version X.Y.Z` para lo mecánico de cada versión. Las
  herramientas son solo de desarrollo y nunca van en el paquete. Se descartan TypeScript completo
  (se reabre si el código pasa de ~20 000 líneas o hay varios colaboradores habituales),
  WebAssembly y frameworks.
