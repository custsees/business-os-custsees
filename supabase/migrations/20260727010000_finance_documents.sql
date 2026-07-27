-- Family finance epic, PRP 02 — the balance sheet a family actually has, plus
-- a first-class home for bank/investment/loan statements.
--
-- Three things here:
--   1. Account kinds for investments and loans, and ONE source of truth for
--      which kinds are debts (is_liability), so sign math never diverges.
--   2. finance_documents: uploaded statement PDFs with a processing status
--      machine + a markdown rendition of each (searchable middle layer between
--      the opaque PDF and the deliberately-lossy ledger).
--   3. Provenance on movements, so a row imported from a statement is always
--      traceable back to the document that produced it.

-- ── 1. Account kinds: investments + loans ───────────────────────────────────
alter table public.finance_accounts drop constraint if exists finance_accounts_kind_check;
alter table public.finance_accounts
  add constraint finance_accounts_kind_check check (kind in (
    'banco', 'credito', 'wallet', 'efectivo', 'revenue', 'por_cobrar',
    'inversion',      -- brokerage / retirement / any invested balance
    'hipoteca',       -- home loan
    'credito_auto'    -- car loan
  ));

-- Generated, so "is this a debt?" is answered in exactly one place. Balances on
-- these accounts count NEGATIVE toward net worth and never toward liquid.
alter table public.finance_accounts
  add column if not exists is_liability boolean
  generated always as (kind in ('credito', 'hipoteca', 'credito_auto')) stored;

-- Last 4 digits ONLY — never the full number. Makes statement→account matching
-- deterministic instead of relying on the agent recognising an institution name.
alter table public.finance_accounts add column if not exists account_last4 text;

-- ── 2. Statement documents ──────────────────────────────────────────────────
create table if not exists public.finance_documents (
  id                     uuid primary key default gen_random_uuid(),
  -- nullable: the agent resolves the account during extraction, and a document
  -- it can't confidently match is recorded unassigned rather than guessed.
  account_id             uuid references public.finance_accounts(id),
  doc_type               text not null default 'estado_cuenta'
                           check (doc_type in ('estado_cuenta', 'inversion', 'credito', 'otro')),
  storage_path           text not null,
  file_name              text not null,
  file_hash              text not null,   -- sha256 of the bytes; UNIQUE ⇒ re-upload dedup
  account_last4          text,            -- masked, as above
  period_start           date,
  period_end             date,
  opening_balance        numeric,
  closing_balance        numeric,
  currency               text check (currency in ('MXN', 'USD', 'EUR')),
  -- Full extraction payload: rates, fees, minimum payments, and the
  -- import_result counts ({imported, skipped_duplicates}) the UI shows.
  extracted              jsonb,
  -- Markdown rendition of the PDF. A DERIVED CACHE, regenerable from
  -- storage_path, never authoritative — it is model-written, not OCR ground
  -- truth, so the original PDF stays the source of record and is never deleted.
  markdown               text,
  markdown_generated_at  timestamptz,
  status                 text not null default 'uploaded'
                           check (status in ('uploaded', 'processing', 'processed', 'error')),
  error                  text,
  uploaded_by            text not null default 'user',  -- 'user' | 'agent' | 'chat'
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (file_hash)
);

-- Full-text search over statement text, so "which statement had that fee?" is
-- answerable without opening a PDF. Same idiom as 20260726000000_conversations_fts.sql:
-- a generated stored column (no backfill step, future rows index themselves)
-- with 'spanish' to match the installation's dominant language.
alter table public.finance_documents
  add column if not exists fts tsvector
  generated always as (to_tsvector('spanish', coalesce(markdown, ''))) stored;

create index if not exists finance_documents_fts_idx on public.finance_documents using gin (fts);
create index if not exists finance_documents_status_idx on public.finance_documents (status, created_at desc);

drop trigger if exists set_updated_at on public.finance_documents;
create trigger set_updated_at before update on public.finance_documents
  for each row execute function public.set_updated_at();

-- ── 3. Movement provenance ──────────────────────────────────────────────────
alter table public.finance_movements
  add column if not exists source_document_id uuid references public.finance_documents(id),
  -- Import dedup key: sha256(account|date|amount|normalized description|ordinal).
  -- The ordinal matters: without it two genuinely separate identical same-day
  -- charges collapse into one, and the loss reads as a reassuring
  -- "1 duplicate skipped". Computed server-side in PRP 03's import_movements.
  add column if not exists external_ref text;

create unique index if not exists finance_movements_external_ref_idx
  on public.finance_movements (external_ref) where external_ref is not null;

create index if not exists finance_movements_source_document_idx
  on public.finance_movements (source_document_id) where source_document_id is not null;

-- ── 4. Private storage bucket for the PDFs ──────────────────────────────────
-- public=false, and deliberately NO policies on storage.objects for it: reads
-- go through service-role-issued signed URLs only. "Private" is the bucket
-- flag; the absence of policies is what actually keeps authenticated users out.
insert into storage.buckets (id, name, public)
values ('finance-documents', 'finance-documents', false)
on conflict (id) do nothing;

-- ── 5. RLS: same posture as every other finance table ───────────────────────
alter table public.finance_documents enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'finance_documents' and policyname = 'finance_documents_select'
  ) then
    create policy finance_documents_select on public.finance_documents for select
      using (exists (
        select 1 from public.profiles
        where profiles.id = auth.uid() and profiles.role in ('owner', 'admin')
      ));
  end if;
end $$;
