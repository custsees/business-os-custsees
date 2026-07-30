-- Family finance epic, PRP 03 — merchant→category rules, plus the claim/recovery
-- machinery the ingestion pipeline needs to be safe under concurrency.
--
-- WHY the rules table exists at all. If the model categorizes every statement
-- independently with nothing persisted, "STARBUCKS #1234" lands in `comida` in
-- March and `otros` in April. Every trend, every category total, and PRP 07's
-- month-over-month comparison degrade silently — and it stays invisible until
-- there are six months of data and the numbers stop making sense. A remembered
-- decision per merchant is what makes categories comparable across time.

create table if not exists public.finance_category_rules (
  id              uuid primary key default gen_random_uuid(),
  -- Normalized description. MUST come from the same normalizer as the import
  -- dedup fingerprint (src/features/finances/lib/merchant-key.ts) — two
  -- normalizers that disagree is a bug generator.
  merchant_key    text not null unique,
  display_name    text,
  category        text not null,
  -- 'user' rules always win and are never overwritten by an agent rule: a human
  -- correction is the end of the discussion for that merchant.
  source          text not null default 'agent' check (source in ('agent', 'user')),
  hit_count       integer not null default 0,
  last_applied_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists finance_category_rules_category_idx
  on public.finance_category_rules (category, hit_count desc);

drop trigger if exists set_updated_at on public.finance_category_rules;
create trigger set_updated_at before update on public.finance_category_rules
  for each row execute function public.set_updated_at();

alter table public.finance_category_rules enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'finance_category_rules' and policyname = 'finance_category_rules_select'
  ) then
    create policy finance_category_rules_select on public.finance_category_rules for select
      using (exists (
        select 1 from public.profiles
        where profiles.id = auth.uid() and profiles.role in ('owner', 'admin')
      ));
  end if;
end $$;

-- ── Atomic claim ────────────────────────────────────────────────────────────
-- Two triggers now exist (auto-start on upload + the sweep cron), so an upload
-- arriving mid-sweep can hand the same document to two turns. Setting
-- status='processing' from application code is a WEAK lock: there is a gap
-- between listing pending documents and marking one, and both workers can pass
-- through it. This function closes the gap in the database — the UPDATE's own
-- WHERE clause is the mutual exclusion, so exactly one caller gets the row.
create or replace function public.claim_finance_document(p_id uuid)
returns setof public.finance_documents
language sql
security definer
set search_path = public
as $$
  update public.finance_documents
     set status = 'processing'
   where id = p_id
     and status = 'uploaded'
  returning *;
$$;

-- ── Stale-claim recovery ────────────────────────────────────────────────────
-- A document that reached 'processing' and then lost its turn (daemon restart,
-- turn timeout, redeploy mid-run) is in a state nothing currently reclaims: the
-- sweep only looks for 'uploaded'. Without this, one crash orphans a statement
-- permanently and the UI spins forever. Returns the rows it reset so the caller
-- can say out loud that it did this, rather than silently rewriting state.
create or replace function public.release_stale_finance_documents(p_older_than_minutes integer default 30)
returns setof public.finance_documents
language sql
security definer
set search_path = public
as $$
  update public.finance_documents
     set status = 'uploaded'
   where status = 'processing'
     and updated_at < now() - make_interval(mins => p_older_than_minutes)
  returning *;
$$;

revoke all on function public.claim_finance_document(uuid) from public, anon, authenticated;
revoke all on function public.release_stale_finance_documents(integer) from public, anon, authenticated;
