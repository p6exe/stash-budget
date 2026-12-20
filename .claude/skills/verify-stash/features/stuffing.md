# Stuffing

Stuffing splits the money that is ready across envelopes. "stuff" on the budget card opens a sheet with every envelope at $0.00 and what is left to stuff pinned at the top. Tapping an amount opens the keypad with shortcuts for what the envelope needs and for the rest. Three quick fills do the work at once: fill to targets (bills first, by due date, then variable, then savings), like last month, and split evenly. They never change an amount typed by hand, and a sentence says what they did. Asking for more than there is turns the total red, says so in words and cannot be saved. "stuff" on an envelope's own sheet opens the same sheet on that envelope and comes back to it. A saved stuffing opens in the same sheet to be changed or deleted (see [Transactions](./transactions.md)). Afterwards the card says what was stuffed, with undo, and what has been spent since.

## Sub-features

- `stuff-hand` typed amounts update the row, its group and what is left as you type.
- `stuff-targets` fill to targets covers every need, or says who is short when the money runs out; pressing it again changes nothing.
- `stuff-last-month` like last month appears once last month had a stuffing, and repeats its amounts.
- `stuff-split` split evenly shares what is left and stops at what bills and goals need.
- `stuff-typed-stays` quick fills work around typed amounts; clear empties everything.
- `stuff-over` more than there is can be typed but not saved.
- `stuff-double-tap` a double tap on stuff saves once; a double tap on undo takes back one save.
- `stuff-envelope` stuff on an envelope's sheet starts on its amount and returns to it.
- `stuff-agree` the card, group headers and tiles always add up to what came in.
- `stuff-archive` archiving returns the money, and an envelope brought back needs its whole target again.
- `stuff-race` two tabs stuffing the same money: one saves, the other is told why it can't.
- `stuff-card-over` when more was stuffed than came in, the card says by how much.

## How to get to it (user POV)

- Tap "stuff" on the budget card. It shows while money is ready and there is an envelope.
- Tap an envelope, then "stuff" on its sheet.
- Tap "undo" on the card's last line, on the day of the save.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes groceries ($400 target), eating out (no target), rent ($701.42 due the 31st), phone bill ($12.50 due the 28th) and emergency fund ($5,000 by Jun 11, 2027) through the form, with the clock on Dec 20, 2026.

- **Open.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/stuffing.mjs`. With $1,000 ready, `stuff` opens dialog `stuff envelopes`: every amount is `$0.00`, the button says `choose some amounts`, and there is no keypad and no `like last month`.
- **Short.** `fill to targets` says `not enough for every target, so bills went first, then variable, then savings. groceries is $113.92 short, emergency fund got nothing.` A second press changes nothing.
- **Over.** Typing $50 for eating out shows `$50.00 more than you have`; the row and keypad do not overlap. After `done` the sheet says `lower an amount or add income first.` and pressing `stuff $1,050.00` saves nothing. `fill to targets` again keeps the $50.00 and lowers groceries.
- **Double tap.** A double click on `stuff $1,000.00` leaves ready at `$0.00`, no open dialog and focus on the card heading. Tiles read `rent, $701.42, funded, due dec 31` and `groceries, $236.08, 100% left`. The card's list reads variable, fixed and spent with amounts. All of it survives a reload.
- **Undo.** Two taps 350ms apart on undo return the $1,000 and leave the income; one more undo takes the income back.
- **Fills.** With $2,000, targets then `split evenly` leaves `$0.00` and puts `$850.92` in emergency fund, whose tile says it is on track with `$850.92` in this month.
- **From an envelope.** In dialog `eating out`, `stuff` opens on `eating out amount`. `the rest, $300.00`, typing over, Enter to the next row and `done` work; a double tap on `stuff $120.25` returns to dialog `eating out` at `$137.83` and presses nothing on it.
- **Archive and bring back.** Archiving groceries adds `$417.58 came back` to the card; brought back, its row says `needs $400.00` and its sheet has a `moved out` line.
- **Two tabs.** Two pages plan $400 and $500 from the same $597.33 and press stuff together. One closes; the other shows how much it is over and cannot save. Both then show the same amount. The log records the refusal when the second press got as far as the store.
- **Next month.** On Jan 5 `like last month` fills December's amounts, and stuffing them adds up on the tiles. With 59px and 34px insets simulated, the dock is clear of the home bar.
- **Card below zero.** Stuffing on Jan 6, setting the clock back to Jan 5 and stuffing again leaves Jan 6 over: the card says `you've stuffed $… more than came in. add income to even it out, or take some back from an envelope.`
- **Proof.** `empty-plan`, `over`, `done`, `race-loser` and `card-over` `.aria.txt` files; screenshots `01-ready.png` through `13-card-over.png`. Run again with `--color-scheme dark`.

## Gotchas

- Playwright refuses to click an `aria-disabled` button. Use `click({ force: true })` to prove pressing it does nothing.
- The double tap checks need `doubleTap()` from `scripts/app.mjs` (a `dblclick` is so fast that both clicks land before the first save finishes, which proves less), not two awaited `click()` calls, which wait for the first save to settle.
- Which tab wins the race varies between runs, so the journey accepts either and checks the amounts that follow from it.
- The bar stays at $0.00 spent here. [Spending](./spending.md) drives its spent share.
