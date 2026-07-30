# PRP 24 — Inversiones: subtipos, vista dedicada, y el cierre que las hace visibles

> **Status: ✅ IMPLEMENTED (2026-07-30).** Las 8 fases landed en
> `feat/investments-view`. Verificado: `npm run typecheck` (app + daemon),
> `npm run build`, `npm run i18n:lint` limpios, `npm test -w daemon` 118/118.
> Migración aplicada al proyecto Supabase enlazado (`supabase db push`).
>
> **Datos reales, con confirmación explícita en cada paso:**
> - Fase 1: 14 cuentas duplicadas fusionadas (32→18), incluyendo dos casos
>   ambiguos (`Chase Card ••3008` = reemisión de Sapphire; `American Express` =
>   Amex Blue Cash Preferred) resueltos por el dueño, no asumidos.
> - Fase 8: 4 cuentas de inversión dadas de alta (401k, HSA, brokerage, cripto)
>   y el **primer cierre de la instalación** registrado — deliberadamente
>   **parcial** (solo inversiones, decisión del dueño): `latest_close` ahora
>   reporta `net_worth_base: 306460` pero `liquid_base: 0` y
>   `debt_total_base: 0`, exactamente el subestimado que el diseño advierte.
>
> **Desviaciones del plan, todas deliberadas:**
> - El 401(k) de Accenture mezcla aportaciones pre-tax y Roth en un solo
>   balance — el estado de cuenta no las separa, así que se registró como UNA
>   cuenta `401k`, no dos. La distinción `401k`/`roth_401k` en el schema sigue
>   sirviendo para instalaciones donde el proveedor sí separa los balances.
> - La HSA se registró como una sola cuenta combinando Cash + Investment
>   (mismo criterio: el usuario la piensa como un solo tipo, no dos).
> - `create_account` ganó una fila en la tabla de POST actions de
>   `docs/FINANCES.md` — no existía documentada antes de este PRP, era un hueco
>   preexistente que tocaba arreglar de paso al documentar `investment_subtype`.
> - `FAMILY_ONLY` gana `'inversiones'` — el plan original decía lo contrario
>   ("no va en FAMILY_ONLY"), corregido durante la implementación al notar que
>   `BalanceView` ya oculta deuda/inversiones en modo `business`
>   (`showDebts={familyMode}`); una pestaña nueva que ignorara ese mismo
>   criterio habría sido la pantalla a medias que el propio comentario del
>   código advierte evitar.

## Léelo primero: hoy esta vista saldría VACÍA

Antes del diseño, el hallazgo que ordena todo lo demás. Contra la instalación
real, hoy mismo:

```
accounts: 32          snapshots: 0
summary.investments: []      summary.debts: []      debt_total_base: 0
latest_close: null
```

`summary.investments[]` se deriva **exclusivamente de los `balances` del último
cierre** (`route.ts:374-390`). Cero cierres ⇒ cero inversiones, cero deudas,
patrimonio neto `—`. **La vista Balance ya está vacía hoy**, con 20+ tarjetas de
crédito reales cargadas y 55 estados de cuenta procesados: nadie ha registrado
nunca un `add_snapshot`.

Y la razón por la que nadie lo ha registrado:

> **No existe una herramienta `add_snapshot` en el daemon.**
> `BUSINESS_OS_TOOL_IDS` (`daemon/src/agent/tools/index.ts:60-72`) no la tiene.
> Tampoco `add_recurring`. El API las expone, el agente no las alcanza.

Es exactamente el mismo callejón sin salida que el usuario acaba de reportar en
Cobros Fijos: la pantalla dice *"Dile a tu agente: carga mis suscripciones"* y el
agente **no puede** — no tiene la herramienta. Los 9 cobros fijos que se dieron
de alta esta semana entraron por un POST directo desde un script, no por el
agente.

**Conclusión que cambia el alcance**: construir subtipos + una vista bonita sin
cerrar este hueco produce una tercera pantalla vacía con un mensaje que promete
algo que el agente no puede cumplir. El camino de escritura es parte de este
PRP, no una dependencia de otro.

---

## Por qué (el resto)

El usuario tiene 401(k), HSA, Roth 401(k), broker (acciones) y cripto, y
preguntó cómo darles su propio módulo. Lo que **ya existe y funciona**:

- `finance_accounts.kind = 'inversion'` (migración
  `20260727010000_finance_documents.sql:13-27`), que ya cuenta para patrimonio
  neto sin contar como líquido (`computeSnapshotTotals`, `route.ts:163-179`).
- `summary.investments[]` en el GET — real, no un stub (`route.ts:371-390`).
- `BalanceView.tsx:84-97` ya renderiza esa lista.
- `doc_type: 'inversion'` en `finance_documents` para subir estados de cuenta de
  inversión.

**Los huecos reales**, en orden de qué tan bloqueante es cada uno:

| # | Hueco | Dónde | Bloquea |
|---|---|---|---|
| 1 | No hay tool `add_snapshot` — el agente no puede registrar un cierre | `daemon/src/agent/tools/` | **Todo.** Sin cierre no hay inversiones que mostrar |
| 2 | No hay tool `add_recurring` — misma promesa rota en Cobros Fijos | idem | El empty state de esta vista repetiría la mentira |
| 3 | `create_finance_account` no acepta subtipo | `finance-docs.ts:296-315` | El agente no puede marcar una cuenta como 401k |
| 4 | No hay columna de subtipo | schema | Un 401k y una wallet de cripto son indistinguibles |
| 5 | Ninguna skill sabe qué hacer con un estado de cuenta de inversión | `statement-ingestion/SKILL.md` | Ingestar un 401k produce basura o nada |
| 6 | `finance-analyst` no menciona patrimonio ni inversiones | `finance-analyst/SKILL.md` | El agente no reporta lo que ahora puede ver |
| 7 | Cuentas duplicadas en la base | datos | Un cierre por nombre se parte en dos |

**Alcance decidido con el usuario**: balance mensual por cuenta. **NO** se
construye modelo de holdings (ticker, shares, precio en vivo, cost basis) — es
un PRP distinto y mucho más grande.

---

## Diseño

### 1. El camino de escritura (daemon) — *lo que faltaba*

**`daemon/src/agent/tools/finanzas.ts`** — dos herramientas nuevas:

```ts
export const addSnapshotTool = tool(
  'add_snapshot',
  'Registra un CIERRE: los saldos de las cuentas en una fecha. Es la ÚNICA vía '
  + 'por la que patrimonio neto, deuda total e inversiones aparecen en la app — '
  + 'sin un cierre esas pantallas salen vacías aunque el ledger tenga movimientos. '
  + 'IMPORTANTE: incluye TODAS las cuentas con saldo, no solo unas cuantas: una '
  + 'cuenta ausente se computa como si no existiera y el patrimonio queda subestimado.',
  {
    snapshot_date: z.string().optional().describe('YYYY-MM-DD; por defecto hoy en FINANCE_TZ.'),
    balances: z.array(z.object({
      account: z.string().describe('Nombre exacto de una cuenta existente (case-insensitive).'),
      balance: z.number().describe('Saldo. En DEUDA es el monto que se DEBE, en positivo.'),
      currency: z.string().optional().describe('Por defecto la moneda de la cuenta.'),
    })).describe('Un renglón por cuenta.'),
    notes: z.string().optional(),
  },
  ...
)

export const addRecurringTool = tool(
  'add_recurring',
  'Da de alta un cobro fijo (suscripción, renta, servicio). Aparece en Cobros '
  + 'Fijos y alimenta "ya comprometido" y el burn base.',
  { name, category?, periodicity?, charge_day, charge_month?, currency, amount, account?, notes? },
  ...
)
```

Ambas son un `mcFetch` fino a `/api/finanzas` (`action: 'add_snapshot'` /
`'add_recurring'`), igual que las demás — la app sigue siendo dueña de la
validación. `add_snapshot` ya valida nombres de cuenta desconocidos y devuelve el
error con el nombre exacto (`route.ts:814-821`), así que el agente se autocorrige
en un round trip.

Registrarlas en `index.ts`: `tools: [...]` y `BUSINESS_OS_TOOL_IDS`.

> **`add_recurring` entra en este PRP a propósito.** No es scope creep: el empty
> state de la vista nueva dice "dile a tu agente que las dé de alta", que es
> literalmente la frase que ya está rota en Cobros Fijos. Enviar la misma promesa
> incumplida en una pantalla nueva es peor que no enviarla.

**`daemon/src/agent/tools/finance-docs.ts:296-315`** — `create_finance_account`
gana el subtipo:

```ts
    investment_subtype: z.enum(['401k','roth_401k','ira','roth_ira','hsa','brokerage','crypto','otro'])
      .optional()
      .describe('SOLO cuando kind="inversion". Distingue retiro (401k/roth_401k/ira/roth_ira), '
        + 'salud (hsa), broker de acciones (brokerage) y cripto. Si no lo sabes, omítelo — '
        + 'la cuenta cae en "otro" y se puede corregir después.'),
```

**`daemon/agents.example.json`** — el agente `finance` declara una lista
explícita de `tools`; agregar `add_snapshot`, `add_recurring` y
`create_finance_account` (esta última **ya faltaba** hoy: el template le pide
procesar estados de cuenta pero no le da con qué crear la cuenta destino).

> Nota operativa: el `daemon/agents.json` vivo **no tiene** un agente `finance`;
> `crons.json` lo referencia y `registry.resolve()` cae silenciosamente al
> default (`operator`, con todas las tools — `registry.ts:186-196`). Por eso las
> tools nuevas quedan disponibles en esta instalación en cuanto se registren.
> Corregir el fleet vivo no es parte de este PRP.

### 2. Subtipo de cuenta (schema)

`supabase/migrations/20260730000000_finance_investment_subtype.sql`:

```sql
alter table public.finance_accounts
  add column if not exists investment_subtype text;

do $$ begin
  alter table public.finance_accounts
    add constraint finance_accounts_investment_subtype_check
    check (
      investment_subtype is null
      or (kind = 'inversion' and investment_subtype in (
        '401k','roth_401k','ira','roth_ira','hsa','brokerage','crypto','otro'))
    );
exception when duplicate_object then null; end $$;
```

Guardado con el `do $$ ... exception` que ya usan las migraciones de este repo
para constraints (idempotencia; `ADD CONSTRAINT` no acepta `IF NOT EXISTS`).

Nullable, y solo válido con `kind = 'inversion'`. Una cuenta de inversión sin
subtipo sigue siendo válida y cae en "otro" — backward compatible por diseño.

### 3. Tipos (`src/features/finances/types/finances.ts`)

```ts
export const INVESTMENT_SUBTYPES = [
  '401k','roth_401k','ira','roth_ira','hsa','brokerage','crypto','otro',
] as const
export type InvestmentSubtype = (typeof INVESTMENT_SUBTYPES)[number]
```

- `FinanceAccount.investment_subtype?: InvestmentSubtype | null`
- `FinanceSummary.investments[]` → `{ account, balance_base, subtype: InvestmentSubtype | null }`
- `FINANCE_VIEWS` gana `'inversiones'` después de `'balance'`

### 4. API (`src/app/api/finanzas/route.ts`)

- `VALID_INVESTMENT_SUBTYPES` junto a `VALID_ACCOUNT_KINDS` (línea ~81), con el
  comentario de que espeja el check constraint — el mismo pacto que ya tiene
  `VALID_ACCOUNT_KINDS` con la migración.
- `create_account`: subtipo en cuenta no-`inversion` ⇒ 400; subtipo fuera de la
  lista ⇒ 400 con los válidos enumerados (mismo formato de error que `kind`).
- `investments[]` (líneas 371-390): mapa `nombre → investment_subtype` y
  `subtype` en cada entrada. **La agrupación por subtipo NO se hace aquí** — la
  vista agrupa; el API entrega filas planas con su etiqueta, igual que `debts[]`
  entrega `kind` sin agrupar por él.

### 5. Vista dedicada `inversiones`

Separada de `balance`: hoy Balance mezcla deuda + inversiones + cuentas
líquidas + gráfica de patrimonio + payoffs en un scroll largo, y con 5+ cuentas
de inversión esa sección compite con todo lo demás.

```
Total invertido: USD 42,310        ← de summary.investments, sumado
┌──────────┬──────────┬────────────┐
│401k 18,200│HSA  2,100│Roth 9,800 │  ← tarjeta por subtipo, orden desc.
│Broker 8,900│Cripto 3,310│         │
└──────────┴──────────┴────────────┘
Detalle, agrupado por subtipo (cada grupo desc. por saldo)
  401k       · Fidelity 401k        18,200
  Roth 401k  · Fidelity Roth         9,800
  Brokerage  · Robinhood             8,900
  Crypto     · Coinbase              3,310
  HSA        · HealthEquity          2,100
Cierre del 2026-07-31 · [Ver Balance]   ← fecha del cierre que sostiene la cifra
```

- Nuevo `views/InversionesView.tsx`. Agrupa `summary.investments` por
  `subtype ?? 'otro'`; `otros` **siempre al final**, como en la tabla de
  categorías de PRP 23 (una etiqueta "sin clasificar" que se cuela a media lista
  se lee como una categoría real).
- **La fecha del cierre va visible.** Es la diferencia entre "tengo 42,310
  invertidos" y "al 31 de julio tenía 42,310". Sin fecha, un cierre de hace
  cuatro meses se lee como saldo de hoy — y en inversiones, que se mueven solas,
  esa confusión es peor que en una cuenta de banco.
- Empty state: **honesto sobre cuál de los dos huecos aplica**, no un mensaje
  genérico —
  - Sin cuentas `inversion`: *"No hay cuentas de inversión dadas de alta. Dile a
    tu agente qué tienes (401k, HSA, Roth, broker, cripto) y te las doy de alta."*
  - Con cuentas pero sin cierre (**el caso real hoy**): *"Tienes N cuentas de
    inversión pero ningún cierre registrado. Los saldos aparecen cuando se
    registra uno — pídeselo a tu agente."* Un "aún no hay inversiones" cuando sí
    las hay manda a buscar el bug en el lugar equivocado.
- `SummaryCard` se extrae de `BalanceView.tsx:159-167` a `views/shared.tsx`
  (hoy vive privada ahí y esta vista la necesita; duplicarla es como divergen).
- `BalanceView.tsx`: se **quita** la sección de detalle (líneas 84-97); la
  tarjeta de total (50-54) se queda y enlaza a la vista nueva. La lista completa
  en dos pantallas es la clase de duplicación que después se actualiza en una
  sola.
- `FinancesShell.tsx`: entrada en `RAIL` con `PiggyBank`, caso de render.
  **Sí va en `FAMILY_ONLY`** — corregido durante la implementación: `BalanceView`
  ya oculta sus tarjetas de deuda/inversión en modo `business`
  (`showDebts={familyMode}`) porque "una empresa maneja sus estados de cuenta
  distinto" es una decisión de producto ya tomada, no un detalle de esta
  pantalla. Una pestaña de Inversiones nueva que ignorara ese mismo criterio
  sería justo la pantalla a medias que ese comentario ya advierte evitar.
- **No** se toca `NetWorthChart` (`FinanceCharts.tsx:145-232`): `invest` sigue
  siendo una banda agregada. Desglosarla por subtipo pide una serie temporal por
  subtipo y no bloquea nada.
- Colores: `financeColors.ts` gana `SUBTYPE_COLORS` + `subtypeColor()`, con
  `hashColor()` de fallback — mismo patrón que `categoryColor`. Un subtipo cuyo
  color cambia entre cargas hace ilegible la comparación entre tarjetas.

### 6. Skills

**`daemon/skills/statement-ingestion/SKILL.md`** — hoy la palabra "inversión"
aparece **una vez**, en una tabla de categorías de ingreso. Un estado de 401k /
HSA / broker es materialmente distinto a uno de banco o tarjeta y sin una regla
explícita el agente lo va a tratar como si tuviera transacciones de comercios.
Sección nueva:

- El resultado de un estado de inversión es un **saldo de cierre**, no un ledger
  de movimientos. La aportación quincenal, el *employer match* y la ganancia de
  mercado **no** son gastos ni ingresos del ledger familiar: el dinero no salió
  del patrimonio, se movió dentro de él. Importarlos como movimientos infla
  ingresos y gastos a la vez y arruina tasa de ahorro y burn.
- Lo que sí se hace: `create_finance_account` con `kind: 'inversion'` y su
  `investment_subtype`, `update_finance_document` con periodo y
  `closing_balance`, y proponer el `add_snapshot`.
- La **aportación desde la nómina** sí puede aparecer como movimiento — pero del
  lado del estado de cuenta **bancario** que la origina, con
  `category: 'inversiones'`, no del lado del estado de inversión. Registrarla en
  ambos lados es contarla dos veces.
- Cripto: el saldo va en su valor **en USD** a la fecha del cierre, nunca una
  cantidad de BTC/ETH. `SUPPORTED_CURRENCIES` es `MXN|USD|EUR`
  (`route.ts:1156`) y `toBase()` no conoce tokens: un `0.42` con moneda "BTC"
  se rechaza, y peor, un `0.42` en USD entra como cuarenta y dos centavos.

**`daemon/skills/finance-analyst/SKILL.md`** — hoy solo habla de burn, runway,
categorías y suscripciones; nada de patrimonio. Agregar:

- Cómo leer `investments[]` (con `subtype`) y `debts[]`, y que ambos vienen del
  **último cierre**, no del rango consultado — citar siempre la fecha del cierre.
- Que un `latest_close: null` significa **falta el cierre**, no "patrimonio
  cero", y que eso se dice tal cual en vez de reportar un cero.
- La regla de retiro vs. líquido: 401k/Roth/IRA cuentan en patrimonio pero no
  son dinero disponible y no entran al runway. Sumarlos al colchón es la forma
  más fácil de reportar una solvencia que no existe.

El cron `finance-monthly-memory` (`crons.json`) ya avisa al dueño cuando falta
el cierre del mes — con `add_snapshot` disponible, ese aviso pasa de callejón a
acción. Su prompt se ajusta para ofrecer capturarlo.

### 7. i18n

`finances.rail.inversiones`; namespace `finances.investments` con
`total`, `bySubtype`, `asOf`, `noAccounts`, `noAccountsBody`, `noClose`,
`noCloseBody`, `viewBalance`; y `finances.investmentSubtype.{401k,roth_401k,
ira,roth_ira,hsa,brokerage,crypto,otro}` en `es.json` **y** `en.json`.
`npm run i18n:lint` al final (`/finanzas` no está en el allowlist de
`scripts/i18n-lint.mjs` — sus strings sí se revisan).

### 8. Documentación

- `docs/FINANCES.md`: `investment_subtype` en `create_account`, el campo
  `subtype` en `investments[]`, la vista nueva en la lista de superficies, y —
  en la sección de cierres — la advertencia de que patrimonio/deuda/inversiones
  **dependen de que exista un `add_snapshot`**.
- `AGENTS.md`: tabla "How YOU operate each module" — agregar cierre y cobro fijo
  a la fila de finanzas, que hoy solo menciona `add_movement` e ingesta.

---

## Prerrequisito de datos: cuentas duplicadas

Los `balances` de un cierre se llevan **por nombre de cuenta**
(`route.ts:814-818`), y la base tiene duplicados evidentes de la misma cuenta
real, creados por distintas corridas de ingesta:

```
Chase Tarjeta ••••3232 / Chase Card ••••3232 / Chase Amazon Prime Visa
Chase Tarjeta ••••7154 / Chase Card ••••7154 / Chase Sapphire Preferred
Chase Tarjeta ••••5909 / Chase Card ••••5909 / Chase Freedom Unlimited
Trustone / TrustOne Financial / Trustone Financial (loan)
CarMax / CarMax Auto Finance      Citi / Citi Card
Primary Share 3774 / Primary Share ••••3774
Chase Checking / Chase Total Checking
```

Es la misma clase de bug que ya se corrigió con `Royal CU` / `Royal Credit
Union`. Un primer cierre escrito sobre esta lista reparte los saldos entre
gemelos y reporta un patrimonio inventado. **Consolidar antes del primer
cierre** — reasignar movimientos al superviviente conservando `external_ref`, y
borrar el duplicado, exactamente como se hizo con Royal CU. Va como fase propia
porque es trabajo de datos con confirmación del dueño, no código.

---

## Trampas que el diseño evita a propósito

- **Un cierre parcial subestima el patrimonio en silencio.** `add_snapshot`
  guarda los `balances` que le mandes: omitir una cuenta no es "sin cambio", es
  "no existe". Un cierre de solo inversiones haría que Balance reporte líquido 0.
  Por eso la descripción de la tool lo dice y la skill lo repite.
- **Ninguna cifra se recalcula en el cliente.** La vista suma
  `summary.investments[]` para el total y agrupa para las tarjetas; nada
  reconstruye patrimonio neto. Dos implementaciones de patrimonio es como la
  página y el agente empiezan a citar números distintos.
- **Nada de precios en vivo.** El valor de una posición es lo que dijo el último
  estado de cuenta, con su fecha a la vista. Una cifra que se mueve sola sin
  decir de cuándo es peor que una vieja bien fechada.

## No-goals (explícitos)

- Sin holdings: ticker, shares, cost basis, precio en vivo, ganancia/pérdida no
  realizada, fuente de precios externa. Fue la decisión del dueño frente a la
  alternativa de holdings completos.
- Sin desglose de `NetWorthChart` por subtipo.
- Sin esquema nuevo para aportaciones/employer match: ya existen
  `category: 'inversiones'` y `finance_recurring`.
- Sin UI de creación/edición de cuentas — sigue siendo agente-only.
- Sin tocar la deriva de `query_finances` (solo acepta `30d|3m|6m|12m`, sin los
  periodos de calendario ni el filtro por cuenta que PRP 23 agregó al API). Es
  real y vale un PRP chico, pero no afecta a inversiones: vienen del último
  cierre, no del rango.

## Fases

1. **Datos** (bloquea el resto): consolidar cuentas duplicadas, con
   confirmación explícita del dueño por cada fusión.
2. **Daemon**: `add_snapshot` + `add_recurring` + `investment_subtype` en
   `create_finance_account`; registro en `index.ts`; `agents.example.json`.
3. **Schema + tipos**: migración, `INVESTMENT_SUBTYPES`, `FinanceAccount`,
   `FinanceSummary.investments[]`, `FINANCE_VIEWS`.
4. **API**: validación en `create_account`, `subtype` en `investments[]`.
5. **UI**: `InversionesView`, `SummaryCard` → `shared.tsx`, poda de
   `BalanceView`, rail, `subtypeColor()`.
6. **Skills + docs + i18n**: `statement-ingestion`, `finance-analyst`, prompt
   del cron mensual, `docs/FINANCES.md`, `AGENTS.md`, `es.json`/`en.json`.
7. **Verificación**: `npm run typecheck`, `npm run build`, `npm run i18n:lint`,
   `npm test -w daemon`.
8. **Puesta en marcha con el dueño** (nada de esto se ejecuta sin confirmarlo):
   dar de alta las cuentas reales con su subtipo, pedir el saldo de cada una, y
   registrar el **primer cierre de la instalación** — que enciende de golpe
   patrimonio neto, deuda total, inversiones y la gráfica de patrimonio, hoy
   todas vacías.

## Criterios de aceptación

- El agente puede, sin ayuda de un script: crear una cuenta `inversion` con
  subtipo, registrar un cierre, y dar de alta un cobro fijo.
- Tras el primer cierre, `/finanzas → Inversiones` muestra total, tarjetas por
  subtipo y detalle agrupado, con **la fecha del cierre visible**.
- Con cuentas de inversión pero sin cierre, la vista dice *eso*, no "no hay
  inversiones".
- Una cuenta `inversion` sin subtipo sigue funcionando y aparece bajo "otro",
  al final.
- `create_account` rechaza subtipo en cuenta no-`inversion` y subtipo inválido,
  con el mismo formato 400 que `kind`/`currency`.
- Balance ya no repite la lista de inversiones; conserva la tarjeta de total con
  enlace.
- La skill de ingesta, ante un estado de 401k, **no** crea movimientos de
  aportación/ganancia; produce cuenta + cierre propuesto.
- `typecheck`, `build`, `i18n:lint` y los tests del daemon, limpios.
