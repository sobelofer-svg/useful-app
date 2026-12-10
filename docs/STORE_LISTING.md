# Store listing text (ready to paste)

Prepared 2026-12-10 for Minutelle (`com.minutelle.app`), version 1.0.0. Read with `docs/APP_STORE.md` (the how-to) and `docs/legal/STORE_PRIVACY_ANSWERS.md` (the privacy form answers).

**DRAFT: the lawyer should read every line before submission** (see the checklist at the end). Nothing here is legal advice.

## How the text was checked

- Features were checked against the code on 2026-12-10: `src/features/entitlements.ts`, `src/screens/PaywallScreen.tsx`, `ReportScreen.tsx`, `SettingsScreen.tsx`, `LogSessionScreen.tsx`, `ContactScreen.tsx`, `src/features/serviceForm.ts`, `contactForm.ts`, `reportData.ts` and `app.json`. Only features that exist are described.
- Character counts were done by hand because no counting tool was available to the writer. The tight fields (name, subtitle, promotional text, keywords, short description) were counted twice. The long descriptions are estimates with a very large margin (about half the limit). The store consoles show a live counter. Look at it when you paste, and trust it over this file.
- Limits were checked on 2026-12-10 on the official pages below. Re-check before you submit.

### Limits and sources

| Store | Field | Limit | Source |
|---|---|---|---|
| Apple | Name | 2 to 30 characters | https://developer.apple.com/help/app-store-connect/reference/app-information/app-information |
| Apple | Subtitle | 30 characters | same page |
| Apple | Promotional text | 170 characters | https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information |
| Apple | Description | 4,000 characters | same page |
| Apple | Keywords | 100 **bytes**, each keyword longer than 2 characters | same page |
| Apple | What's New | 4,000 characters | same page |
| Apple | Support URL, Marketing URL | Full URL with `https://` | same page |
| Google | Title (app name) | 30 characters | https://support.google.com/googleplay/android-developer/answer/9859152 and https://support.google.com/googleplay/android-developer/answer/9898842 |
| Google | Short description | 80 characters | same, and https://support.google.com/googleplay/android-developer/answer/9866151 |
| Google | Full description | 4,000 characters | https://support.google.com/googleplay/android-developer/answer/9859152 |

Google rules that shaped the wording (from the metadata policy and listing pages above): no emojis in the title, avoid ALL CAPS, no repeated or unrelated keywords, no unattributed testimonials, no "Best", "#1", "Top" or "download now" style text, and no special characters or line breaks in the short description. Apple: the old rule that the name and subtitle words are already searchable, so repeating them in the keyword field wastes space.

---

## Part A. Apple App Store

Language: English (U.S.).

### Name (26 of 30)

```
Minutelle: IEP Service Log
```

### Subtitle (27 of 30)

```
Promised vs. logged minutes
```

Why this one: the older suggestion in `docs/APP_STORE.md` ("Log IEP services and minutes") repeated "IEP" and "services" from the name. This one adds new searchable words (promised, logged, minutes).

### Promotional text (133 of 170)

Can be changed at any time without a new review.

```
Log each IEP session in seconds. See minutes promised next to minutes logged. Your records stay on your phone. No account and no ads.
```

### Keywords (94 of 100 bytes)

Comma-separated, no spaces after commas. All characters are plain ASCII, so bytes equal characters.

```
504,special education,speech,OT,PT,occupational,school,parent,meeting,notes,report,PDF,tracker
```

Rules followed: none of the words in the name or subtitle (minutelle, IEP, service, log, promised, vs, logged, minutes) are repeated. No competitor or trademarked names. Singular forms only (Apple matches plurals).

### Description (about 2,200 of 4,000)

```
Minutelle helps parents keep a simple record of the services in a child's IEP.

Add each service and the minutes it lists. Log sessions as they happen. See minutes promised and minutes logged side by side.

What you can do

- Add a child and each service, such as speech, OT, PT, counseling or reading.
- Enter minutes per week, per month or per IEP period.
- Log each session as delivered, partial or missed. Add a note or a photo.
- Keep school emails, calls and meetings in one dated timeline.
- See numbers for this month, last month, the whole IEP period or dates you choose.
- Export a dated PDF report of minutes promised and minutes logged (paid plan).
- Export a one-page meeting prep sheet with space for your own questions (paid plan).
- Get one quiet weekly reminder to log sessions. You pick the day and time.
- Lock the app with Face ID, a fingerprint or your passcode.
- Save a backup file and restore it later.

Private by design

Your data stays on your phone. There is no account to sign up for. There are no ads and no analytics. Minutelle does not record audio. We never receive your child's information.

Free and paid

Free: one service, logging sessions and school contacts, photos, the on-screen report, and restoring a backup file.

Paid plan: unlimited services, PDF export, the meeting prep sheet, and backup file export.

About the subscription

The paid plan is an auto-renewing subscription, monthly or yearly. The price is shown in the app before you buy. Payment is charged to your Apple Account when you confirm the purchase. The subscription renews automatically unless you cancel at least 24 hours before the end of the current period. You can manage or cancel it in your Apple Account settings after purchase. You can restore a past purchase from Settings.

Good to know

Minutelle is for parents and guardians aged 18 and over. It records the facts you enter. It does not give advice. Not legal advice. Minutelle is not affiliated with any school, district or government agency.

Privacy policy: https://iep-minutes.netlify.app/privacy/
Terms of use: https://iep-minutes.netlify.app/terms/
```

Note: Apple shows the Terms link here because the app uses the standard Apple terms unless you add a custom EULA. If you use Apple's standard EULA, drop the Terms line or also add the EULA link in App Store Connect. Ask the lawyer.

### URLs

| Field | Value |
|---|---|
| Support URL | https://iep-minutes.netlify.app |
| Marketing URL | https://iep-minutes.netlify.app |
| Privacy Policy URL | https://iep-minutes.netlify.app/privacy/ |

The privacy and terms pages must show the lawyer-reviewed text before submission (see the note in `src/config.ts`). The support page should show a way to contact you (iepminutes@gmail.com).

### What's New in 1.0 (about 150 of 4,000)

```
First release. Log IEP services and sessions, see minutes promised and minutes logged, and export a dated PDF report. Your data stays on your phone.
```

### Category

Primary: Productivity. Secondary: Education (as already suggested in `docs/APP_STORE.md`). Do not choose Medical or Health & Fitness. Do not use Kids.

### Age rating suggestion

Answer the questionnaire from the app's real content (answers table: `docs/APP_STORE.md`, Part 7). Expected result: **4+**.

Reasoning:

- The age rating describes content in the app. The app has no violence, mature themes, chance-based activities, ads, user-generated content shared with others, web browsing, or chat. Photos and notes stay on the device.
- "Medical or treatment information": answer No. The app logs school services only and gives no treatment information.
- "18+ parents only" is a statement about who may use the app. It is enforced by the consent screen and the Terms, not by the store rating. Do not choose "Made for Kids" and do not use the Kids category.
- Apple's age levels are 4+, 9+, 13+, 16+ and 18+ (from the sources in `docs/APP_STORE.md`, Part 7, checked 2026-12-09; not re-fetched today). Raising the rating above the questionnaire result is not recommended here, because the rating would then say something untrue about the content. Ask the lawyer. In Google Play, set the target audience to 18 and over (see Part B).

### App Review notes

Paste into App Review Information, Notes. Sign-in required: No. No demo account is needed.

```
Minutelle is a record-keeping app for parents. It has no accounts and no login, so there is no demo user.

Data stays on the device. There is no server of ours. The only network service is RevenueCat, which handles subscription purchases. The app has no ads, no analytics and no tracking. It does not record audio and does not ask for the microphone.

The app is for parents and guardians aged 18 and over. On first launch there is a consent screen. Tick the box (I am a parent or guardian aged 18 or over) and continue.

How to look around:
1. Add a child with any made-up name, and add one service (for example Speech, 30 minutes per week).
2. On the Home tab, log a session.
3. The Timeline tab lists sessions and school contacts. The Report tab shows minutes promised and minutes logged.

Free plan: one service, logging, contacts, photos, the on-screen report, restoring a backup.
Paid plan (auto-renewing subscription, monthly or yearly): unlimited services, PDF export, the meeting prep sheet, backup file export.

To test the paid features in the sandbox, open the paywall in any of these ways:
- Settings, then "See paid plan".
- Add a second service.
- Report tab, then "Export PDF".
Choose a plan and subscribe with a sandbox Apple Account. The paywall shows the price, billing period, auto-renewal text, Restore Purchases, and links to the Terms and Privacy Policy. Settings also has "Restore purchases" and "Manage subscription".

Optional features: the weekly reminder uses local notifications only (no push). Photos and camera are used only when the user attaches a picture. Face ID or passcode is used only for the optional app lock and is handled by iOS.

"Not legal advice" is shown on the Report screen, in Settings, and in the footer of every PDF page. Settings has "Delete all data".
```

Check before pasting: the consent wording, the screen and button names, and the "Delete all data" label against the final build.

---

## Part B. Google Play

### Title (26 of 30)

```
Minutelle: IEP Service Log
```

### Short description (76 of 80)

```
Log IEP sessions, see minutes promised and logged. Data stays on your phone.
```

Plain text, one line, no emoji, no all caps, no call to action.

### Full description (about 2,200 of 4,000)

No emojis, no all caps. Google shows plain text only.

```
Minutelle helps parents keep a simple record of the services in a child's IEP.

Add each service and the minutes it lists. Log sessions as they happen. See minutes promised and minutes logged side by side.

What you can do

- Add a child and each service, such as speech, OT, PT, counseling or reading.
- Enter minutes per week, per month or per IEP period.
- Log each session as delivered, partial or missed. Add a note or a photo.
- Keep school emails, calls and meetings in one dated timeline.
- See numbers for this month, last month, the whole IEP period or dates you choose.
- Export a dated PDF report of minutes promised and minutes logged (paid plan).
- Export a one-page meeting prep sheet with space for your own questions (paid plan).
- Get one quiet weekly reminder to log sessions. You pick the day and time.
- Lock the app with your fingerprint, face or screen lock.
- Save a backup file and restore it later.

Private by design

Your data stays on your phone. There is no account to sign up for. There are no ads and no analytics. Minutelle does not record audio. We never receive your child's information.

Free and paid

Free: one service, logging sessions and school contacts, photos, the on-screen report, and restoring a backup file.

Paid plan: unlimited services, PDF export, the meeting prep sheet, and backup file export.

About the subscription

The paid plan is an auto-renewing subscription, monthly or yearly. The price is shown in the app before you buy. Payment is charged to your Google Play account. The subscription renews automatically until you cancel it. You can manage or cancel it at any time in Google Play, under Payments and subscriptions. You can restore a past purchase from Settings.

Good to know

Minutelle is for parents and guardians aged 18 and over. It records the facts you enter. It does not give advice. Not legal advice. Minutelle is not affiliated with any school, district or government agency.

Privacy policy: https://iep-minutes.netlify.app/privacy/
Terms of use: https://iep-minutes.netlify.app/terms/
```

### Other Play fields

| Field | Value |
|---|---|
| App or game | App |
| Free or paid | Free (with in-app subscriptions) |
| Category | Productivity (alternative: Parenting. Productivity matches "record keeping" best) |
| Tags | Pick from the list offered in Play Console (Store settings or Store listing, Tags). CHECK: the list is shown only in the console and was not verified. Look for tags close to "Productivity", "Notes", "Organizer" or "Education". Avoid tags about health or medical. |
| Contact email (public) | iepminutes@gmail.com |
| Website | https://iep-minutes.netlify.app |
| Privacy policy URL | https://iep-minutes.netlify.app/privacy/ |
| Target audience | 18 and over only |
| Content rating | IARC questionnaire, answered honestly. Expected low rating |
| Data safety | Follow `docs/legal/STORE_PRIVACY_ANSWERS.md` |

Graphics (limits from https://support.google.com/googleplay/android-developer/answer/9866151, checked 2026-12-10): icon 512 x 512 PNG, feature graphic 1024 x 500, phone screenshots 2 to 8 (each side 320 to 3,840 px, 9:16 or 16:9). The screenshot script makes 1080 x 1920 images for Android.

---

## Part C. Screenshot captions

Source: `/mnt/project-files/store-images/make.js` (read only). All six are plain facts. Use them as-is.

| # | Headline | Sub-line | Badge |
|---|---|---|---|
| 1 | Every service, at a glance | Minutes promised and minutes logged, side by side | Promised vs. logged |
| 2 | Log a session in seconds | Delivered, partial or missed, with an optional note | Tap, type, save |
| 3 | A dated record of every session | Sessions and school contacts in one place | Emails and calls too |
| 4 | Clear numbers for any date range | This month, last month or the whole IEP | Export a dated PDF |
| 5 | Walk into your IEP meeting ready | A one-page prep sheet with room for your questions | One page, PDF |
| 6 | A gentle weekly nudge | One quiet reminder to log sessions. You pick the day. | Stays on your phone |

Notes for the Bug Tester or owner:

- Caption 4 and 5 show PDF features. Both are paid. The description says so, but the screenshot does not. This is allowed. Keep the description's free and paid section accurate.
- Caption 5, "Walk into your IEP meeting ready", is a benefit claim. It is mild and has no outcome promise. The lawyer should still read it.
- iPad screenshots are not needed. `app.json` has `supportsTablet: false`.
- Use demo data only. No real child's name or photo.

---

## Part D. Keyword research

No paid keyword tool was used, so there are no search volumes. The picks below come from how parents describe the job, and from what the stores allow. Re-check in App Store Connect's and Play Console's search-term reports after launch (Apple's report shows only your own impressions).

| Term | Picked? | Where | Why |
|---|---|---|---|
| IEP | Yes | Name | The main word parents use. Already in the name, so not repeated in keywords |
| service(s), log | Yes | Name | Plain words for what the app does |
| minutes, promised, logged | Yes | Subtitle | Describe the core view. Neutral, no "owed" |
| 504 | Yes | Keywords | Parents of children with a 504 plan search for it. CHECK that the app works for this: services and minutes can be entered for any plan, but the app is built around an IEP. Remove "504" if the lawyer or owner prefers |
| special education | Yes | Keywords | Common long-form term |
| speech, OT, PT, occupational, counseling | Yes | Keywords | Service names parents type. They match the service presets in the app |
| school, parent, meeting, notes, report, PDF | Yes | Keywords | Match real features (contacts, meeting prep sheet, report, PDF) |
| tracker | Yes | Keywords | A single common word. We avoid the exact phrase "IEP Tracker" (see below) |
| speech therapy, therapy | No | | The app is not a therapy app and `docs/APP_STORE.md` says not to call it one. Parents who search "speech" still reach us |
| service minutes | Partly | Subtitle and name words combine to "service ... minutes" | Not used as an exact phrase |
| accountability, advocate, advocacy, rights, compliance, legal, lawyer, owed, "make-up services" | No | | These imply outcomes, legal help or "owed" time. They break the project's hard rules, and the stores may also see them as misleading |
| Competitor and app names | No | | Apple and Google both ban them in metadata |

Name collisions found on 2026-12-10 (web search of the App Store):

- "IEPTracker" already exists on the App Store (https://apps.apple.com/us/app/ieptracker/id6739363352). So do "Brolly Logs" and "IEP Compass: Parent Advocate". We do not use "IEP Tracker" as a phrase in the name, subtitle or description. The single word "tracker" appears only in the keyword field. If the owner wants zero risk, delete "tracker" and use the 6 spare bytes for another word, for example "child".
- The repo and backup file extension use `ieptracker` (SKU idea, `.ieptracker`). That is internal and not shown in the listing.

---

## Part E. Pre-submit wording checklist

Tick each line before you press Submit. Run it again for every new version.

**Rules for this app**

- [ ] No "owed", "owe", "make up", "compensatory" or "shortfall" wording. Only "promised" and "logged".
- [ ] No "hold the school accountable", "get what you're owed", "protect your rights", "prove", "evidence", "win", "legal", "compliance", "advocate", "lawyer".
- [ ] No claims that the app improves a child's outcomes, helps a child's health, or is therapy, medical or treatment software.
- [ ] No advice or instructions on what a parent should do about the school.
- [ ] "Not legal advice" appears in the description (Apple and Google).
- [ ] "Not affiliated with any school, district or government agency" appears.
- [ ] "Parents and guardians aged 18 and over" appears.
- [ ] "Data stays on your phone", "no account", "no ads" appear. They are true for the build. Remember that iCloud or Google device backups may copy app data (see the privacy policy). Do not say "never leaves your phone" or "completely private".
- [ ] No "AI" wording. There is no AI-written text in the app.
- [ ] Free and paid lists match `src/features/entitlements.ts` and the paywall table in `src/screens/PaywallScreen.tsx`. Recheck if any gate changes.
- [ ] Subscription text includes auto-renewal, how to cancel, and that the price is shown in the app. If you add a free trial, add its length and what happens at the end.
- [ ] The privacy and terms pages are live with lawyer-approved text.

**Store rules**

- [ ] No competitor names, no trademarks, no "best", "#1", "top", "free" as a price claim, "new", "download now" (Apple 2.3 and Google metadata policy).
- [ ] No emojis. No ALL CAPS for emphasis. No testimonials or reviews.
- [ ] No keyword stuffing. Keywords do not repeat name or subtitle words.
- [ ] Name 26/30, subtitle 27/30, promotional 133/170, keywords 94/100 bytes, Google short description 76/80. Check the console counters after pasting.
- [ ] Screenshots show only demo data, no real child, and match the real UI of the build.
- [ ] Review notes match the final build (button names, consent text).
- [ ] App Privacy and Data safety match `docs/legal/STORE_PRIVACY_ANSWERS.md`.
- [ ] The age rating, target audience (18+) and category were set as in this file.
- [ ] The lawyer read this file.

---

## Open questions

1. Is the meeting prep sheet paid? In the code, the prep sheet button is disabled with the PDF button when the user is not on the paid plan, and the paywall table does not list it. This file says paid. The Builder should confirm and, if so, add a row to the paywall table. (Noted for the Bug Tester.)
2. Free trial: none is described. Add trial text if you create an introductory offer.
3. Subscription price and group name are not in the text on purpose (stores show the price). Confirm this is acceptable.
4. Terms of use: use Apple's standard EULA or the custom Terms at the Terms URL? Update the description's last lines to match.
5. Is the "504" keyword right for an app built around an IEP?
6. Marketing and Support URL are the same page. Is a separate support page planned?
7. Age rating: confirm with the lawyer that a 4+ result next to the "18+ parents only" statement is acceptable.
8. Google tags and category: could not be checked outside the console.
9. Caption 5 ("Walk into your IEP meeting ready"): owner and lawyer to approve.
