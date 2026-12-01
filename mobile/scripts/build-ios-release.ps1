<#
.SYNOPSIS
  Builds the iOS release build for TutorTrack with EAS Build.

.DESCRIPTION
  iOS builds need Apple's toolchain, which only exists on macOS. EAS Build
  runs it on cloud macOS machines, so the only requirement on this machine is
  an Expo account.

  The script refuses to continue when nobody is logged in - Apple and Expo
  credentials are the account owner's to enter, never the agent's.

  After a successful build the artifact can be downloaded with:

    npx eas-cli build:download -p ios -l <build-id>

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-ios-release.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-ios-release.ps1 -Profile preview
#>

[CmdletBinding()]
param(
  # EAS build profile from eas.json: development | preview | production
  [ValidateSet('development', 'preview', 'production')]
  [string] $Profile = 'production',
  # API base URL baked into the build.
  [string] $ApiBaseUrl = 'https://tutortrack.enzonic.dev/api',
  # Never prompt. Only use this once the Apple credentials are already stored
  # in EAS, otherwise the build fails instead of asking for them.
  [switch] $NonInteractive
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$mobileDir = Split-Path -Parent $PSScriptRoot

Write-Host ''
Write-Host '==> Checking the EAS CLI and the Expo session' -ForegroundColor Cyan

Push-Location $mobileDir
try {
  # npx resolves the CLI without a global install.
  & npx --yes eas-cli@latest --version
  if ($LASTEXITCODE -ne 0) { throw 'The EAS CLI could not be started.' }

  & npx --yes eas-cli@latest whoami
  $whoami = $LASTEXITCODE

  if ($whoami -ne 0) {
    Write-Host ''
    Write-Host 'You are not logged in to Expo yet. Run this yourself in a terminal:' -ForegroundColor Yellow
    Write-Host ''
    Write-Host '    cd mobile'
    Write-Host '    npx eas-cli login'
    Write-Host ''
    Write-Host '  It opens a browser so you can create a free account or sign in.'
    Write-Host '  Then re-run this script.' -ForegroundColor Yellow
    exit 2
  }

  Write-Host ''
  Write-Host "==> Building iOS with the '$Profile' profile" -ForegroundColor Cyan
  $env:EXPO_PUBLIC_API_BASE_URL = $ApiBaseUrl

  $buildArgs = @('build', '--platform', 'ios', '--profile', $Profile)
  if ($NonInteractive) { $buildArgs += '--non-interactive' }

  # Interactive by default: the first EAS build asks for the Apple credentials
  # in this terminal. They are the account owner's to enter.
  & npx --yes eas-cli@latest @buildArgs
  if ($LASTEXITCODE -ne 0) { throw "EAS build failed with exit code $LASTEXITCODE" }

  Write-Host ''
  Write-Host 'Build submitted. Download the .ipa with:' -ForegroundColor Green
  Write-Host '    npx eas-cli build:download -p ios -l <build-id>'
  Write-Host 'or open https://expo.dev/accounts/<your-account>/projects/tutortrack/builds' -ForegroundColor Green
}
finally {
  Pop-Location
}
