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
│  │  ├─ build-android-release.ps1       # signed APK + AAB on Windows
│  │  └─ build-ios-release.ps1           # EAS cloud build
│  └─ credentials/         # gitignored: the keystore and its password
└─ mobile-releases/        # the artifacts and the documentation
```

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

The script:

1. reads the credentials (environment first, then `credentials/keystore.properties`),
2. runs `expo prebuild --platform android --clean` so the signing plugin is applied,
3. runs `gradlew assembleRelease bundleRelease` for `arm64-v8a` and `armeabi-v7a`,
4. copies the APK and the AAB into `mobile-releases/android/`,
5. verifies the signature with `apksigner`,
6. writes `mobile-releases/android/SHA256SUMS.txt`.

Useful switches:

```powershell
# only arm64 (half the size, covers modern phones)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -Abis arm64-v8a

# point at another server
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -ApiBaseUrl https://example.com/api

# skip prebuild when only JavaScript changed
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1 -NoPrebuild
```

The first build downloads Gradle and compiles the native code, which takes
15–40 minutes depending on the machine. Later builds are much faster.

Outputs:

```
mobile-releases/android/TutorTrack-<version>.apk   # install directly
mobile-releases/android/TutorTrack-<version>.aab   # for a future Play Store upload
mobile-releases/android/SHA256SUMS.txt
```

### Manual equivalent

```powershell
cd mobile
$env:EXPO_PUBLIC_API_BASE_URL = 'https://tutortrack.enzonic.dev/api'
$env:TUTORTRACK_UPLOAD_STORE_FILE = (Resolve-Path .\credentials\tutortrack-release.keystore).Path
# ... the other three variables
npx expo prebuild --platform android --clean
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
5. zips the `.app` into `Payload/` → `TutorTrack-1.0.0.ipa`,
6. verifies the bundle id, the version, the device (not simulator) binary, the
   embedded JS bundle (must contain the API URL and no `localhost`) and the
   absence of a provisioning profile,
7. uploads the `.ipa` as a workflow artifact.

`EXPO_PUBLIC_API_BASE_URL` is set in the workflow's environment, so the
shipped bundle points at the hosted API and never at `localhost`.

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

See [DISTRIBUTION.md](DISTRIBUTION.md) and [`ios/README.md`](ios/README.md) for
the phone-side steps.

---

## 5. Before you ship a new version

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
Developer membership.
