-- Family finance epic, PRP 02 — make the base currency configurable.
--
-- Before this, MXN was structural, not cosmetic: ~40 `*_mxn` identifiers held
-- MXN-NORMALIZED VALUES (not labels), and the FX object was MXN-shaped. The
-- installation's base currency now lives in
-- installation_modules.settings.base_currency (PRP 01), defaulting to MXN so
-- an installation that never touches Settings is unaffected.
--
-- Every `*_mxn` column becomes `*_base`. This is deliberate rather than
-- cosmetic: a column named net_worth_mxn holding USD is precisely how a real
-- financial bug gets written later, when someone trusts the name and applies
-- a rate. In a money module the name has to stay true.
--
-- THE HAZARD THIS MIGRATION EXISTS TO AVOID: renaming alone would keep MXN
-- numbers under a `_base` name. Under a USD base every historical close would
-- then read as USD while actually being MXN — a ~17x step change in the
-- net-worth chart at the switchover date, with nothing on screen to hint at
-- it. Conversion is therefore part of the rename, and it uses EACH ROW'S OWN
-- stored fx, never today's rate, so every close stays true to the FX of its
-- own date.

-- ── 1. Rename the derived columns ───────────────────────────────────────────
-- Idempotent: each rename only fires if the old name is still present, so
-- re-running the migration (or running it after a partial apply) is safe.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'finance_snapshots' and column_name = 'liquid_mxn') then
    alter table public.finance_snapshots rename column liquid_mxn to liquid_base;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'finance_snapshots' and column_name = 'net_worth_mxn') then
    alter table public.finance_snapshots rename column net_worth_mxn to net_worth_base;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'finance_snapshots' and column_name = 'delta_liquid_mxn') then
    alter table public.finance_snapshots rename column delta_liquid_mxn to delta_liquid_base;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'finance_snapshots' and column_name = 'delta_net_worth_mxn') then
    alter table public.finance_snapshots rename column delta_net_worth_mxn to delta_net_worth_base;
  end if;
  -- The secondary display figure stops being hardcoded-USD and becomes
  -- "the other currency", named by base_currency_of the row's installation.
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'finance_snapshots' and column_name = 'liquid_usd') then
    alter table public.finance_snapshots rename column liquid_usd to liquid_secondary;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'finance_snapshots' and column_name = 'net_worth_usd') then
    alter table public.finance_snapshots rename column net_worth_usd to net_worth_secondary;
  end if;
end $$;

-- Which currency each stored row's `*_base` figures are actually denominated
-- in. Existing rows are MXN by definition (that was the only possible base
-- before this migration); new rows carry whatever base produced them. Without
-- this column there is no way to tell a stale figure from a correct one after
-- the base changes — which is the whole reason the recompute path exists.
alter table public.finance_snapshots
  add column if not exists base_currency text not null default 'MXN'
    check (base_currency in ('MXN', 'USD', 'EUR'));

-- ── 2. Debt totals on snapshots ─────────────────────────────────────────────
-- Liabilities were previously undefined: a `credito` balance sat in liquid and
-- nothing ever subtracted. Recorded per close so the balance-sheet view and
-- the net-worth chart can show debts as a negative band.
alter table public.finance_snapshots
  add column if not exists debt_total_base numeric not null default 0;

-- ── 3. NO automatic conversion of history here, on purpose ──────────────────
-- Converting requires reading each row's `fx` jsonb and knowing the TARGET
-- base, which lives in installation_modules — application state this migration
-- shouldn't reach into, and which the owner may not have set yet. Existing
-- rows are therefore correctly labelled `base_currency = 'MXN'` (true today)
-- and left numerically untouched.
--
-- The conversion runs from the app instead, through the `recompute_snapshots`
-- action in /api/finanzas, which rebuilds every derived column from each row's
-- own raw `balances` + `fx`. That path is also what the Settings base-currency
-- change calls, so there is exactly ONE implementation of "re-denominate
-- history" rather than one here and a different one in the app.
