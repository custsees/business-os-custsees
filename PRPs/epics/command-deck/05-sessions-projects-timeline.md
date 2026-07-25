# PRP-05 — Sessions, Projects, Timeline

> **Status: DRAFT — awaiting owner review. Depends on PRP-01/02.**

## Goal

Three history views: **Sessions** (every conversation this installation has
had, filterable, with a read-only transcript viewer and one-click **Resume in
/chat**), **Projects** (board projects with their activity and stats), and
**Timeline** (a GitHub-style date heatmap of what happened, split by project /
agent / surface).

## Why

- `/conversations` today is a flat recent-log; the deck Sessions view is the
  full archive with the transcript depth the daemon can now serve
  (`GET /deck/sessions/:chatKey/transcript`, PRP-01).
- Resume is already solved plumbing: the daemon maps chatKey→`sdkSessionId`
  (`daemon/data/sessions.json`) and `/chat` resumes a conversation by opening
  its chatKey — Sessions just links there with the right agent + conversation
  selected. No new resume protocol.
- `tasks.completed_at` (added in `supabase/migrations/20260724000000_projects.sql`)
  plus `conversations.started_at` and cron `lastRun` give the heatmap real
  per-day series without new writes.

## Fixed decisions

| Topic | Decision |
|---|---|
| Sessions list | Server-paginated from `GET /api/deck/sessions` (PRP-01): date, agent (name + color), source (web/telegram/cron), first-prompt preview, status, turn count. Filters: agent, source, status, date range, free text over prompt previews. |
| Transcript viewer | Right-side sheet (Modal variant) rendering the normalized transcript: user/assistant turns + collapsed "used tool X" markers. Raw tool payloads intentionally omitted (PRP-01 contract) — keeps secrets/noise out of the UI. |
| Resume | Button on sessions whose chatKey still exists in the daemon session map → navigates to `/chat` with that conversation active (existing conversation-selection mechanism). Sessions without a live SDK session (pruned/cron one-shots) show "view only" instead — never a dead button. |
| Projects view | Cards from `GET /api/projects` (PRP 16) enriched with per-project last-activity + tasks-completed-over-time sparkline; links to `/board`. Closed projects in a collapsed section. |
| Timeline | One heatmap component (12 months × weekday grid, es/en month labels, `CRON_TZ` days). Series selector: All / per-project (task events) / per-agent (conversations) / crons. Day click → that day's sessions+tasks in a detail panel. Color scale from theme accent, both themes. |

## Tasks

- [ ] `SessionsView.tsx` + `SessionFilters.tsx` + `useDeckSessions()`
      (paginated fetch, URL-persisted filters).
- [ ] `TranscriptSheet.tsx` (Modal-based, virtualized list for long sessions).
- [ ] Resume wiring: capability flag per row from the API (daemon knows which
      chatKeys are resumable); navigation into `/chat`'s existing
      conversation-open path; QA that the resumed conversation actually
      continues (same SDK session).
- [ ] `ProjectsView.tsx` + per-project sparkline (recharts mini).
- [ ] `Heatmap.tsx` (pure CSS grid — no chart lib needed) +
      `buildHeatmapSeries()` pure helper with unit tests (timezone edges:
      events at 23:50 local land on the right day).
- [ ] Day-detail panel joining sessions + tasks for the clicked date.
- [ ] i18n, themes, mobile (heatmap scrolls horizontally in its own
      container).

## Acceptance

- Sessions view lists this installation's full conversation history; filters
  compose; a long transcript scrolls smoothly.
- Resume on a recent web-chat session lands in `/chat` and the next message
  continues with prior context (verified live).
- A cron-generated session shows "view only", not a broken resume.
- Timeline shows activity on the known-active days (e.g. the 7/19–7/25 work
  burst) and day-click shows the matching sessions.
- Typecheck/i18n-lint/build clean + phase QA both locales/themes.

## Upstream

PR to origin after phase QA.
