# Minutelle (IEP services tracker)

A phone app for parents of children with an IEP (Individualized Education Program). You log each service your child receives, such as speech or occupational therapy. The app shows minutes promised next to minutes logged. You can export a dated PDF to bring to meetings. Everything is stored on your phone. There are no accounts and no servers.

> Status: v1.0.0 in development. Milestones 0 to 3 are built. Milestone 4 (settings, reminders, app lock, delete all data, backup, paywall) is in progress. See `docs/PLAN.md`.

## Hard rules

These come from the legal-safety review. Do not break them.

- Data stays on the device. No server, no accounts, no cloud sync of ours.
- No ads, analytics, crash-reporting or attribution SDKs. RevenueCat is the only third-party SDK.
- Facts, not advice. Show promised and logged numbers only. Never show "owed" time. Use neutral wording. No AI-written text in the app.
- "Not legal advice" appears on the Report screen, in Settings, and in the footer of every PDF.
- Parents aged 18+ only. No audio recording.

## Key features

- Welcome and consent screen on first launch
- Child setup (name, IEP start and end dates)
- Services (speech, OT, PT, counseling, and others) with minutes and frequency
- Fast session logging (Delivered, Partial, or not logged as delivered)
- Timeline of sessions and school contacts, with filters and photo attachments
- Home cards: minutes logged vs. promised this month and since the IEP started
- Report with a date range, on-screen summary, and PDF export
- Coming in Milestone 4: weekly reminder, app lock, delete all data, backup export and import, paywall

## Screenshots

_Placeholder. Add screenshots here before release._

## Tech stack

- Expo SDK 58, React Native, TypeScript, Expo Router
- `expo-sqlite` with Drizzle ORM
- `expo-print` and `expo-sharing` for PDFs
- RevenueCat (`react-native-purchases`) for subscriptions (not yet wired in)
- EAS Build and EAS Submit
- Jest and React Native Testing Library, ESLint, Prettier

## Requirements

- Node.js 22 (the same version CI uses)
- npm
- For on-device testing: an iPhone or Android phone, or a simulator or emulator
- For store builds: an Expo account, plus Apple and Google developer accounts (see `docs/APP_STORE.md`)

## Install and run

```bash
npm ci
npx expo start
```

The app uses native modules that are not in Expo Go, so use a development build once you add them (RevenueCat, local authentication, notifications). To make one, follow `docs/SETUP.md`.

## Scripts

| Command                           | What it does                                      |
| --------------------------------- | ------------------------------------------------- |
| `npm start`                       | Start the Expo dev server                         |
| `npm run ios` / `npm run android` | Start and open on a simulator or emulator         |
| `npm run lint`                    | ESLint, zero warnings allowed                     |
| `npm run typecheck`               | TypeScript check                                  |
| `npm test`                        | Jest tests                                        |
| `npm run format`                  | Prettier                                          |
| `npm run db:generate`             | Generate Drizzle migrations after a schema change |

## Project layout

```
src/app/          Expo Router routes (tabs, modals)
src/screens/      Screen components
src/components/   Shared UI
src/db/           SQLite schema, repositories, migrations
src/features/     Form logic, report data, PDF HTML, export
src/lib/          Pure helpers (minute math, dates, attachments)
src/theme/        Design tokens
docs/             Plan, setup, store guide, legal drafts, release notes
```

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`: `npm ci`, lint, typecheck, and `npm test -- --ci`.

## Docs

- `docs/PLAN.md` - build plan
- `docs/SETUP.md` - local setup and EAS builds
- `docs/APP_STORE.md` - store submission guide
- `docs/DEVICE_TEST_PLAN.md` - checklist for testing on a real iPhone and Android phone before submission
- `docs/legal/` - privacy policy, terms and consent text (DRAFT, for lawyer review)
- `docs/RELEASE_NOTES.md` - release notes
