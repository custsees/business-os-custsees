-- PRP 24 — distinguish investment accounts by subtype (401k, HSA, brokerage,
-- crypto, ...) instead of one flat 'inversion' kind. Nullable and only
-- meaningful when kind = 'inversion': every other kind stays null forever.

alter table public.finance_accounts
  add column if not exists investment_subtype text;

alter table public.finance_accounts
  drop constraint if exists finance_accounts_investment_subtype_check;
alter table public.finance_accounts
  add constraint finance_accounts_investment_subtype_check check (
    investment_subtype is null
    or (
      kind = 'inversion'
      and investment_subtype in (
        '401k', 'roth_401k', 'ira', 'roth_ira', 'hsa', 'brokerage', 'crypto', 'otro'
      )
    )
  );
