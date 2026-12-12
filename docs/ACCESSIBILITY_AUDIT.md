# Accessibility audit

Owner: UI Designer. Date: 2026-12-10. Scope: every screen in `src/screens/`, every shared component in `src/components/` and `src/components/ui/`, the route layouts in `src/app/` (thin wrappers, no UI of their own), and `src/theme/tokens.ts`.

Method and limits:
- Static read of the code only. Nothing was run on a device, so VoiceOver/TalkBack behavior marked "verify" is from React Native's documented behavior, not observed.
- Contrast ratios were computed by hand from the token hex values with the WCAG 2.x relative-luminance formula (no shell was available). Treat values as accurate to about +/-0.02. A Jest test that computes these from `colors` would keep them honest (see Builder item 12).
- Severity: blocker = a user group cannot complete a task; high = serious barrier or WCAG AA failure on a core path; medium = real friction or a narrow AA miss; low = polish or best practice.

## 1. Contrast (computed from tokens)

Text needs 4.5:1 (3:1 for large text), non-text UI parts (input outlines, checkbox and switch boundaries, state indicators) need 3:1 (WCAG 1.4.11).

| Pair | Light | Dark | Result |
|---|---|---|---|
| text on surface | 16.75 | 14.5 | pass |
| text on background | 15.58 | 15.9 | pass |
| textSecondary on surface / background | 6.89 / 6.40 | 7.97 / 8.92 | pass |
| textSecondary on primaryTint | 5.94 | 6.67 | pass |
| textSecondary on surfaceRaised | 6.89 | 7.20 | pass |
| primary on surface / background (links, Cancel, chips) | 5.47 / 5.09 | 8.92 / 9.98 | pass |
| primary on primaryTint (secondary button, selected chip) | 4.72 | 7.46 | pass (thin in light) |
| textOnPrimary on primary (primary button) | 5.47 | 9.04 | pass |
| textOnPrimary on primaryPressed | 7.62 | high | pass |
| primary on track (secondary button pressed) | 4.41 | 6.85 | light fails by 0.09, transient pressed state |
| error on surface / surfaceRaised | 6.54 | 8.3 / 7.48 | pass |
| success / warning text on surface | 6.63 / 7.2 | high | pass |
| Delivered fg on bg | 5.71 | 7.59 | pass |
| Partial fg on bg | 6.37 | 8.15 | pass |
| Missed fg on bg | 6.49 | 7.15 | pass |
| onHero on hero | 5.47 | 9.47 | pass |
| onHeroMuted on hero (flat) | 4.63 | 7.34 | pass (thin in light) |
| onHeroMuted over a decorative ring (hero + heroTile) | about 3.3 | about 5 | fails in light, see A11Y-08 |
| onHero over heroTile (Reminder day pills) | 3.76 | pass | fails 4.5 in light, see A11Y-09 |
| disabledText on disabledBg | 3.88 | 4.90 | exempt (disabled controls), light could be raised |
| border on surface (input outline, checkbox, unselected chip) | 1.25 | 1.40 | fails 3:1, see A11Y-01 |
| border on background (Report switch off track) | 1.16 | 1.57 | fails 3:1, see A11Y-01 |
| track on surface (Settings switch off track) | 1.24 | about 1.2 | fails 3:1, see A11Y-01 |

Token decision: every text token pair used in normal states meets AA, so I changed no token values. The failures are non-text (outline and track colors) and a transient pressed state. The fix for the outline problem needs a new token, which is a design change rather than a value fix, so it is proposed below for approval instead of applied.

Proposed `inputBorder` token (computed): light `#6B7B78` (4.44 on white, 4.12 on background), dark `#6F8582` (4.26 on surface, 4.76 on background). Hairline dividers and card borders keep `border`.

## 2. Findings

| ID | Sev | File:line | Issue | Concrete fix | Status |
|---|---|---|---|---|---|
| A11Y-01 | high | `src/components/ui/TextField.tsx:27,46`; `DateField.tsx:52,79-85`; `TimeField.tsx:41`; `ChoiceChips.tsx:42`; `src/screens/WelcomeScreen.tsx:89`; `SettingsScreen.tsx:143`; `ReportScreen.tsx:216` | Boundaries of inputs, the consent checkbox, unselected chips and switch off tracks use `border`/`track` (1.2:1 to 1.4:1). The unchecked consent checkbox on the first screen is nearly invisible. Fails WCAG 1.4.11 (3:1). | Add `inputBorder` token (values above). Use it for the outlines in the listed files, the checkbox border, and `trackColor.false` on both Switches. Keep `border` for dividers. | Fixed |
| A11Y-02 | high | `src/components/ui/TextField.tsx:59-66`; `ReportScreen.tsx:220-225`; `PaywallScreen.tsx:217-226`; `AppLockGate.tsx:145-152` | Validation and status messages are not announced on iOS (`accessibilityRole="alert"` and `accessibilityLiveRegion` only help on Android). The Save button is pinned in the footer, so after a failed Save the error can be off screen and VoiceOver focus stays on Save. The glyph "ⓘ" is read aloud as "circled Latin small letter i". | In `FieldError`, add `accessibilityLabel={`Error: ${message}`}` and an effect that calls `AccessibilityInfo.announceForAccessibility(`Error: ${message}`)` when `message` changes. Apply the same label to the Report export error and the same announce call to Paywall message and lock message. Also add `accessibilityLiveRegion="polite"` to `FieldError`. | Fixed |
| A11Y-03 | high | `src/components/DeleteAllModal.tsx:33-58` | The confirmation card is a plain `View` inside a `Modal`, with no scrolling and no keyboard avoidance. At large Dynamic Type or with the keyboard open, the Delete and Cancel buttons fall off screen; on iOS the only way out is Cancel. | Wrap the card in `KeyboardAvoidingView` (iOS padding) plus a `ScrollView` with `contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.lg }}` and `keyboardShouldPersistTaps="handled"`. Add `accessibilityRole="header"` to the title (line 36). | Fixed |
| A11Y-04 | medium | `src/screens/SettingsScreen.tsx:132-146`; `ReportScreen.tsx:210-219` | Switch rows: iOS `Switch` is 31pt tall (below 44pt) and only the switch is tappable. The visible label and hint are separate elements, so VoiceOver reads label, hint, then "label, switch" again; the hint is not attached to the switch. Report row has the same duplicate. | Make the whole row a `Pressable` with `accessibilityRole="switch"`, `accessibilityState={{ checked: value, disabled }}`, label and `accessibilityHint={hint}`, `onPress` toggling, and keep the inner `Switch` (with its `testID`) hidden from accessibility (`importantForAccessibility="no-hide-descendants"`, `accessibilityElementsHidden`). Check the tests that use `reminder-switch`, `lock-switch`, `include-photos` before changing. | Open |
| A11Y-05 | medium | `src/app/(tabs)/_layout.tsx:41-48` | Tab bar has a fixed height and a fixed 12pt label that still scales with Dynamic Type, so labels clip at large sizes. Style guide asks for a 1.3x cap on tab labels; none is set. | Use `tabBarLabel: ({ color, children }) => <Text maxFontSizeMultiplier={1.3} style={{ color, fontSize: 12, fontWeight: '600' }}>{children}</Text>` per screen (or in `screenOptions`), and drop the hard `height` (keep padding) so the bar can grow. | Fixed |
| A11Y-06 | medium | `src/screens/PaywallScreen.tsx:276-278` | Free/Paid columns are `width: 76`. "Unlimited" will break mid-word at large text. | Change `cell` to `minWidth: 76` and `flexShrink: 0`. | Fixed |
| A11Y-07 | medium | `src/screens/WelcomeScreen.tsx:100-130` | The agreement sentence is five separate row children ("By continuing, you agree to the", link, "and", link, "."). Screen readers read broken fragments and the layout wraps oddly at large sizes. | One `Text` for the full sentence (not a link), followed by the two link `Pressable`s on their own rows (min 44pt) with the existing label and hint. Update `WelcomeScreen.test.tsx` if it queries the fragments. | Fixed (date 2026-12-12) |
| A11Y-08 | medium | `src/screens/HomeScreen.tsx:79-90,229-245` | Decorative rings (22% white) sit under the child name and IEP dates when text wraps at large sizes; `onHeroMuted` over a ring is about 3.3:1 in light mode. | Keep text clear of the rings: add `paddingRight` on `heroText` so it never reaches the right 25% of the card, or render rings only when `PixelRatio.getFontScale() < 1.3`. Reduce ring opacity if both are kept. | Fixed (date 2026-12-12) |
| A11Y-09 | low | `src/components/ReminderNudge.tsx:60-62,113` | Day pills (hidden from screen readers, but visible) use `onHero` text on `heroTile`, 3.76:1 in light, with 13pt bold text. | Draw the non-highlighted pills as 1px `heroTile` outlines with no fill, so text sits on `hero` (5.47:1). | Fixed (date 2026-12-12) |
| A11Y-10 | medium | `src/components/ui/EmptyState.tsx:21`; `WelcomeScreen.tsx:69`; `AppLockGate.tsx:143` | Stand-alone Ionicons are `Text` glyphs and still get a screen reader stop. `accessible={false}` on the EmptyState badge does not hide its children. Welcome and lock icons have no hiding at all. (Verify: glyph may be read as blank or a private-use character.) | Add `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"` to the badge View and to each stand-alone icon. | Fixed |
| A11Y-11 | medium | `src/screens/ReportScreen.tsx:267-272,293-295` | "120 min (8)": the count in parentheses is read as "8" with no meaning. | Visible value `120 min, 8 sessions` (singular for 1), or keep visible text and set the row `accessibilityLabel` to `Logged as delivered, 120 minutes, 8 sessions`. | Fixed |
| A11Y-12 | medium | `src/components/ui/AttachmentField.tsx:50-55` | `Image` has a role and label but no `accessible` prop; on iOS a non-touchable `Image` is not an accessibility element by default. | Add `accessible` to the `Image`. | Fixed |
| A11Y-13 | medium | `src/app/(tabs)/_layout.tsx:51`; `src/app/_layout.tsx:58` | Header titles are fixed at 28pt/20pt in a fixed-height header and scale with Dynamic Type; long text clips. | Set `headerTitleAllowFontScaling: true` explicitly and test at AX3; if clipped, cap the Text through `headerTitle` with `maxFontSizeMultiplier={1.3}`. | Partly fixed (date 2026-12-12): tab headers set `headerTitleAllowFontScaling: true`; the native stack header has no such option in this SDK, so it keeps the platform default. Check at AX3 on a device. |
| A11Y-14 | low | `src/components/ui/Button.tsx:43,72` | Secondary pressed background is `track`: primary text on it is 4.41:1 in light mode. | When pressed on `secondary`/`text` variants, set text color to `c.primaryPressed` (6.14:1 on track). | Fixed |
| A11Y-15 | low | `src/components/ui/Button.tsx:99`; `SheetHeader.tsx:34`; `AttachmentField.tsx` compact buttons; `HomeScreen.tsx` Log button | Compact buttons and Cancel are 44pt; Android guideline is 48dp. | `minHeight: Platform.OS === 'android' ? touchTarget.android : touchTarget.min`. | Fixed |
| A11Y-16 | low | `src/screens/TimelineScreen.tsx:107` | `accessibilityLabel="Add school contact"` does not contain the visible text "Add contact", so Voice Control "Tap Add contact" can fail (WCAG 2.5.3). | Remove the override, or make it "Add contact". | Fixed |
| A11Y-17 | low | `src/screens/TimelineScreen.tsx:248,287` | Contact row label includes the whole note (up to 2000 chars); session row label omits the note. Inconsistent and long. | Contact label: first 80 characters of the note. Session label: add `session.note` the same way, truncated. | Fixed (date 2026-12-12) |
| A11Y-18 | low | `src/screens/LogSessionScreen.tsx:73`; `DeleteAllModal.tsx:36`; `AppLockGate.tsx:144` | Titles on the fallback sheet, the delete card and the lock overlay lack `accessibilityRole="header"`. | Add the role. In AppLockGate also consider `AccessibilityInfo.setAccessibilityFocus` on the title when the lock appears. | Partly fixed (header roles; AppLock focus move not done, needs device) |
| A11Y-19 | low | `src/components/ui/ChoiceChips.tsx:26,47-50` | Radio group has no `accessibilityLabel` (the visible label is a separate element read just before, so this mostly works). Chips cap font growth at 1.3x, which includes user-entered service names. | Add `accessibilityLabel={label}` to the group; consider raising the cap to 1.6 for chips. | Fixed (date 2026-12-12) |
| A11Y-20 | low | `src/screens/SettingsScreen.tsx:100-111,445-451,473-483` | Rows that are temporarily not actionable (Restore purchases, export while busy) switch to `role="text"` and look the same as active rows. | Keep `role="button"` with `accessibilityState={{ disabled: true }}` and dim the label with `disabledText`. | Fixed (date 2026-12-12) |
| A11Y-21 | low | `src/components/ui/TextField.tsx:31-50` | Disabled Minutes field (Missed) has no disabled state; helper text is not tied to the input. Focus ring is dropped when the field has an error (line 47). | `accessibilityState={{ disabled: editable === false }}`, `accessibilityHint={helper}`. Show a 2px error border while focused. | Partly fixed (disabled state, hint; focus ring with error not done) |
| A11Y-22 | low | `src/components/ui/DateField.tsx:44-56`; `TimeField.tsx:35-44` | iOS picker expands inline with no expanded state. | Add `accessibilityState={{ expanded: open }}`. | Fixed |
| A11Y-23 | low | `src/components/ui/ProgressBar.tsx:29-32` | `progressbar` with both a spoken label and `accessibilityValue`: VoiceOver or TalkBack may read the value (percent or number) after the label. (Verify on device.) | If it duplicates, drop `now/max` and keep the label, or add `text` to the value. | Open |
| A11Y-24 | low | `src/screens/HomeScreen.tsx:186-199` | Style guide says to stack the card header and Log button at the largest sizes; not implemented. Footer text and Log button share a row. | `flexDirection: PixelRatio.getFontScale() > 1.5 ? 'column' : 'row'` with `alignSelf: 'stretch'` on the button. | Fixed (date 2026-12-12) |
| A11Y-25 | low | `src/screens/WelcomeScreen.tsx:94-96` | Checkmark is a `Text` glyph inside a fixed 28pt box; it scales and can clip at large text. | Use `Ionicons name="checkmark"` size 18 and `maxFontSizeMultiplier={1}` where text remains. | Fixed (date 2026-12-12) |
| A11Y-26 | low | `src/components/ui/Screen.tsx:42-51` | Pinned footers (Save + Delete) can leave little scroll room at large text with the keyboard open. | Hide the secondary Delete action while the keyboard is visible, or move it into the scroll content on edit sheets. | Fixed (date 2026-12-12) |
| A11Y-27 | low | `src/screens/LogSessionScreen.tsx:190`; `ServiceEditScreen.tsx:155` | `number-pad` on iOS has no Done key, so VoiceOver and Switch Control users have no obvious way to dismiss it. | Add an `InputAccessoryView` with Done, or rely on `keyboardDismissMode` and say so in the test plan. | Fixed (date 2026-12-12) |
| A11Y-28 | low | `src/components/NotLegalAdvice.tsx:11-14` | `accessibilityRole="text"` on a non-accessible `View` has no effect; title and body are two stops. | Add `accessible` so it reads as one element. | Fixed |
| A11Y-29 | low | `src/app/_layout.tsx:33-47` | Database error and loading screens are unthemed (no background or text color) and the spinner has no label. | Use `c.background`/`c.text`; add `accessibilityLabel="Loading"` to the spinner. | Fixed (date 2026-12-12) (already in code: DatabaseGate and CrashScreen are themed, spinner labelled) |
| A11Y-30 | low | `src/components/PlaceholderScreen.tsx:3-13` | Unused except by its own test; hard-coded 16pt and no theme colors (invisible text on the dark background). | Delete the component and its test, or theme it. | Fixed (date 2026-12-12) |
| A11Y-31 | low | `src/components/ui/Button.tsx:80-81` | Loading state replaces the label with a spinner; width is not preserved (style guide says it is) and the spinner has no label. | Keep the label rendered with `opacity: 0` and overlay the spinner. The button already sets `busy`. | Fixed (date 2026-12-12) |

## 3. Checked and passing

- Roles, labels and state: `Button` (button, disabled, busy), `ChoiceChips` (radio + checked), Welcome consent (checkbox + checked, label is the full consent text), Paywall plans (radio + checked), links (role link, hint "Opens in your browser" on Welcome), Timeline rows (full label with "Status: Delivered"), Home open row (hint), Settings gear (44pt plus hitSlop), Reminder close (28pt plus hitSlop 12, about 52pt).
- Color is never the only signal: status badges are icon + label, errors are icon text + message, chips have a checkmark and a checked state, progress has "X of Y min" text.
- Charts and progress: the only graphic is `ProgressRow`, which is one element with a text label and `accessibilityValue`; the zero-promised case has no bar. No other charts.
- Reduced motion: the code has no `Animated`, Reanimated or `LayoutAnimation`, and the progress fill is a static width. Screen and sheet transitions are native and follow the OS Reduce Motion setting. The `Modal` fade in `DeleteAllModal` is the only app-level animation and is brief. Nothing to fix; keep this true when adding the fill animation the style guide allows.
- Dynamic Type: no `allowFontScaling={false}` anywhere. `numberOfLines={2}` appears only on Timeline notes (lines 260, 302); fixed `lineHeight` values in tokens are scaled with the font by React Native. Inputs and rows use `minHeight`.
- Focus order follows reading order on every screen (header, content, pinned footer). `AppLockGate` hides covered content from both VoiceOver and TalkBack.
- Dark and light: every text pair in section 1 passes in both modes.

## 4. Builder: fix now (clear, low risk)

Status (2026-12-10): items 1-12 done, plus A11Y-01. Not verified on a device: VoiceOver/TalkBack announcements (A11Y-02), the DeleteAllModal keyboard behavior at large Dynamic Type (A11Y-03), and the tab bar at large text (A11Y-05). The `inputBorder` token is approved and in `tokens.ts` and the style guide. Contrast pairs are now enforced by `src/theme/__tests__/contrast.test.ts`.

In priority order:

1. A11Y-02: `FieldError` accessible label + `announceForAccessibility`, and the same label on the Report export error (`ReportScreen.tsx:221`).
2. A11Y-03: `DeleteAllModal` scroll and keyboard avoidance, plus header role.
3. A11Y-06: Paywall column `minWidth` instead of `width`.
4. A11Y-10: hide stand-alone icons (EmptyState, Welcome lock, AppLock lock).
5. A11Y-12: `accessible` on the attached-photo `Image`.
6. A11Y-18: header roles on the three titles.
7. A11Y-16: remove the "Add school contact" label override.
8. A11Y-11: Report count wording ("8 sessions").
9. A11Y-14 and A11Y-15: pressed text color on secondary buttons and the 48dp Android minimum.
10. A11Y-28, A11Y-22, A11Y-21 (disabled state and hint): one-line prop additions.
11. A11Y-05: tab label cap and removal of the fixed bar height.
12. Add a Jest test that computes the contrast pairs in section 1 from `colors` and `statusColors` so token edits cannot regress AA.

Needs a design decision first (UI Designer, then Builder): A11Y-01 (`inputBorder` token) is the most important open item and touches every form; A11Y-04 (switch rows) and A11Y-07 (Welcome agreement) change layout and tests.

## 5. Notes for the style guide owner

- `docs/STYLE_GUIDE.md` section 3 lists title1 28/34/700 and headline 17/22/600; `src/theme/tokens.ts` has title1 30/36/800 and headline 18/24/700. Pick one source of truth (tokens are in use).
- Section 11 asks for `maxFontSizeMultiplier={1.3}` on tab labels and "stack header and Log at the largest sizes"; neither is implemented yet (A11Y-05, A11Y-24).
