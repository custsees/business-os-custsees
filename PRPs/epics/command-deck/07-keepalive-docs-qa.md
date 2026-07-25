# PRP-07 — Keep it alive, document it, QA it end-to-end

> **Status: DRAFT — awaiting owner review. Final phase — depends on all previous.**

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
