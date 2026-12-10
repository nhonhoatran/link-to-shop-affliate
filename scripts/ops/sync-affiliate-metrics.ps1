param([switch]$Apply, [string]$PnpmPath, [string]$NodeDirectory)

$ErrorActionPreference = 'Stop'
$metricsRepoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$metricsApiRoot = Join-Path $metricsRepoRoot 'apps/api'
if (-not $PnpmPath) { $PnpmPath = (Get-Command pnpm.cmd -ErrorAction Stop).Source }
if ($NodeDirectory) { $env:PATH = $NodeDirectory + ';' + $env:PATH }

Push-Location -LiteralPath $metricsApiRoot
try {
    $metricsArguments = @('exec', 'tsx', '--conditions=source', 'src/scripts/sync-affiliate-metrics.ts')
    if ($Apply) { $metricsArguments += '--apply' }
    & $PnpmPath @metricsArguments
    $metricsExitCode = $LASTEXITCODE
}
finally { Pop-Location }

exit $metricsExitCode
