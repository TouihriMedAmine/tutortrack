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
  [switch] $NoPrebuild,
  # Where the build logs are written.
  [string] $LogDir = ''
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
if (-not $LogDir) { $LogDir = Join-Path $releaseDir 'build-logs' }
$logDir = $LogDir

function Write-Step([string] $message) {
  Write-Host ''
  Write-Host "==> $message" -ForegroundColor Cyan
}

<#
.SYNOPSIS
  Runs a child process with its output redirected to files and returns its
  exit code.

.DESCRIPTION
  The redirection is done **inside a generated .cmd wrapper**, not by .NET.
  That detail is the whole point of this function.

  Three different waits are involved, and only one of them is the right one:

  1. **A pipeline** (`& gradlew | Out-String`) returns when the *pipe*
     closes, not when the process exits. The pipe stays open for as long as
     the Gradle daemon that inherited it is alive — hours — so the caller
     looks hung even though the build finished minutes ago.

  2. **`Start-Process -Wait`** waits for the whole process *tree*, and the
     Gradle daemon is a detached child of the build, so it would wait for the
     daemon too.

  3. **.NET's `Process.WaitForExit()` with no timeout** waits for the process
     *and* for the redirected standard streams to reach EOF. When .NET does
     the redirection, the Gradle daemon inherits the client's standard
     handles, so that EOF never arrives while the daemon lives — the build
     is finished, the wrapper is gone, and the wait still blocks. This is the
     one that bites.

  Redirecting inside `cmd.exe` avoids all three: .NET has no stream to
  flush, so the wait is purely "has the build process exited?". The daemon
  may still hold the *log file* open afterwards — nobody waits on a file, so
  that is harmless.

  The bounded overload is used as a safety net, so a genuinely hung build is
  reported as such instead of blocking forever.

  The Gradle daemon is deliberately left running: it is what makes the next
  build fast, and this script never stops it.
#>
function Invoke-LoggedProcess {
  param(
    [Parameter(Mandatory = $true)][string] $FilePath,
    [Parameter(Mandatory = $true)][string[]] $ArgumentList,
    [Parameter(Mandatory = $true)][string] $WorkingDirectory,
    [Parameter(Mandatory = $true)][string] $LogPrefix,
    [int] $Tail = 30,
    [int] $TimeoutSeconds = 3600
  )

  $stdoutPath = "$LogPrefix.out.log"
  $stderrPath = "$LogPrefix.err.log"
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $LogPrefix) | Out-Null

  # The wrapper records exactly what was run, next to the logs.
  $wrapperPath = "$LogPrefix.cmd"
  $quotedArgs = ($ArgumentList | ForEach-Object { '"' + $_ + '"' }) -join ' '
  $wrapper = @(
    '@echo off',
    "cd /d `"$WorkingDirectory`"",
    "call `"$FilePath`" $quotedArgs > `"$stdoutPath`" 2> `"$stderrPath`"",
    'exit /b %ERRORLEVEL%'
  ) -join "`r`n"
  [System.IO.File]::WriteAllText(
    $wrapperPath, $wrapper + "`r`n", (New-Object System.Text.UTF8Encoding($false)))

  # No -RedirectStandardOutput / -RedirectStandardError here: the redirection
  # belongs to the wrapper, so .NET has nothing to flush and WaitForExit()
  # returns as soon as the build process is gone.
  #
  # The wrapper path is quoted explicitly: Start-Process in Windows
  # PowerShell 5.1 does not quote an argument that contains a space, and
  # cmd.exe would then try to run only the first word of the path.
  $process = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\cmd.exe') `
    -ArgumentList @('/d', '/c', "`"$wrapperPath`"") `
    -WorkingDirectory $WorkingDirectory -NoNewWindow -PassThru

  # Touching the Handle caches it. Without this, the process object releases
  # the handle when the process exits and ExitCode comes back empty — the
  # build would look like it succeeded whatever it did.
  $null = $process.Handle

  if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
    throw "The step did not finish within $TimeoutSeconds seconds. See $stdoutPath"
  }
  $exitCode = $process.ExitCode
  if ($null -eq $exitCode) {
    throw "The exit code of $FilePath could not be read. See $stdoutPath"
  }

  Write-Host "  exit code : $exitCode"
  Write-Host "  log       : $stdoutPath"

  if ($exitCode -ne 0) {
    Write-Host '  --- tail of the error log ---' -ForegroundColor Yellow
    Get-Content $stderrPath -Tail $Tail -ErrorAction SilentlyContinue |
      ForEach-Object { Write-Host "    $_" }
    Write-Host '  --- tail of the output log ---' -ForegroundColor Yellow
    Get-Content $stdoutPath -Tail $Tail -ErrorAction SilentlyContinue |
      ForEach-Object { Write-Host "    $_" }
  }

  return $exitCode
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
  $expoCli = Join-Path $mobileDir 'node_modules\expo\bin\cli'
  if (-not (Test-Path $expoCli)) { throw "The Expo CLI is missing: $expoCli (run npm install first)" }
  $prebuildExit = Invoke-LoggedProcess `
    -FilePath (Get-Command node).Source `
    -ArgumentList @($expoCli, 'prebuild', '--platform', 'android', '--clean', '--no-install') `
    -WorkingDirectory $mobileDir `
    -LogPrefix (Join-Path $logDir 'prebuild')
  if ($prebuildExit -ne 0) { throw "expo prebuild failed with exit code $prebuildExit" }
}

# --- gradle ----------------------------------------------------------------

Write-Step 'Building (this compiles the native code, it takes a while)'
$gradlew = Join-Path $mobileDir 'android\gradlew.bat'
if (-not (Test-Path $gradlew)) { throw "The Gradle wrapper is missing: $gradlew" }

# `gradlew.bat` is a batch file; the helper's wrapper calls it through cmd.exe.
$gradleExit = Invoke-LoggedProcess `
  -FilePath $gradlew `
  -ArgumentList @('assembleRelease', 'bundleRelease',
    "-PreactNativeArchitectures=$($Abis -join ',')", '--stacktrace') `
  -WorkingDirectory (Join-Path $mobileDir 'android') `
  -LogPrefix (Join-Path $logDir 'gradle')
if ($gradleExit -ne 0) { throw "Gradle failed with exit code $gradleExit" }

# --- collect ---------------------------------------------------------------

Write-Step 'Collecting the artifacts'
$apk = Join-Path $mobileDir 'android\app\build\outputs\apk\release\app-release.apk'
$aab = Join-Path $mobileDir 'android\app\build\outputs\bundle\release\app-release.aab'

if (-not (Test-Path $apk)) { throw "APK not produced: $apk" }
if (-not (Test-Path $aab)) { throw "AAB not produced: $aab" }

New-Item -ItemType Directory -Force -Path $androidOut | Out-Null
# The deliverable names are fixed, so a script can always find them.
$apkTarget = Join-Path $androidOut 'production.apk'
$aabTarget = Join-Path $androidOut 'production.aab'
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
  # apksigner is a batch file that writes part of its output to stderr. The
  # helper's wrapper runs it through cmd.exe with the output redirected to
  # files, so the exit code comes from the process itself instead of
  # $LASTEXITCODE.
  $verifyExit = Invoke-LoggedProcess `
    -FilePath $apksigner `
    -ArgumentList @('verify', '--verbose', '--print-certs', $apkTarget) `
    -WorkingDirectory $androidOut `
    -LogPrefix (Join-Path $logDir 'apksigner')

  if ($verifyExit -ne 0) { throw 'apksigner could not verify the APK signature.' }

  $verify = Get-Content (Join-Path $logDir 'apksigner.out.log') -ErrorAction SilentlyContinue
  $verify | ForEach-Object { Write-Host "  $_" }

  # A debug-signed APK verifies just as well as a release-signed one, so the
  # signature check alone is not enough. Pin the fingerprint of the release key
  # and refuse to ship anything else. apksigner splits its output across both
  # streams, so both logs are searched.
  $verifyText = @(
    Get-Content (Join-Path $logDir 'apksigner.out.log') -ErrorAction SilentlyContinue
    Get-Content (Join-Path $logDir 'apksigner.err.log') -ErrorAction SilentlyContinue
  ) | Out-String
  $digestMatch = [regex]::Match(
    $verifyText,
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
