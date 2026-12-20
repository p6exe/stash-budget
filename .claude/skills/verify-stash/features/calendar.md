# Calendar

The overview tab starts with a month: its name with arrows and "today", two cards that count spend-free days and what is coming up, and its days. A ✓ is a finished day without variable spending, and a dot is a bill to pay or something scheduled, red when the bill is late. Tapping a day opens what is on it right under the calendar, and + then starts on that date. Below are money in and out, spending by envelope, savings goals, and how spending compares with the month before. Bills can be paid from the upcoming card and from a day. The list of every transaction follows (see [transactions](./transactions.md)).

## Sub-features

- `cal-marks` today, past days, ✓ and dots, each also said in the day's name.
- `cal-month` other months by arrow and by swipe, from the first month with anything in it to a year ahead, and "today" back.
- `cal-day` a day's panel: opening, closing, its empty words, and focus.
- `cal-add` + starts on the selected day, past or coming, for every kind.
- `cal-edit` an entry opened from the panel or the card comes back to its row there, not in the list below.
- `cal-cards` spend-free days with the streak, and upcoming by date.
- `cal-pay` paying from the card and from the panel: one press, one payment, with undo.
- `cal-missed` last month's unpaid bill, on its due day.
- `cal-figures` money in and out, the donut and its legend, savings goals, vs last month.
- `cal-midnight` the month follows the date unless another was chosen.

## How to get to it (user POV)

- Tap "overview" in the tab bar.
- Swipe the days sideways, or tap the arrows beside the month's name.
- Tap a day, or either card.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes its own budget: five envelopes and $3,000 in November, then $2,000, spending and two scheduled entries in December, with the clock on Dec 20, 2026.

- **Marks.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/calendar.mjs` (about a minute). Day buttons are named like `friday, december 18, spend-free, phone bill overdue`.
- **Figures.** Region `december totals` reads $2,000.00 and $57.10, `spending by envelope` $42.10 (74%) and $15.00 (26%), and `vs last month` $4.60 more. All are worked out by hand in the journey.
- **Cards.** Button `17 spend-free days` opens the days as ranges and the streak. Button `4 upcoming` opens the bills and scheduled entries, and closes the other card.
- **Paying.** `pay phone bill, spends $12.50 today` is double tapped from the card and from the panel, quickly and half a second apart. One payment each time, and `undo` takes it back. On a short screen the undo line comes up right where "pay" was, and the second tap does not press it.
- **Months.** `previous month`, `next month`, `today` and swipes both ways. Slanted, upright and short drags change nothing, and no swipe selects a day. The arrows stop at November 2026 and December 2027.
- **A day.** Dec 24 opens the panel. `close` or tapping the day again closes it, with focus on the day. Changing month or tab closes it too.
- **Adding and editing.** With Dec 15 selected, + shows Dec 15 for expense, move and income, and saving comes back to the new row in the panel. Moving an entry to another day comes back to the panel.
- **Missed bill.** November's rent is on Nov 30 in the panel and on November's card. `it wasn't owed` clears it, and `pay rent, spends $700.00 on nov 30` pays it.
- **Midnight.** At 00:01 on Jan 1 the page shows January with no day selected and + on Jan 1. With November chosen it stays on November.
- **Sizes.** 393x852 with an iPhone's insets, and 320px wide with nothing scrolling sideways.
- **Proof.** `december`, `upcoming`, `november`, `day-panel` and `missed-bill` `.aria.txt` files; screenshots `01-empty.png` through `20-paid-low-on-the-screen.png`. Run again with `--color-scheme dark`.

## Gotchas

- An entry can be on the page twice, in the panel or card and in the list. Look inside `#day-panel`, `#upcoming` or region `all transactions`.
- The swipe in WebKit is a mouse drag, because Playwright cannot send WebKit a moving finger. Run once with `--browser chromium --device "Pixel 7"`: there the journey also swipes and scrolls with real touches.
- The month slides in for a moment, and a selected day scrolls smoothly. Wait until both are done before measuring or tapping by position.
- Resizing needs a reload in WebKit here, which keeps the old page height until then.
