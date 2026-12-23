# Envelopes

The envelopes tab is the home screen. Under the budget card (see [Income](./income.md) and [Stuffing](./stuffing.md)) it always shows three groups, variable, fixed and savings, each with an accent title and its total on the right. An envelope is a tile with its emoji, name, amount, a thin progress bar and its status in words (empty, low, overspent, a bill's due date, overdue, paid, and a goal's pace, see [Savings](./savings.md)). A new user sees a "no envelopes yet" card and dashed starter tiles (groceries, eating out, fun money, rent, phone bill, emergency fund). Every group ends in its own add tile ("new envelope", "new bill", "new savings goal"). Tapping a tile opens the envelope's sheet: balance, status, expense and move (and stuff or cover when they apply), this month's numbers, its transactions, its settings, edit and archive. One form creates and edits, and says under each field what is wrong. Arrange envelopes orders each group with move earlier and move later buttons and brings archived envelopes back. Everything is saved on the phone and shows in other open tabs without a reload.

## Sub-features

- `env-empty` a new user sees all three groups, the intro card, starter tiles and the add tiles.
- `env-template` a starter tile opens the form filled in (rent is due on the 1st); saving puts focus on the new tile.
- `env-create` the add tile at the end of each group creates that kind; the form never asks for the kind.
- `env-validate` the form names each bad field in words, marks it invalid and focuses the first one.
- `env-tile` tiles show the amount and status in words, and their accessible name reads "name, amount, status".
- `env-sheet` tapping a tile opens its sheet with balance, status, this month, settings and the day it was made.
- `env-edit` edit opens the form for that envelope; saving returns to its sheet.
- `env-arrange` arrange envelopes moves an envelope earlier or later in its group, announces the move and keeps focus on the pressed button.
- `env-archive` archive says what it does before it is pressed, needs no confirm, and refuses in words while the envelope is overspent or has scheduled payments.
- `env-bring-back` arrange envelopes lists archived envelopes; bring back puts one last in its group.
- `env-persist` envelopes, order and edits survive a reload.
- `env-live` a second open tab shows a change without a reload.
- `env-bill-start` a bill made after its due day is first due next month, so it is never overdue on day one; once that date passes unfunded it shows overdue.

## How to get to it (user POV)

- Open the app: the envelopes tab is the start screen.
- Tap a dashed starter tile, or the add tile at the end of a group, to make an envelope.
- Tap an envelope's tile to see it; tap edit or archive there.
- Tap "arrange envelopes" under the groups (it appears once there is an envelope) to order them or bring one back.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey pins the date with `page.clock.setFixedTime` (Dec 20, 2026, then Jan 19, 2027). That is environment emulation like the color scheme, not a test hook.

- **New user.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/envelopes.mjs`. It checks regions `variable envelopes`, `fixed envelopes` and `savings envelopes`, the budget card above them, the six `add <starter>` buttons, button `new envelope`, and no `arrange envelopes` yet.
- **Starter.** It taps `add groceries`, checks dialog `new envelope` has name `groceries`, fills `monthly target` with `100`, saves, and checks focus is on the tile named `groceries, …` and the variable starters are gone.
- **Errors.** It taps `new envelope`, types `12.505` as the target and saves: `give it a name` and `that doesn't look like an amount` show, and the name field is focused with `aria-invalid="true"` and `aria-describedby`.
- **Build the list.** Through the form it makes fun money ($50), credit card ($450), eating out; rent from its starter at $701.42 due the 31st (the form explains shorter months), phone bill $12.50 due the 18th, student loan $75 due the 30th; and emergency fund $5,000 by 2027-06-11 from its starter. It checks each group's order and the tile names, e.g. `rent, $0.00, due dec 31, needs $701.42` and `phone bill, $0.00, due jan 18, needs $12.50`.
- **Targets and motion.** Every button in `main` is at least 44px tall; with reduced motion the bar's fill transition is `0s`.
- **Edit.** It taps tile `groceries`, checks the sheet, taps `edit`, checks dialog `edit groceries` says the kind can't change, sets the target to 120 and double taps save; the groceries sheet shows `$120.00`.
- **Arrange.** In dialog `arrange envelopes`, `move groceries earlier` is `aria-disabled`; `move eating out earlier` announces `eating out moved to 3 of 4` and keeps focus; the screen then reads groceries, fun money, eating out, credit card.
- **Archive and bring back.** Tile `fun money` → its sheet says `hides it from your envelopes. its history still counts.` → `archive`: the tile goes, focus lands on button `arrange envelopes · 1 archived`. `bring back fun money` announces `fun money is back, last in variable envelopes`.
- **Saved.** After a reload the order and names match and groceries still shows `$120.00`.
- **Second tab.** A second page in the same context shows the fixed order; moving `student loan` earlier in the first page reorders the second without a reload.
- **Overdue.** The clock moves to Jan 19, 2027 and the page reloads: tile `phone bill, $0.00, overdue since jan 18, needs $12.50` shows the word `overdue`; rent reads `december's bill isn't marked paid, $701.42` (see [Months](./months.md)).
- **Proof.** `new-user`, `form-errors`, `built`, `arrange` and `overdue` `.aria.txt` files; screenshots `01-new-user.png` through `11-overdue.png`. Run once more with `--color-scheme dark` for the dark screens.

## Gotchas

- This journey never adds money, so its tiles all read $0.00. Funded bills and savings progress are driven in [Stuffing](./stuffing.md). Overspent and paid are driven in [Spending](./spending.md). Low is proven by unit tests, not the browser: `src/envelopes/present.test.ts` and `src/envelopes/EnvelopeTile.test.tsx`. For a look at a budget with spending in it, open `?seed` on a dev instance; that is arrangement only, never proof.
- A full-page screenshot draws the floating bar where the viewport is, over whatever is there. Scroll the part you need clear of it before `shot`. While a sheet is open `shot` captures the viewport instead.
- Tile names include the amount and status, so match tiles with a `^name,` pattern and other buttons with `exact: true` (`edit` also matches `credit card, …`).
- Starter tiles show only while their group is empty; after the first groceries, eating out and fun money come from `new envelope`.
- Set the clock before `page.goto`, and reload after changing it: the app reads today's date when the budget loads.
- After a move or a bring back, the arrange sheet says so about 30ms before the lists follow, and up to 215ms on a busy machine: the words come when the save lands, the lists when the database tells the page. Wait for the lists with `until`. Reading them once failed one run in Phase 11. 630 bring backs measured in the page all arrived, so home is late, never stale.
