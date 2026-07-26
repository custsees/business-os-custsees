-- PRP 22: per-agent visual identity in the /chat agent panel. Nullable columns
-- so every existing row (and any legacy-fallback install with no
-- agent_fleet_config rows at all) keeps working unchanged — the client falls
-- back to a derived color+initial when either is null. See
-- PRPs/22-chat-agent-panel.md, decision 4.
--
-- `avatar` is a short display glyph (an emoji, e.g. "🤖" or "💰") — not a
-- file/URL, matching this feature's zero-upload-pipeline scope. `color` is a
-- CSS color value (hex or a named token) applied as the avatar chip's tint.

alter table public.agent_fleet_config
  add column if not exists avatar text,
  add column if not exists color text;
