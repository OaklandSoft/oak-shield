# OakShield – qué probar en Brave y Edge (tras `git pull`)

Las pruebas automáticas (`npm test` y `npm run test:e2e`) usan Chromium; esta lista es lo que se
prueba a mano en los navegadores reales.


Preparación, en cada navegador:
1. `brave://extensions` o `edge://extensions` → ↻ en OakShield → comprueba que pone **1.9.0**.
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
- [ ] (1.6.1) Sin cambios visibles: repaso rápido de que el popup (modos, "Reportar…"), la configuración
  (cada pestaña, PIN si lo usas) y los avisos de pop-ups siguen igual que en la 1.6.0.
- [ ] (1.7.0) Configuración → Protección: cada opción tiene título claro, una línea, la marca
  "Recomendado" (WebRTC: "Recomendado si usas VPN") y "Más detalles" que se abre sin cambiar el
  interruptor. Ya no aparece la frase de "próximas versiones".
- [ ] (1.7.0) "Sitios que se abren siempre sin HTTPS" sale justo debajo de "Abrir las webs en su versión
  segura (HTTPS)" y desaparece al apagar ese interruptor. Añadir un sitio sigue funcionando.
- [ ] (1.7.0) Popup: en Apagado se lee que malware y phishing siguen activos; el desplegable dice
  "Avisos en la página (en todos los sitios)"; el botón dice "Quitar lo que tapa la página".
- [ ] (1.7.0) Copia de seguridad → "Restablecer toda la configuración": el mensaje enumera también tu
  lista de bloqueo (pulsa Cancelar si no quieres borrar nada).
- [ ] (1.8.0) Laboratorio `download-auto.html` y `downloads.html` → "setup.exe": sale una ventana pequeña
  de OakShield "¿Descargar este archivo?" con el nombre y "Desde: localhost:8787". "Descargar" lo
  guarda; "Cancelar" no. Si no respondes en ~8 s, la descarga se detiene y la ventana lo dice; "Descargar"
  la vuelve a pedir.
- [ ] (1.8.0) `download-noreferrer.html`: también pregunta (sin la línea "Página:"). Abre dos páginas de
  descarga seguidas: las dos esperan en la misma ventana; cerrarla cancela ambas.
- [ ] (1.8.0) Configuración → Protección → "Preguntar antes de descargar": prueba "Todos los archivos" con
  "manual.pdf" (pregunta) y "Nunca" con `download-from-other-site.html` → enlace (se bloquea con aviso en
  la página). Vuelve a dejar "Solo programas".
- [ ] (1.8.0) `fake-support.html` → "Scan now": el aviso tapa toda la página con un fondo oscuro y no se
  puede pulsar nada detrás; "Quedarme" lo quita. El ← Atrás del navegador sigue funcionando.
- [ ] (1.8.0) Comprueba en Brave y en Edge que la ventana de pregunta sale centrada y delante, y que
  "Preguntar dónde guardar cada archivo" del navegador (si lo usas) pregunta después de OakShield.
- [ ] (1.8.1) Selecciona texto en cualquier página → clic derecho → "Buscar en la web" (Edge) o "Buscar
  … en Google/Brave" (Brave): la búsqueda se abre en una pestaña nueva y el popup no la muestra como
  bloqueada. Con una imagen → "Buscar imagen" / "Búsqueda visual", si tu navegador la abre en pestaña.
  Laboratorio: `context-search.html`.
- [ ] (1.8.1) Repite en un sitio con modo Preguntar: la búsqueda también se abre sin preguntar.
- [ ] (1.9.0) Laboratorio `clone-login.html?brand=microsoft` (y `google`, `apple`, `cdn`): aviso rojo
  "Inicio de sesión falso" que tapa la página antes de escribir; "Salir de esta página" la cierra.
- [ ] (1.9.0) Inicia sesión de verdad en Microsoft (login.microsoftonline.com / login.live.com), Google
  (accounts.google.com) e iCloud: **ningún aviso**. Anota cualquier sitio legítimo donde salga.
- [ ] (1.9.0) Descarga un archivo `.rdp` o `.py` cualquiera (por ejemplo, guarda uno de texto con esa
  extensión desde el laboratorio): sale la ventana "¿Descargar este archivo?". Un `.xml` o `.txt` no
  pregunta.
- [ ] (1.9.0) Configuración → Centro → "Protege tus sesiones": las tres protecciones salen con ✓; los
  5 pasos tienen sus botones y abren la página correcta (Google, Microsoft, Apple; "Abrir
  edge://settings/help" o "brave://…" según el navegador; extensiones). Apaga Anti-phishing: sale "!" y
  el enlace "Actívalo en Protección".
- [ ] Navega un rato por tus sitios habituales: anota cualquier cosa rota
  (vídeo que no arranca, botón que no responde) y en qué sitio.
