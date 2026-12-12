# App Store and Google Play submission guide

Written for the app owner. Do one step at a time. Stores change their rules often.

Last checked: 2026-12-09, against the pages linked in each section. Re-check the links before you submit. Items marked CHECK could not be confirmed and need a look in the live console.

Current app values (from `app.json`): name "Minutelle", version 1.0.0, bundle ID and Android package `com.minutelle.app`. The id cannot be changed after the first upload.

## Part 0. Decide first

1. Pick the legal owner: your LLC (organization) or you personally. The plan says to use the LLC.
2. Final name: **Minutelle** (store name "Minutelle: IEP Service Log", 26 characters). Id: `com.minutelle.app`. Chosen 2026-12-10 after USPTO, App Store, Google Play and domain checks (minutelle.com and minutelle.app were free that day). Have the trademark lawyer confirm before launch.
3. Pick prices (plan proposes $7.99 per month and $59 per year) and whether to offer a free trial.
4. Have the lawyer review `docs/legal/*` (all are DRAFT). Host the privacy policy and terms on a public web page. You need the URLs.
5. Set up a support email address and a support web page.

## Part 1. Accounts

### Apple Developer Program

1. Make sure you have an Apple Account with two-factor authentication.
2. Go to https://developer.apple.com/programs/enroll/ and enroll. The fee is $99 per year.
3. Choose Organization (LLC) or Individual.
   - Organization: needs a D-U-N-S number, a legal entity, and a website. The store listing shows the LLC name. Approval can take days to weeks.
   - Individual: faster, but the store listing shows your personal name.
4. Accept the agreements. For paid features, also complete the Paid Apps Agreement, tax forms and bank details in App Store Connect (Business).

### Google Play Console

1. Go to https://play.google.com/console/signup. The fee is $25 once.
2. Choose Organization or Personal.
   - Organization accounts need a D-U-N-S number. CHECK: whether organization accounts are exempt from the closed-test rule below. Google's help page did not say so when checked. Confirm in the Console.
   - Personal accounts created after 13 Nov 2023 must run a closed test with at least 12 testers opted in continuously for 14 days before you can apply for production access. Source: https://support.google.com/googleplay/android-developer/answer/14151465
3. Complete identity verification. Set up the payments profile for subscriptions.

### Other accounts

- Expo (https://expo.dev), for EAS Build and Submit.
- RevenueCat (https://www.revenuecat.com).
- Do both in the LLC's name.

## Part 2. Set the app id and version

1. Done: `app.json` already uses `com.minutelle.app` for both iOS and Android.
2. Version: `expo.version` is the user-facing version (1.0.0). Build numbers are handled by EAS (`autoIncrement` in the production profile). See `docs/SETUP.md`.

## Part 3. Apple: create the app

1. Sign in to https://appstoreconnect.apple.com.
2. Apps, then the plus button, then New App.
3. Platform iOS. Name (30 characters max, must be unique). Primary language English (U.S.). Bundle ID: pick your id (it appears after the first EAS build registers it, or register it under Certificates, Identifiers and Profiles). SKU: any internal code, such as `ieptracker1`.
4. User access: Full Access.

### Signing

EAS manages certificates and profiles for you. On the first production build, run `eas build --platform ios --profile production` and log in with your Apple account when asked. Say yes to letting EAS generate credentials.

## Part 4. Build and upload

1. Add your production environment variables (see `docs/SETUP.md`).
2. Build:

   ```bash
   eas build --platform ios --profile production
   eas build --platform android --profile production
   ```

3. Submit to the stores:

   ```bash
   eas submit --platform ios --profile production
   eas submit --platform android --profile production
   ```

   iOS uploads to App Store Connect (TestFlight). You can also download the `.ipa` and upload with the Transporter app.
4. Android: Google requires the first upload of an app to be done by hand in the Play Console. Download the `.aab` from EAS and upload it in a release. Later releases can use `eas submit`, which needs a Google service account key (Play Console, Setup, API access). Never commit that key.
5. Full instructions: https://docs.expo.dev/submit/introduction/

## Part 5. TestFlight (iOS)

1. In App Store Connect, open your app, then TestFlight. The build appears after processing (10 to 30 minutes).
2. If asked about export compliance: the app uses only standard HTTPS and OS encryption, so answer that it uses exempt encryption. CHECK this with the Expo docs for `ITSAppUsesNonExemptEncryption`.
3. Add internal testers (up to 100 people on your App Store Connect team). Add external testers through a group. The first external build needs Beta App Review.
4. Test a real purchase in the sandbox (see Part 8).

## Part 6. Apple: store listing

Fill these in App Store Connect, under the app's version page.

**Ready-to-paste text for every field (Apple and Google), with character counts, review notes and a wording checklist: see [STORE_LISTING.md](STORE_LISTING.md).** The table below only lists the fields. If it disagrees with STORE_LISTING.md, STORE_LISTING.md wins.

| Field | Limit | Suggested content |
|---|---|---|
| Name | 30 | Minutelle: IEP Service Log |
| Subtitle | 30 | See STORE_LISTING.md |
| Promotional text | 170 | See STORE_LISTING.md. Can be changed any time |
| Description | 4000 | See STORE_LISTING.md |
| Keywords | 100 bytes | See STORE_LISTING.md |
| Support URL | required | https://iep-minutes.netlify.app |
| Marketing URL | optional | https://iep-minutes.netlify.app |
| Privacy Policy URL | required | https://iep-minutes.netlify.app/privacy/ |
| Copyright | required | The current year and your LLC |
| Category | | Primary: Productivity. Secondary: Education (your choice) |

Description rules for this app:

- Say what it does: records minutes promised and minutes logged, and exports a dated PDF.
- Do not say it "protects your rights", "proves" anything, or tells parents what the school owes. Do not claim legal outcomes.
- Include a line that it is not legal advice and is not affiliated with any school or government agency.

### Screenshots

Source: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications (checked 2026-12-09).

- iPhone: at least one screenshot for the "iPhone with Dynamic Island (medium display)" size. Accepted sizes in portrait: 1179 x 2556 or 1206 x 2622.
- iPad: not needed. `app.json` has `ios.supportsTablet` set to false (checked 2026-12-10). If you turn iPad on later, you need 13-inch screenshots: 2064 x 2752 or 2048 x 2732.
- Up to 10 per size. Formats: .jpeg, .jpg, .png. No alpha channel.
- Apple scales the largest size down for smaller devices if your UI is the same.
- Use demo data only, never a real child's name. Show Home, Log session, Timeline and Report.

### App icon

1024 x 1024 px, no transparency, no rounded corners. The app uses a custom icon (`assets/images/icon.png`). It is 1024 x 1024 and has no alpha channel (checked 12 December 2026). Confirm the corners are square before release.

## Part 7. Apple: age rating, privacy and review

### Age rating

Apple changed its age ratings in 2025. The levels are now 4+, 9+, 13+, 16+ and 18+. All developers had to answer new questions by 31 Jan 2026. Sources: https://developer.apple.com/news/upcoming-requirements?id=07242025a and https://developer.apple.com/help/app-store-connect/reference/age-ratings-values-and-definitions/

Where: App Store Connect, App Information, Age Rating. Suggested answers (check each one against your final build):

| Question group | Answer |
|---|---|
| Parental controls, age assurance | None |
| Unrestricted web access | No |
| User-generated content | No (content stays on the device and is not shared with other users) |
| Social media, messaging and chat, shared location | No |
| Advertising | No |
| Medical or treatment information | No. The app logs school services only. It gives no medical or treatment information. If you are unsure, review with your lawyer |
| Health or wellness topics | No |
| Mature themes, sexuality or nudity, violence | None |
| Chance-based activities | None |

Expect a low result such as 4+. The age rating describes the app's content, not who may use it. The "parents 18+ only" rule is enforced by the consent screen ("I am a parent or guardian aged 18 or over") and the Terms. This matches `docs/legal/STORE_PRIVACY_ANSWERS.md`, which asks the lawyer to confirm. Do not raise the rating just to say 18+ unless the lawyer asks. See the age rating reasoning in [STORE_LISTING.md](STORE_LISTING.md).

Note: do not choose "Made for Kids". This app is for parents.

### App Privacy ("nutrition label")

Where: App Store Connect, App Privacy. Source: https://developer.apple.com/support/app-privacy-on-the-app-store and RevenueCat's page https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy (checked 2026-12-09).

What the app collects: the child's information, notes, photos and PDFs stay on the phone and are never sent to us. Apple counts data as "collected" only when it leaves the device. So these are NOT collected: Health, Contact Info, User Content, Photos, Usage Data, Diagnostics, Location, Identifiers (from our own code).

RevenueCat is the exception. RevenueCat's page says it collects purchase history. It tells developers to:

1. Declare Purchases, then Purchase History.
2. For purposes, select at least Analytics and App Functionality. RevenueCat says all RevenueCat users must select these two.
3. Linked to identity: answer No if you use only anonymous app user IDs. Answer Yes if you tie the ID to an email or similar. This app has no accounts, so the answer is expected to be No. If you declare Yes, also declare Identifiers (User ID).
4. Tracking: No. RevenueCat does not track across apps by itself, and this app has no other SDKs.

Decision for the owner: RevenueCat's required "Analytics" purpose on the label may look odd next to "no analytics" in our privacy policy. The wording in `docs/legal/PRIVACY_POLICY.md` explains that RevenueCat uses purchase data for subscription analytics only. Have the lawyer confirm.

**The full, current answers are in `docs/legal/STORE_PRIVACY_ANSWERS.md` (the source of truth). Use that file, not a copy here.** In short: collected is "Yes" for Purchases (purchase history) through RevenueCat, with purposes Analytics and App Functionality, not linked to identity (anonymous ID), not used for tracking. The Identifiers (User ID) type is an open question for the lawyer. Everything else is not collected.

Also paste the privacy policy URL. Re-check the RevenueCat page whenever you change SDK settings.

### Sensitive-data note

The app stores information about a child, which can include disability-related details. It is not a health app and does not send this data anywhere. Keep these points consistent everywhere:

- Do not call it a medical, therapy or health app.
- Do not use children's photos in screenshots.
- Do not use the Kids Category.
- Say "data stays on your phone" only because it is true. Note that iCloud or Google device backups may copy app data if the user has them on (see the privacy policy).

### App Review information

1. App Review, Sign-in required: No. There is no login.
2. Contact name, phone, email: your details.
3. Notes (suggested, plain language):
   - "The app has no accounts. On first launch, tick the consent box and continue. Add a child with any name, add a service, and log a session from the Home tab. Export PDF is on the Report tab."
   - "Subscriptions are handled with Apple in-app purchase through RevenueCat. Free: one service. Paid: unlimited services, PDF export, meeting prep sheet and backup export."
   - "The app has no server. All data is stored on the device."
   - A complete, longer version of these notes (sandbox steps, no audio, 18+) is in [STORE_LISTING.md](STORE_LISTING.md). Paste that one.
4. Subscriptions must be submitted with the first app version. Attach them in the version page, In-App Purchases and Subscriptions.

### Common rejection reasons to avoid

- Placeholder content or the default Expo icon and splash screen.
- Broken or missing privacy policy URL, or support URL.
- Paywall missing price, billing period, auto-renewal text, Restore Purchases, Terms and Privacy links (Guideline 3.1.2).
- App Privacy answers that do not match the app (for example, saying "no data collected" while using RevenueCat).
- Permission text that is vague. The app already explains photo and camera use in `app.json`.
- Crashes on the reviewer's device, or a feature that needs a login the reviewer does not have.
- Medical or legal claims in the description.
- Not offering a way to delete data. The app has Delete all data in Settings (Milestone 4).

## Part 8. Subscriptions

### In App Store Connect

1. Business: complete Paid Apps Agreement, banking and tax.
2. Your app, Monetization, Subscriptions, create a Subscription Group (name it "Minutelle Plus" or similar).
3. Add two subscriptions: monthly and yearly. Set Product IDs (for example `plus_monthly` and `plus_yearly`), duration, price, localized display name and description.
4. Add a review screenshot of the paywall for each.
5. Add an introductory offer if you want a free trial.
6. Create a Sandbox tester (Users and Access, Sandbox) to test.

### In Google Play Console

1. Monetize, Products, Subscriptions, then Create subscription.
2. Product ID, name, then add a base plan for monthly and another for yearly (auto-renewing). Set prices. Activate each.
3. Add a free-trial offer if wanted.
4. Add testers under Setup, License testing.
5. A subscription needs an uploaded build with the billing permission before it can be tested. RevenueCat's SDK adds it.

### In RevenueCat

1. Create a project. Add an iOS app (bundle id) and an Android app (package name).
2. iOS: add the App Store Connect In-App Purchase key (RevenueCat guides you).
3. Android: add a Google service account with Play Console permissions. Follow RevenueCat's guide.
4. Products: import the product IDs from both stores.
5. Entitlement: create one entitlement with the exact identifier `pro` (it must match `ENTITLEMENT_ID` in `src/config.ts`) and attach all products to it.
6. Offering: create a default offering with the monthly and yearly packages.
7. Copy the public SDK keys for each app into the env variables (see `docs/SETUP.md`).
8. Check https://www.revenuecat.com/docs for the current steps.

## Part 9. Google Play: create and release

1. Play Console, Create app. Name, default language, App (not game), Paid or Free (Free with in-app subscriptions), accept declarations.
2. Complete the Dashboard "Set up your app" tasks:
   - Privacy policy URL
   - App access: no login needed. Choose "All functionality is available without special access".
   - Ads: No
   - Content rating (IARC questionnaire): answer honestly. The expected result is a low content rating with no violence or mature content. Then set the target audience to 18 and over.
   - Target audience and content: choose 18 and over only. Do not select any child age groups, so the Families policy does not apply.
   - Data safety (below)
   - Government apps: No
   - Financial features, Health apps declarations: answer No unless the form says otherwise. CHECK: the "Health apps" declaration. The app is not a medical or health app, but read the question text.
3. Store listing: short description (80), full description (4000), icon 512 x 512 PNG, feature graphic 1024 x 500, phone screenshots (2 to 8, each side 320 to 3,840 px; checked 2026-12-10 at https://support.google.com/googleplay/android-developer/answer/9866151). Paste text from [STORE_LISTING.md](STORE_LISTING.md). Contact email: iepminutes@gmail.com.
4. Create a release on the Internal testing track first, then Closed testing.
5. Personal account only: run a closed test with 12 or more testers for 14 days in a row, then apply for production access in the Dashboard. Start recruiting testers early (parent groups). Keep the testers opted in the whole time.
6. After production access is approved, create a Production release, send for review.

### Data safety answers

Source: https://support.google.com/googleplay/android-developer/answer/10787469 (checked 2026-12-09). Google counts data as collected only when it is sent off the device, including by an SDK. Data that stays on the device is not disclosed.

**The full, current answers are in `docs/legal/STORE_PRIVACY_ANSWERS.md` (the source of truth). Use that file, not a copy here.** In short, that file says:

| Question | Answer |
|---|---|
| Does your app collect or share any required user data types? | Yes. RevenueCat collects purchase history (Financial info), for App functionality and Analytics. Not "shared" if RevenueCat counts as a service provider (lawyer to confirm). The child's info, notes, photos and PDFs stay on the device and are not collected. Approximate location (IP-derived country) is an open question |
| Is all data encrypted in transit? | Yes |
| Can users request that data be deleted? | Yes. Settings, Delete all data, removes everything on the device. For purchase data, users write to iepminutes@gmail.com |
| Families policy | Does not apply. Target audience is 18 and over |
| Privacy policy URL | https://iep-minutes.netlify.app/privacy/ |

## Part 10. Final checklist

- [ ] Real bundle id and package name set
- [ ] Icon, splash and screenshots replaced (demo data only)
- [ ] Privacy policy and terms live on public URLs (lawyer-approved)
- [ ] Support URL and email work
- [ ] App Privacy and Data safety forms match the build
- [ ] Age rating set. Target audience 18+
- [ ] Subscriptions created in both stores and RevenueCat; sandbox purchase and Restore tested
- [ ] PDF tested on a real iPhone and a real Android phone (the "Not legal advice" footer should show; on iOS it is best effort, see `src/features/reportPdf.ts`)
- [ ] Full test suite passes (`npm test`)
- [ ] TestFlight and Play closed test finished
- [ ] Review notes written

## Official links

- App Store Connect Help: https://developer.apple.com/help/app-store-connect/
- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Play Console Help: https://support.google.com/googleplay/android-developer
- Expo submit docs: https://docs.expo.dev/submit/introduction/
