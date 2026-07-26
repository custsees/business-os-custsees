# Keep-alive (Windows) — Command Deck PRP-07

Registers two Windows Task Scheduler tasks so this installation's app and
daemon start on their own at logon and restart automatically if they crash —
"open it like any app" instead of remembering to run `npm run dev` by hand
after every reboot.

## Setup

```powershell
npm run keepalive:register
```

This builds the app for production (`next build`) and registers:

- `BusinessOS-App-<folder-name>` — runs `npm run start` (production `next start`, port 3000)
- `BusinessOS-Daemon-<folder-name>` — runs `npm run start -w daemon` (the daemon has no separate build step; `tsx` runs the TypeScript directly)

Both trigger at your next logon and restart up to 3 times (1 minute apart) if
they exit unexpectedly. `<folder-name>` is this checkout's directory name —
if you have several business-os checkouts on one machine (a template repo
you may `git clone` more than once, see `docs/MULTI-DEPLOYMENT.md`), each
gets its own pair of tasks pointing at its own directory.

**Run this from a normal PowerShell/Terminal window as yourself** (not
elevated) — the task registers under your own account (`Interactive` logon
type, `Limited` run level), matching who runs `npm run dev` today. If it
fails with "Access is denied", your account or machine policy may require
registering scheduled tasks from an elevated ("Run as Administrator") shell —
try that next.

## Verify

```powershell
Get-ScheduledTask -TaskName 'BusinessOS-App-*','BusinessOS-Daemon-*'
```

To start both right now instead of waiting for your next logon:

```powershell
Start-ScheduledTask -TaskName 'BusinessOS-App-<folder-name>'
Start-ScheduledTask -TaskName 'BusinessOS-Daemon-<folder-name>'
```

Logs: `logs/app.log` and `logs/daemon.log` at the repo root (git-ignored,
append-only — rotate/delete manually if they grow large).

**The real test is a reboot**: restart Windows, log back in, and confirm
`http://localhost:3000/deck` loads with data and a scheduled cron still fires
on time (check `/ops`). Task Scheduler triggers are inert until an actual
logon happens — nothing here is verified until you've rebooted once.

## Before running `npm run dev`

Stop these tasks first — two servers can't both hold the same port:

```powershell
Stop-ScheduledTask -TaskName 'BusinessOS-App-<folder-name>'
Stop-ScheduledTask -TaskName 'BusinessOS-Daemon-<folder-name>'
```

(The app conflicts on :3000 with an immediate crash-loop; the daemon instead
refuses cleanly via its own single-instance lock — PRP 17,
`daemon/src/lock.ts` — so a `dev` daemon started while the keep-alive daemon
is still running just exits with a clear log message instead of corrupting
anything.)

## Remove

```powershell
npm run keepalive:unregister
```

## macOS / Linux

Not built yet (this installation's owner runs Windows) — the equivalent
would be a `launchd` plist (macOS) or a `systemd --user` unit (Linux), same
shape: production build, restart-on-failure, one unit per server. Tracked as
future work in `PRPs/completed/epics/command-deck/README.md`.
