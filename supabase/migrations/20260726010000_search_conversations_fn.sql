-- Command Deck PRP-06 (Recall) — ranked keyword search over conversations.
-- PostgREST can filter via textSearch() but can't express ts_rank/ts_headline
-- in an ad-hoc select string, so ranking + snippets live in a SQL function,
-- called via supabase.rpc() from the service-role client (RLS bypass already
-- applies there — no SECURITY DEFINER needed).
create or replace function public.search_conversations(
  search_query text,
  match_limit int default 20,
  filter_agent_id uuid default null
)
returns table (
  id uuid,
  run_id text,
  agent_id uuid,
  source text,
  status text,
  created_at timestamptz,
  rank real,
  prompt_snippet text,
  response_snippet text
)
language sql
stable
as $$
  select
    c.id, c.run_id, c.agent_id, c.source, c.status, c.created_at,
    ts_rank(c.fts, websearch_to_tsquery('spanish', search_query)) as rank,
    ts_headline('spanish', coalesce(c.prompt, ''), websearch_to_tsquery('spanish', search_query),
      'MaxFragments=1, MaxWords=24, MinWords=8, StartSel=<mark>, StopSel=</mark>') as prompt_snippet,
    ts_headline('spanish', coalesce(c.response, ''), websearch_to_tsquery('spanish', search_query),
      'MaxFragments=1, MaxWords=24, MinWords=8, StartSel=<mark>, StopSel=</mark>') as response_snippet
  from public.conversations c
  where c.fts @@ websearch_to_tsquery('spanish', search_query)
    and (filter_agent_id is null or c.agent_id = filter_agent_id)
  order by rank desc, c.created_at desc
  limit match_limit;
$$;

grant execute on function public.search_conversations(text, int, uuid) to service_role;
