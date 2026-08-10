-- fleet-self-service-authoring epic PRP 05 — free-text topic/category for
-- organizing the fleet as it grows, same field name and free-text shape
-- skills already use (skill.json's category), reused here rather than
-- inventing a second vocabulary. NULL/absent = uncategorized.

alter table public.agent_fleet_config
  add column if not exists category text;
