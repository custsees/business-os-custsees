-- Generalizes the local events digest away from assuming a specific family
-- shape: kid_ages implied "there are kids", but this feature should work for
-- any installation (couples without kids, single people, businesses tracking
-- industry events, etc). Renamed to a neutral `ages` — still an optional
-- int[] the agent uses to judge age-relevance, just without baking in who's
-- being served. See PRPs/09-local-events-digest.md's generalization addendum.

alter table public.local_event_preferences rename column kid_ages to ages;
