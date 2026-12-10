param(
    [ValidateSet(1, 4, 24)][int]$EveryHours = 1,
    [ValidatePattern('^\d{2}:\d{2}$')][string]$DailyAt = '08:00'
)

$ErrorActionPreference = 'Stop'
$metricsRepoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$metricsRunner = Join-Path $PSScriptRoot 'sync-affiliate-metrics.ps1'
$metricsPowerShell = (Get-Command powershell.exe -ErrorAction Stop).Source
$metricsNodeDirectory = Split-Path -Parent (Get-Command node.exe -ErrorAction Stop).Source
$metricsPnpmPath = (Get-Command pnpm.cmd -ErrorAction Stop).Source
$metricsTaskName = 'Under30ss Affiliate Sheet Metrics'

# The task runs in this user's logged-in session, with the same service-account file and local .env.
$metricsArguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $metricsRunner + '" -Apply -PnpmPath "' + $metricsPnpmPath + '" -NodeDirectory "' + $metricsNodeDirectory + '"'
$metricsAction = New-ScheduledTaskAction -Execute $metricsPowerShell -Argument $metricsArguments -WorkingDirectory $metricsRepoRoot
if ($EveryHours -eq 24) {
    $metricsTime = [DateTime]::ParseExact($DailyAt, 'HH:mm', [Globalization.CultureInfo]::InvariantCulture)
    $metricsTrigger = New-ScheduledTaskTrigger -Daily -At $metricsTime
}
else {
    $metricsTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours $EveryHours)
}
$metricsPrincipal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$metricsSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$metricsDescription = 'Scan the first Google Sheet tab and refresh verified price, sold count and published SKU inventory. Reports: test-results/affiliate-metrics. Requires this user to be logged in and network access.'

# Task Scheduler inherits the machine/user PATH; verify required commands exist before registration.
if (-not $metricsNodeDirectory -or -not $metricsPnpmPath) { throw 'node.exe and pnpm.cmd must be available in PATH.' }
$metricsExisting = Get-ScheduledTask -TaskName $metricsTaskName -ErrorAction SilentlyContinue
if ($metricsExisting -and -not ($metricsExisting.Actions.Arguments -contains $metricsArguments)) { throw "Task '$metricsTaskName' already exists with a different command. Review it before replacing." }
Register-ScheduledTask -TaskName $metricsTaskName -Action $metricsAction -Trigger $metricsTrigger -Principal $metricsPrincipal -Settings $metricsSettings -Description $metricsDescription -Force | Out-Null
$metricsTask = Get-ScheduledTask -TaskName $metricsTaskName
$metricsInfo = Get-ScheduledTaskInfo -TaskName $metricsTaskName
[pscustomobject]@{ TaskName = $metricsTask.TaskName; State = $metricsTask.State; EveryHours = $EveryHours; NextRunTime = $metricsInfo.NextRunTime }
