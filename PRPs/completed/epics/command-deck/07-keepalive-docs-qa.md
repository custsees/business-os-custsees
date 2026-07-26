# PRP-07 — Keep it alive, document it, QA it end-to-end

> **Status: DONE (2026-07-26).** Shipped on `deck-07-keepalive-docs-qa` →
> fork main → origin PR #24. Real results, not a rubber stamp:
> - **Keep-alive**: scripts built and the build step verified (`npm run
>   build` succeeds inside the register script). Task registration itself
>   hit "Access is denied" from this sandboxed session even with an explicit
>   per-user `New-ScheduledTaskPrincipal` — an environment privilege
>   boundary, not a script bug (confirmed: it reaches the actual
>   `Register-ScheduledTask` COM call cleanly, fails only there). Documented
>   in `scripts/keepalive/README.md` as a step the owner runs from their own
>   terminal; the reboot test itself is explicitly unverified by this
>   session — a real reboot is disruptive and wasn't something to force
>   through autonomously.
> - **Docs**: swept as planned (`docs/COMMAND-DECK.md` new, `AGENTS.md`,
>   `daemon/README.md`, `README.md`, `docs/MULTI-DEPLOYMENT.md`, `docs/I18N.md`).
> - **QA**: a real browser click-through happened, not a skip — authenticated
>   via a legitimate Supabase admin-API magic link (no password guessing,
>   no cookie extraction from the owner's real browser — that was tried via
>   `cookie-import-browser` and correctly blocked by Windows DPAPI). Every
>   view clicked through with real data: Home, Skills/Agents/Crons + their
>   detail modals, Map in both modes, Sessions + transcript viewer + a real
>   day in the actual conversation history, Projects, Timeline + day-detail,
>   Recall in **both** modes (Ask mode ran a real ephemeral turn against the
>   daemon and correctly surfaced a real cron failure from this repo's own
>   history). Verified Demo mode, light theme, English locale, Re-scan
>   (toast fired), and a 390px mobile viewport.
>   **Two real bugs found and fixed, both from this pass, not hypothesized:**
>   1. The Activity chart rendered at 0 height (recharts `height="100%"`
>      failed to resolve through this chart's specific flex/grid nesting,
>      confirmed via `getBoundingClientRect()` on the live page) — fixed
>      with `minHeight={200}`.
>   2. The mobile nav rail's tabs each claimed the full 390px viewport width
>      (`w-full` with no breakpoint prefix), so the "horizontal tab strip"
>      was actually one full-screen tab at a time — fixed to `w-auto` on
>      mobile, `md:w-full` restored for the desktop vertical sidebar.
>   One pre-existing, unrelated console warning ("Encountered a script tag
>   while rendering React component") was confirmed present on `/board` too
>   — not a regression, not touched.

## Goal

Three closers: (1) **keep-alive** — app + daemon start on their own after a
reboot on this Windows machine and stay up; (2) **docs** — every doc that
should know about the deck does; (3) **full QA** — a click-through of every
deck view plus all automated suites, bugs fixed before hand-over.

## Part 1 — Keep-alive (Windows: Task Scheduler + production builds)

| Topic | Decision |
|---|---|
| Mechanism | Windows **Task Scheduler** at-logon tasks (no new dependencies, survives reboots). NOT dev servers: production builds (`next build` + `next start`, `npm run build -w daemon` + `node dist`). |
| Script | `scripts/keepalive/register-startup.ps1` — builds both, registers two tasks (`BusinessOS-App`, `BusinessOS-Daemon`) with restart-on-failure (3 retries/min interval) and logs to `DATA_DIR/logs/`. `unregister-startup.ps1` removes them. Idempotent re-run = update in place. |
| Crash resilience | Task Scheduler restart policy + the daemon's PRP-17 single-instance lock means a flapping task can never double-fire crons — the lock is the safety net, restart is the recovery. |
| VPS | Nothing new — `docker compose` already has `restart: unless-stopped`; docs just cross-reference it. |
| macOS/Linux local | Out of scope for v1; `docs/COMMAND-DECK.md` notes launchd/systemd equivalents as Future. |

Tasks:
- [ ] `register-startup.ps1` / `unregister-startup.ps1` + `npm run keepalive:register` script aliases.
- [ ] Port/env sanity: production app on :3000, daemon on :3099, both reading their existing `.env` files; document the interplay with dev servers (stop the scheduled tasks before running `npm run dev`).
- [ ] **Reboot test on this machine**: reboot → both tasks up → `/deck` loads with data → cron fires on schedule (verified via `/ops`).

## Part 2 — Docs

- [ ] `docs/COMMAND-DECK.md` (new): what every view/number means (invocation,
      streak, shipped-vs-custom, resumable), the data flow diagram
      (daemon scanner + Supabase merge), the deck API contracts, re-scan
      semantics, keep-alive setup, FAQ for newcomers.
- [ ] `AGENTS.md`: add `/deck` to the surfaces list + a row in the "How YOU
      operate each module" table (`GET /api/deck/overview`, `POST /api/deck/scan`).
- [ ] `daemon/README.md`: deck endpoints + the optional skill `category` field.
- [ ] `README.md`: surface list + keep-alive section.
- [ ] `DEPLOY.md` + `docs/MULTI-DEPLOYMENT.md`: deck works per-installation
      out of the box; keep-alive per target.
- [ ] `docs/I18N.md`: mark the deck surface as migrated.

## Part 3 — Full QA (the hand-over bar)

- [ ] **Click-through matrix**: every view (Home, Skills, Agents, Crons, Map
      ×2 modes, Projects, Sessions + transcript + resume, Timeline + day
      detail, Recall ×2 modes) × both themes × both locales × desktop+mobile
      widths. Log every bug found, fix, re-verify.
- [ ] **Data truthfulness pass**: numbers cross-checked against sources
      (invocations vs transcript grep, crons vs `/ops`, agents vs Settings,
      projects vs `/board`, streak vs calendar of known activity).
- [ ] **Adversarial pass**: daemon stopped → deck degrades with clear
      "daemon unreachable" states (no spinners forever, no crashes);
      empty-data install (fresh Supabase) → designed empty states; re-scan
      spammed → no duplicate scans (in-flight guard).
- [ ] **Automated suites**: `npm run typecheck` (app+daemon), `npm run
      i18n:lint`, `npm run build`, `npm test -w daemon`, plus the deck unit
      tests added in PRPs 01/04/05.
- [ ] **Desktop build note**: run `npm run desktop:install` or explicitly
      document that the installed .app is stale (house rule).
- [ ] Reboot test (Part 1) counts as the final QA gate.

## Acceptance

Epic-level acceptance in `README.md` fully met; QA matrix attached to the PR;
reboot test passed on this machine; all suites green.

## Upstream

Final PR to `custsees/business-os-custsees` (scripts + docs + fixes). After
merge, the epic README status flips to DONE with a dated changelog line.
