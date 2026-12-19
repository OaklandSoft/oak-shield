# Registro de cambios

*[English](CHANGELOG.md)*

Qué cambia para ti en cada versión de OakShield. Las funciones nuevas suben el segundo número de la
versión (1.2.0 → 1.3.0) y los arreglos el tercero (1.2.0 → 1.2.1). Las listas de bloqueo se
actualizan solas cada 6 horas, sin versión nueva, así que no aparecen aquí.

## [Sin publicar]

## [1.7.0] – 2026-12-19

### Cambiado
- La configuración se entiende mejor: cada protección tiene un título claro, una línea corta, una
  marca "Recomendado" y sus detalles en "Más detalles". Palabras técnicas como "capa" o "destino"
  se cambian por otras de uso diario.
- Las excepciones de "Abrir las webs en su versión segura (HTTPS)" están ahora justo debajo de ese
  interruptor, con una línea que explica cuándo usarlas.
- "Apagado" dice ahora que la protección contra malware, phishing y sitios peligrosos sigue activa,
  y el ajuste de avisos del menú de la barra dice que se aplica a todos los sitios.

### Corregido
- "Restablecer toda la configuración" enumera ahora todo lo que borra, también tu propia lista de
  bloqueo.
- La pestaña Protección ya no dice que las listas de bloqueo y la protección contra malware y
  phishing llegarán en próximas versiones: ya están.

## [1.6.1] – 2026-12-19

### Cambiado
- Por dentro: el código de OakShield se comprueba ahora automáticamente en busca de errores de tipos,
  de formas inseguras de tratar el texto de una página y de mensajes entre sus partes que no
  coinciden. No cambia nada en cómo funciona.

## [1.6.0] – 2026-12-19

### Añadido
- Nuevo aviso ante páginas de verificación falsas que te piden ejecutar un comando en tu equipo.
- Más protección contra comandos peligrosos en Mac.
- Aviso en las páginas de Microsoft, Google y GitHub donde se escribe un código para conectar un dispositivo.
- Nueva fuente en la lista de malware y phishing: CERT Polska.

## [1.5.0] – 2026-12-19

### Añadido
- **Reporta un sitio a OakShield.** "Reportar…" del popup abre su propia pantalla: elige Google,
  Microsoft u **OakShield**. Con OakShield, indica si el sitio es peligroso o se bloqueó por error;
  GitHub se abre con el aviso ya escrito. Solo se envía el nombre del sitio (nunca la página exacta ni
  nada tuyo), y solo cuando lo envías allí. Una persona revisa cada aviso.
- "¿Es un error?" de la página de aviso lleva al formulario de OakShield cuando el sitio lo bloqueó la
  propia revisión de OakShield, que aparece como "Revisión de OakShield" en Ajustes y en Acerca de.

## [1.4.1] – 2026-12-18

### Corregido
- En casos poco frecuentes, una pestaña podía recargarse sola una y otra vez después de que
  OakShield bloqueara algo. Ahora se mantiene estable.

## [1.4.0] – 2026-12-18

### Añadido
- El **Centro de navegación segura** tiene guía para **Google Chrome** (DNS seguro, Navegación segura,
  conexiones seguras) y otra con pasos generales para los **demás navegadores Chromium** (Opera,
  Vivaldi…). Reconoce Chrome y Opera, y cuando no sabe qué navegador es muestra los pasos generales
  en vez de la guía de Brave.

### Corregido
- En **Microsoft Edge**, los accesos de la página de nueva pestaña se cerraban como si fueran
  pop-ups. Ahora se abren con normalidad, igual que los enlaces de las tiendas de extensiones.

## [1.3.0] – 2026-12-16

### Añadido
- Sección **Novedades** en la configuración con los cambios de las últimas versiones, y un aviso
  en el menú de OakShield tras cada actualización ("Actualizado a la 1.3.0 · Ver novedades"). No
  se descarga nada: las notas van dentro de la extensión.

### Cambiado
- La configuración se divide en **pestañas**: cada apartado en su propia página, con el actual
  marcado en el menú. El **Centro de navegación segura** es una pestaña más en vez de una página aparte.

## [1.2.0] – 2026-12-16

### Añadido
- Sección **Acerca de** en la configuración (también se abre desde el número de versión de
  arriba): versión, licencia, créditos de las listas de bloqueo y enlaces al código, a la política
  de privacidad y al soporte.

### Cambiado
- Las listas de bloqueo incluidas en la extensión, que se usan hasta la primera actualización
  automática, están al día (más de 521 000 dominios peligrosos).

## [1.1.0] – 2026-12-15

### Cambiado
- **Quitar capas automáticamente** vigila mientras la página está abierta, no solo hasta el primer
  clic. Cada capa que quita muestra un aviso con **Mostrarla** (la capa vuelve y no se toca más en
  esa página) y **Permitir en este sitio** (desactiva la opción para ese sitio).
- Al cambiar un modo o un ajuste, la página ya no se queda un momento sin protección.

### Corregido
- No se quitaban las capas que una página muestra quitando el atributo `hidden`.

## [1.0.1] – 2026-12-13

### Añadido
- WebRTC: una explicación sencilla en la configuración y un botón **Comprobar** que te dice si las
  webs pueden ver tus conexiones de red.

## [1.0.0] – 2026-12-13

Primera versión publicada en la Chrome Web Store:
- Bloquea pop-ups, pop-unders y redirecciones que no pediste, con cuatro modos por sitio
  (Inteligente, Estricto, Preguntar y Apagado).
- Listas de malware y phishing con más de 500 000 dominios peligrosos, actualizadas cada 6 horas.
- Frena ataques ClickFix, descargas peligrosas, falsas actualizaciones del navegador y páginas de
  falso soporte técnico.
- Avisa en sitios imitadores que copian marcas conocidas.
- Oculta recuadros de redes de anuncios agresivas y quita capas que bloquean la página.
- Mejora los sitios a HTTPS y puede ocultar tu IP local a WebRTC.
- Tu propia lista de bloqueo, un PIN opcional y copia de seguridad de los ajustes.

[Sin publicar]: https://github.com/OaklandSoft/oak-shield/compare/v1.7.0...HEAD
[1.7.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/OaklandSoft/oak-shield/releases/tag/v1.0.0
