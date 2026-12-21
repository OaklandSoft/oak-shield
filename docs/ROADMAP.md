# OakShield – hoja de ruta

Versión actual: **1.8.1**. Todas las fases del plan inicial están hechas.

| Documento | Qué tiene |
|---|---|
| [HISTORY.md](HISTORY.md) | Qué se hizo en cada versión y fase, con archivos y pruebas |
| [DECISIONS.md](DECISIONS.md) | Decisiones tomadas y por qué (no se reabren sin un motivo nuevo) |
| [MANUAL-TESTS.md](MANUAL-TESTS.md) | Qué probar a mano en Brave y Edge tras cada versión |
| [HOW-IT-WORKS.md](HOW-IT-WORKS.md) | Cómo funciona por dentro (en inglés) |
| [../CHANGELOG.es.md](../CHANGELOG.es.md) | Lo que cambia para quien la usa |

## Pendiente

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
