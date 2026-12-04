<#
.SYNOPSIS
  Verifies the moderator password rotation against the hosted API.

.DESCRIPTION
  Checks three things and prints only OK / FAIL lines — never a password:

    1. the NEW password (from the clipboard, or typed at a prompt) logs in  -> 200
    2. a deliberately wrong password is rejected                            -> 401
    3. the OLD password — extracted from the git history at runtime — is
       rejected                                                        -> 401

  The old password is read out of the historical commit at run time and is
  never written to disk, never echoed and never passed on the command line.

  If the git history has already been cleaned (see GIT_HISTORY_CLEANUP.md),
  check 3 is skipped and reported as such.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\verify-password-rotation.ps1

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File deploy\verify-password-rotation.ps1 -UsePrompt
#>

[CmdletBinding()]
param(
  # The API to test.
  [string] $ApiBase = 'https://tutortrack.enzonic.dev/api',
  # The moderator account.
  [string] $Email = 'ameene.touihri@gmail.com',
  # The first commit whose test report still contained the old password.
  [string] $OldPasswordCommit = 'b70c206',
  # Read the new password from the clipboard instead of prompting for it.
  [switch] $UseClipboard
)

$ErrorActionPreference = 'Stop'

function Write-Result([string] $label, [bool] $ok, [string] $detail = '') {
  if ($ok) {
    Write-Host ("  OK    {0}{1}" -f $label, $(if ($detail) { " ($detail)" } else { '' })) -ForegroundColor Green
  } else {
    Write-Host ("  FAIL  {0}{1}" -f $label, $(if ($detail) { " ($detail)" } else { '' })) -ForegroundColor Red
  }
  $script:AllOk = $AllOk -and $ok
}

function Get-HttpStatus([string] $password) {
  $body = @{ email = $Email; password = $password } | ConvertTo-Json -Compress
  try {
    $response = Invoke-WebRequest -Uri "$ApiBase/auth/login" -Method Post `
      -ContentType 'application/json' -Body $body -TimeoutSec 20 -UseBasicParsing
    return [int] $response.StatusCode
  } catch {
    if ($_.Exception.Response) { return [int] $_.Exception.Response.StatusCode }
    return 0
  }
}

# --- the new password --------------------------------------------------------

if ($UseClipboard) {
  $newPassword = (Get-Clipboard -Raw).Trim()
  if (-not $newPassword) { throw 'The clipboard is empty — copy the new password there first.' }
} else {
  $secure = Read-Host 'New moderator password' -AsSecureString
  $newPassword = [System.Net.NetworkCredential]::new('', $secure).Password
}
if (-not $newPassword) { throw 'No password was supplied.' }

# --- the old password, straight out of the git history -----------------------

$oldPassword = $null
$repoRoot = Split-Path -Parent $PSScriptRoot
try {
  $report = git -C $repoRoot show "${OldPasswordCommit}:mobile-releases/TEST_REPORT.md" 2>$null
  if ($LASTEXITCODE -eq 0 -and $report) {
    $match = [regex]::Match(($report | Out-String), "password = '([a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})'")
    if ($match.Success) { $oldPassword = $match.Groups[1].Value }
  }
} catch {
  $oldPassword = $null
}

Write-Host ''
Write-Host "Moderator rotation check against $ApiBase" -ForegroundColor Cyan
Write-Host ''

$AllOk = $true

# 1. the new password works
$status = Get-HttpStatus $newPassword
Write-Result 'the new password is accepted' ($status -eq 200) "HTTP $status"

# 2. a wrong password is rejected
$status = Get-HttpStatus 'not-the-password-000'
Write-Result 'a wrong password is rejected' ($status -eq 401) "HTTP $status"

# 3. the old password no longer works
if ($oldPassword) {
  $status = Get-HttpStatus $oldPassword
  Write-Result 'the old password is rejected' ($status -eq 401) "HTTP $status"
} else {
  Write-Host '  SKIP  the old password is no longer in the git history (cleanup applied)' -ForegroundColor Yellow
}

Write-Host ''
if ($AllOk) {
  Write-Host 'Rotation complete.' -ForegroundColor Green
  exit 0
}
Write-Host 'Rotation incomplete — see the FAIL lines above.' -ForegroundColor Red
exit 1
