# Style guide

Owner: UI Designer. Tokens live in `src/theme/tokens.ts`; never hard-code colors, sizes or radii in screens.

**Feel:** calm, trustworthy, neutral. Parents are often stressed; the UI states facts and stays quiet. One brand teal ("Calm teal"), otherwise neutrals. No alarm reds for session status. Follow iOS HIG first; use Material 3 behavior on Android (48dp targets, ripple feedback).

## 1. Color

Pick by `useColorScheme()`; both modes are required. Body text pairs below meet WCAG AA (4.5:1).

| Token | Light | Dark | Use |
|---|---|---|---|
| background | #F5F7F6 | #0C1413 | Screen |
| surface | #FFFFFF | #15201F | Cards, inputs |
| surfaceRaised | #FFFFFF | #1B2928 | Sheets, modals |
| border | #E1E7E5 | #2A3A38 | Hairlines, card borders, dividers (not for controls) |
| inputBorder | #6B7B78 | #6F8582 | Input outlines, unchecked checkbox, unselected chips, Switch off track (3:1 non-text contrast) |
| text | #13201F | #E8F1EF | Primary text |
| textSecondary | #4F5D5B | #A5B7B4 | Captions, metadata |
| primary | #0F766E | #4FD1C1 | The one primary action, links, selected state, progress fill |
| primaryPressed | #0B5E58 | #7ADDD1 | Pressed primary |
| textOnPrimary | #FFFFFF | #04211E | Text on primary buttons |
| primaryTint | #E0F2EF | #12312E | Icon tiles, secondary buttons, selected chips, empty-state badges |
| hero | #0F766E | #134E4A | Solid child header card on Home |
| onHero / onHeroMuted | #FFFFFF / 88% white | #FFFFFF / 85% white | Text on hero |
| heroTile | 22% white | 18% white | Avatar circle on hero |
| track | #E2E8E6 | #263533 | Progress track |
| focus | #0F766E | #4FD1C1 | Focus ring (same as primary) |
| error | #B3261E | #FF9C94 | Form validation and Delete data only |

Why: one calm teal reads as dependable and gentle, and stays clear of the alarm hues used for errors; dark mode lightens the brand color (not just inverts) to keep contrast.

## 2. Status colors (Delivered / Partial / Missed)

| Status | Light fg / bg | Dark fg / bg | Icon |
|---|---|---|---|
| Delivered | #17694E / #E1F2EA | #7FD1AE / #12332A | checkmark-circle-outline |
| Partial | #7A4E00 / #FBF0DA | #F0C36D / #3A2D10 | contrast-outline |
| Missed | #46536B / #E8EBF1 | #B4BFD3 / #28303F | remove-circle-outline |

- "Missed" is slate grey, not red: it records a fact, not blame. Red is never used for sessions or progress.
- Always show icon + text label together; color is never the only signal.
- Wording: "Delivered", "Partial", "Missed". Long form: "Session not logged as delivered". Never "failed", "owed", "short".

## 3. Typography

System fonts only (SF Pro on iOS, Roboto on Android): do not set `fontFamily`. Tokens: `typography.*`.

| Style | Size/Line | Weight | Use |
|---|---|---|---|
| largeTitle | 32/40 | 700 | Tab screen titles |
| title1 | 28/34 | 700 | Child name on Home |
| title2 | 22/28 | 600 | Section headers, sheet titles |
| headline | 17/22 | 600 | Card titles, list primary |
| body | 17/24 | 400 | Default text |
| callout | 16/22 | 400 | Form helper text |
| subhead | 15/20 | 400 | Secondary lines |
| footnote | 13/18 | 400 | "Not legal advice", last-logged dates |
| caption | 12/16 | 500 | Badges, chips |
| button | 17/22 | 600 | Button labels |

Minimum 12pt. Numbers in progress and reports use `fontVariant: ['tabular-nums']` so figures align.

## 4. Spacing, radius, elevation

- 4-pt grid: `spacing` xs 4, sm 8, md 12, lg 16, xl 24, xxl 32, xxxl 48.
- Screen horizontal padding 16; card padding 16; gap between cards 12; between sections 24.
- Radii: sm 8 (badges), md 12 (inputs, destructive/text buttons), lg 20 (cards, grouped lists), xl 24 (sheet top corners, app mark), pill (primary and secondary buttons, chips). Icon tiles use 14 (44pt) or 12 (40pt).
- Elevation: cards use no border and `elevation.card` (opacity 0.06, radius 10, y 2) in light mode; in dark mode a 1px border and no shadow. Primary buttons add `elevation.button` in light mode. Sheets use `elevation.sheet`. Stacked timeline rows keep a border so the group reads as one card.
- Icons: Ionicons outline, 24pt, colored `textSecondary` unless active (`primary`). Tab bar uses the filled glyph when focused. Service icon tiles: 44x44, radius 14, `primaryTint` bg, `primary` icon, chosen by keyword (`src/lib/serviceIcon.ts`).
- Section labels (`SectionLabel`, Settings and Timeline group headers): `caption`, uppercase, letterSpacing 0.6, `textSecondary`.
- Motion: 120-300ms ease-out for press, sheet and progress fill; respect Reduce Motion (skip the fill animation).

## 5. Buttons

Height 52, pill radius (primary, secondary) or md (text, destructive), horizontal padding 24, label `button`. Optional leading Ionicons `icon`. Full-width on forms and sheets. Only one primary per screen (the per-card "Log" buttons are the exception).

| Variant | Default | Pressed | Disabled | Loading |
|---|---|---|---|---|
| Primary | primary bg, textOnPrimary, soft shadow in light mode | primaryPressed | disabledBg / disabledText | spinner replaces label, width kept, taps ignored |
| Secondary | primaryTint bg, primary text, no border | track bg | disabledBg / disabledText | as primary |
| Text | no bg, primary text | primaryTint bg | disabledText | as primary |
| Destructive | surface bg, 1px error border, error text (e.g. Delete all data) | error at 8% tint | as above | as above |

Compact "Log" button on cards: primary pill with a leading "add" icon, height 44 min, width at least 64. Pressed feedback: opacity/tint on iOS, ripple on Android. Disabled buttons still show why (helper text), e.g. "Check the box to continue".

## 6. Cards

Surface bg, radius lg (20), padding 16, soft shadow in light mode and 1px border in dark mode. Tappable cards have a 44pt+ hit area and a chevron only if they navigate.

### Home header (hero card)

Solid `hero` card, radius lg, padding 24: 56pt circular avatar (`heroTile`) with the child's first initial, name in `title1` (`onHero`), IEP dates in `subhead` (`onHeroMuted`). A "SERVICES" section label sits above the service cards.

### Service progress card (Home)

```
[icon tile] [Speech therapy]           [+ Log]
Provider / setting (subhead, secondary)

This month            120 of 150 min
[=========================--------]
Since IEP start       840 of 1,200 min
[=================-----------------]
Last logged Dec 4 (footnote, secondary)
```

- Title `headline`; the "X of Y min" text is `subhead`, right-aligned, tabular numbers, text color (not status color).
- Bar: height 10, radius pill, track color `track`, fill `primary`. Fill width = min(logged / promised, 1). Neutral blue always; never turn red or amber when low, and never show "owed", "behind" or remaining-as-deficit.
- Accessibility: the bar is one element with `accessibilityRole="progressbar"`, label "Speech this month, 120 of 150 minutes", `accessibilityValue` min/max/now.
- If promised is 0: show "No minutes promised in this period" and no bar.

### Session / contact list rows

Row min height 64, padding 16/12, status badge on the right (pill, radius sm, status fg/bg, icon + label), hairline dividers inset 16. Group headers (month) use `footnote`, uppercase off, textSecondary.

## 7. Form fields

Label above (`subhead`, text), field height 52, radius md, 1px `inputBorder`, surface bg, 16 horizontal padding, value in `body`. Focus: 2px `focus` border. Error: 1px error border plus an icon and message in `footnote` below (not color alone). Helper text `footnote` textSecondary. Segmented control (Delivered / Partial / Missed) and filter chips: height 44, selected = primaryTint bg + primary border + checkmark. Use native date pickers. Numeric fields use the number keypad. Keep labels visible; placeholders are hints only.

## 8. Modal sheets (Log session, Add contact)

Native-feeling bottom sheet (`presentation: 'formSheet'` / `modal`), surfaceRaised bg, top radius xl, grabber 36x5 centered at top, overlay token behind. Header: Cancel (text button, left), title (`headline`, centered), Save is the single primary button pinned at the bottom above the safe area and keyboard. Delete (destructive text button) sits at the bottom of edit sheets only. Swipe down to dismiss; confirm if there are unsaved edits. Log session fast path: status preselected Delivered, minutes prefilled, Save visible without scrolling.

## 9. Empty states

Centered, max width 320, 72pt circular `primaryTint` badge with a 32pt `primary` outline icon (`EmptyState` component), title `title2`, one line of `body` secondary text, one primary button. Example (Home): "Add your first service" / "Track the minutes in your child's IEP." / [Add service]. Timeline empty: "No sessions logged yet". Tone is plain and encouraging, no exclamation marks, no advice.

## 10. Legal footer text

"Not legal advice" appears on Report, in Settings and in each PDF footer, in `footnote` textSecondary, plain text (not a hidden link). Wording stays neutral and factual everywhere.

## 11. Accessibility checklist

- Contrast: text at least 4.5:1, large text and UI components at least 3:1, in light and dark. Re-check any new color pair before use.
- Touch targets: at least 44x44pt (48dp on Android); use `hitSlop` for small icons such as the Settings gear.
- Dynamic Type: leave `allowFontScaling` on; layouts must grow (use `minHeight`, never fixed heights for text containers). Cap decorative text (badges, tab labels) with `maxFontSizeMultiplier={1.3}`; body text is uncapped. At the largest sizes, stack card header and "Log" button vertically.
- Never rely on color alone: status = icon + label; errors = icon + message; selected = checkmark.
- Every control has an `accessibilityLabel` and `accessibilityRole`; status badges read "Status: Delivered".
- Honor Reduce Motion and Bold Text; support VoiceOver / TalkBack reading order top to bottom.
