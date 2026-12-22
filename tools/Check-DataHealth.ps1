<#
.SYNOPSIS
  Read-only data health check of the Apartment Manager database.

.DESCRIPTION
  Runs tools/health-check.sql with psql inside the Supabase Postgres Docker image.
  The SQL opens a READ ONLY transaction and rolls it back, so it cannot change data.
  Output names no tenants and no ids: accounts are "account 1", "account 2"..., and
  findings are located by room number and bill month.

  Run it after any data edit made outside the app (SQL, scripts, AI agents), and
  whenever the owner asks whether the data is OK.

  The database password is never typed into a command line, a prompt or a chat.
  An agent gets it with the secure input (request_secret, delivery "file") and passes
  the file path; the file is deleted by the caller afterwards.

.PARAMETER PasswordFile
  Path to a file whose content is the database password (session pooler user).

.PARAMETER ConnectionString
  postgresql:// URL without a password. Defaults to the production session pooler.

.EXAMPLE
  pwsh -NoProfile -File tools/Check-DataHealth.ps1 -PasswordFile $file

.NOTES
  Exit codes: 0 healthy, 1 warnings only, 2 errors found, 3 the check could not run.
#>
param(
  [Parameter(Mandatory)][string]$PasswordFile,
  [string]$ConnectionString = 'postgresql://postgres.hvaxkpkplvvsmdyeptci@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require',
  [string]$Image = 'public.ecr.aws/supabase/postgres:17.12.0.006'
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $PasswordFile)) { Write-Error "Password file not found."; exit 3 }
$sqlDir = $PSScriptRoot
if (-not (Test-Path -LiteralPath (Join-Path $sqlDir 'health-check.sql'))) { Write-Error "tools/health-check.sql not found."; exit 3 }

$env:PGPASSWORD = (Get-Content -LiteralPath $PasswordFile -Raw).TrimEnd("`r", "`n")
try {
  $out = & docker run --rm -e PGPASSWORD -v "${sqlDir}:/check:ro" $Image `
    psql $ConnectionString -X -q -P pager=off -f /check/health-check.sql 2>&1
  $code = $LASTEXITCODE
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
$out | ForEach-Object { "$_" }
if ($code -ne 0) { Write-Host "Health check could not run (psql exit $code)."; exit 3 }
$verdict = ($out | Where-Object { "$_" -match 'VERDICT' } | Select-Object -Last 1)
if ("$verdict" -match 'ERRORS FOUND') { exit 2 }
if ("$verdict" -match 'WARNINGS ONLY') { exit 1 }
if ("$verdict" -match 'HEALTHY') { exit 0 }
Write-Host 'No verdict line in the output.'; exit 3
