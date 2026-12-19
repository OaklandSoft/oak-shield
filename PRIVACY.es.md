# Política de privacidad de OakShield

*[English](PRIVACY.md)*

**Fecha de entrada en vigor:** 13 de diciembre de 2026 · **Se aplica a:** la extensión de
navegador OakShield de OaklandSoft, en todas las tiendas y cuando se instala desde este repositorio.

## En resumen

OakShield no recoge, vende ni comparte ningún dato sobre ti. No tiene cuentas, analíticas,
telemetría ni anuncios. Todo lo que hace ocurre dentro de tu navegador. La única petición que hace
por su cuenta es descargar sus listas de bloqueo, y con ella no va nada sobre ti ni sobre las
páginas que visitas.

## Qué maneja OakShield y dónde se queda

Para protegerte, OakShield tiene que mirar lo que hacen las páginas. Todo se procesa **en tu
computadora** y nunca se envía a ningún sitio:

| Qué | Para qué | Dónde se guarda |
|---|---|---|
| La dirección de la página y de las pestañas, ventanas y descargas nuevas | Para decidir si un pop-up, una redirección, una descarga o un sitio es no deseado o peligroso | No se guarda, salvo lo de abajo |
| Lo bloqueado en cada pestaña (dirección, motivo, hora) | Para que el popup de la barra lo muestre y puedas permitirlo | Memoria de la sesión del navegador; se borra al cerrarlo |
| Tus ajustes: modos por sitio, destinos permitidos, sitios silenciados, tu propia lista, interruptores | Para que OakShield funcione como elegiste | Almacenamiento local de la extensión en tu navegador; nunca se sincroniza |
| Tu PIN, si lo configuras | Para proteger los ajustes | Solo un hash con sal (PBKDF2-SHA256), nunca el PIN |
| Las listas de bloqueo descargadas | Para bloquear dominios peligrosos | Almacenamiento local de la extensión en tu navegador |

Puedes restablecer tus ajustes cuando quieras en **Ajustes → Copia de seguridad → Restablecer toda
la configuración**. Al quitar la extensión se borra todo lo que guardó.

## La única petición de red

Cada 6 horas (y cuando pulsas **Buscar actualizaciones ahora**), OakShield descarga sus listas de
bloqueo de la página pública del proyecto en GitHub:
`https://github.com/OaklandSoft/oak-shield/releases/tag/lists`.

- La petición pide los mismos archivos públicos para todo el mundo. No lleva ningún identificador,
  ni ajustes, ni información sobre las páginas que visitas.
- Como en cualquier descarga, GitHub recibe tu dirección IP y la versión de tu navegador. Eso lo
  cubre la [declaración de privacidad de GitHub](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement).
  OaklandSoft no tiene acceso a esos datos.
- Las listas van firmadas digitalmente, y OakShield rechaza cualquier lista que no coincida con la
  firma.
- Puedes desactivarlo en **Ajustes → Listas de bloqueo de red → Actualizar listas
  automáticamente**. Las listas incluidas en la extensión siguen funcionando.

## Lo que solo ocurre cuando haces clic

- **Los enlaces de reporte** (en la página de aviso y en el popup) copian la dirección al
  portapapeles y abren en una pestaña nueva el formulario oficial de ese servicio (por ejemplo
  Google Safe Browsing o los autores de la lista). No se envía nada salvo que tú la pegues y envíes
  el formulario, y entonces va directamente a ese servicio, bajo su propia política de privacidad.
- **Reportar a OakShield** (en la pantalla "Reportar…" del popup, y "¿Es un error?" en un sitio
  bloqueado por la propia revisión de OakShield) abre en una pestaña nueva el formulario de OakShield
  en GitHub, con solo el nombre del sitio (no la página exacta), lo que elegiste y la versión de
  OakShield ya escritos. No se envía nada salvo que lo envíes allí con tu cuenta de GitHub; entonces
  es público en GitHub, bajo la política de privacidad de GitHub, y OaklandSoft solo lo usa para
  revisar ese sitio.
- **Comprobar** (junto al interruptor de WebRTC) hace una prueba dentro de una de tus páginas web
  abiertas para ver qué podría saber esa página de tus conexiones de red. No usa ningún servidor ni
  envía nada; el resultado solo se te muestra a ti.
- **Los enlaces a páginas de ayuda** (por ejemplo la guía de DNS seguro) abren la página en una
  pestaña nueva, como cualquier enlace.

## Permisos

Cada permiso y para qué se necesita está en
[Cómo funciona → Permisos y privacidad](docs/HOW-IT-WORKS.md#permissions-and-privacy) (en inglés).
El permiso opcional `privacy` solo se pide si activas **Ocultar mi IP local a WebRTC**, y se
devuelve al desactivarlo.

## Política de datos de usuario de la Chrome Web Store

El uso de la información por parte de OakShield cumple la
[Política de datos de usuario de la Chrome Web Store](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq),
incluidos los requisitos de uso limitado. La información solo se usa para ofrecer las funciones de
protección de OakShield, nunca se transfiere a nadie y nunca se usa para publicidad, crédito ni
ningún fin ajeno a ese propósito único.

## Menores

OakShield no recoge datos de nadie, tampoco de menores.

## Cambios en esta política

Cualquier cambio se publica en este archivo, y su historial completo es público en este
repositorio. Si OakShield alguna vez necesitara enviar algún dato, te lo preguntaría antes, y esta
política se actualizaría antes de publicar esa versión.

## Contacto

Preguntas sobre privacidad: abre una issue en
[github.com/OaklandSoft/oak-shield/issues](https://github.com/OaklandSoft/oak-shield/issues).
Problemas de seguridad: repórtalos en privado como se explica en [SECURITY.md](SECURITY.md).
