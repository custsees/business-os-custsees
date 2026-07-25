# Command Deck PRP-07  -  removes the scheduled tasks register-startup.ps1
# created for THIS checkout (does not touch other installations' tasks on the
# same machine  -  see register-startup.ps1's naming comment). Does not stop an
# already-running instance; run this, then close the app/daemon windows (or
# `Stop-ScheduledTask`) if you also want it down right now.
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$installName = Split-Path -Leaf $repoRoot
$appTaskName = "BusinessOS-App-$installName"
$daemonTaskName = "BusinessOS-Daemon-$installName"

foreach ($name in @($appTaskName, $daemonTaskName)) {
    if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $name -Confirm:$false
        Write-Host "removed: $name"
    } else {
        Write-Host "not registered (nothing to do): $name"
    }
}
