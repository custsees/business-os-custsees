-- Family finance epic, PRP 06 — remember WHICH merchant key governed each
-- imported movement.
--
-- Why this column has to exist. PRP 03's rules are keyed on the merchant the
-- model named ("Starbucks"), not on the raw statement line ("STARBUCKS #9987
-- POLANCO") — that was the fix for categories drifting between branches. But
-- it means the key can no longer be re-derived from anything stored on the
-- movement: `note` holds the raw line, and normalizing it gives a DIFFERENT
-- key than the one the rule was filed under.
--
-- Without this, a human correcting a category from the ledger would create a
-- rule under a key no future import ever looks up — the correction would
-- appear to work and then silently fail to stick next month. Storing the key
-- that was actually applied makes the correction exact.
alter table public.finance_movements
  add column if not exists merchant_key text;

create index if not exists finance_movements_merchant_key_idx
  on public.finance_movements (merchant_key) where merchant_key is not null;
