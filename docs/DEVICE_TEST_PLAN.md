# Device test plan (real iPhone and real Android phone)

Run this once on each phone before you submit to the stores. Use demo data only. Never use a real child's name.

Written 2026-12-12. This plan is from reading the code and docs. Nothing in it has been run on a device yet. Wording of on-screen text may differ slightly, so match the meaning, not every word.

## 0. What you need, and which build to use

| Phone | Build | Paid account needed? |
|---|---|---|
| Android | EAS preview APK: `eas build --platform android --profile preview` (see `docs/SETUP.md`) | No for most checks. Yes (Google Play Console, $25, internal testing track) for real purchases and Restore. |
| iPhone | TestFlight build from `eas build --platform ios --profile production`, then `eas submit` | Yes. Apple Developer Program, $99 per year. |

Important: the iOS preview build is simulator-only (`"ios": { "simulator": true }` in `eas.json`). It cannot be installed on a real iPhone. So every iPhone check below needs a paid Apple account and TestFlight. Simulator results do not replace these checks, because VoiceOver, Face ID, the camera, notifications after restart and the PDF engine behave differently on a real phone.

Tags on each step:

- **[APK]** can be done on Android with the preview APK. Free.
- **[TF]** needs TestFlight (iPhone). Paid Apple account.
- **[PLAY]** needs Play internal testing (Android). Paid Google account.
- **[BOTH]** run on both phones. Where no tag is given, the step is [BOTH] and iPhone needs [TF].

Before you start:

1. Note the phone model, OS version and app build number at the top of your results.
2. Make two backups of test data: a file from an older app version (if one exists) and a big one (section 7).
3. Keep a second device or a computer handy to receive shared files (email, AirDrop, Files, Drive).
4. For store-linked checks, create a sandbox tester (Apple) and a license tester (Google). See `docs/APP_STORE.md` Part 8.

Mark each step Pass, Fail or Skipped. Write the step number in a bug report.

## 1. Install and first launch

1. Install the build. Android: open the build page on the phone, download the APK, allow "install unknown apps". iPhone: install from TestFlight.
   Expected: The app installs and shows the Minutelle icon (not the default Expo icon).
2. Open the app for the first time.
   Expected: The Welcome and consent screen shows. The checkbox is clearly visible and unchecked. Continue is disabled.
3. Tick the consent box ("I am a parent or guardian aged 18 or over") and continue.
   Expected: You move on to child setup. No permission prompts appear yet.
4. Add a child with a demo name and IEP start and end dates. Add one service (for example Speech, 30 min, weekly).
   Expected: Home shows the child, the service card and promised minutes. No "owed" wording anywhere.
5. Force-close the app and open it again.
   Expected: Welcome does not show again. Your data is still there.
6. Turn the phone sideways (if the app allows it) and back.
   Expected: No crash, no cut-off buttons.

## 2. Logging a session

1. On Home, tap Log on the service. Enter minutes using the number pad.
   Expected: The number pad opens. On iPhone it has a Done key above it (A11Y-27).
2. Tap Done (iPhone) or tap outside the field (Android). Choose Delivered and Save.
   Expected: The keyboard closes. Home shows the new logged minutes. Promised minutes do not change.
3. Log one session as Partial with fewer minutes than promised.
   Expected: Logged minutes add up correctly. The status shows "Partial".
4. Log one session as not delivered (Missed).
   Expected: The Minutes field is disabled and the session counts as 0 logged minutes.
5. Edit a session and change the minutes. Save.
   Expected: Totals update on Home and Timeline.
6. Delete a session.
   Expected: It asks you to confirm. Totals go back down.
7. Try to save with an empty required field.
   Expected: A clear error message shows next to the field and is not hidden behind the keyboard.

## 3. Timeline

1. Open Timeline after logging several sessions.
   Expected: Sessions are listed newest first with date, service, minutes and status.
2. Use the filters (service, status, date).
   Expected: The list changes. Clearing filters brings everything back.
3. Tap Add contact and save a school contact with a short note.
   Expected: It appears in the Timeline. A long note is cut to two lines in the list and is complete when opened.
4. Open a session, then go back.
   Expected: Your scroll position and filters are kept.

## 4. Report and PDF

1. Open the Report tab.
   Expected: "Not legal advice" is visible on screen. Promised and logged are shown side by side. There is no "owed" or "missed minutes owed" text.
2. Pick a date range and read the on-screen summary.
   Expected: Counts read like "120 min, 8 sessions".
3. Promised-minutes edge case. Create a service promising 7 min per IEP period. Choose a 26-day range inside one period.
   Expected: Promised shows 0 for that range (7 minutes do not split into partial days). The number matches the pure-function Jest tests for the same input. If it shows anything else, file it for the Bug Tester.
4. Make 3 or more pages of data (about 40 sessions, a few contacts). Export the PDF. [TF] iPhone, [APK] Android.
   Expected: The share sheet opens. The PDF opens in a viewer.
5. Scroll through every page of the 3+ page PDF on iPhone.
   Expected: "Not legal advice" is in the footer of EVERY page, not only the first or last. The footer is not cut off or overlapping the table. (APP_STORE.md notes the iOS footer is "best effort"; this step proves it.)
6. Repeat step 5 on Android.
   Expected: Same: the footer is on every page.
7. Check the PDF header and dates.
   Expected: It shows the child name, the date range and the export date. Promised and logged numbers match the on-screen report.
8. Export with and without photos (if the "include photos" switch is shown).
   Expected: With photos on, thumbnails appear. With it off, no photos.
9. Export a PDF while on the free plan.
   Expected: The paywall shows (PDF export is paid). No crash.

## 5. Reminders

1. In Settings, turn on the weekly reminder. Allow notifications when asked.
   Expected: The system permission prompt shows once. The switch turns on.
2. Choose a day and time 2 minutes ahead. Lock the phone.
   Expected: A local notification arrives at about that time. Tapping it opens the app.
3. Deny the permission (Settings app, Notifications, Minutelle: off). Return to the app.
   Expected: The app shows a clear message and does not crash. The switch does not claim a reminder is set.
4. Turn the permission back on.
   Expected: The reminder can be turned on again.
5. Reboot on Android 13 or newer (Pixel or Samsung). Set a reminder for 5 minutes after you finish rebooting. Reboot. Do NOT open the app. Wait. [APK]
   Expected: The reminder still arrives. (This tests `RECEIVE_BOOT_COMPLETED`. The privacy answers doc asks for this check on Android 14 too.) If it does not arrive, note the manufacturer; battery settings on some phones stop it. Report it as a bug.
6. Repeat step 5 on iPhone. [TF]
   Expected: The reminder arrives after a restart.
7. Change the time zone or clock back one hour.
   Expected: The reminder still fires at the local time you chose.
8. Turn the reminder off.
   Expected: No notification arrives afterwards.

## 6. App lock and biometrics

1. Turn on App lock in Settings. Approve Face ID, fingerprint or passcode.
   Expected: The OS prompt shows. The switch turns on.
2. Put the app in the background for a moment, then return.
   Expected: The lock screen covers all content. Authenticate and the app opens.
3. Cancel the biometric prompt.
   Expected: The app stays locked. A message shows and you can try again. Nothing behind it is visible.
4. Open the app switcher (recent apps).
   Expected: The app preview does not show your data. (Screenshot blocking uses `preventScreenCaptureAsync`; take a screenshot on Android and confirm it is blocked or blank.)
5. Fail biometrics several times.
   Expected: The OS falls back to the device passcode. The app does not show a custom code screen.
6. Turn off biometrics in the phone settings, then open the app.
   Expected: You can still unlock with the device passcode, or the app explains what to do. It must not lock you out forever.
7. Phone with no passcode set: try to turn on App lock.
   Expected: A clear message says a device lock is needed.
8. Turn App lock off.
   Expected: The app opens straight away next time.

## 7. Camera and photo attachments

1. On a session or contact, choose "Take photo". Allow camera access.
   Expected: The camera opens. After the shot, a thumbnail shows on the form. The camera permission prompt shows text that explains the use.
2. Deny the camera permission, then try again.
   Expected: The app explains and does not crash.
3. Choose a photo from the library.
   Expected: The system photo picker opens with no extra storage permission on Android 13+.
4. Save, then reopen the item.
   Expected: The photo still shows. Tapping it opens it larger.
5. Remove the photo and save.
   Expected: The photo is gone from the item.
6. Attach a very large photo (a panorama or 48 MP photo).
   Expected: It attaches or shows a clear error. No crash, no long freeze.
7. VoiceOver or TalkBack on the photo.
   Expected: The photo is announced with a label (A11Y-12).

## 8. Backup export and import

Backups are `.ieptracker` zip files. Export is a paid feature. Import is always free.

1. Export a small backup. [TF] iPhone, [APK] Android (dev mode paid switch in Settings, or [PLAY] with a real purchase).
   Expected: The share sheet opens. Save it to Files or Drive. The file is named `IEP-backup-YYYY-MM-DD.ieptracker`.
2. Delete all data (Settings), then import the file.
   Expected: Everything comes back: child, services, sessions, contacts and photos.
3. Import a backup made by an OLDER app version (get one from an older build, or a saved file).
   Expected: It imports, or shows a clear "not supported" message. No crash and no half-imported data.
4. Import a file that is not a backup (rename a PDF to `.ieptracker`).
   Expected: A clear error. Existing data is untouched.
5. Large backup. Add many photos until the backup is about 500 MB, then try about 1 GB. Export it, then import it.
   Expected: Memory stays steady and the app does not crash. It either works or shows a clear "too large" message. Progress or a busy state is visible. Note how long it takes.
6. Kill the app in the middle of an import. Start an import of the big file and swipe the app away after a few seconds. Reopen.
   Expected: Either your old data is fully intact or the import fully finished. Never a mix. The app opens normally.
7. Low disk. Fill the phone until under about 200 MB is free. Try to export, then import the big backup.
   Expected: A clear "not enough space" message. No crash. Existing data and any earlier backup file stay safe. Free the space again afterwards.
8. Export twice in a row the same day (same file name).
   Expected: The second export works. It replaces the first file without an error (this covers the `moveSync` overwrite in `src/features/backupFiles.ts`). The share sheet shows a complete file, not a half-written one.
9. Export, then restart the app and export again.
   Expected: Works the same. Old cached files are cleaned up.
10. Upgrade test. Install the new build over an older build that has data (TestFlight update, or `adb install -r`).
    Expected: The data is still there after migration. A safety copy is used if the migration fails.

## 9. Crash and database error screens

You cannot force these safely in a normal build. Try what you can, and write "skipped" for the rest.

1. Install over an older build with data (section 8, step 10).
   Expected: The app opens. No database error screen.
2. Import a corrupt backup (open a real backup in a zip tool, damage it, put it back).
   Expected: A clear import error. No white screen.
3. If a debug or test build lets you trigger the crash screen, open it.
   Expected: The screen follows light and dark mode, has readable text and a "Try again" button. Tapping it recovers or explains. The loading spinner is announced as "Loading" by the screen reader.
4. Close the app during the very first launch (while the database is being created), then open it again.
   Expected: It opens normally.

## 10. Airplane mode, paywall and restore

The app works offline. Only RevenueCat needs a network.

1. Turn on airplane mode. Use the app for logging, Timeline and Report.
   Expected: Everything works. No error banners about the network.
2. In airplane mode, open the paywall.
   Expected: A friendly message says prices cannot load. Close works. No crash and no endless spinner.
3. In airplane mode, tap Restore purchases.
   Expected: A clear "no connection" message. Nothing is changed.
4. Turn the network on and open the paywall again.
   Expected: Monthly and yearly prices show (from the store), with the billing period, auto-renewal text, Restore, Terms and Privacy links. [PLAY] Android, [TF] iPhone with sandbox tester.
5. Make a sandbox purchase. [TF] iPhone, [PLAY] Android.
   Expected: The paid features unlock (unlimited services, PDF export, backup export).
6. Delete the app and reinstall. Tap Restore purchases.
   Expected: The paid features come back with no new charge. [TF] / [PLAY].
7. Tap the Terms and Privacy links on the paywall and on Welcome.
   Expected: They open the real public pages (not `example.com`). Run `npm run check:release` first.
8. On the APK without a real RevenueCat key, check the free plan.
   Expected: The free plan shows (one service). A release build has no dev switch for the paid plan.

## 11. Accessibility

Use the audit in `docs/ACCESSIBILITY_AUDIT.md`. Items marked "verify on a device" are here.

### Screen reader

1. Turn on VoiceOver (iPhone) or TalkBack (Android). Go through Welcome, Home, Log, Timeline, Report, Settings.
   Expected: Every button has a clear name. You can finish each task with the reader only. Focus order follows the reading order.
2. Make a form error (save with a blank required field).
   Expected: The error is spoken as "Error: ..." without you searching for it (A11Y-02).
3. On Welcome, read the agreement and the Terms and Privacy links.
   Expected: One full sentence, then two separate link rows (A11Y-07).
4. On Home, Timeline and Report, listen to the rows.
   Expected: Status is spoken ("Status: Delivered"). Counts are spoken as "8 sessions" (A11Y-11). No stray "circled Latin small letter i" icons are read (A11Y-10).
5. **A11Y-23.** On Home or Report, focus a progress bar.
   Expected: The label is read once. It is NOT followed by a repeated number or percent. If it is repeated, note the exact words for the UI Designer.
6. On the lock screen, with the reader on.
   Expected: Only the lock screen is read, not the covered content. (A11Y-18: focus moving to the title is not built; note where focus lands.)
7. Switch rows in Settings and Report (reminder, lock, include photos).
   Expected: The reader says the name and "on" or "off". Note if the hint is read twice (A11Y-04 is still open).
8. Open the delete-all-data card.
   Expected: The title is a header. The buttons are reachable.

### Largest text

9. iPhone: Settings, Accessibility, Display & Text Size, Larger Text, drag to the biggest size of the Accessibility sizes (AX3 and above). Android: Settings, Display, Font size, and Display size at maximum.
   Expected: Text grows on every screen. Nothing overlaps.
10. **A11Y-13.** Look at the header titles on the tabs and on pushed screens (for example the Log session sheet and Settings) at AX3.
    Expected: Titles are readable. Long titles do not clip. The pushed-screen header uses the platform default, so check it with care and note any clipping.
11. Check the tab bar labels at AX3.
    Expected: Labels are readable and not cut off (A11Y-05).
12. Check the Home hero card at the largest size.
    Expected: The child name and dates do not run into the decorative rings. The footer text and Log button stack (A11Y-08, A11Y-24).
13. Open the delete-all-data card with the keyboard up at AX3.
    Expected: You can scroll to Delete and Cancel (A11Y-03).
14. Check the paywall plan columns and the Free/Paid table.
    Expected: "Unlimited" does not break in the middle of a word (A11Y-06).

### Number pad Done button

15. iPhone: open a number field (Log session minutes, service minutes). Turn VoiceOver on.
    Expected: A Done button sits above the number pad. Double-tap closes the keyboard (A11Y-27).
16. Android: open the same field.
    Expected: The keyboard closes with the back gesture or by dragging the list. The enter key finishes the field.

### Other

17. Turn on Reduce Motion in the OS.
    Expected: Screen changes do not slide in an extreme way. The app has no extra animations.
18. Turn on Voice Control (iPhone) or Voice Access (Android). Say "Tap Add contact".
    Expected: It works (A11Y-16).
19. Check touch sizes by tapping small controls: Settings gear, reminder close, Cancel.
    Expected: Easy to hit on first try. Android targets at least 48 dp (A11Y-15).

## 12. Dark mode

1. Switch the phone to dark mode while the app is open, then to light.
   Expected: The app changes at once. No white flash. No unreadable text.
2. In dark mode, look at every screen: Welcome, Home, Log, Timeline, Report, Settings, Paywall, lock screen, delete-all card, error screens.
   Expected: Text is readable. Input borders are visible (A11Y-01). Status badges keep icon plus label.
3. Check the status bar and the system share sheet.
   Expected: Icons are visible against the background.
4. Export a PDF in dark mode.
   Expected: The PDF is still black text on white paper.

## 13. Permissions match the privacy answers

Compare to `docs/legal/STORE_PRIVACY_ANSWERS.md`, section "Android permissions".

1. Android: Settings, Apps, Minutelle, Permissions (and "App info" for the full list).
   Expected: Only Camera and Notifications can show. No Microphone, no Location, no Contacts, no Photos or Storage, no Calendar.
2. Android: after using camera, notifications, photo picker and app lock, check again.
   Expected: Same short list. Photo picking worked with no storage permission.
3. Android, optional with a computer: run `adb shell dumpsys package com.minutelle.app` and read "requested permissions".
   Expected: INTERNET, BILLING, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, VIBRATE, USE_BIOMETRIC, USE_FINGERPRINT, CAMERA only. NOT RECORD_AUDIO, AD_ID, READ_MEDIA_*, storage, SYSTEM_ALERT_WINDOW, SCHEDULE_EXACT_ALARM, c2dm RECEIVE. If an extra one shows, tell the Builder and update the Data safety form. Use the real release build (AAB or APK), because the doc says the Billing libraries were not inspected.
4. iPhone: Settings, Minutelle.
   Expected: Only Camera, Notifications and Face ID (if asked) can show. No Microphone, Location, Contacts or Tracking. [TF]
5. iPhone: when does each prompt appear?
   Expected: Camera when you tap Take photo. Notifications when you turn on the reminder. Face ID when you turn on App lock. Never at first launch. No "Allow tracking" prompt.
6. Read each permission prompt text.
   Expected: It says why in plain words and matches what the app does.
7. Settings, then "Delete all data".
   Expected: It asks you to confirm and removes everything on the device. Reopening shows the empty state, not the old data.

## 14. Wrap up

1. Count Pass, Fail and Skipped per section for each phone.
2. Send each Fail to the Bug Tester with: phone model, OS version, build number, step number, what you saw.
3. Re-run sections 4, 5 and 8 after any fix.
4. Do not submit until every Fail in sections 4, 5, 6 and 8 is fixed or accepted by the owner.

Quick view of paid-account needs:

| Area | Android with free preview APK | Needs a paid account |
|---|---|---|
| 1 to 3, 7, 12, 13 | Yes | iPhone: TestFlight |
| 4 PDF (3+ pages, footer) | Yes | iPhone: TestFlight |
| 5 Reminders and reboot | Yes | iPhone: TestFlight |
| 6 App lock | Yes | iPhone: TestFlight |
| 8 Backup (export needs paid plan) | Yes, with the dev switch | Real purchase: Play internal testing |
| 9 Crash screens | Partly | iPhone: TestFlight |
| 10 Airplane mode, paywall prices, purchase, restore | Airplane and free plan only | Prices, purchase, restore: Play and TestFlight |
| 11 Accessibility | Yes (TalkBack) | iPhone VoiceOver: TestFlight |
