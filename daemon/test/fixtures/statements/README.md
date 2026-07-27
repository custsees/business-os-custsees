# Estados de cuenta sintéticos (fixtures)

**Todo lo que hay aquí es inventado.** Ninguna institución real emitió estos
documentos, ninguna cuenta existe y ninguna cifra corresponde a nadie. Son datos
de prueba fabricados a mano para que los cambios en el pipeline de ingesta
(epic family-finance, PRP 03) se puedan verificar sin subir el estado de cuenta
real de una familia a un repositorio.

## Qué es cada par de archivos

| Archivo | Qué caso cubre |
|---|---|
| `tarjeta-credito.md` / `.expected.json` | Tarjeta con interés, comisión, pago mínimo — y **dos cargos idénticos el mismo día** (el caso del ordinal) |
| `hipoteca.md` / `.expected.json` | Recibo de crédito hipotecario: capital, interés y seguro **separados** |
| `banco-multipagina.md` / `.expected.json` | Cuenta de cheques, tabla que cruza páginas, cuadre exacto de saldo inicial → final |
| `ilegible.md` | Región que no se pudo leer, **marcada** en su lugar en vez de omitida |

`*.md` es la rendición de la **pasada 1** (PDF → markdown): lo que el modelo
debería producir al transcribir el PDF. `*.expected.json` es el resultado de la
**pasada 2** (markdown → estructura): lo que debería acabar en el ledger.

## Por qué markdown y no PDFs

La pasada 1 la hace un modelo leyendo un PDF; no hay forma de afirmar nada sobre
ella en una prueba unitaria sin correr el modelo, así que un PDF committeado sólo
ejercitaría código que no es nuestro. Lo que **sí** se puede verificar de forma
determinista es todo lo que viene después: ordinales, huellas de deduplicación,
claves de comercio, separación capital/interés y cuadre de saldos. Eso es lo que
prueban estos fixtures.

La fidelidad de la pasada 1 se verifica a mano, leyendo la rendición contra el
PDF (ver los criterios de aceptación del PRP 03).
