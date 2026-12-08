<#
.SYNOPSIS
  Runs the backend tests, uploads the Apps Script code and updates the live web app (same /exec URL).

.EXAMPLE
  .\deploy.ps1                         # test + push + update the deployment in .deploy.json
  .\deploy.ps1 -Message "Coupon fix"
  .\deploy.ps1 -PushOnly               # upload code only; the live web app keeps the old version
  .\deploy.ps1 -Env test               # use .clasp.test.json / .deploy.test.json (a separate test project)

.NOTES
  One-time setup (docs/DEPLOYMENT.md):
    1. Turn on "Google Apps Script API" at https://script.google.com/home/usersettings
    2. npm install
    3. npx clasp -A .clasp-auth/.clasprc.json login      (the Google account that owns the store)
    4. .clasp.json  -> { "scriptId": "<Script ID>", "rootDir": "." }
       .deploy.json -> { "deploymentId": "<web app Deployment ID>" }
  For a separate test environment, create .clasp.test.json and .deploy.test.json the same way.
  WARNING: a push REPLACES the code in the online editor. Edit files here, not online.
#>
param(
  [string]$Message = ("Update " + (Get-Date -Format 'yyyy-MM-dd HH:mm')),
  [switch]$PushOnly,
  [switch]$SkipTests,
  [ValidateSet('prod', 'test', 'dev')][string]$Env = 'prod'
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

# clasp error output can contain the OAuth access token, so raw output is never printed.
function Show-Safe([string]$text) {
  $lines = $text -split "`r?`n" | Where-Object {
    $_ -match '^\s*(Pushed|└─|Created version|- AKfy|Deployed|Push failed|Error:|GaxiosError:|\s*message:)' -and $_ -notmatch 'Bearer|ya29\.|refresh_token|access_token|Authorization'
  } | Select-Object -First 40
  ($lines -join "`n") -replace 'ya29\.[A-Za-z0-9_\-\.]+', '[REDACTED]' -replace 'Bearer\s+\S+', 'Bearer [REDACTED]'
}

if (-not (Test-Path 'node_modules/.bin')) { Write-Host 'Installing clasp (first run)...' -ForegroundColor Cyan; npm install --no-audit --no-fund | Out-Null }

if (-not $SkipTests) {
  Write-Host 'Running backend tests...' -ForegroundColor Cyan
  node test/run-tests.mjs | Select-Object -Last 3
  if ($LASTEXITCODE -ne 0) { throw 'Tests FAILED. Nothing was uploaded.' }
}

# Store-only clasp sign-in, so signing clasp in for another project can't switch the account used here.
$authArgs = @()
if (Test-Path '.clasp-auth/.clasprc.json') { $authArgs = @('-A', (Resolve-Path '.clasp-auth/.clasprc.json').Path) }
else { throw 'No store sign-in yet. Run: npx clasp -A .clasp-auth/.clasprc.json login   (choose the account that owns the store)' }

$suffix = if ($Env -eq 'prod') { '' } else { ".$Env" }
$claspFile = ".clasp$suffix.json"; $deployFile = ".deploy$suffix.json"
if (-not (Test-Path $claspFile)) { throw "$claspFile is missing. See docs/DEPLOYMENT.md." }

# clasp always reads .clasp.json, so for test/dev the file is swapped in and restored afterwards.
$original = $null
if ($suffix) { if (Test-Path '.clasp.json') { $original = Get-Content '.clasp.json' -Raw }; Copy-Item $claspFile '.clasp.json' -Force }
try {
  Write-Host "`n[$Env] Uploading files to Apps Script..." -ForegroundColor Cyan
  $pushOut = (npx clasp @authArgs push -f 2>&1 | Out-String)
  Write-Host (Show-Safe $pushOut)
  if ($LASTEXITCODE -ne 0 -or $pushOut -match '(?m)^\s*code:\s*\d{3}|errors:\s*\[|has not enabled the Apps Script API|Push failed|Syntax error') {
    if ($pushOut -match 'has not enabled the Apps Script API') { throw 'Upload REJECTED: turn on the Apps Script API at https://script.google.com/home/usersettings and retry.' }
    throw 'Upload FAILED (see above). Nothing was changed online.'
  }
  if ($PushOnly) { Write-Host "[$Env] Code uploaded. The live web app was NOT updated (-PushOnly)." -ForegroundColor Yellow; return }
  if (-not (Test-Path $deployFile)) { throw "Code uploaded, but $deployFile is missing, so the live web app was not updated." }
  $deploymentId = (Get-Content $deployFile -Raw | ConvertFrom-Json).deploymentId

  Write-Host "[$Env] Updating the web app deployment (same URL)..." -ForegroundColor Cyan
  $deployOut = (npx clasp @authArgs deploy -i $deploymentId -d $Message 2>&1 | Out-String)
  Write-Host (Show-Safe $deployOut)
  if ($LASTEXITCODE -ne 0 -or $deployOut -notmatch [regex]::Escape($deploymentId) -or $deployOut -match '(?m)^\s*code:\s*\d{3}|errors:\s*\[') {
    throw 'Updating the web app FAILED (see above). Code was uploaded, but the store still runs the previous version.'
  }
  Write-Host "`nDone. The API serves the new version now." -ForegroundColor Green
} finally {
  if ($suffix) { if ($null -ne $original) { [IO.File]::WriteAllText((Join-Path $PSScriptRoot '.clasp.json'), $original) } else { Remove-Item '.clasp.json' -ErrorAction SilentlyContinue } }
}
