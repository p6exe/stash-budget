# First-time setup

An empty budget offers **set up my budget** on home, in the `no envelopes yet` card. It never opens by itself. It is one sheet with three steps: `your money` (currency, how much there is to budget, and a link to restore a backup instead), `your envelopes` (six starters to tick, each with its own fields), and `ready` (what will be made). Nothing is saved until **start budgeting**, which saves the currency, one income and the envelopes together or not at all. With money and envelopes it then opens the stuff sheet over home. Otherwise it goes home. Back keeps what was typed, and closing leaves nothing behind.

## Sub-features

- `setup-offer` the button on an empty home, gone once there is an envelope, an entry or a reminder, archived ones included.
- `setup-money` the currency from the phone's region, an amount that may be left empty, and restore from a backup.
- `setup-envelopes` the starters by kind, their fields, and problems in words beside the field once next is pressed.
- `setup-save` one save that a double tap can't repeat, refused in words when another tab made a budget meanwhile.
- `full-month` the save that gives the last envelope what it needs this month says `every envelope is stuffed for december 🎉`, in one line with a goal it reached.

## How to get to it (user POV)

- Open stash with nothing in it, and tap **set up my budget**.
- After settings → data → **delete everything** it is offered again.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README on a preview instance. Clock on Dec 11, 2026.

- **Offer.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/setup.mjs`. Home shows `no envelopes yet`, the button, the starters and `+ income`, and no sheet.
- **Money.** `lots` marks the amount and focuses it. $1,000 and a double tap on next go one step.
- **Envelopes.** Nothing is ticked. Rent with no amount says `how much is the bill?` on its own field, only after next. Unticking and ticking rent brings back what was typed, and so do back and next.
- **Leaving.** Closed halfway and reloaded, there are no envelopes and setup is offered.
- **Saving.** Groceries $100, rent $250, phone bill $20 and an emergency fund of $600 by Jun 11, 2027, with every main button tapped twice. The last step says `$1,000.00 to split across 4 envelopes`. The stuff sheet opens with no back arrow, and closing it lands on home. After a reload there are four envelopes and one income.
- **Full month.** `fill to targets` and stuff says `every envelope is stuffed for december 🎉` with confetti. Undo celebrates nothing. With reduced motion, filling three envelopes says nothing, and $600 into the fund says `emergency fund reached its $600.00 goal, and every envelope is stuffed for december 🎉` with no confetti. Spending, paying the bill and a reload celebrate nothing.
- **Restoring instead.** After delete everything, the restore link opens the restore sheet over setup. Cancel comes back to what was typed. Replace brings the budget back.
- **Another phone.** A 320px context with locale `en-GB` offers pounds, fits every step, and with no money goes home to `£0.00` and two envelopes.
- **Another tab first.** With an envelope made in a second tab, start budgeting says `there is a budget here already, from another tab. nothing was added to it. close this to see it`, and nothing is added.
- **Proof.** Screenshots of every step, `320-*`, `full-month`, `goal-and-month-still`, `another-tab-first`, and aria snapshots of home and the three steps.

## Gotchas

- Next and start budgeting share a place, so for a moment after a step changes a press does nothing. That is what stops the second half of a double tap. A journey pressing again at once has to wait that moment, as a person's finger does.
- The phone's region only picks the currency while the setting is still US dollars. A currency already chosen in settings is kept.
