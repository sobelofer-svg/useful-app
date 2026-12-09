# Setup

Last checked against the code: 2026-12-09.

## 1. Local setup

1. Install Node.js 22 and npm.
2. Install dependencies:

   ```bash
   npm ci
   ```

3. Start the dev server:

   ```bash
   npx expo start
   ```

4. Check that everything passes:

   ```bash
   npm run lint
   npm run typecheck
   npm test
   ```

Install new packages with `npx expo install <package>` so versions match SDK 58.

## 2. Environment variables

The app has no server, so it needs no secrets. The only config is the RevenueCat public SDK keys. Public SDK keys are safe to ship in the app, but keep them out of git anyway.

Names (read in `src/config.ts`):

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat public SDK key for the iOS app |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat public SDK key for the Android app |

Local development: create a `.env.local` file (do not commit it):

```
EXPO_PUBLIC_REVENUECAT_IOS_KEY=your_ios_public_sdk_key_here
EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=your_android_public_sdk_key_here
```

EAS builds: set them as EAS environment variables:

```bash
eas env:create --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --value "your_ios_public_sdk_key_here" --environment preview --visibility sensitive
```

Repeat for each key and each environment (`development`, `preview`, `production`). Use RevenueCat test keys for development and preview, and real keys for production. Never put a RevenueCat secret API key in the app.

## 3. EAS build profiles

The repo's `eas.json`:

```json
{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": { "simulator": true },
      "android": { "buildType": "apk" },
      "environment": "development"
    },
    "preview": {
      "distribution": "internal",
      "ios": { "simulator": true },
      "android": { "buildType": "apk" },
      "environment": "preview"
    },
    "production": {
      "autoIncrement": true,
      "environment": "production"
    }
  },
  "submit": { "production": {} }
}
```

- development: dev client for daily work, with a simulator build on iOS.
- preview: a release-like build you can share. Not for the stores.
- production: the store build (iOS `.ipa`, Android `.aab`).

Check the EAS docs (https://docs.expo.dev/build/eas-json/) if any key has changed.

## 4. Free-plan preview builds

One-time setup:

```bash
npm install -g eas-cli
eas login
eas init
```

Then build:

```bash
# iOS simulator build (no Apple account needed)
eas build --platform ios --profile preview

# Android APK (installs directly on a phone or emulator)
eas build --platform android --profile preview
```

Notes:

- The EAS free plan has a monthly build allowance and queue times can be long. Check https://expo.dev/pricing for current limits.
- iOS simulator builds run only on a Mac simulator. Download the build when it finishes, unzip it, and drag the `.app` onto the simulator.
- A real iPhone build needs a paid Apple Developer account.
- Android APK: open the build page on your phone and install it. Allow "install unknown apps" when asked.
- Development client: use `--profile development`, then run `npx expo start --dev-client`.

## 5. Things to know

- The database migrates on launch. After a schema change run `npm run db:generate`.
- Purchases: `react-native-purchases` needs no config plugin but does need a development build (`eas build --profile development`); Expo Go cannot make real purchases. With no key set, a development build runs in a labelled dev mode (Settings > Subscription has a dev-only switch for the paid plan) and a release build stays on the free plan.
- RevenueCat setup the owner must do: entitlement `pro`; an offering marked current (or with identifier `default`) holding a Monthly package and an Annual package, each attached to a store subscription product (product IDs are the owner's choice, for example `iep_pro_monthly` and `iep_pro_yearly`, created in both App Store Connect and Play Console). Prices shown in the app come from the store, so nothing in code changes when prices do.
- Backups are `.ieptracker` zip files (`backup.json` plus `attachments/`). Import is always free; export is a paid feature. The file is not encrypted.
- CI runs lint, typecheck and tests on every pull request.

## 6. Release checklist

Before building for the stores:

- Run `npm run check:release`. It fails while any `example.com` placeholder URL is left in `src/`, `app.json` or `eas.json` (today: the privacy policy and terms URLs in `src/config.ts`). Replace them with the real published pages. It is not wired into CI yet, so run it by hand.
- Set the RevenueCat keys (`EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`) for the production EAS profile.
- Run lint, typecheck and the full test suite.
