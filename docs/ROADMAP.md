# OakShield – hoja de ruta

Versión actual: **1.6.0**. Todas las fases del plan inicial están hechas.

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
- [ ] Tipos (`npm run typecheck`) en los archivos que aún no se comprueban: se añaden a
  `tsconfig.json` cuando se toque cada uno, no de golpe.
- Reabrir TypeScript completo solo si el código pasa de ~20 000 líneas o hay varios colaboradores
  habituales.
