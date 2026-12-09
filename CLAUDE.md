# IEP services tracker

Read this first. Every Claude Code session and subagent loads it automatically, so agents don't need the context re-explained.

- **What:** parents log IEP services their child receives and export a dated PDF of minutes promised vs. logged.
- **Plan:** `docs/PLAN.md` (owned by the Planner). Builder works through its task list in order.
- **Stack:** Expo SDK 58 + TypeScript, Expo Router, `expo-sqlite` + Drizzle, `expo-print` PDFs, RevenueCat, EAS Build/Submit. iOS first.
- **Agents:** `.claude/agents/` (planner, builder, ui-designer, bug-tester, docs-writer).

## Hard rules (legal safety, never break)

- Data stays on the device. No server, accounts, or cloud sync of ours.
- No ads, analytics, crash-reporting or attribution SDKs. RevenueCat is the only third-party SDK. Do not add Sentry, Firebase, PostHog, etc.
- Facts, not advice: show promised vs. logged numbers only, never "owed" time. Neutral wording. No AI-written text in the app.
- "Not legal advice" on the Report screen, in Settings, and in every PDF page footer.
- 18+ parents only. No audio recording.

## Working efficiently

- Use the Expo plugin's skills (enabled in `.claude/settings.json`) for Expo APIs, upgrades, EAS builds and store submission instead of guessing from memory. Install packages with `npx expo install` so versions match the SDK.
- Check current Expo docs (https://docs.expo.dev) when an API may have changed.
- Minute math lives in pure functions with Jest tests. Run only the failing tests while fixing, the full suite before a milestone is marked done.
- Use `/code-review` on a diff before opening a PR.
