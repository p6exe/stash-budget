# Savings

A savings envelope has a goal and a date. Its tile shows what is saved, "of $1,200.00 goal · by apr 10, 2027", a bar, and its pace on a line of its own: "$300.00 to go", "✓ on track", "✓ reached" or "date passed". Its accessible name and its sheet say the pace in full: "needs $300.00 this month", "on track, $300.00 in this month", "goal reached", or "$200.00 short of the goal, which was due apr 10". The monthly share is what is left at the start of the month, spread over the months up to the goal month and rounded up to the cent. The goal month asks for all that is left. Once the date has passed, nothing is asked a month and the sheet leads with "set a new date". Fill to targets gives a goal its share for the month, and nothing once its date has passed. A save made in this tab that takes a goal to its amount or past it shows confetti for about 1.5 seconds and the words "emergency fund reached its $1,200.00 goal 🎉", which VoiceOver reads politely. With reduced motion there are only the words. A save that also fills the last envelope for the month says both in one line (see [First-time setup](./setup.md)).

## Sub-features

- `goal-pace` the tile's short pace, its accessible name, the sheet's sentence and its "pace" row, which goes once the goal is reached or its date has passed.
- `goal-fill` fill to targets gives the share and counts savings last when money is short. A goal past its date gets nothing from it but can still be stuffed by typing.
- `goal-passed` a goal past its date says how far short it is. "set a new date" opens the form, and a new date brings a pace back.
- `goal-celebrate` a stuffing, a move in, or an edited or deleted entry that reaches a goal celebrates once. An undo, a reload, the clock moving on, a goal lowered in the form, and another tab's save never celebrate. Going back under the goal and reaching it again celebrates again.
- `goal-still` with reduced motion the celebration is words only.

## How to get to it (user POV)

- Tap `add emergency fund` or `new savings goal` to make one. Its tile is under "savings envelopes" and under "savings goals" on overview.
- Tap the tile for its sheet: status, `set a new date` once the date has passed, the "settings" rows goal, by and pace.
- `stuff` on the budget card: the goal's row, `fill to targets`, typing an amount.
- The + sheet's move into the goal, or editing or deleting an entry in any list.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`).
- The journey makes groceries ($300 target) and emergency fund ($1,200 by Apr 10, 2027), and adds $2,000, with the clock on Dec 20, 2026.

- **Pace.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/savings.mjs`. The tile reads `emergency fund, $0.00 saved of $1,200.00 goal by apr 10, 2027, needs $300.00 this month` and shows `$300.00 to go`. The sheet says `needs $300.00 this month` and `$300.00 a month`. After $100 by hand it needs $200.00. `fill to targets` gives groceries $300.00 and the goal $200.00, and the tile reads `on track, $300.00 in this month`. That save gives every envelope what it needs, so it says `every envelope is stuffed for december 🎉`.
- **Celebration.** Stuffing $900 more shows `emergency fund reached its $1,200.00 goal 🎉` in a status line, with confetti over the stuff sheet while it says `stuffed ✓`. The tile under the confetti still opens. The confetti is gone within about 1.5s and the words stay a little longer. Undo brings it back to $300.00 and celebrates nothing. A move of $900 from groceries reaches it again. Spending from it celebrates nothing. With `page.emulateMedia({ reducedMotion: 'reduce' })` a move reaches it with the words and no confetti. A stuffing in a second tab celebrates there and not in the first. A reload celebrates nothing.
- **Date passed.** With $1,000 saved and the clock on Apr 11, 2027, the tile shows `date passed` and reads `$200.00 short of the goal, which was due apr 10`. The sheet has no pace row and its one accent button is `set a new date`. With a new goal "trip" ($600 by Jun 30) and $400 ready, `fill to targets` says `not enough for every target, so variable went first, then savings. trip is $200.00 short.` and gives emergency fund $0.00. Its row says `date passed · $200.00 short of the goal`, and `date passed · reaches the goal` once $200 is typed. A new date of Jun 11 brings back `needs $100.00 this month`.
- **Proof.** `not-started`, `on-track`, `crossed`, `date-passed` and `new-date-tile` `.aria.txt` files. Screenshots `01-not-started.png` through `new-date-tile`, with `full-month`, `crossed-mid-burst`, `crossed-after` and `reduced-motion` for the celebration. Run again with `--color-scheme dark`.

## Gotchas

- The celebration starts when the save lands and its words last 4 seconds. Wait until they are gone (the journey's `quiet`) before proving that a later save celebrates nothing, or the earlier words read as a new celebration.
- Playwright counts a piece at opacity 0 as visible. The confetti is taken out of the page once it has fallen, so count its pieces rather than check whether they are visible. Under reduced motion they are there but hidden.
- The pace depends on the month. Pin the clock with `driveApp(…, '2026-12-20T12:00:00')`. Move it with `app.goTo` and a reload, never by waiting.
- "in this month" counts what was put in less what was moved out. Spending from the goal doesn't lower it, so after a spend the tile can say `on track` while it is under the goal.
