# Command Deck PRP-07  -  keep-alive wrapper for the daemon. Same shape as
# run-app.ps1: `npm run start -w daemon` (tsx src/index.ts  -  the daemon has no
# separate compile step, see daemon/package.json) with output appended to
# logs/daemon.log. The daemon's own single-instance lock (PRP 17,
# daemon/src/lock.ts) is the real safety net if a restart ever races a still-
# shutting-down previous instance  -  this wrapper doesn't need to know about it.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $repoRoot

$logsDir = Join-Path $repoRoot 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$logFile = Join-Path $logsDir 'daemon.log'

"[$(Get-Date -Format o)] starting: npm run start -w daemon" | Add-Content -Path $logFile -Encoding utf8
npm run start -w daemon *>> $logFile
"[$(Get-Date -Format o)] exited with code $LASTEXITCODE" | Add-Content -Path $logFile -Encoding utf8
exit $LASTEXITCODE
