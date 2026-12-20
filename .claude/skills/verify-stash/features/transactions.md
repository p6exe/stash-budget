# Transactions

Under the month, the overview tab lists every entry as "all transactions": scheduled ones first under "scheduled, not counted yet", then by day, newest first. A stuffing is one row. An envelope's sheet and the ready to stuff sheet have the same list with only what touched them, signed for what it did there. Tapping a row opens it for editing with "save changes" and "delete". There is no confirm: a line over the tab bar, or at the bottom of the sheet, says what changed and offers undo. Entries of an archived envelope are shown and cannot change until it is brought back. If another tab changed the entry first, the sheet says so and saves nothing.

## Sub-features

- `tx-list` days, scheduled section, signs, notes and one row per stuffing.
- `tx-edit` every field of an expense, move and income, and the amounts of a stuffing.
- `tx-delete` one press, with undo.
- `tx-undo` takes back one change, even when double tapped, for every kind of edit and delete.
- `tx-short` lowering income below what was stuffed is allowed and says what it leaves short.
- `tx-part` one envelope's part of a stuffing, from that envelope's list and back to it.
- `tx-locked` an archived envelope's entry is locked, with bring back in place.
- `tx-race` an edit or delete that is behind another tab is refused in words, and "show it" shows the current one.
- `tx-earlier` a long list shows whole days up to about 50, then "show earlier".

## How to get to it (user POV)

- Tap "overview" in the tab bar and scroll to "all transactions".
- Tap an envelope and scroll to "transactions".
- Tap the amount on the budget card and scroll to "transactions".

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes groceries, gym and rent, adds $1,000, stuffs $850, moves $40, spends $42.10 and $9.50, and schedules $300, with the clock on Dec 20, 2026.

- **List.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/transactions.mjs` (about two minutes). The rows' names, in order, are one sentence each, such as `put $850.00 into 3 envelopes` and `spent $9.50 from groceries, dated dec 18`.
- **Each kind.** The expense changes amount, envelope and note at once; the move its other end; the income drops to $800 (`ready to stuff is $90.00 short`); the scheduled one moves to today; the stuffing loses an envelope and raises another. Each is undone, then deleted with a double tap and undone with a double tap. After every step the envelopes tab adds up.
- **Part of a stuffing.** In dialog `groceries` the row ends `$200.00 of it into groceries` and opens dialog `edit stuffing` on that amount. Saving comes back to `groceries`, with focus on the row. Deleting from there keeps the sheet open, with undo at its bottom.
- **Archived.** With gym archived, its expense has no field and no delete. The stuffing lists it under `archived, so it stays`; the other amounts can change, and delete waits for `bring back gym`. Bringing it back unlocks both.
- **Two tabs.** A save in one tab makes the other say `this changed in another tab`, with `show it`. An edit and a delete pressed together end with one done and the other refused. A stuffing deleted in one tab cannot be saved in the other.
- **Long.** 51 one-cent expenses over three days fill the first page. `show earlier` adds the rest and focuses the first new row. In the envelope the list stays open after looking at an entry.
- **Proof.** `list`, `locked` and `locked-stuffing` `.aria.txt` files; screenshots `01-empty.png` through `10-show-earlier.png`. Run again with `--color-scheme dark`.

## Gotchas

- The calendar's panel and upcoming card can show the same rows. Count rows inside region `all transactions`.
- Which press wins the two-tab race varies, so the journey accepts either and logs which. Over many runs one side may always win; the store tests in `src/budget/` cover both orders.
- A refund has no screen that makes one, so editing it is proven by unit tests only.
- Coming back to a list restores focus only for a keyboard, because a tap focuses no button in WebKit. The scroll position comes back either way.
- Undo of an edit or delete lasts until a reload. After one, only the newest entry of the day can be undone.
