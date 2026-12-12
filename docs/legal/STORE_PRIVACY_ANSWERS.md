# Store privacy answers (Apple App Privacy and Google Play Data safety)

**DRAFT: for lawyer review. Not approved for submission.**

Prepared 10 December 2026 for Minutelle (com.minutelle.app), app version 1.0.0.

Basis: the code in `src/` and `app.json` as read on 10 December 2026, plus RevenueCat's published guidance (read 10 December 2026):

- Apple label guidance from RevenueCat: https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy
- Google Play Data safety guidance from RevenueCat: https://www.revenuecat.com/docs/platform-resources/google-platform-resources/google-plays-data-safety
- Apple's own page (not re-read for this draft; check before submitting): https://developer.apple.com/app-store/app-privacy-details/
- Google's own page (not re-read for this draft; check before submitting): https://support.google.com/googleplay/android-developer/answer/10787469

Store forms change. Re-check the official pages on the day you submit.

## Facts these answers rest on

- Child and session data, notes, photos and settings live only on the device (`src/db/client.ts`, `src/lib/attachments.ts`). The app never sends them anywhere.
- RevenueCat is the only third-party SDK and the only network service the app calls (`src/features/purchasesClient.ts`). The app does not pass an app user ID, never calls `logIn`, sets no attributes, and sets `diagnosticsEnabled: false`. RevenueCat therefore uses a random anonymous ID.
- No analytics, ads, attribution or crash reporting. No advertising ID is read. No push token is requested (`src/features/reminders.ts`: local notifications only).
- Photos and camera: used only when the user picks an attachment. Files are copied into app storage. Not uploaded.
- Exports (PDF, `.ieptracker` backup) go to the OS share sheet at the user's choice. We never receive them.
- Face ID, fingerprint or passcode: checked by the OS (`expo-local-authentication`). No biometric data reaches the app or us.
- Microphone: not requested. `android.permission.RECORD_AUDIO` is blocked in `app.json`.

## Apple: App Privacy ("nutrition label")

Overall answer in App Store Connect: "Yes, we collect data from this app", because RevenueCat receives purchase history. [LAWYER: confirm. Apple's rules treat data that the SDK of a third party collects as collected by us.]

Definitions used: "Collected" means data leaves the device to us or to a third party. Data processed only on the device is not collected.

| Data type | Collected? | Linked to the user? | Used to track? | Purposes | Notes |
|---|---|---|---|---|---|
| Contact info (name, email, phone, address) | No | n/a | n/a | n/a | App has no account or form. The website waitlist is not part of the app. |
| Health and fitness | No | n/a | n/a | n/a | Child's services and notes stay on the device. [LAWYER: confirm that on-device-only data is not "collected".] |
| Financial info | No | n/a | n/a | n/a | Apple handles payment. RevenueCat says it does not collect payment information. |
| Location | No | n/a | n/a | n/a | RevenueCat collects locale and currency code, not location. |
| Sensitive info | No | n/a | n/a | n/a | Not collected. [LAWYER: child disability or education information stays on device, so we answer No. Confirm.] |
| Contacts | No | n/a | n/a | n/a | The app does not read the address book. School contact notes are typed by the user and stay on the device. |
| User content (photos, notes, other) | No | n/a | n/a | n/a | Stay on the device. |
| Browsing history | No | n/a | n/a | n/a | |
| Search history | No | n/a | n/a | n/a | |
| Identifiers: User ID | Open question | No (anonymous) | No | App Functionality (and Analytics, per RevenueCat) | The RevenueCat anonymous app user ID is random and is not tied to a name or email. RevenueCat says "User ID" is needed when you use a custom app user ID, which we do not. [LAWYER: decide whether to declare it.] |
| Identifiers: Device ID | No | n/a | n/a | n/a | No advertising ID (IDFA) is used. |
| Purchases (purchase history) | Yes | No, if the anonymous ID cannot be tied to an identity (RevenueCat: answer "No" for anonymous IDs) | No | App Functionality and Analytics | RevenueCat says all its users must choose Analytics and App Functionality for purchase history. Analytics covers the RevenueCat dashboard. App Functionality covers receipt validation and entitlements. |
| Usage data | No | n/a | n/a | n/a | No analytics SDK. |
| Diagnostics | No | n/a | n/a | n/a | RevenueCat says it does not collect device diagnostics. We set `diagnosticsEnabled: false`. No crash reporting. |
| Other data | No | n/a | n/a | n/a | |

Tracking: "No, we do not track". The app does not link data with third-party data for advertising and does not share data with data brokers. RevenueCat says it does not use purchase history to track users across apps. The app has no App Tracking Transparency prompt.

Other App Store Connect items tied to privacy:

- Privacy Policy URL: https://iep-minutes.netlify.app/privacy/ (draft page; publish the reviewed text first, see the note in `src/config.ts`).
- Age rating: the app is for adults (parents). Answer the questionnaire from the app's real content. [LAWYER: confirm that a rating such as 4+ is consistent with a "parents 18+ only" statement. The age rating describes content, not who may use the app.]
- Export compliance: `ITSAppUsesNonExemptEncryption` is `false` in `app.json`. [LAWYER or Builder: confirm that this is still correct. Backup files are zipped, not encrypted by the app.]

## Google Play: Data safety form

Data collection and security section:

| Question | Answer | Notes |
|---|---|---|
| Does your app collect or share any of the required user data types? | Yes | RevenueCat collects purchase history (RevenueCat's Google guidance says "Yes"). |
| Is all of the user data collected by your app encrypted in transit? | Yes | RevenueCat states it encrypts data in transit. Nothing else leaves the device. |
| Do you provide a way for users to request that their data is deleted? | Yes | In-app "Delete all data" deletes everything on the device. For purchase data, users write to iepminutes@gmail.com. RevenueCat says a customer can be deleted from its dashboard or REST API. [LAWYER: confirm that this satisfies the form.] |
| Does the app follow the Families policy? | No | App is not designed for children. It is for parents 18+. [LAWYER: confirm the target audience selection in Play Console, which should be adults.] |

Data types:

| Google data type | Collected? | Shared? | Required or optional | Processed ephemerally? | Purposes | Notes |
|---|---|---|---|---|---|---|
| Financial info: purchase history | Yes (by RevenueCat) | No (RevenueCat acts as our service provider) | Required | No | App functionality, Analytics | RevenueCat says this cannot be turned off. [LAWYER: confirm the service-provider exemption for "shared".] |
| Location: approximate location | Open question | No | n/a | n/a | n/a | RevenueCat says approximate location "may apply to IP-derived country". [LAWYER: decide whether to declare it. RevenueCat's guidance marks it required.] |
| Personal info (name, email, user IDs) | No | No | n/a | n/a | n/a | No accounts. No attributes set. The anonymous RevenueCat ID is not entered anywhere as a user ID. [LAWYER: confirm whether the random ID counts as "user IDs".] |
| Health and fitness | No | No | n/a | n/a | n/a | Stays on the device. |
| Messages | No | No | n/a | n/a | n/a | |
| Photos or videos | No | No | n/a | n/a | n/a | Attached photos stay on the device. Sharing happens only through the share sheet at the user's choice. |
| Audio files | No | No | n/a | n/a | n/a | No audio. `RECORD_AUDIO` is blocked. |
| Files and docs | No | No | n/a | n/a | n/a | Backup import reads a file the user chooses, on the device. |
| Calendar | No | No | n/a | n/a | n/a | |
| Contacts | No | No | n/a | n/a | n/a | |
| App activity | No | No | n/a | n/a | n/a | RevenueCat lists this as conditional for its Paywalls feature, which we do not use. |
| Web browsing | No | No | n/a | n/a | n/a | |
| App info and performance (crash logs, diagnostics) | No | No | n/a | n/a | n/a | RevenueCat says it does not collect crash logs or diagnostics. |
| Device or other identifiers | No | No | n/a | n/a | n/a | No advertising ID (`gpsAdId`, `androidId`) integration. |

Security practices answers: data is encrypted in transit (Yes); users can request deletion (Yes).

## Android permissions

Checked 12 December 2026 by running `expo prebuild --platform android` on a copy of the repo and reading each library's `AndroidManifest.xml` in `node_modules`. `app.json` `android.blockedPermissions` removes the unwanted ones from the merged manifest (`tools:node="remove"`). Re-check the merged manifest of the real release build (AAB) before submitting; the RevenueCat and Google Billing AARs are only merged by Gradle and were not inspected here.

Permissions the release build should have:

| Permission | Reason |
|---|---|
| `android.permission.INTERNET` | RevenueCat purchase checks. Nothing else is sent. |
| `com.android.vending.BILLING` | Google Play subscriptions (added by the RevenueCat and Play Billing libraries). |
| `android.permission.POST_NOTIFICATIONS` | Local reminder notifications (Android 13+). |
| `android.permission.RECEIVE_BOOT_COMPLETED` | Lets `expo-notifications` restore scheduled local reminders after a restart. |
| `android.permission.VIBRATE` | Notification vibration (added by React Native and `expo-notifications`). |
| `android.permission.USE_BIOMETRIC` | App lock with fingerprint or face. |
| `android.permission.USE_FINGERPRINT` | Older-device fallback for the same app lock (added by `expo-local-authentication`). |
| `android.permission.CAMERA` | "Take photo" attachment (`launchCameraAsync` in `src/lib/attachments.ts`). Photo is copied into app storage. |

Blocked in `app.json` (not needed):

| Permission | Reason blocked |
|---|---|
| `android.permission.RECORD_AUDIO` | No audio recording (hard rule). |
| `android.permission.READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Photos and files come from the system picker. App files live in app storage. Added by `expo-image-picker`, `expo-file-system`, `expo-screen-capture`. |
| `android.permission.READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_MEDIA_AUDIO`, `READ_MEDIA_VISUAL_USER_SELECTED` | Same reason. The system photo picker needs no media permission. Play restricts these. |
| `android.permission.DETECT_SCREEN_CAPTURE` | The app only blocks screenshots (`preventScreenCaptureAsync`). It never listens for them. |
| `android.permission.SYSTEM_ALERT_WINDOW` | Added by the React Native template for dev tools only. Not needed in release. |
| `com.google.android.c2dm.permission.RECEIVE` | Push (FCM) receive. We use local notifications only and request no push token. Local notifications do not use it. |
| `com.google.android.gms.permission.AD_ID` | No advertising ID is used. Some SDK versions have added it. Blocking keeps the Play "advertising ID" answer at No. |

Not declared, on purpose: `SCHEDULE_EXACT_ALARM` and `USE_EXACT_ALARM`. Reminders do not need to fire to the exact minute, and `expo-notifications` only needs `SCHEDULE_EXACT_ALARM` if the app asks for exact alarms. [Builder note: verify on a real Android 14 device that daily reminders still arrive after a restart.]

## Open questions for the lawyer

1. Is an anonymous RevenueCat ID plus purchase history "linked to the user" for Apple? RevenueCat says anonymous IDs may be answered "No". Do we agree?
2. Should we declare the Apple "User ID" identifier type, and the Google "approximate location (IP-derived country)" type, to be safe? Over-declaring is safer than under-declaring.
3. Is on-device-only child data (health-like, disability-related) outside "collected" for both forms? We believe yes because it never leaves the device. The user's own share, export and OS backup actions are not our collection.
4. OS backups: the app does not exclude its data from iCloud or Android backup (no setting in `app.json`). Google's and Apple's own guidance on whether this affects the forms should be checked. We believe the forms cover data we or our SDKs collect, not OS-level backups, but please confirm.
5. Android build contents: `expo-notifications` may add Google Firebase Cloud Messaging libraries to the Android build even though we use local notifications only and request no push token. The Builder should check the release build's merged manifest and dependency list. If Play's scanner flags push or device identifiers, we may need to update the form.
6. Delete requests for RevenueCat data: how do we verify a requester when IDs are anonymous?
7. Age rating versus "18+ parents only" statement.
8. Website waitlist emails (Netlify Forms) are outside the app forms, but the privacy policy covers them. Confirm no other disclosure is needed.
9. Before each submission, re-check Apple's and Google's current forms and RevenueCat's pages, because they change.
10. iOS privacy manifest: `app.json` `ios.privacyManifests` declares no tracking, no tracking domains, purchase history collected (not linked, not for tracking; purposes App Functionality and Analytics, matching the Apple table above), and the required-reason API entries (UserDefaults CA92.1; FileTimestamp C617.1, 0A2A.1, 3B52.1; SystemBootTime 35F9.1; DiskSpace E174.1, 85F4.1) copied from the `PrivacyInfo.xcprivacy` files of `expo-file-system`, `expo-constants`, `expo-application`, `expo-notifications`, `expo-system-ui` and React Native. If the lawyer changes the Apple table (for example adds User ID), update the manifest to match.
