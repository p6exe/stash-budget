# Spending

The + button opens a full-screen sheet with a switcher for expense, move and income. It starts on expense once an envelope has had money. An expense is an amount on the app's keypad, an envelope, a date that starts as today and an optional note. The envelope shows what it will have left, live, and says in red words when this overspends it, which is allowed. The main button always says what is next: "enter an amount", "choose an envelope", "spend $42.10". The last envelope spent from is already chosen next time. A coming date schedules the expense: it counts for nothing until that day.

## Sub-features

- `spend-first` the first expense takes four taps besides the digits: +, choose an envelope, the envelope, spend.
- `spend-repeat` the next one takes two: + and spend.
- `spend-live` the envelope's words and bar follow every digit, and nothing on the form moves.
- `spend-over` overspending is said before saving, allowed, and shown on the tile.
- `spend-switch` switching kinds keeps the amount, date, note and envelope; arrow keys work.
- `spend-envelope` expense on an envelope's sheet has that envelope chosen and comes back to it.
- `spend-scheduled` a coming day schedules it, and it counts when the day arrives; a bill then reads paid.
- `spend-double-tap` a double tap on spend or schedule saves once and opens nothing.
- `spend-adds-up` after every step, ready plus the group totals equal income less expenses.

## How to get to it (user POV)

- Tap + in the tab bar, from either tab.
- Tap an envelope, then "expense" on its sheet.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes groceries ($400 target), eating out and rent ($701.42 due the 31st), adds $1,000 and stuffs $821.42, with the clock on Dec 20, 2026.

- **First.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/spending.mjs`. `+` opens dialog `add income` before any stuffing and `add expense` after it. $42.10 from groceries takes 4 taps; the card says `spent $42.10 from groceries`, the tile reads `groceries, $57.90, 57% left`, and all of it survives a reload.
- **Repeat.** $7.90 takes 2 taps, the second a real double tap on `spend $7.90`. A double tap on undo takes back only that one and says `undone. $7.90 is back in groceries`.
- **Typing.** From `$0.05` to `$5,900,000.00` every field and key stays where it was, and nothing is wider than the screen. Everything is at least 44px tall.
- **Overspend.** $32 from eating out reads `overspent by $12.00` before saving. Switching to income and move and back keeps it all. The tile then reads `eating out, −$12.00, overspent by $12.00`.
- **From its sheet.** In dialog `groceries`, `expense` then a double tap on `spend $10.00` comes back to it at `$47.90`, with the expense in its list and nothing pressed.
- **Scheduled.** $701.42 from rent for Dec 24 says `scheduled. it counts from dec 24, not before` and changes no amount. With the clock on Dec 24 the tile reads `rent, $0.00, paid for december`.
- **Other days.** `2062-12-01` is refused with `pick a date within a year of today`; Dec 18 says `counted from dec 18`.
- **Safe areas.** With 59px and 34px insets simulated, the button is clear of the home bar and the envelope of the keypad.
- **Proof.** `expense`, `picker`, `overspending` and `its-day` `.aria.txt` files; screenshots `01-expense-empty.png` through `12-insets.png`. Run again with `--color-scheme dark`.

## Gotchas

- Move the clock before every save, as for [Income](./income.md).
- The main button is never `disabled`. While it names something missing it either does nothing (`aria-disabled`) or opens what is missing, such as the picker.
- WebKit does not focus a tapped radio, so drive the switcher's arrow keys with `press` on the radio.
- "Nothing moved" compares positions between digits. It would not catch a jump that lasts less than one check.
