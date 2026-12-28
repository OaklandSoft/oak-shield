# Registro de cambios

*[English](CHANGELOG.md)*

Qué cambia para ti en cada versión de OakShield. Las funciones nuevas suben el segundo número de la
versión (1.2.0 → 1.3.0) y los arreglos el tercero (1.2.0 → 1.2.1). Las listas de bloqueo se
actualizan solas cada 6 horas, sin versión nueva, así que no aparecen aquí.

## [Sin publicar]

## [1.9.0] – 2026-12-21

### Añadido
- Aviso de inicios de sesión falsos: una copia de la página de inicio de sesión de Microsoft, Google
  o Apple en otro dominio. Estas copias pasan tu contraseña y tu código de verificación a la página
  real y se quedan con tu sesión, así que pueden robar tu cuenta aunque tengas verificación en dos
  pasos, y su dirección a menudo no se parece en nada a la de la marca. OakShield reconoce el
  formulario propio de la página oficial en un dominio que no es de la marca y tapa la página antes
  de que escribas nada. Todo se comprueba en tu equipo, con el interruptor de Anti-phishing.
- Más tipos de archivo cuentan como programas, tras revisarlos con la lista de descargas peligrosas
  del propio Chromium y con ataques recientes: conexiones de Escritorio remoto (.rdp), archivos de App
  Installer (.appinstaller), parches de Windows (.msp), paquetes de solución de problemas (.diagcab),
  plantillas y complementos de Office con macros (.dotm, .xlam…), bases de datos de Access, consultas
  web de Excel (.iqy, .slk), más scripts de Windows (.wsc, .sct…), scripts de Python, scripts, flujos
  y perfiles de configuración de macOS (.applescript, .workflow, .mobileconfig), lanzadores de Linux
  (.desktop) y apps de Android (.apk).
- "Protege tus sesiones" en el centro de navegación segura (Configuración → Centro): lo que ya hace
  OakShield contra el robo de sesiones y cinco pasos con botones a las páginas correctas: usar llaves
  de acceso, cerrar las sesiones que no reconozcas, mantener el navegador actualizado, revisar tus
  extensiones y no pegar nunca comandos que te pida una web.

## [1.8.1] – 2026-12-20

### Arreglado
- "Buscar en la web" y "Buscar imagen con…" del menú del clic derecho del navegador (visto en Edge)
  se bloqueaban como una ventana abierta sin clic. Ya se abren en los buscadores habituales (Bing,
  Google, DuckDuckGo, Yahoo, Ecosia, Brave Search y otros); cualquier otra cosa que se abra tras un
  clic derecho sigue bloqueada.

## [1.8.0] – 2026-12-19

### Añadido
- "Preguntar antes de descargar" (Configuración → Protección → Anti-malware), con tres respuestas:
  solo programas (recomendado, por defecto), todos los archivos o nunca. Una ventana pequeña de
  OakShield muestra el archivo y de dónde viene, con "Descargar" y "Cancelar"; varias descargas
  esperan en una sola lista y cerrar la ventana las cancela. Sustituye al interruptor "Descargas
  peligrosas".
- Más tipos de archivo cuentan como programas: instaladores de macOS y Linux (.mpkg, .AppImage,
  .deb, .rpm, .run), documentos de Office con macros (.docm, .xlsm, .pptm) y archivos de OneNote
  (.one).

### Cambiado
- Los avisos de falso soporte técnico, de verificación falsa y de sitio imitador antes de escribir
  una contraseña tapan ahora toda la página: no se puede pulsar nada detrás hasta que eliges "Salir
  de esta página" o "Quedarme".
- El aviso de falso soporte técnico es más corto y empieza por lo importante: no llamar ni instalar
  nada. Los avisos de peligro llevan un borde y un halo rojos para verse de un vistazo y dicen
  "Aviso de OakShield" junto al título.
- Los avisos en la página muestran el logo de OakShield completo.

### Corregido
- Un programa que empezaba a descargarse solo se dejaba pasar si habías pulsado un enlace en la
  página anterior de la misma pestaña. Ahora un clic solo cuenta en el mismo sitio.
- Una página podía evitar que se revisaran sus descargas ocultando su propia dirección. Ahora
  también se pregunta por ellas.
- Los avisos de peligro podían cerrarse solos al sacar el ratón de la página o cuando la página
  intentaba abrir pop-ups. Ahora solo se cierran con "Salir de esta página" o "Quedarme".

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

[Sin publicar]: https://github.com/OaklandSoft/oak-shield/compare/v1.9.0...HEAD
[1.9.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.8.1...v1.9.0
[1.8.1]: https://github.com/OaklandSoft/oak-shield/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/OaklandSoft/oak-shield/compare/v1.7.0...v1.8.0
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
