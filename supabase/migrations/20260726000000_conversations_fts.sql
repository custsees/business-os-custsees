-- Command Deck PRP-06 (Recall) — full-text search over conversations.
-- Generated column (never null: prompt defaults to '', response is coalesced)
-- so every existing + future row is searchable with no backfill step.
-- 'spanish' config: the installation's dominant language (AGENTS.md) — still
-- tokenizes English acceptably for mixed-language history; documented in
-- docs/COMMAND-DECK.md.
alter table public.conversations
  add column if not exists fts tsvector
  generated always as (
    to_tsvector('spanish', coalesce(prompt, '') || ' ' || coalesce(response, ''))
  ) stored;

create index if not exists conversations_fts_idx on public.conversations using gin (fts);
