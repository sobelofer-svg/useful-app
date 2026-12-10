# Consent text (first-launch screen)

**DRAFT — for lawyer review.**

This file mirrors the Welcome screen in `src/screens/WelcomeScreen.tsx` and `src/components/NotLegalAdvice.tsx` as of 2026-12-10. If the screen changes, update this file. The app text is the source of truth until the lawyer approves changes, which the Builder then makes in code.

## Welcome screen

**Welcome**

Keep a record of the services in your child's IEP. Log each session, see minutes promised next to minutes logged, and export a dated PDF for meetings.

**Your data stays on your phone**

Everything you enter is stored on this device only. There are no accounts and no servers that hold your information.

**Not legal advice**

This app records minutes promised and minutes logged. It does not interpret your IEP or tell you what to do.

## Consent checkbox (the Continue button stays disabled until it is checked)

> I understand this app stores sensitive information about my child on this phone. I am a parent or guardian aged 18 or over.

Line under the checkbox (shown at all times; "Terms of Use" and "Privacy Policy" are tappable links that open the published documents in the browser):

> By continuing, you agree to the Terms of Use and Privacy Policy.

Hint shown while unchecked: "Check the box to continue"

## What the app records

When the box is checked and the parent taps Continue, the app saves the date and time as `consentAcceptedAt` in the local settings. Nothing is sent anywhere.

## Notes for the lawyer

- The checkbox combines the sensitive-data acknowledgement and the 18+ statement in one sentence. Consider whether they should be separate boxes.
- The screen now links to the Terms of Use and Privacy Policy with the line "By continuing, you agree to the Terms of Use and Privacy Policy." Confirm the wording, and whether acceptance of those documents needs its own recorded step (today only `consentAcceptedAt` is saved, when the box is checked and Continue is tapped).
- The "data stays on your phone" card does not mention device backups (iCloud or Google). The Privacy Policy does. Decide whether the screen should too.
- RevenueCat processes purchase information. This is not mentioned on the consent screen.
