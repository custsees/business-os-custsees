# Command Deck PRP-07  -  keep-alive wrapper for the app (Windows Task Scheduler
# action). Task Scheduler has no built-in stdout/stderr redirection, so this
# wrapper does it: `npm run start` (production `next start`, NOT `next dev`)
# with output appended to logs/app.log. Exiting lets Task Scheduler's
# RestartCount/RestartInterval settings (see register-startup.ps1) bring it
# back up  -  this script does not loop itself, by design: one exit = one clear
# signal for Task Scheduler to act on, no double restart logic to keep in sync.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $repoRoot

$logsDir = Join-Path $repoRoot 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$logFile = Join-Path $logsDir 'app.log'

"[$(Get-Date -Format o)] starting: npm run start" | Add-Content -Path $logFile -Encoding utf8
npm run start *>> $logFile
"[$(Get-Date -Format o)] exited with code $LASTEXITCODE" | Add-Content -Path $logFile -Encoding utf8
exit $LASTEXITCODE
