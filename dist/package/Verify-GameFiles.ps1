# Read-only check of the user's game files against the supported revision.
# Windows PowerShell 5.1 compatible; reads files only and never modifies them.
param([string]$GameDir = (Join-Path $PSScriptRoot 'game'))
$ErrorActionPreference = 'Stop'
$revision = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'tools\game-revision.json') | ConvertFrom-Json
$failed = 0
Write-Host "Checking game files in $GameDir"
foreach ($entry in $revision.files) {
  $file = Join-Path $GameDir $entry.path
  if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
    Write-Host ("  MISSING   {0}" -f $entry.path) -ForegroundColor Red; $failed++; continue
  }
  $size = (Get-Item -LiteralPath $file).Length
  if ($size -ne [int64]$entry.size) {
    Write-Host ("  WRONG     {0} (size {1}, expected {2})" -f $entry.path, $size, $entry.size) -ForegroundColor Red; $failed++; continue
  }
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash
  if ($hash -ne $entry.sha256) {
    Write-Host ("  WRONG     {0} (different contents)" -f $entry.path) -ForegroundColor Red; $failed++; continue
  }
  Write-Host ("  OK        {0}" -f $entry.path) -ForegroundColor Green
}
if ($failed) {
  Write-Host "$failed of $($revision.files.Count) files are missing or do not match. This build supports only one game revision." -ForegroundColor Red
  exit 1
}
Write-Host "All $($revision.files.Count) game files match. You can run blitz360.exe." -ForegroundColor Green
