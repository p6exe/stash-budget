# Income

The budget card is the first thing on the envelopes tab. It shows what is ready to stuff and says in words how it got there: what came in this month, what was stuffed, what came back, and income still on its way. "+ income" on the card opens "add income", and so does + in the tab bar until an envelope has had money (after that + opens on expense, with income one tap away in the switcher): an amount typed on the app's own keypad, a date that starts as today, and an optional note. A past date counts at once. A coming date is scheduled: it shows on the card but is not ready until that day. Dates more than a year away are refused in words. After saving, the button says "added ✓" for a moment, the sheet closes and the card has focus. The card's last line names the latest save of the day with an undo button.

## Sub-features

- `income-start` a new user's card says to add income first, and has no stuff button.
- `income-keypad` digits, 00 and delete type an amount in cents; holding delete clears it; a hardware keyboard and paste work too, and no phone keyboard opens.
- `income-today` income dated today or earlier is ready at once.
- `income-scheduled` income with a coming date says "scheduled", shows on the card, and becomes ready on its day.
- `income-date-range` a date more than a year from today is refused in words.
- `income-double-tap` a double tap on add saves once and opens nothing behind the sheet.
- `income-undo` undo takes back the latest save of the day, one per press even when double tapped, and can go on to the one before.
- `income-live` a second open tab follows an add and an undo without a reload.

## How to get to it (user POV)

- Open the app and tap "+ income" on the budget card.
- Tap + in the tab bar, from either tab, then "income" if the sheet opened on expense.
- Tap "undo" on the card's last line, on the day of the save.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey pins the date to Dec 20, 2026 and moves the clock a minute before each save.

- **Start.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/income.mjs`. Region `ready to stuff $0.00` says `add your first income, then split it across your envelopes.` and has no button `stuff`.
- **Type.** `+ income` opens dialog `add income` with focus on `amount` and button `enter an amount` disabled. Keys 2, 00, 00, 0 read `$2,000.00`; `delete last digit`, hardware keys and a pasted `$12.50` each change it as expected; holding delete clears it.
- **Double tap.** Two taps 180ms apart land where the save button and the + behind it overlap. The card reads `$2,000.00` once, no dialog is open and focus is on the card heading.
- **Schedule.** From the overview tab, + opens the same sheet. `2062-12-24` is refused with `pick a date within a year of today`; `2026-12-24` says `scheduled. it counts from dec 24, not before`. After a double tap on `schedule $800.00` the card says `$800.00 more on dec 24` and ready is still `$2,000.00`.
- **Past day.** $500 dated Dec 18 makes ready `$2,500.00` and the last line reads `added $500.00, dated dec 18`.
- **Saved and live.** The amount survives a reload and shows in a second tab.
- **Undo.** Two taps 350ms apart on `undo: …` take back the $500 only. Two more undos remove the scheduled income and the first income; with nothing left to undo, focus is on the card heading.
- **The day comes.** With only the scheduled $800 the card says `$800.00 comes in on dec 24`. With the clock on Dec 24 it is ready, and there is no undo for an earlier day's save.
- **Proof.** `start`, `add-today`, `ready-no-envelopes` and `add-scheduled` `.aria.txt` files; screenshots `01-start.png` through `08-waiting.png`. Run again with `--color-scheme dark`.

## Gotchas

- `setFixedTime` makes the clock stand still, and undo works on the latest save, so move the clock before every save. `driveApp(...).tick()` does it.
- Type with the keypad's buttons or the keyboard. `fill()` on an amount does nothing, because the field only takes digits and paste.
- After an undo the card holds still for about 0.7s. Wait for the new amount with `until`.
- The date field is laid invisibly over its words: `fill('2026-12-24')` works, and the words next to the calendar icon show the result. The phone's own date picker cannot be driven here.
