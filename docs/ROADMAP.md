# OakShield – hoja de ruta

Versión actual: **1.8.0**. Todas las fases del plan inicial están hechas.

| Documento | Qué tiene |
|---|---|
| [HISTORY.md](HISTORY.md) | Qué se hizo en cada versión y fase, con archivos y pruebas |
| [DECISIONS.md](DECISIONS.md) | Decisiones tomadas y por qué (no se reabren sin un motivo nuevo) |
| [MANUAL-TESTS.md](MANUAL-TESTS.md) | Qué probar a mano en Brave y Edge tras cada versión |
| [HOW-IT-WORKS.md](HOW-IT-WORKS.md) | Cómo funciona por dentro (en inglés) |
| [../CHANGELOG.es.md](../CHANGELOG.es.md) | Lo que cambia para quien la usa |

## Pendiente

### Correcciones para la próxima versión (1.8.1)
- [ ] **"Buscar en la web" del menú del navegador se bloquea** (visto en Edge el 19/12/2026, con la
  1.8.0 ya enviada a la tienda). Se selecciona texto, clic derecho → "Buscar en la web": Edge abre
  `www.bing.com/search` en una pestaña nueva marcada como abierta desde la página, y el popup la
  muestra como "Se abrió sin un clic".
  - Causa: `tab-guard.js` (`onCreatedNavigationTarget`) solo ve el clic derecho, que no fue sobre un
    enlace; `decidePopupBase` en `shared/policy.js` aplica "el menú contextual solo abre el enlace
    pulsado" → `context-menu-mismatch`. Desde el fondo no se distingue si la pestaña la abrió la
    página o el menú del navegador.
  - Arreglo previsto: al hacer clic derecho sobre texto seleccionado, `content/isolated.js` guarda
    ese texto en el registro del clic; si enseguida se abre una pestaña de un buscador conocido
    (Bing, Google, DuckDuckGo, Yahoo, Ecosia, Brave Search…) cuya búsqueda es ese mismo texto, se
    permite. Todo lo demás sigue bloqueado; lo peor que podría hacer una página es abrir una
    búsqueda del texto que el usuario seleccionó.
  - Revisar también otras opciones del menú que abren pestañas sin ser un enlace ("Búsqueda
    visual", "Buscar imagen con…", traducir).
  - Pruebas: unitaria en `policy.js` (buscador + mismo texto → permitir; otro texto u otro destino
    → bloquear) y e2e que simule la pestaña abierta tras un clic derecho sobre texto.
  - Mientras tanto: el botón "Abrir" del popup abre la búsqueda.

### Mantenimiento (decidido el 19/12/2026)
Se sigue en JavaScript, sin reescribir en TypeScript ni usar WebAssembly o frameworks. En su lugar,
comprobaciones automáticas en `npm test` y en GitHub (ver [DECISIONS.md](DECISIONS.md)):
- [x] Linter con reglas de seguridad, comprobación de tipos de toda la extensión (modo básico),
  registro de mensajes, prueba de textos y `npm run set-version` (1.6.1).
- [ ] Modo estricto de tipos (`strict` en `tsconfig.json`), archivo a archivo cuando se toque cada
  uno, no de golpe: empezar por los módulos puros (`shared/`, `list-format.js`, `schema.js`,
  `pin-core.js`).
- [ ] Tipos también en `scripts/` (necesita `@types/node`).
- Reabrir TypeScript completo solo si el código pasa de ~20 000 líneas o hay varios colaboradores
  habituales.
