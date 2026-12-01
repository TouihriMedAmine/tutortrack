<#
.SYNOPSIS
  Builds the signed Android release APK and AAB for TutorTrack.

.DESCRIPTION
  Everything is driven from environment variables so that no secret ever
  reaches the repository:

    TUTORTRACK_UPLOAD_STORE_FILE    absolute path to the .keystore file
    TUTORTRACK_UPLOAD_STORE_PASSWORD
    TUTORTRACK_UPLOAD_KEY_ALIAS
    TUTORTRACK_UPLOAD_KEY_PASSWORD

  If they are not set, the credentials are read from
  `mobile/credentials/keystore.properties` (gitignored) instead.

  The script regenerates the native project with `expo prebuild` so that the
  release signing config plugin is applied, builds with Gradle, then copies the
  artifacts into `mobile-releases/android/` together with a SHA-256 checksum
  file.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -Abis arm64-v8a
#>

[CmdletBinding()]
param(
  # ABIs to build. arm64-v8a covers every phone from the last decade;
  # armeabi-v7a keeps 32-bit devices working.
  [string[]] $Abis = @('arm64-v8a', 'armeabi-v7a'),
  # API base URL baked into the build.
  [string] $ApiBaseUrl = 'https://tutortrack.enzonic.dev/api',
  # Skip the `expo prebuild` step (faster when only the JS changed).
  [switch] $NoPrebuild
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# SHA-256 fingerprint of the release signing certificate. A build that does not
# carry this exact certificate is signed with the debug key and must not ship.
$ExpectedCertSha256 = 'cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a'

$mobileDir = Split-Path -Parent $PSScriptRoot
$repoRoot = Split-Path -Parent $mobileDir
$credentialsDir = Join-Path $mobileDir 'credentials'
$keystoreProps = Join-Path $credentialsDir 'keystore.properties'
$keystoreFile = Join-Path $credentialsDir 'tutortrack-release.keystore'
$releaseDir = Join-Path $repoRoot 'mobile-releases'
$androidOut = Join-Path $releaseDir 'android'

function Write-Step([string] $message) {
  Write-Host ''
  Write-Host "==> $message" -ForegroundColor Cyan
}

# --- credentials -----------------------------------------------------------

if (-not $env:TUTORTRACK_UPLOAD_STORE_FILE) {
  if (-not (Test-Path $keystoreProps)) {
    throw "No signing credentials found. Expected $keystoreProps (see BUILD_GUIDE.md)."
  }
  $props = @{}
  foreach ($line in Get-Content $keystoreProps) {
    if ($line -match '^\s*([A-Za-z]+)\s*=\s*(.+?)\s*$') { $props[$matches[1]] = $matches[2] }
  }
  $env:TUTORTRACK_UPLOAD_STORE_FILE     = $keystoreFile
  $env:TUTORTRACK_UPLOAD_STORE_PASSWORD = $props['storePassword']
  $env:TUTORTRACK_UPLOAD_KEY_ALIAS      = $props['keyAlias']
  $env:TUTORTRACK_UPLOAD_KEY_PASSWORD   = $props['keyPassword']
}

# A missing credential must stop the build. If any of the four is empty the
# signing config plugin leaves the template alone and Gradle silently signs the
# release with the shared debug key - an APK that verifies but that Android
# refuses to update later. Fail loudly instead.
$required = @(
  'TUTORTRACK_UPLOAD_STORE_FILE',
  'TUTORTRACK_UPLOAD_STORE_PASSWORD',
  'TUTORTRACK_UPLOAD_KEY_ALIAS',
  'TUTORTRACK_UPLOAD_KEY_PASSWORD'
)
$missing = $required | Where-Object {
  [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($_))
}
if ($missing) {
  throw ("Missing signing credential(s): " + ($missing -join ', ') +
    ". The release build cannot continue - it would be signed with the debug key. " +
    "Check $keystoreProps (it must contain storePassword, keyPassword and keyAlias) " +
    "or set the environment variables.")
}

if (-not (Test-Path $env:TUTORTRACK_UPLOAD_STORE_FILE)) {
  throw "Keystore not found: $($env:TUTORTRACK_UPLOAD_STORE_FILE)"
}

$env:EXPO_PUBLIC_API_BASE_URL = $ApiBaseUrl

if (-not $env:ANDROID_HOME) {
  $defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  if (Test-Path $defaultSdk) { $env:ANDROID_HOME = $defaultSdk }
}
if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
  throw 'ANDROID_HOME is not set and the default SDK location was not found.'
}
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

# --- version ---------------------------------------------------------------

$appJson = Get-Content (Join-Path $mobileDir 'app.json') -Raw | ConvertFrom-Json
$version = $appJson.expo.version

Write-Step "TutorTrack $version - Android release build"
Write-Host "  SDK        : $($env:ANDROID_HOME)"
Write-Host "  Keystore   : $($env:TUTORTRACK_UPLOAD_STORE_FILE)"
Write-Host "  Alias      : $($env:TUTORTRACK_UPLOAD_KEY_ALIAS)"
Write-Host "  ABIs       : $($Abis -join ', ')"
Write-Host "  API base   : $ApiBaseUrl"

# --- native project --------------------------------------------------------

if (-not $NoPrebuild) {
  Write-Step 'Regenerating the native project (expo prebuild)'
  Push-Location $mobileDir
  try {
    & npx expo prebuild --platform android --clean --no-install
    if ($LASTEXITCODE -ne 0) { throw "expo prebuild failed with exit code $LASTEXITCODE" }
  } finally {
    Pop-Location
  }
}

# --- gradle ----------------------------------------------------------------

Write-Step 'Building (this compiles the native code, it takes a while)'
Push-Location (Join-Path $mobileDir 'android')
try {
  # Gradle writes progress and warnings to stderr; keep them out of the
  # terminating-error path in Windows PowerShell 5.1.
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & .\gradlew.bat assembleRelease bundleRelease "-PreactNativeArchitectures=$($Abis -join ',')" --stacktrace
  $gradleExit = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference
  if ($gradleExit -ne 0) { throw "Gradle failed with exit code $gradleExit" }
} finally {
  Pop-Location
}

# --- collect ---------------------------------------------------------------

Write-Step 'Collecting the artifacts'
$apk = Join-Path $mobileDir 'android\app\build\outputs\apk\release\app-release.apk'
$aab = Join-Path $mobileDir 'android\app\build\outputs\bundle\release\app-release.aab'

if (-not (Test-Path $apk)) { throw "APK not produced: $apk" }
if (-not (Test-Path $aab)) { throw "AAB not produced: $aab" }

New-Item -ItemType Directory -Force -Path $androidOut | Out-Null
$apkTarget = Join-Path $androidOut "TutorTrack-$version.apk"
$aabTarget = Join-Path $androidOut "TutorTrack-$version.aab"
Copy-Item $apk $apkTarget -Force
Copy-Item $aab $aabTarget -Force

# --- verify the signature --------------------------------------------------

Write-Step 'Verifying the APK signature'
$apksigner = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory |
  Sort-Object Name -Descending |
  ForEach-Object { Join-Path $_.FullName 'apksigner.bat' } |
  Where-Object { Test-Path $_ } |
  Select-Object -First 1

if ($apksigner) {
  # apksigner writes some of its output to stderr. Under
  # $ErrorActionPreference = 'Stop' that is turned into a terminating error
  # in Windows PowerShell 5.1, so relax it for the duration of the call.
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $verify = & $apksigner verify --verbose --print-certs $apkTarget 2>&1
  $apksignerExit = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference

  if ($apksignerExit -ne 0) { throw 'apksigner could not verify the APK signature.' }
  $verify | ForEach-Object { Write-Host "  $_" }

  # A debug-signed APK verifies just as well as a release-signed one, so the
  # signature check alone is not enough. Pin the fingerprint of the release key
  # and refuse to ship anything else.
  $digestMatch = [regex]::Match(
    ($verify | Out-String),
    'certificate SHA-256 digest:\s*([0-9a-fA-F]+)')
  if (-not $digestMatch.Success) {
    throw 'Could not read the certificate SHA-256 digest from the APK.'
  }
  $actual = $digestMatch.Groups[1].Value.ToLower()
  Write-Host "  certificate SHA-256 : $actual"

  if ($actual -ne $ExpectedCertSha256) {
    throw ("The APK is not signed with the TutorTrack release key.`n" +
      "  expected : $ExpectedCertSha256`n  actual   : $actual`n" +
      "  The build was signed with the debug key - refusing to publish it.")
  }
  Write-Host '  release key         : MATCH' -ForegroundColor Green
} else {
  throw 'apksigner was not found - the signature cannot be verified, refusing to publish.'
}

# --- checksums -------------------------------------------------------------

$sums = Get-ChildItem $androidOut -File |
  Where-Object { $_.Name -ne 'SHA256SUMS.txt' } |
  ForEach-Object { "{0}  {1}" -f (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower(), $_.Name }
[System.IO.File]::WriteAllText(
  (Join-Path $androidOut 'SHA256SUMS.txt'),
  ($sums -join "`n") + "`n",
  (New-Object System.Text.UTF8Encoding($false)))

Write-Step 'Done'
Get-ChildItem $androidOut | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 2) } } | Format-Table -AutoSize
