# Months

On the 1st the app turns to the new month by itself. Until the first stuffing, the budget card says what carried over: "it's january. $1,234.42 carried over in your envelopes." A bill nobody marked paid stays asked about: its tile says "dec unpaid" and its sheet offers "mark december paid" and "it wasn't owed". This month's bill has "mark paid". In settings, "carry leftovers into next month" decides whether what is left in variable envelopes stays there or goes back to ready to stuff on the 1st.

## Sub-features

- `month-turn` midnight passing with the app open, or coming back to a page that was frozen, shows the new month without a reload; a half-typed sheet keeps what was typed and "today" is the new day.
- `month-carry` positive and overspent balances carry, the card says the total once, and the line goes with the month's first stuffing.
- `month-backdated` an expense added late to last month changes what this month started with.
- `bill-pay` this month's bill is paid today, for what is owed, with the result in words first; a slow double tap pays once.
- `bill-missed` last month's bill is paid on its due day, or said not to be owed; both can be taken back.
- `bill-moved` a payment whose date is changed stays as changed, and the month it left can be paid again.
- `bill-short-month` a bill due on the 31st is due feb 28, then mar 31.
- `rollover-switch` saves at once, says which month it starts, and switched back before then changes nothing.
- `rollover-off` on the 1st variable leftovers return to ready; bills, savings and overspent envelopes stay as they are, and no transaction is added.
- `months-away` opened after several months, everything still adds up.

## How to get to it (user POV)

- Open the app on or after the 1st, or leave it open over midnight.
- Tap a fixed envelope for "mark paid", "mark december paid" and "it wasn't owed".
- Tap ⋯, then the switch under "budget".
- Tap the amount on the budget card for "left over from december".

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes groceries, eating out, rent on the 31st, phone bill on the 18th and emergency fund, adds $6,000 and stuffs them, with the clock on Dec 5, 2026.

- **This month's bill.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/months.mjs`. The phone bill's sheet says `spends $12.50 today. phone bill will have $0.00 left.`; `mark paid` tapped twice leaves one expense and `paid for december`. With $200 moved out of rent, the same line warns `rent will be overspent by $200.00.`
- **Midnight.** From 11:58 pm on Dec 31 the clock runs past midnight: the card says `it's january. $1,234.42 carried over in your envelopes.`, rent reads `december's bill isn't marked paid, $701.42`, and everything adds up to the same $5,700.50. Twice more with a sheet open: the stuff sheet keeps $25.00 while its rows become January's, and the expense keeps $5.00 and its note while its date becomes Jan 1.
- **Back from the background.** The clock jumps a day with nothing running; `visibilitychange` then shows Jan 2, and the next midnight is noticed too.
- **December's rent.** `it wasn't owed` tapped twice says `december's bill isn't counted as owed.` and pays nothing; `december's bill was owed` asks again. `mark december paid` writes one expense dated Dec 31, 2026, undo takes it back. Moved to January by hand, it stays there and December can be paid again.
- **Backdated.** $10 spent from groceries on Dec 30 lowers `from december` from $45.00 to $35.00 and the card's total with it.
- **Rollover.** Switched off in January it says `from february 1, …`; switched on again February keeps groceries' $60.00. Off from March, the card adds `$60.00 left over from february came back.`, dialog `ready to stuff` has that line and adds up, and overview has no more rows than before.
- **Months away.** From March to Jul 2 with the app closed: `it's july. $538.00 carried over in your envelopes.` and `june's bill isn't marked paid`.
- **Proof.** `pay-this-month`, `last-night`, `new-month`, `december-unpaid`, `december-skipped`, `rollover-on`, `rollover-off`, `swept` and `cover-first` `.aria.txt` files; screenshots `01-pay-this-month.png` through `20-insets-settings.png`. Run again with `--color-scheme dark`.

## Gotchas

- `setFixedTime` stops the page's clock, so the midnight timer never fires. Midnight needs `setSystemTime`, a reload, then `fastForward`.
- A real phone freezes the page in the background. `setSystemTime` with a dispatched `visibilitychange` stands in for it here; it can't show what iOS itself does.
- Only last month's bill is asked about. After a long time away, earlier ones are not listed.
- The bars animate, so a screenshot taken right after a change can show one part way.
