<p align="center">
  <img src="assets/logo/oak-a-verde-hoja.svg" width="112" alt="Logo de OakShield">
</p>

<h1 align="center">OakShield</h1>

<p align="center">
  <b>by <a href="https://oaklandsoft.com">OaklandSoft</a></b><br>
  Bloqueador gratuito y de código abierto de pop-ups, malware y phishing para navegadores Chromium.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/oakshield-by-oaklandsoft/bhliikmfhaoickfdhfldafkohcfimncm?hl=es"><img src="https://img.shields.io/badge/Chrome%20Web%20Store-instalar-4285F4?logo=chromewebstore&logoColor=white" alt="Chrome Web Store"></a>
  <a href="https://github.com/OaklandSoft/oak-shield/actions/workflows/tests.yml"><img src="https://github.com/OaklandSoft/oak-shield/actions/workflows/tests.yml/badge.svg" alt="Pruebas"></a>
  <img src="https://img.shields.io/github/manifest-json/v/OaklandSoft/oak-shield?filename=extension%2Fmanifest.json&label=versi%C3%B3n&color=16a34a" alt="Versión">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-GPL--3.0--or--later-blue" alt="Licencia: GPL-3.0-or-later"></a>
  <img src="https://img.shields.io/badge/telemetría-ninguna-16a34a" alt="Sin telemetría">
  <img src="https://img.shields.io/badge/manifest-v3-64748b" alt="Manifest V3">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Brave-compatible-FB542B?logo=brave&logoColor=white" alt="Brave">
  <img src="https://img.shields.io/badge/Microsoft%20Edge-compatible-0078D7?logo=microsoftedge&logoColor=white" alt="Microsoft Edge">
  <img src="https://img.shields.io/badge/Google%20Chrome-compatible-4285F4?logo=googlechrome&logoColor=white" alt="Google Chrome">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Español</b>
  &nbsp;|&nbsp;
  <a href="#funciones">Funciones</a> ·
  <a href="#instalación">Instalación</a> ·
  <a href="#privacidad">Privacidad</a> ·
  <a href="docs/HOW-IT-WORKS.md">Cómo funciona</a> ·
  <a href="CHANGELOG.es.md">Cambios</a> ·
  <a href="CONTRIBUTING.md">Contribuir</a>
</p>

<p align="center">
  <img src="docs/images/notice.png" width="860" alt="En la web de un periódico, OakShield bloquea la ventana que intenta abrir un anuncio y muestra un pequeño aviso">
</p>

---

Ventanas que no pediste. Una casilla de "no soy un robot" que te pide pegar un comando en Windows.
Una descarga que empieza sola. Una página que imita a tu banco. Estas trampas aparecen en todo tipo
de sitios, también en páginas legítimas con un anuncio malicioso o una web hackeada.

**OakShield las detiene antes de que lleguen a ti.** Lo que tú decides abrir, se abre. Lo que una
página intenta hacer a tus espaldas, no.

Todo funciona en tu navegador: sin cuentas, sin rastreo, y nada sobre tu navegación sale de tu
computadora.

## Funciones

| | |
|---|---|
| 🚫 **Pop-ups y redirecciones** | Bloquea pop-ups, pop-unders y redirecciones que no pediste. Un enlace que pulsaste de verdad se sigue abriendo. |
| 🧭 **Modo por sitio** | **Inteligente** (por defecto), **Estricto**, **Preguntar** (pregunta antes de abrir cualquier pestaña) o **Apagado**, desde la barra. |
| 🛡️ **Listas de malware y phishing** | Más de 500 000 dominios peligrosos se detienen antes de que cargue la página, con un aviso claro. Se actualizan cada 6 horas. |
| 🧪 **Anti-malware** | Frena ataques ClickFix (falsos CAPTCHA que te hacen pegar comandos), descargas peligrosas, falsas actualizaciones del navegador y falso soporte técnico. |
| 🎣 **Anti-phishing** | Te avisa en sitios que imitan a marcas conocidas (`paypa1.com`, `micros0ft-login…`). |
| 🧹 **Limpieza** | Oculta cajas de redes de anuncios y quita capas que bloquean la página o el desplazamiento. |
| 🔒 **Conexiones** | Cambia los sitios a HTTPS y puede ocultar tu IP local a WebRTC. |
| 📌 **Tu propia lista** | Bloquea cualquier sitio con un clic; reporta sitios peligrosos o errores a OakShield o a los autores de las listas. |
| 🔑 **PIN opcional** | Protege los ajustes de otras personas que usen la misma computadora. |

## Capturas

<p align="center">
  <img src="docs/images/popup.png" height="360" alt="Popup de la barra">
  &nbsp;&nbsp;
  <img src="docs/images/blocked.png" height="360" alt="Página de aviso">
</p>
<p align="center"><sub>Izquierda: el popup de la barra, con el modo por sitio y lo bloqueado. Derecha: la página de aviso de un sitio peligroso.</sub></p>

<p align="center">
  <img src="docs/images/options.png" width="760" alt="Página de ajustes">
</p>
<p align="center"><sub>Ajustes: listas de bloqueo, anti-malware y más</sub></p>

Las capturas muestran la interfaz en inglés; la extensión también está en español.

## Ejemplo: una falsa casilla de "no soy un robot" (ClickFix)

**La trampa.** Una página hackeada o maliciosa muestra lo que parece un CAPTCHA normal. Al marcar
la casilla, la página copia a escondidas un comando en tu portapapeles y te pide pulsar
<kbd>Win</kbd>+<kbd>R</kbd>, <kbd>Ctrl</kbd>+<kbd>V</kbd> y <kbd>Enter</kbd>. Esas tres teclas
pegan el comando en Windows y lo ejecutan, y este descarga malware, a menudo un programa que roba
contraseñas y datos bancarios. Este ataque se conoce como **ClickFix**.

<p align="center">
  <img src="docs/images/clickfix.png" width="760" alt="Una falsa casilla de &quot;no soy un robot&quot; en una web hackeada; OakShield bloquea el comando que intenta copiar">
</p>
<p align="center"><sub>Los números y la franja amarilla se añadieron a la captura para explicarla.</sub></p>

**Lo que hizo OakShield.**

1. **La página mostró su falsa verificación.** Nada te impide verla ni hacer clic en ella.
2. **OakShield bloqueó la copia.** Cuando la página intentó poner un comando peligroso en el
   portapapeles, OakShield lo impidió y mostró el aviso *Comando peligroso bloqueado* (en la
   captura, en inglés: *Dangerous command blocked*).
3. **Dejó un aviso en su lugar.** Si sigues los pasos de todos modos, lo que se pega es el aviso de
   OakShield, no el comando, así que no se ejecuta nada.

El texto que seleccionas y copias tú nunca se modifica. Todo ocurre en tu navegador y no se envía
nada a ningún sitio.

## Instalación

**[Instala OakShield desde la Chrome Web Store](https://chromewebstore.google.com/detail/oakshield-by-oaklandsoft/bhliikmfhaoickfdhfldafkohcfimncm?hl=es)**.
Funciona en Google Chrome, Brave y otros navegadores Chromium. En Microsoft Edge, permite las
extensiones de otras tiendas cuando Edge lo pregunte. Microsoft Edge Add-ons: próximamente.

### Desde el código

Para desarrollo, o para probar cambios antes de que lleguen a la tienda. Quita antes la versión de
la tienda: dos copias de OakShield a la vez se estorban.

1. Descarga este repositorio (**Code → Download ZIP**) y descomprímelo, o clónalo con git.
2. Abre la página de extensiones: `brave://extensions`, `edge://extensions` o `chrome://extensions`.
3. Activa el **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y elige la carpeta `extension/`.
5. Fija el icono de OakShield en la barra.

**En Brave:** mantén activados los Brave Shields. Ellos bloquean rastreadores y anuncios; OakShield
añade protección contra pop-ups, estafas y malware.

## Privacidad

- **No recoge datos.** OakShield no tiene analíticas, telemetría ni cuentas.
- **Sin código remoto.** Todo lo que ejecuta la extensión está en este repositorio.
- **Una descarga, nada enviado.** Lo único que OakShield descarga por su cuenta es la actualización
  de sus listas de bloqueo (cada 6 horas), desde las
  [releases de GitHub](https://github.com/OaklandSoft/oak-shield/releases/tag/lists) de este
  repositorio. Las listas van firmadas y la petición no lleva nada sobre ti ni sobre las páginas que
  visitas. Puedes desactivarla; las listas incluidas en la extensión siguen funcionando. La
  comprobación de dominios imitadores usa una lista de marcas incorporada.
- **Tus ajustes se quedan en tu computadora.** Se guardan en local y nunca se sincronizan.

Lee la [política de privacidad](PRIVACY.es.md) completa. Cada permiso y para qué sirve se explica en
[How it works → Permissions and privacy](docs/HOW-IT-WORKS.md#permissions-and-privacy) (en inglés).

## Cómo funciona

Un clic real no basta: los scripts de anuncios reutilizan tu clic para abrir sus propias ventanas.
OakShield deja pasar un pop-up solo cuando tu clic muestra intención de ir a **ese** destino, y lo
hace cumplir en dos capas independientes: una protección dentro de la página y otra en segundo
plano que los scripts de la página no pueden alcanzar.

La descripción técnica completa está en **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)** (en inglés).

## Desarrollo

Necesita Node.js 22 o posterior.

```sh
npm install          # solo herramientas de desarrollo (nada de npm va dentro de la extensión)
npm run browser      # instala el Chromium que usan las pruebas
npm test             # pruebas unitarias
npm run test:e2e     # pruebas completas: la extensión contra un laboratorio de técnicas de ataque reales
npm run lab          # el laboratorio en http://localhost:8787, para probar a mano
npm run package      # el zip para la Chrome Web Store y Edge Add-ons, en dist/
```

## Contribuir

OakShield lo desarrolla OaklandSoft y no acepta aportaciones de código (pull requests). Los reportes
de fallos, bloqueos erróneos, amenazas no detectadas e ideas son muy bienvenidos: abre un issue y
elige el formulario que corresponda. Lee **[CONTRIBUTING.md](CONTRIBUTING.md)** para ver cómo. Problemas de seguridad: sigue **[SECURITY.md](SECURITY.md)**
y no abras un issue público.

## Créditos

Las listas de bloqueo se construyen con
[Phishing.Database](https://github.com/Phishing-Database/Phishing.Database),
[PhishDestroy](https://github.com/phishdestroy/destroylist),
[ShadowWhisperer BlockLists](https://github.com/ShadowWhisperer/BlockLists),
[CERT Polska](https://cert.pl/en/warning-list/) y
[EasyList](https://easylist.to/). Gracias a sus autores. Licencias y atribuciones en
[extension/rules/SOURCES.md](extension/rules/SOURCES.md).

## Licencia

Copyright (C) 2026 OaklandSoft.

OakShield es software libre, publicado bajo la **Licencia Pública General de GNU v3.0 o posterior**
([LICENSE](LICENSE)), con los términos adicionales de [NOTICE.md](NOTICE.md). Trabajamos para que
sea eficaz y segura, pero ninguna protección es perfecta: se ofrece **tal cual, sin garantía**, y
la usas bajo tu propio riesgo.

Los nombres "OakShield" y "OaklandSoft" y sus logos son marcas de OaklandSoft y no están cubiertos
por la licencia: ver [TRADEMARKS.md](TRADEMARKS.md). Los documentos legales oficiales están en
inglés.
