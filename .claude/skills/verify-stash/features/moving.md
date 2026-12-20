# Moving

"move" in the + sheet takes money from ready to stuff or an envelope and puts it in another. Both sides show what they will have. A move can't take more than its source holds: the sheet says what it has and offers "move all $30.00". An overspent envelope's sheet leads with "cover $20.00", a move already filled in. Tapping the amount on the budget card opens "ready to stuff", the steps that add up to it and every entry behind them. When ready is below zero, the card offers "take some back".

## Sub-features

- `move-any` ready to envelope, envelope to envelope, and envelope to ready.
- `move-refused` more than the source holds cannot be saved, says why, and offers the most there is.
- `move-swap` choosing the envelope already on the other side swaps the two.
- `move-today` a move is never dated ahead.
- `move-all-stuffed` someone who only ever moves money reads "all stuffed", and a move does not count as a stuffing.
- `move-cover` covering from ready, from another envelope, and in two parts.
- `move-ready` the ready sheet's steps add up to the card's amount and follow an edit.
- `move-take-back` ready below zero is evened out from an envelope.
- `move-picker` with many envelopes the last ones used are on top, and the last row is reachable.

## How to get to it (user POV)

- Tap +, then "move".
- Tap an envelope, then "move", or "cover $X" while it is overspent.
- Tap the amount on the budget card for what it is made of.
- Tap "take some back" on the card while ready to stuff is below zero.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes groceries, fun money and rent and adds $100, with the clock on Dec 20, 2026.

- **All stuffed.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/moving.mjs`. In dialog `move from`, `groceries, nothing to move` does nothing. Moving all $100 to groceries makes the card say `all stuffed ✓`, with no "since you last stuffed".
- **Swap.** Choosing groceries on both sides leaves `from, fun money` and `to, groceries`. $30 then goes from groceries to fun money.
- **Refused.** $50 from fun money says `fun money has only $30.00` and `not enough to move`. `move all $30.00` then saves back to ready, and the envelope's own move starts the other way round because it is empty.
- **Dates.** A coming day picked for an expense reads `moves can't be dated ahead, so this one is today`, and is back when the kind is.
- **Cover.** $20 spent from the empty envelope: `cover $20.00` opens with ready on one side and saves in one press. Undone from the envelope's sheet, it is covered again with $5 from ready and $15 from groceries.
- **Ready.** The card's amount opens dialog `ready to stuff` reading came in $100.00, put in envelopes −$125.00, came back from envelopes $30.00, ready to stuff $5.00. Lowering the income to $40 from its list makes it `−$55.00`.
- **Take back.** The card says `you've stuffed $55.00 more than came in. …`; `take some back` from groceries ends at `all stuffed ✓`.
- **Long picker.** With 23 envelopes the picker starts ready to stuff, lately, variable envelopes, and rent at the end can be tapped.
- **Proof.** `move`, `move-from`, `not-enough` and `ready` `.aria.txt` files; screenshots `01-move-empty.png` through `13-picker-end.png`. Run again with `--color-scheme dark`.

## Gotchas

- An envelope can be in the picker twice, under "lately" and in its group. Take the last match.
- The undo line is on the page and on the envelope's sheet at once. Take the last match while a sheet is open.
- The steps leave out those at zero, so "ready on dec 1" shows only with money carried in.
