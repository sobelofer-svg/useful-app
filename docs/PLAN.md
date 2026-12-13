# Build plan: IEP services tracker (v1)

Source research: https://claude.ai/artifact/5ubHqzeEt63d2qiWVi5Hzo (checked 2026-12-09).
Owner of this file: Planner. Builder works through the task list in order; Bug Tester checks each milestone.

## 1. One line

A parent logs the IEP services their child receives (speech, OT, etc.) and exports a dated PDF that shows minutes promised vs. minutes logged, for IEP meetings or complaints.

## 2. Hard rules for v1 (from the legal-safety review; do not break)

- **Data stays on the device.** No server, no accounts, no login, no cloud sync we run.
- **No ads, analytics, crash-reporting or attribution SDKs** that can see app content. The only third-party SDK allowed is the payments SDK (see stack).
- **Parents only.** 18+ age rating. No child login; children never type into the app.
- **Facts, not advice.** Never tell the parent what they are "owed". No "you're owed X hours" math. Show promised vs. logged numbers only.
- **Neutral wording.** E.g. "Session not logged as delivered", never "school failed" or similar. No AI-written text in v1.
- **"Not legal advice"** shown on the Report screen, in Settings, and in the footer of every PDF page.
- **No audio recording** in v1.
- **Lock and delete.** Optional biometric / passcode lock; one-tap "Delete all data" in Settings.
- **Consent screen** on first launch: the app stores sensitive information about your child on this phone.

## 3. Stack (decided)

| Need | Choice | Why |
|---|---|---|
| App framework | Expo (React Native) SDK 58 + TypeScript, Expo Router | One codebase builds both iOS and Android |
| Platform for v1 | **iOS + Android from day one** (iOS is the primary launch target, or launch both together) | Most US parents use iPhones, but Android is nearly free with Expo. Test on Android devices while the Apple account is being set up |
| Local database | `expo-sqlite` + Drizzle ORM (with migrations) | Real relational data (services → sessions), easy date-range queries |
| Photos/attachments | `expo-image-picker`, files copied into the app's document folder | Stays on device |
| PDF | `expo-print` (HTML → PDF) + `expo-sharing` | No server needed |
| Reminders | `expo-notifications` (local only, no push server) | Weekly "log this week's sessions" nudge |
| App lock | `expo-local-authentication` | Face ID / fingerprint / device passcode |
| Payments | RevenueCat (`react-native-purchases`) over App Store and Google Play subscriptions | Fastest correct paywall; sees purchase data only, never app content. Note in privacy policy |
| Backup | Device backup (iCloud on iOS, Android Auto Backup) covers the app's files; plus "Export backup file" / "Import backup file" (JSON + photos zip) via share sheet | No server of ours |
| Tests | Jest + React Native Testing Library; unit tests for all date/minute math | The numbers are the product, so they must be right |
| Builds | EAS Build + EAS Submit for both stores | TestFlight on iOS; Play Console internal/closed testing on Android |

## 4. Core user flows

1. **Set up:** consent → add child (name, IEP start and end dates) → add each service (name, minutes, frequency, provider, setting) → Home.
2. **Log a session (under 10 seconds):** Home → tap service's "Log" → status (Delivered / Partial / Missed) preselected to Delivered, minutes prefilled from the service → Save. Optional date, note, photo.
3. **Log a school contact:** Timeline → "Add contact" → type (email / call / meeting / other), date, person, short note, optional screenshot → Save.
4. **See the gap:** Home shows, per service, minutes logged as delivered vs. promised for this month and since the IEP start.
5. **Export:** Report → pick date range (this month / last month / IEP to date / custom) → preview → Export PDF → share sheet.

## 5. Screens

Navigation: 3 tabs (**Home**, **Timeline**, **Report**) plus Settings from a gear icon on Home. Log session and Add contact open as modal sheets.

| Screen | Contents | Actions |
|---|---|---|
| Welcome + consent | What the app does, "data stays on your phone", "not legal advice", sensitive-data consent checkbox | Continue (disabled until checked) → Child setup |
| Child setup | Child first name (or nickname), IEP start date, IEP end/review date | Next → Services |
| Services list / editor | List of services; form: name (with presets: Speech, OT, PT, Counseling, Reading, Other), minutes, frequency (per week / per month / per IEP period), provider (optional), setting (optional) | Add, edit, archive service; Done → Home |
| Home | Child name + IEP dates; one card per service: name, progress bar "X of Y min this month", "Z of W min since IEP start", last logged date; empty state "Add your first service" | Card tap → Timeline filtered to that service; "Log" on card → Log session sheet; gear → Settings |
| Log session (sheet) | Service, status (Delivered / Partial / Missed), minutes (prefilled; 0 for Missed), date (default today), note, photo | Save, Cancel; Delete when editing |
| Timeline | All sessions and contacts, newest first, grouped by month; filter chips by service and by type | Tap item → edit sheet; "Add contact" button |
| Add contact (sheet) | Type, date, person/role, note, screenshot | Save, Cancel; Delete when editing |
| Report | Date range picker, on-screen summary table per service (promised, logged delivered, logged partial, logged missed), "Not legal advice" notice | Export PDF (paid) → share sheet |
| Paywall | Free vs. paid comparison, price, Restore purchases, Terms and Privacy links | Subscribe, Restore, Close |
| Settings | Reminders on/off + day/time, App lock on/off, Backup export/import, Edit child & services, Subscription, Privacy policy, Terms, Not legal advice, Delete all data (double confirm) | As listed |

## 6. Data model (SQLite)

- **Child**: id, name, iepStartDate, iepEndDate, createdAt. (v1 supports one child; table allows more later.)
- **Service**: id, childId, name, minutesRequired, frequency (`week` | `month` | `iep_period`), provider?, setting?, startDate (default IEP start), endDate?, archived, sortOrder.
- **Session**: id, serviceId, date, status (`delivered` | `partial` | `missed`), minutes, note?, photoPath?, createdAt, updatedAt.
- **Contact**: id, childId, date, type (`email` | `call` | `meeting` | `other`), person?, note, attachmentPath?, createdAt, updatedAt.
- **Settings** (key/value): consentAcceptedAt, reminderEnabled, reminderDay, reminderTime, appLockEnabled, schemaVersion.

**Minute math (pure functions, fully unit tested):**
- Promised minutes for a date range = minutesRequired prorated to the days of the range that fall inside the service's active dates. Weekly: per full or partial week (prorate by days/7). Monthly: per calendar month (prorate partial months by days in month). Per IEP period: prorate across the whole IEP period.
- Logged delivered = sum of minutes where status = delivered or partial. Missed sessions are counted and listed, not converted into "owed" time.
- All dates stored as local `YYYY-MM-DD` strings to avoid time-zone shifts.

**Free vs. paid:** Free = 1 service, unlimited logging, on-screen report. Paid ($7.99/month or $59/year, to confirm) = unlimited services, PDF export, backup export. Logging is never blocked.

## 7. Build order (tasks for the Builder)

Each task is one Builder run. The Bug Tester checks at the end of each milestone. ★ = MVP.

**Milestone 0: Foundation ★**
1. Create the Expo SDK 58 TypeScript app with Expo Router, ESLint, Prettier, Jest; add tab layout (Home, Timeline, Report) with placeholder screens. Add `npm run lint`, `npm test`, `npm run typecheck`.
2. Set up SQLite + Drizzle: schema for the 5 tables, migration runner on launch, a small repository layer (create/read/update/delete per table). Unit tests with an in-memory DB.
3. Write the minute-math module (promised, logged, per range) with thorough unit tests: weekly/monthly/IEP-period, partial months, service starting mid-range, archived services, leap year, empty data.
   - UI Designer (in parallel with 1–3): `docs/STYLE_GUIDE.md` and theme tokens file.

**Milestone 1: Set up and log ★**
4. Welcome + consent screen and Child setup; route first-time users here, everyone else to Home.
5. Services list/editor with presets; add, edit, archive.
6. Home: service cards with this-month and IEP-to-date progress, empty state.
7. Log session sheet (fast path: two taps to save), edit and delete.

**Milestone 2: Timeline and contacts ★**
8. Timeline grouped by month with service/type filters; tap to edit.
9. Add contact sheet with screenshot attachment; photo/attachment storage helper (copy into app folder, delete file when record deleted).

**Milestone 3: Report ★**
10. Report screen: range picker + on-screen summary table using the minute-math module.
11. PDF export: HTML template (cover summary, per-service table, dated timeline of sessions and contacts, optional photo thumbnails, "Not legal advice" footer on every page, generated-on date), share sheet.

**Milestone 4: Trust and launch features ★**
12. Settings: reminders (local weekly notification), app lock (Face ID on open and on return from background), Delete all data (DB + files, double confirm).
13. Backup export/import (JSON + attachments zip via share sheet; import validates schema version and asks before replacing).
14. Paywall with RevenueCat: entitlement check, gates (2nd service, PDF export, backup export), restore purchases. Sandbox-tested.
15. Final copy pass for neutral wording and "not legal advice" placements (Planner/Docs Writer review list from section 2).
   - Docs Writer: README, `docs/SETUP.md`, `docs/APP_STORE.md`, privacy policy and Terms drafts for lawyer review.
   - Bug Tester: full pass on a real iPhone (TestFlight) and a real Android phone (Play internal testing). Check both platforms at every milestone, not only at the end.

**Later (not v1):** multiple children; AI pre-fill from the IEP PDF; co-parent sharing; Spanish; advocate dashboard. Each item that moves data off the phone needs the lawyer review first.

## 8. Open questions for the owner

- Exact price (proposed $7.99/month, $59/year) and whether to offer a free trial.
- Talk to ~10 parents in 2–3 Facebook groups before or during Milestone 1 (recommended): validate the 10-second log and the PDF layout.
- App name and bundle ID (needed before Milestone 4).
- Apple Developer account ($99/year), Google Play Console account ($25 once) and RevenueCat account, in the LLC's name.
- **Google Play closed test:** new *personal* Play accounts must run a closed test with at least 12 testers for 14 days in a row before going public. Start recruiting testers (e.g. from the parent groups) by Milestone 3 so the 14 days run during Milestone 4. An *organization* account (LLC with a D-U-N-S number) may avoid this; check when creating the account.
- Lawyer review of privacy policy, Terms and consent text before submission.

## 9. Efficiency notes for the agent team

- Builder tasks are sized to one run each; run UI Designer in parallel with Milestone 0, and Docs Writer in parallel with Milestone 4.
- Use the Bug Tester once per milestone (not per task), plus whenever the Builder fails the same fix twice.
- Keep the minute-math module pure and tested first: every screen and the PDF reuse it, so bugs there are caught once.

---

## Web version

**One line:** the same Minutelle app in a desktop browser, with data stored in that browser only, built from the same Expo codebase using react-native-web and `.web.ts(x)` platform files.

### How it works

- **Database:** `expo-sqlite` on web runs a wasm SQLite and needs `SharedArrayBuffer`, so the dev server and the host must send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. The sync API works once the worker has loaded (the first connection is opened with the async API). `backupDatabaseSync`, `serializeSync`, `deserializeDatabaseSync` and `deleteDatabaseSync` are supported; the `directory` option is not. Drizzle `migrate()` works as is.
- **Native-only modules on web:** notifications hidden; local authentication hidden (the app lock gate lets the user in); screen capture is a no-op; image picker offers the library only (camera hidden); image manipulator uses the same calls (check in W2); file system is replaced by a browser-storage helper for attachments (W2); sharing is replaced by a browser download with the same dated filename; print is replaced by printing a hidden iframe ("Save as PDF"); document picker uses the same call; `react-native-purchases` is not loaded on web; date and time pickers become native browser inputs.
- **Platform differences** are decided by the pure `platformFeatures(os)` in `src/lib`.

### Milestones

- **W1 Web app starts and stores data.** Done: metro config (wasm, COOP/COEP), `app.json` web output "single", web files for the database client, safety copy, purchases client, date/time fields, reminders, app lock and screen privacy, `platformFeatures`, web wording on Welcome/consent, tests.
- **W2 Attachments and PDF.** Done (OPFS files, canvas resize, hidden-iframe print).  `attachments.web.ts`, `reportPhotos.web.ts`, an async `useAttachmentUri` hook. PDF via a hidden iframe print reusing `buildReportHtml` and `buildPrepSheetHtml` with an `@page` margin and the document title `IEP-report-YYYY-MM-DD`. Pure `buildPrintDocument` tests check "Not legal advice" is on every page footer.
- **W3 Backup export and import,** byte-compatible with the phone: reuse `backup.ts`; Blob download named `IEP-backup-YYYY-MM-DD.ieptracker`; a `blobByteSource` reader; the attachments-folder pointer kept in localStorage and switched inside the DB transaction; a golden backup file test. Also check Delete all data on web.
- **W4 Hosting.** Done (see docs/WEB.md; CSP connect-src also allows blob:).
  Original scope: `public/_headers` (COOP same-origin, COEP require-corp, strict CSP with `connect-src 'self'`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`), `_redirects` for the SPA, `navigator.storage.persist()`, neutral messages for a second open tab and for no available storage, a Jest check on `_headers`. Private Netlify preview.

### Open decisions for the owner

- **Paid features on web:** recommended is "preview unlocked". Implemented behind `WEB_PREVIEW_UNLOCKED` in `src/config.ts` (web only; phone gating and pricing are unchanged). The web paywall says "Plans are available in the phone app." with no purchase buttons. Set the flag to false for the free plan on web.
- A recurring "export a backup" prompt on web (Safari may clear site data after about 7 days without use).
- No app lock on web (a lawyer should review the consent and privacy wording for the web version).
- Supported browsers: desktop Chrome, Edge, Firefox and Safari.

### Risks

- OPFS and two-tab behavior (W1 finding: the second tab cannot open the database and shows the "Could not open your data" screen; W4 replaces it with a clear message).
- Backups of up to 1 GB held in memory.
- Safari print footers.
- Canvas memory with large photos.
