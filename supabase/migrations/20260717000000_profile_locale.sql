-- Adds a per-user locale preference to profiles (i18n foundation, PRP-01).
-- Idempotent: safe to re-run. Default 'es' matches the product's Spanish-first
-- house rule (AGENTS.md); new signups/rows get it automatically via the
-- column default, no trigger change needed.
alter table public.profiles
  add column if not exists locale text not null default 'es' check (locale in ('es', 'en'));
