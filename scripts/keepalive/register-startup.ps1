# Command Deck PRP-07  -  "open it like any app": registers two Windows Task
# Scheduler tasks (app + daemon) that start at logon and restart on crash, so
# this installation survives a reboot without anyone remembering to run
# `npm run dev` by hand. Production builds only  -  NOT dev servers (`next dev`
# recompiles on every request and is not meant to stay up unattended).
#
# Idempotent: re-running updates the existing tasks in place (build again,
# re-register) rather than erroring on "task already exists".
#
# Task names are suffixed with this checkout's folder name, not a fixed
# string  -  this repo is a framework other installations clone (see
# docs/MULTI-DEPLOYMENT.md); a developer machine can and does have several
# checkouts side by side, and each needs its own pair of tasks pointing at
# its own directory.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$installName = Split-Path -Leaf $repoRoot
$appTaskName = "BusinessOS-App-$installName"
$daemonTaskName = "BusinessOS-Daemon-$installName"

Write-Host "Command Deck keep-alive  -  installation: $installName ($repoRoot)"

#  1. Build the app (production) 
Write-Host "`nBuilding app (npm run build)..."
Push-Location $repoRoot
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE  -  aborting registration." }
} finally {
    Pop-Location
}

# Daemon has no separate build step (tsx runs src/index.ts directly in
# both dev and start  -  see daemon/package.json); nothing to build here.

#  2. Register the two tasks 
$restartSettings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit (New-TimeSpan -Seconds 0) # 0 = no time limit  -  these are long-running servers, not one-shot jobs

$trigger = New-ScheduledTaskTrigger -AtLogOn
# Explicit per-user principal: without this, Register-ScheduledTask tries to
# register against a context that needs an elevated (Run as Administrator)
# shell even for an AtLogOn/current-user task, and fails with "Access is
# denied" in a normal shell. Interactive + Limited = runs as this user, no
# elevation required, matches the AtLogOn trigger's own context.
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

function Register-KeepAliveTask {
    param([string]$TaskName, [string]$ScriptPath)
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ScriptPath`""
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $restartSettings -Principal $principal `
        -Description "Command Deck keep-alive ($installName)  -  see scripts/keepalive/README.md" | Out-Null
    Write-Host "  registered: $TaskName"
}

Write-Host "`nRegistering scheduled tasks (start at logon, restart on crash)..."
Register-KeepAliveTask -TaskName $appTaskName -ScriptPath (Join-Path $PSScriptRoot 'run-app.ps1')
Register-KeepAliveTask -TaskName $daemonTaskName -ScriptPath (Join-Path $PSScriptRoot 'run-daemon.ps1')

Write-Host "`nDone. Both tasks are set to start at your next logon."
Write-Host "To start them right now instead of waiting for a logon/reboot:"
Write-Host "  Start-ScheduledTask -TaskName '$appTaskName'"
Write-Host "  Start-ScheduledTask -TaskName '$daemonTaskName'"
Write-Host "`nLogs: $repoRoot\logs\app.log and $repoRoot\logs\daemon.log"
Write-Host "Status: Get-ScheduledTask -TaskName '$appTaskName','$daemonTaskName'"
Write-Host "Undo: scripts\keepalive\unregister-startup.ps1"
Write-Host "`nIMPORTANT: stop these tasks before running 'npm run dev'  -  two servers on the same port will not both win (the app conflicts on :3000; the daemon refuses via its own single-instance lock, PRP 17)."
