-- ============================================================================
-- autonomy-family-mode epic, PRP 05 — scope overlay state to its catalog.
--
-- Today's schema (20260801000000_autonomy_map.sql) has no catalog column at
-- all, and flipping modes does not corrupt anything anyway: reads left-join
-- FROM the catalog, so a row whose job_id is absent from the active catalog
-- is simply invisible, and family/business job ids never collide because
-- they're namespaced by department (`money--…` vs `sales--…`). That's a
-- naming convention doing a schema's job — this migration writes it down as
-- an explicit column instead, so GET can filter server-side rather than
-- relying on the client-side left-join to hide the inactive mode's rows.
--
-- `catalog` is NOT part of the primary key: job_id is already globally
-- unique across both catalogs by construction, so (catalog, job_id) would be
-- a composite key for a collision that cannot occur. This column is for
-- filtering and provenance, not uniqueness.
-- ============================================================================

alter table public.autonomy_job_state
  add column if not exists catalog text not null default 'business'
  check (catalog in ('business', 'family'));

alter table public.autonomy_job_events
  add column if not exists catalog text not null default 'business'
  check (catalog in ('business', 'family'));

create index if not exists autonomy_job_state_catalog_idx
  on public.autonomy_job_state (catalog);
