# TutorTrack — mobile app

Expo / React Native app for Android and iOS. One codebase, both platforms.

```bash
npm install
npx expo start
```

Then scan the QR code with Expo Go to try it. Push notifications need a real
build (Expo Go cannot receive remote push on Android) — see the root
[README](../README.md) for the EAS commands and for the full setup, including
how to point the app at your server (**Profile → Server** in the app, stored on
the device).

## Structure

```
src/
├─ app/            # Expo Router routes (file-based)
│  ├─ (tabs)/      # the 5 tabs, shared by every role
│  ├─ homework/    # homework detail: upload photos, approve, send back
│  ├─ students/    # moderator: student list and student detail
│  └─ child/       # parent: read-only child view
├─ components/     # buttons, cards, sheets, fields, tab bar, symbols
├─ lib/            # API client, auth, settings, i18n, push, data hooks
└─ theme/          # Apple design tokens, Liquid Glass, spring motion
```

## Design

Follows the local Apple **design** skill: native Liquid Glass
(`expo-glass-effect`, real `.glassEffect()` on iOS 26+ with a blurred
fallback elsewhere), SF Symbols on iOS and Material Symbols on Android
(`expo-symbols`, including the bounce/pulse/scale effects), Apple's system
colours and text styles with native tracking, and SwiftUI spring semantics
translated to React Native in `src/theme/motion.ts`.

Interface language is **French by default with an English toggle**
(*Profile → Langue*).

## Commands

```bash
npx tsc --noEmit            # typecheck
npx expo start              # dev server
npx expo export --platform web   # bundle check
npx expo install <pkg>      # always use this instead of npm install <pkg>
```
