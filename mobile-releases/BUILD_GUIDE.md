# TutorTrack — rebuild guide

Everything needed to produce the release artifacts again, from a clean
checkout, without editing source code.

```
workspace/
├─ server/                 # the API (already hosted, not part of the mobile build)
├─ mobile/                 # the Expo app
│  ├─ app.json             # app config: bundle id, package id, icons, permissions
│  ├─ eas.json             # EAS build profiles
│  ├─ plugins/
│  │  └─ withAndroidReleaseSigning.js   # signs release builds with the private key
│  ├─ scripts/
│  │  └─ build-android-release.ps1       # signed APK + AAB on Windows
│  └─ credentials/         # gitignored: the keystore and its password
├─ .github/workflows/
│  └─ ios-ipa.yml          # unsigned iOS .ipa, built on a macOS runner
└─ mobile-releases/        # the artifacts and the documentation
    ├─ android/            # production.apk, production.aab
    ├─ ios/                # production.ipa
    └─ build-logs/         # the raw output of every build step
```

The deliverable names are fixed — `production.apk`, `production.aab`,
`production.ipa` — so a script or a person always knows what to look for,
whatever version number the app carries.

---

## 1. Prerequisites

| Tool | Version used | Notes |
|---|---|---|
| Node.js | 24.16.0 | `node --version` |
| npm | 11.13 | ships with Node |
| JDK | OpenJDK 17 | `JAVA_HOME` must point at it |
| Android SDK | platforms 35/36/37, build-tools 35/36/37 | `ANDROID_HOME` |
| Gradle | 9.4.1 | downloaded automatically by the wrapper |
| Expo account | free | `touihrimedamine` — already created |
| Apple Developer Program | **not needed** | the iOS build is unsigned and signed locally with a free Apple ID |
| Apple ID (free) | needed on **one** PC | signs the `.ipa` for both iPhones, 7-day validity |

Check the toolchain:

```powershell
node --version
java -version
$env:ANDROID_HOME = 'C:\Users\<you>\AppData\Local\Android\Sdk'
Test-Path "$env:ANDROID_HOME\build-tools"
```

Install the app dependencies:

```powershell
cd mobile
npm install
```

---

## 2. Configuration

### The API address

The base URL is read from the `EXPO_PUBLIC_API_BASE_URL` environment variable
at build time, with the production server as the built-in fallback:

```ts
// mobile/src/lib/api.ts
export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'https://tutortrack.enzonic.dev/api';
```

`EXPO_PUBLIC_*` variables are inlined by Metro at build time. Every profile in
`eas.json` sets it explicitly, and the build scripts set it too, so a build
never points at `localhost` unless you ask for it on purpose.

The app can still be repointed at runtime from *Profile → Server*, which is
handy when the hosted server moves.

### Where the login token is stored

The session token used to be written to `AsyncStorage`, which is a plain file
in the app's sandbox and is included in Android's cloud backup. It is now kept
in the platform keystore through `expo-secure-store`:

| Platform | Storage |
|---|---|
| Android | AES-GCM ciphertext in the app's private preferences, with the AES key generated in and held by the **Android keystore** (`expo-secure-store`'s `AESEncryptor`) |
| iOS | the iOS Keychain (`kSecClassGenericPassword`) |

* `mobile/src/lib/token-storage.ts` — read/write/clear + a one-off migration
  from the old `AsyncStorage` value.
* `mobile/src/lib/auth.tsx` — uses that module instead of `AsyncStorage`.

Two things keep this safe on a reinstalled or restored app:

* `android.allowBackup` is `false` in `app.json`, so the app's data is never
  uploaded to Google Drive, and a restored copy cannot resurrect an old token;
* `expo-secure-store` writes `secure_store_backup_rules.xml` and
  `secure_store_data_extraction_rules.xml`, which exclude the encrypted
  preferences from both the legacy and the modern Android backup paths.

If `expo-secure-store` is unavailable (a very unusual rooted device, or a
misconfigured native build), the module falls back to `AsyncStorage` instead of
crashing: the app keeps working, it just loses the extra protection. The
migration is one-way and only runs when an old token exists.

### The Android signing key

Release builds must be signed with the key in `mobile/credentials/`:

| File | Purpose |
|---|---|
| `mobile/credentials/tutortrack-release.keystore` | the private key |
| `mobile/credentials/keystore.properties` | the passwords |

Both are **gitignored**. Back them up somewhere private and separate from the
repository. If they are lost, every future APK has a different signature and
Android will refuse to update the installed app — users would have to
uninstall and reinstall, losing their session.

To regenerate them from scratch (only if they are truly lost):

```powershell
cd mobile\credentials
keytool -genkeypair -keystore tutortrack-release.keystore -alias tutortrack `
  -keyalg RSA -keysize 2048 -validity 10000 `
  -storepass <password> -keypass <password> `
  -dname "CN=Amine Touihri, OU=TutorTrack, O=TutorTrack, L=Casablanca, C=MA"
```

Then write `keystore.properties`:

```properties
storePassword=<password>
keyPassword=<password>
keyAlias=tutortrack
```

All three keys are required. If one is missing the build stops with an error
instead of silently falling back to the debug key.

The plugin reads the same four names from the environment, so CI can inject
them instead:

```
TUTORTRACK_UPLOAD_STORE_FILE
TUTORTRACK_UPLOAD_STORE_PASSWORD
TUTORTRACK_UPLOAD_KEY_ALIAS
TUTORTRACK_UPLOAD_KEY_PASSWORD
```

The release certificate is pinned by its SHA-256 fingerprint:

```
cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a
```

The build script refuses to publish an APK that does not carry exactly that
certificate, so a debug-signed APK can never end up in `mobile-releases/`.

### How the signing config reaches Gradle

`expo prebuild` writes an `android/app/build.gradle` in which the `release`
build type still points at the **debug** key. That is the default template and
it is wrong for a build that people install on their phones. The config plugin
`mobile/plugins/withAndroidReleaseSigning.js` fixes it: it adds a `release`
signing config and repoints the release build type at it. It is registered in
`app.json` under `plugins`, so every `expo prebuild` applies it.

---

## 3. Building Android

### A note on `npm run android` / `npm run ios`

This project uses **Continuous Native Generation** — there is no `android/` or
`ios/` folder in git; Expo generates it from `app.json` on demand. As part of
that, `expo prebuild` rewrites two scripts in `package.json`:

```json
"android": "expo run:android",
"ios": "expo run:ios"
```

This is Expo's own behaviour, not a local change, and it happens on every
prebuild. `expo run:android` is the correct command for a CNG project: it
generates the native project and builds it, which is what you want now that
the app needs a real native build for push notifications. Expo Go cannot
receive Android remote push since SDK 53.

```powershell
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1
```

Run the script **directly**, do not pipe its output into another command.

### What the script does

1. reads the signing credentials (environment first, then
   `credentials/keystore.properties`) and stops with a clear error if any of
   the four is missing,
2. runs `expo prebuild --platform android --clean --no-install` so the signing
   plugin, the `expo-secure-store` plugin and `allowBackup="false"` are applied,
3. runs `gradlew assembleRelease bundleRelease` for `arm64-v8a` and
   `armeabi-v7a`,
4. copies the APK and the AAB into `mobile-releases/android/` as
   `production.apk` and `production.aab`,
5. verifies the signature with `apksigner` **and** compares the certificate
   fingerprint against the pinned release key,
6. writes `mobile-releases/android/SHA256SUMS.txt`.

### The Windows hang, and how it is fixed

The old script piped the Gradle output through `Out-String` and waited with
`Start-Process -Wait`. Both were wrong for Gradle, and together they made the
build look stuck for hours:

* a **pipeline** returns when the *pipe* closes, and the Gradle daemon that
  Gradle spawns inherits the pipe's handles — the pipe stays open for as long
  as the daemon lives, so the reader never finishes;
* `Start-Process -Wait` waits for the whole **process tree**, and the Gradle
  daemon is a detached child of the build, so it waits for the daemon too.

The fix is the `Invoke-LoggedProcess` helper in the script:

```powershell
$process = Start-Process -FilePath $FilePath -ArgumentList $ArgumentList `
  -WorkingDirectory $WorkingDirectory -NoNewWindow -PassThru `
  -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
$process.WaitForExit()
$exitCode = $process.ExitCode
```

Output goes to **files**, so the daemon inherits a file handle that nobody
waits on; the wait is on the build process itself, and the real exit code comes
from the process object instead of `$LASTEXITCODE`. The Gradle daemon is
deliberately left running — it is what makes the next build fast, and the
script never stops it.

Every step writes its raw output to `mobile-releases/build-logs/`:

| File | Content |
|---|---|
| `prebuild.out.log` / `prebuild.err.log` | the `expo prebuild` output |
| `gradle.out.log` / `gradle.err.log` | the Gradle build output |
| `apksigner.out.log` / `apksigner.err.log` | the signature verification |

When a step fails, the script prints the tail of both logs and the exit code,
so the cause is in the log file, not in the scrollback.

Useful switches:

```powershell
# only arm64 (half the size, covers modern phones)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -Abis arm64-v8a

# point at another server
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -ApiBaseUrl https://example.com/api

# skip prebuild when only the JavaScript changed
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -NoPrebuild

# write the logs somewhere else
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -LogDir C:\temp\tutortrack-logs
```

> `-NoPrebuild` is only safe when the native project is already up to date. If
> `app.json`, `package.json` or anything under `mobile/plugins/` changed, run
> the script **without** it.

The first build downloads Gradle and compiles the native code, which takes
15–40 minutes depending on the machine. Later builds are much faster.

Outputs:

```
mobile-releases/android/production.apk    # install directly on the phones
mobile-releases/android/production.aab    # for a future Play Store upload
mobile-releases/android/SHA256SUMS.txt    # checksums for both files
```

### Manual equivalent

```powershell
cd mobile
$env:EXPO_PUBLIC_API_BASE_URL = 'https://tutortrack.enzonic.dev/api'
$env:TUTORTRACK_UPLOAD_STORE_FILE = (Resolve-Path .\credentials\tutortrack-release.keystore).Path
# ... the other three variables
npx expo prebuild --platform android --clean --no-install
cd android
.\gradlew.bat assembleRelease bundleRelease "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a"
```

---

## 4. Building iOS

iOS is compiled on **GitHub's macOS runners** by the workflow
`.github/workflows/ios-ipa.yml` and comes out as an **unsigned** `.ipa`. The
signature is applied later on the phone owner's own PC, with a free Apple ID,
by Sideloadly or AltStore — so no Apple Developer Program membership is needed
and no Apple credential ever reaches the repository or CI.

The runner is `macos-26` (Xcode 26.6, iOS 26.5 SDK) because Expo SDK 58 /
React Native 0.88 require Xcode ≥ 26.4. Standard runners are free and
unlimited on a public repository.

### Run it

Push to `master` (the workflow triggers on changes under `mobile/`), or run it
by hand from the **Actions** tab. Then:

```powershell
gh run list --workflow "ios-ipa.yml" --limit 3
gh run watch <run-id>
gh run download <run-id> -n tutortrack-ios-unsigned-ipa -D .\mobile-releases\ios
```

The workflow itself:

1. runs `npm ci` in `mobile/`,
2. runs `npx expo prebuild --platform ios --clean --no-install`,
3. runs `npx pod-install` in `mobile/ios`,
4. compiles with `xcodebuild -sdk iphoneos -destination 'generic/platform=iOS'`
   and `CODE_SIGNING_ALLOWED=NO`,
5. zips the `.app` into `Payload/` → `production.ipa`,
6. verifies the bundle id, the version, the device (not simulator) binary, the
   embedded JS bundle (must contain the API URL and no `localhost`) and the
   absence of a provisioning profile,
7. uploads the `.ipa` as a workflow artifact.

`EXPO_PUBLIC_API_BASE_URL` is set in the workflow's environment, so the
shipped bundle points at the hosted API and never at `localhost`.

The workflow holds **no secrets** — no Apple ID, no certificate, no token. The
artifact is retained for 14 days and is deleted as soon as it has been
downloaded.

### Build profiles (EAS)

`eas.json` still defines three profiles, used if you ever pay for the Apple
Developer Program and want EAS to sign the build:

| Profile | Distribution | Android output | iOS output | Use for |
|---|---|---|---|---|
| `development` | internal | debug APK | simulator | day-to-day development |
| `preview` | internal | release APK | device build | testing a candidate on real phones |
| `production` | store | release AAB | device build | the artifacts that go to users |

`autoIncrement` is on for `production`, so every production build gets a new
`versionCode` — required by Google Play and convenient for ad hoc builds.

The profiles carry no `channel`, because `expo-updates` is not a dependency —
channels only apply to OTA updates. If you ever want to push JavaScript fixes
without rebuilding, install `expo-updates`, run `npx eas update:configure`, and
add the channels back.

`production` is `distribution: "store"` (an App Store / TestFlight build) and
`preview` is `distribution: "internal"` (an ad hoc build for sideloading).

The Expo account is already prepared for that route:

| | |
|---|---|
| Expo account | `touihrimedamine` (`ameene.touihri@gmail.com`) |
| Organisation | `tutortrack` |
| Project ID | `a2072b34-a3a9-4538-9469-21b42ea40d5c` |
| Written to | `mobile/app.json` → `extra.eas.projectId`, plus `owner: "tutortrack"` |

See [DISTRIBUTION.md](DISTRIBUTION.md),
[IOS_INSTALLATION_GUIDE.md](IOS_INSTALLATION_GUIDE.md) and
[`ios/README.md`](ios/README.md) for the phone-side steps.

---

## 5. Before you ship a new version

Bump the version numbers in `mobile/app.json` first:

```json
"version": "1.0.1",
"android": { "versionCode": 3 },
"ios": { "buildNumber": "3" }
```

`versionCode` must always increase, otherwise Android refuses to install the
new build over the old one.

Then run the checks:

```powershell
cd mobile
npx tsc --noEmit                       # type check
npm run lint                           # lint
cd ..\server
npm run smoke                          # backend end-to-end test
```

Then rebuild the artifacts and update `mobile-releases/`.

### The backend

The backend is **already hosted** and is not part of the mobile build. When
`server/src/` changes:

```powershell
cd server
npm run build
# rebuild deploy/tutortrack-server.tar.gz, commit, push
# then restart the server in the Enzo panel
```

See `../deploy/README.md` for the full procedure.

---

## 6. Troubleshooting

**`app-release.apk` is not signed with my key**
`expo prebuild` was not re-run, so the template's debug signing config is
still in place. Run the script without `-NoPrebuild`, or check that
`TUTORTRACK_UPLOAD_*` were set.

**The build seems to hang after Gradle finishes**
It is not hanging: a stale pipe is still open because the Gradle daemon
inherited it. The current script does not pipe anything, and writes the logs to
`mobile-releases/build-logs/` instead. If you ever write a new wrapper, use
`Invoke-LoggedProcess` rather than a pipeline.

**Gradle fails with `SDK location not found`**
`ANDROID_HOME` is not set. Point it at the SDK and open a new shell.

**Gradle fails with `Unsupported class file major version`**
The JDK is too old or too new for the Gradle version. Expo SDK 58 needs
JDK 17.

**The app cannot reach the server**
Check the address in *Profile → Server*. It should be
`https://tutortrack.enzonic.dev/api`. From a browser, open
`https://tutortrack.enzonic.dev/health` — it answers `{"ok":true}`.

**Push notifications do not arrive**
The server needs `EXPO_ACCESS_TOKEN` in the panel's environment variables, and
the app needs a development build (Expo Go cannot receive remote push on
Android since SDK 53). On iOS, push additionally requires a paid Apple
Developer membership; the free build uses local notifications instead — see
[IOS_INSTALLATION_GUIDE.md](IOS_INSTALLATION_GUIDE.md).

**The app asks to log in again after an update**
The token was migrated from `AsyncStorage` to the keystore. If the migration
finds nothing — for example on a device where the old app was never launched
with the new build — the user simply logs in once.
