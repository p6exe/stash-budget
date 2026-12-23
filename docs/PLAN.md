# Envelope Budget PWA: Design & Build Plan

A budget app for iPhone (and any phone) that uses the envelope method. It installs from Safari with **Add to Home Screen**. It has **no server**: all data lives on the device.

> Working name: **Stash** (change it anytime). The layout follows the reference screenshots: envelope groups, a floating tab bar, a keypad sheet for adding money and a calendar overview. The name, palettes and visual details are our own.

---

## 1. Core idea (how the money flows)

```
 Income (+ → income)
        │
        ▼
 ┌──────────────────┐   stuff / allocate   ┌──────────────┐
 │  BUDGET CARD     │ ───────────────────► │  Envelopes   │ ── expense ──► Transactions
 │ "Ready to Stuff" │ ◄─────────────────── │  variable    │
 │  $ unallocated   │   un-stuff / return  │  fixed       │ ◄── move ──► other envelopes
 └──────────────────┘                      │  savings     │
                                           └──────────────┘
```

**Three envelope types**, as in the screenshots:

| Type | Example | What's special |
|---|---|---|
| **Variable** | groceries, fun money, eating out | Money gets spent bit by bit; a progress bar shows how much is left |
| **Fixed** | rent (dec 31), phone bill (dec 18) | Fixed amount + **due date**; the due date becomes an upcoming transaction and a reminder automatically |
| **Savings** | emergency fund | **Goal amount + target date**; shows "$X saved of $Y goal · by date" |

- **Envelope balance** = carried over from last month + stuffed + refunds − spent ± moves. Un-stuffing is a move back to Ready to Stuff.
- Every number on screen is computed from one ledger of money movements (section 6); nothing derived is stored.
- The rule the app enforces: **every dollar gets a job.** When Ready to Stuff reaches $0, the whole budget is planned.

---

## 2. Screens & layout

### Global layout

```
┌─────────────────────────────────┐
│ stash                       (⋯) │  ← app name (bold display font) + settings button
├─────────────────────────────────┤
│                                 │
│         (screen content)        │  ← scrolls under the floating tab bar
│                                 │
│   ╭───────────────────────────╮ │
│   │ ✉ envelopes   (+)  ▮▮ overview│ ← floating pill tab bar; + is the big accent circle
│   ╰───────────────────────────╯ │
└─────────────────────────────────┘
```

- **Two tabs and a center +.** Few tabs keep it calm. Reminders live on home (the "needs you" card), in Overview (the days and the "upcoming" card) and in settings, so they don't need a tab of their own.
- **(⋯) top right** opens Settings (section 2e).
- The tab bar **floats** above the content with a soft shadow. The active tab gets a soft accent-tinted pill behind it; the + is the one solid accent element.
- Respect the iPhone **safe areas** (notch and home bar).
- **Light and dark themes**, each with its own accent color: the screenshots show pink on cream in light mode and purple on near-black in dark mode. That's why palettes are built as `{ light, dark }` pairs (section 2e).

### 2a. Envelopes screen (home)

```
┌─────────────────────────────────┐
│ stash                       (⋯) │
│ ╭─────────────────────────────╮ │
│ │ READY TO STUFF              │ │  ← BUDGET CARD (replaces the plain "stuff now" button)
│ │ $2,000.00                   │ │
│ │ $2,000.00 came in this month│ │
│ │ [ + income ]  [   stuff   ] │ │
│ │ ─────────────────────────── │ │
│ │ $0.00 spent                 │ │  ← "spent since last stuffed" section
│ │ since you last stuffed, dec 11│
│ │ ▓▓▓▓▓▓▓▓▒▒▒▒▒▒▒▒▒▒░░░       │ │  ← stacked bar: variable | fixed | spent
│ │ ● variable ● fixed ● spent  │ │  ← each with its amount
│ │ ─────────────────────────── │ │
│ │ added $2,000.00      [undo] │ │  ← the latest save, until midnight
│ ╰─────────────────────────────╯ │
│ ╭─────────────────────────────╮ │
│ │ needs you                   │ │  ← only while something does (Phase 10)
│ │ 📱 phone bill    [pay][    ] │ │
│ │ $12.50 · due tomorrow       │ │
│ │ [ all reminders ]           │ │
│ ╰─────────────────────────────╯ │
│ variable envelopes     $600.00  │  ← group header + group total
│ ┌──────────────┐┌──────────────┐│
│ │🛒 groceries  ││🎉 fun money  ││  ← 2-column tiles
│ │     $100.00  ││      $50.00  ││
│ │ ▬▬▬▬▬▬▬▬▬▬▬  ││ ▬▬▬▬▬▬▬▬▬▬▬  ││  ← bar = amount left / amount stuffed
│ └──────────────┘└──────────────┘│
│ fixed envelopes        $788.92  │
│ ┌──────────────┐┌──────────────┐│
│ │🏠 rent       ││📱 phone bill ││
│ │dec 31 $701.42││dec 18 $12.50 ││  ← due date bottom-left
│ └──────────────┘└──────────────┘│
│ savings envelopes        $0.00  │
│ ┌─────────────────────────────┐ │
│ │🚨 emergency fund  $0.00 saved│ │  ← full-width tile
│ │ of $5,000 goal · by jun 2027 │ │
│ │ $833.34 to go               │ │  ← the pace, in short
│ │ ◔━━━━━━━━━━━━━━━━━━━━━━━━━━━ │ │  ← goal progress bar
│ └─────────────────────────────┘ │
│ [ + new envelope ]              │
└─────────────────────────────────┘
```

**The budget card.** You asked for a card instead of the plain button, and this is it:
- **When Ready to Stuff is more than $0,** the card leads with the amount and two buttons: **+ income** and **stuff**. The card's border glows softly in the accent color to say "action needed".
- **One line says where the amount comes from:** "$2,000.00 came in this month, $500.00 stuffed, $40.00 came back". Scheduled income adds "$800.00 more on dec 24". From the 1st until the month's first stuffing it starts with "it's january. $1,284.00 carried over in your envelopes.", and with rollover off "$45.00 left over from december came back." **Tapping the amount** opens what it is made of this month (ready on the 1st, left over from last month, came in, put in envelopes, came back), which always adds up to it, and every entry that touched it.
- **When everything is stuffed,** the card shrinks: "$0.00 · all stuffed ✓" beside **+ income**, then the "spent since last stuffed" section.
- **Before the first income** it says what to do first. **Below $0** it says in words how much more was stuffed than came in, with **take some back** beside **+ income**: a move to Ready to Stuff, filled in with what is short.
- **Spent since last stuffed** is a bar of variable, fixed and spent, each named with its amount. Savings are left out: putting money away isn't money left to spend.
- **Stuff** opens the Stuff sheet (2b).
- **Needs you** (Phase 10) is a card under the budget card while a bill or reminder needs you: each from its alert day until it is paid or done, overdue ones first ("2 days late"), then by date. A row opens the reminder's form or the bill's envelope. **pay** spends a reminder's amount from its envelope today, or pays a bill, with the shared undo line; **done** marks a reminder's occurrence done, with an undo line of its own until the app closes. Missed repeats fold into the latest one. **all reminders** opens the reminders sheet. The card is gone when nothing needs you and no undo is offered.
- **The backup nudge** (Phase 11) is the card's last row, under the title needs you, when there is data and no backup yet, or none for 14 days with a save since: "back up your budget" with "never backed up" or "last one 16 days ago", and **back up** and **later** (3 days). It is never counted on the app's icon.
- **Install help** (Phase 11) is a card above the budget card in Safari on an iPhone or iPad when not opened from the Home Screen: "add stash to your home screen", three steps with the share and add glyphs and the app's icon, "the home screen app keeps its own data, separate from this safari tab.", and, once the tab has data, "back up here first, then restore in the app." with **back up**. **not now** hides it for 14 days. A browser with its own install prompt gets an **install** button on the card instead; other browsers see nothing.
- **After a restore** home says "restored · undo" above the budget card until the app closes or something new is saved.
- **The last line undoes the latest change of the day,** whatever it was: adding, editing or deleting any entry. It goes back one change at a time and ends at midnight. Edits and deletes can be taken back until the app is closed or reloaded; after that only the newest entry can.

**Envelope tiles**
- **Tap a tile** to open its detail sheet. It shows the balance, the status in words, the bar, **expense**, **move** and, while there is money for it, **stuff**, this month's numbers ("from december" when something carried in, added, moved out if any, spent), its transactions (the last five or so, then **show earlier**), its settings (target, due date, goal) and **edit** and **archive**. Every sheet it opens comes back to it, at the same place.
- **Making one.** Each group ends in its own add tile (**+ new envelope**, **+ new bill**, **+ new savings goal**), so the form never asks for the kind. An empty group shows dashed starter tiles (groceries, eating out, fun money, rent due on the 1st, phone bill, emergency fund); tapping one opens the same form filled in. There's no multi-step setup. A brand-new user sees all three groups and a "no envelopes yet" card with one line of help.
- **The form** is one sheet for create and edit: emoji, name (up to 30 characters, duplicates allowed), then the kind's fields. Money uses the phone's decimal keyboard and accepts "12", "12.5", "$1,234.56"; it refuses a third decimal, negatives and blanks in words under the field. A bill due after the 28th explains that shorter months use their last day. The kind can't change after creation.
- **Arrange envelopes**, a button under the groups, lists each group with **move earlier / move later** buttons (no long-press or drag, so it works the same by touch, keyboard and VoiceOver) and the archived envelopes with **bring back**, which puts one last in its group.
- **Archive** hides an envelope and keeps its history. There's no confirm, because bring back undoes it. A positive balance goes back to Ready to Stuff in the same step; archiving is refused, in words, while the envelope is overspent or has scheduled payments.
- **Paying a bill:** the sheet's **mark paid** spends what is still owed, today, and says what that leaves before it is pressed. Overspending is allowed. An expense already scheduled for this month counts toward it, so it is never paid twice. If last month's bill was never paid, the tile says "dec unpaid" and the sheet asks about that one first: **mark december paid** (dated on its due day) or **it wasn't owed**. Both can be taken back. Only last month is asked about.
- **A bill made after its due day** is first due next month, so a new bill is never overdue on the day it's made.
- Status at a glance:
  - **Empty ($0):** muted tile with a grey bar, like "Eating Out" in the screenshot.
  - **Low (under 20% left):** the bar turns amber.
  - **Overspent:** the amount turns red and says "overspent by $X"; its sheet leads with **cover $X**, a move filled in with what is short: from Ready to Stuff when that has enough, otherwise you pick where from.
  - **Fixed and fully funded:** a small ✓ next to the due date. **Paid** this month and **overdue** show in words too.
  - **Savings** show their pace on a line of their own: "$833.34 to go", "✓ on track", "✓ reached" or "date passed". The VoiceOver name and the sheet say it in full: "needs $833.34 this month", "on track, $833.34 in this month", "goal reached", "$1,200.00 short of the goal, which was due nov 30". Once the date has passed a goal asks for nothing a month, and its sheet leads with **set a new date**. The sheet's settings show goal, by and pace ("$833.34 a month"), with no pace once the goal is reached or its date has passed.
  - **A goal reached** by a save made in this tab (a stuffing, a move in, an edited or deleted entry) gets a short confetti burst and "emergency fund reached its $5,000.00 goal 🎉", read politely by VoiceOver. Several at once are named together. Never on load, reload, midnight, another tab's save, an undo or a lowered goal, and nothing is stored. With reduced motion there are only the words. Going back under and reaching it again celebrates again.
  - **A fully stuffed month** (Phase 12) is celebrated by the same rules: "every envelope is stuffed for december 🎉" when a save leaves no active envelope needing anything this month, and at least one had a target, a bill or a goal's share. Envelopes with no target don't count against it. Spending and paying a bill can't trigger it. A save that also reaches a goal says both in one line: "emergency fund reached its $1,200.00 goal, and every envelope is stuffed for december 🎉".
  - Every status is in words on the tile and in its VoiceOver name ("rent, $701.42, funded, due dec 31"), never color alone.
- **First-time setup** (Phase 12): while the budget is completely empty (no envelopes, archived ones included, no entries and no reminders), the "no envelopes yet" card has **set up my budget**, the one accent button on the screen. The starter tiles and + income stay, it never opens by itself, and nothing is stored about it. It is one sheet in three steps: *your money* (the currency, from the phone's region while the setting is still US dollars; how much there is to budget, which may be left empty; a link to restore a backup instead), *your envelopes* (the six starters as rows to tick, with their own fields) and *ready* (what will be made). **start budgeting** saves the currency, one income and the envelopes in one transaction, refused in words if another tab made a budget first. Then the stuff sheet opens over home, or just home when there is no money or no envelope.
- **Group headers** show each group's total (collapsing them is a later nicety).

### 2b. Stuff sheet (allocate money)

```
┌─────────────────────────────────┐
│ stuff envelopes             (✕) │
│ $748.58 left to stuff     clear │  ← live; turns red if you go over
│ ─────────────────────────────── │
│ [fill to targets][like last month][split evenly] │
│ variable envelopes      $350.00 │
│ 🛒 groceries            [$300.00]│  ← every amount starts at $0.00
│    covered                      │
│ 🎉 fun money            [ $50.00]│
│ fixed envelopes         $701.42 │
│ 🏠 rent                 [$701.42]│
│    due dec 31 · covered         │
│ savings envelopes       $200.00 │
│ 🚨 emergency fund       [$200.00]│
│    $633.34 short                │  ← live: what this month still needs
│ [        stuff $1,251.42       ]│
└─────────────────────────────────┘
```

- **Tap an amount** to type it on the same keypad as the add sheet. Beside the keypad: **needs $X**, **the rest, $X** and **done**.
- **Fill to targets** gives each envelope what it still needs this month: a bill its amount, a variable envelope its monthly target, savings its "needs $X this month", and a goal past its date nothing. **Like last month** repeats what last month put in, less what this month already has. **Split evenly** shares what is left in whole cents; bills stop at what they need and goals at the goal.
- **Short of money:** bills go first by due date, then variable, then savings, each filled before the next. A sentence says who is short and who got nothing.
- **What you type stays.** Quick fills only change the other amounts, and pressing one twice changes nothing more. **Clear** starts over.
- **Too much** can be typed but not saved: the total turns red and says "$50.00 more than you have".

- **Editing a stuffing** opens the same sheet with its amounts filled in, without the quick fills. It stays one entry on its own day, an envelope set to $0.00 drops out of it, and **delete** takes back all of it. An envelope archived since keeps its part until it is brought back.

### 2c. Add sheet (the + button)

One sheet for expense, move and income, and for editing one later. It opens on expense, or on income until an envelope has had money. This copies the screenshot's flow because it's fast:

```
┌─────────────────────────────────┐
│ (✕)  [ expense | move | income ] │  ← segmented control
│                                 │
│            $0.00                │  ← big amount, accent underline
│                                 │
│ ┌─────────────────────────────┐ │
│ │🛒 groceries     $57.90 left │ │  ← tap to choose; the balance after this
│ │ ▬▬▬▬▬▬▬▬▬▬▬▬                │ │
│ └─────────────────────────────┘ │
│ [today] │ what was it for?      │  ← date chip + note
│ scheduled. it counts from …     │  ← one line, only when there is something to say
│ [1] [2] [3]                     │
│ [4] [5] [6]                     │  ← custom keypad (no phone keyboard popping up)
│ [7] [8] [9]                     │
│ [00] [0] [⌫]                    │
│ [         spend $42.10         ]│  ← or what is missing: "choose an envelope"
└─────────────────────────────────┘
```

- **expense:** amount, date, note, envelope. The envelope shows the balance *after* this expense, live. Overspending is allowed and said in words before you save.
- **move:** amount, **from** envelope → **to** envelope (or to/from Ready to Stuff), both with their balance after it. More than there is is refused, with **move all $X** beside the reason. Choosing the envelope that is already on the other side swaps the two.
- **Switching kinds** keeps the amount, date, note and envelope.
- **income:** amount, date and an optional note. It goes straight into Ready to Stuff, then the sheet closes on the budget card, whose **stuff** button is the next step.
- The keypad types cents automatically: typing `1 2 3 4` shows `$12.34`, and `2 00 00 0` shows `$2,000.00`. Hold ⌫ to clear. There is no done key: the button above or below the keypad says what it does. A hardware keyboard and paste work too.
- A date more than a year away is refused in words, so a mistyped year can't hide money.
- Choosing a future date makes an expense or income **scheduled** (it shows as upcoming and starts counting on its day). Moves and stuffing are always today or earlier.
- **Remembers the last envelope spent from**, so a second expense takes two taps besides the digits. The first takes four.
- **Choosing an envelope** takes over the sheet: the groups as on the home screen, with the last few used on top once there are nine envelopes.
- **Editing:** tapping an entry in any list opens it here, with **save changes** and **delete** (no confirm, since undo is right there). An entry of an archived envelope is shown but locked, with **bring back** in its place. If another tab changed it meanwhile, the sheet says so and nothing is overwritten.

### 2d. Overview screen (the month, then every transaction)

```
┌─────────────────────────────────┐
│ december 2026  [today]   ‹   ›  │  ← today: only when another month is shown
│ ┌──────────────┐┌──────────────┐│
│ │ 17 ✓         ││ 4 •          ││  ← two cards, tap to open one at a time
│ │ spend-free ⌄ ││ upcoming   ⌄ ││
│ └──────────────┘└──────────────┘│
│ ┌─────────────────────────────┐ │
│ │ su mo tu we th fr sa        │ │  ← swipe left/right for other months
│ │       1✓ 2✓ 3  4✓ 5✓        │ │  ← past days dimmed, ✓ = spend-free
│ │ 6✓ 7✓ 8✓ 9✓ 10✓ 11✓ 12      │ │
│ │ 13✓ … 18✓•  19✓             │ │  ← • = scheduled or a bill, red when late
│ │ (20) 21 22 23 [24•] 25 26   │ │  ← today filled, the selected day ringed
│ │ 27 28• 29 30 31•            │ │
│ └─────────────────────────────┘ │
│ thursday, december 24    close  │  ← the selected day, right under the days
│ • fun money          −$20.00    │
│ • phone bill    $12.50  [pay]   │
│ (or "nothing scheduled")        │
│ december totals                 │
│ ↙ money in     ↗ money out      │
│ spending by envelope (donut)    │
│ savings goals                   │
│ vs last month                   │
│ all transactions                │
└─────────────────────────────────┘
```

- **Months** run from the first one with anything in it to a year ahead. The page shows this month and follows midnight, unless another month was chosen. The week starts on the day from settings.
- **Spend-free days** (opened): the days as ranges, and the streak. A day is spend-free once it is over and had no expense from a **variable** envelope: paying a bill or adding to savings doesn't break it. The streak counts back from yesterday.
- **Upcoming** (opened): unpaid bills, reminders owed and scheduled entries of the shown month, by date. Last month has only its missed bill and its reminders not yet done, and older months have nothing.
- **Pay** is there on this month's bill and last month's missed one. It records the expense in one press, says first if it would overspend, and can be undone from the line over the tab bar. A reminder has **pay** when it has an amount and an envelope, and **done** always; its day has a dot and its label says "<title> due" or "<title> late". **Add to calendar** is on the reminder's form and on a bill's envelope sheet.
- **Tap a day** for its bills, scheduled entries and transactions. **+** then starts on that date, and whatever was opened from the panel comes back to it. Tapping the day again, changing month or leaving the tab closes it.
- **The donut** shows the five biggest envelopes and "other", with the total in the middle. The legend has every amount and share.
- **Savings goals** are shown with this month only.
- **Vs last month** compares with the same day of last month, or with the whole of it once the shown month is over. It is left out when the budget started after that day.
- Anything with nothing to say is left out.
- **All transactions** (Phase 4): scheduled entries first under "scheduled, not counted yet", then every day, newest first. A stuffing is one row. Tapping a row edits it, and the last change can be undone from a line over the tab bar. It shows whole days up to about 50 entries, then **show earlier**.

### 2e. Settings (⋯)

Settings opens as a sheet with these sections, top to bottom:
- **Appearance:** "light or dark" as three segments (match phone, the default; light; dark), then a palette for light and a palette for dark as swatch radios (rose, grape, mint, ocean, sunset, mono, custom; rose and grape by default), then a preview: a tile and a button drawn in the light and the dark choice side by side, so the side not on screen can be judged too. Light or dark wins over the phone's setting everywhere, the theme-color included; match phone follows a live switch of the phone with no script. Custom shows a native color picker for that side's accent, and under it, when the color had to move, "made a little darker so it stays readable: #919100" ("lighter" in dark).
- **Budget:** currency, a select of the two-decimal currencies by name ("US dollar (USD)"), which changes only the symbol and says so ("amounts stay the same, they are not converted."); week starts on sunday or monday, which the calendar follows at once; and the rollover switch ("carry leftovers into next month"), in since Phase 6, which says in words what will happen and from when, takes effect next month, and cancels if switched back in the same month. All three are saved in the settings row, and a failed save puts the control back and says so.
- **Envelopes:** "arrange envelopes", the same sheet as on the home screen: reorder and archived envelopes. The groups are the three envelope kinds, so there is nothing to manage.
- **Reminders** (Phase 10): "alert time for bills" and "alert for bills" (on the day, 1, 3 or 7 days before), which decide when bills come onto the card and the time and alarm in a bill's calendar file; the **app icon count** switch, which asks for notification permission from the tap and says in words when it is denied or not available; and **all reminders**, the sheet with bills, your reminders and done ones, and **+ new reminder**.
- **Data** (Phase 11): **back up now**, which gives `stash-backup-YYYY-MM-DD.json` to the share sheet ("save to files or icloud drive") or downloads it, with one line under it: "never backed up", "last backup dec 20, 2026" or "changed since your last backup". **restore from a backup** opens the file picker; a file it can restore opens a sheet that says what is in it ("backup from dec 20, 2026 at 9:14 pm: 6 envelopes, 142 entries, 3 reminders. it replaces everything on this phone.") with **replace with backup** and **cancel**; one it can't says why (not a .json it can read, not a stash backup, from a newer stash, or damaged in which part and row) and changes nothing. A line says whether the phone has promised to keep the data. **delete everything** asks first, offers **back up first**, and leaves a first launch: no envelopes, the default look, no snoozes. It has no undo.
- **About** (Phase 11): "your data stays on this phone. there is no server and no account.", the version (the short commit), the install steps again, **share stash** (the share sheet with the app's address and title and nothing else, or "link copied" where there is none), and a link to the source on GitHub.

**How the palette system works:**

```ts
palette = {
  light: { accent: '#d6457a', accentSoft: '#f9dde6', onAccent: '#ffffff', bg: '#f8f5f2', surface: '#ffffff', text: '#1d1a19', muted: '#766c68', line, shadow },
  dark:  { accent: '#b066d9', accentSoft: '#3a2546', onAccent: '#1d1a19', bg: '#151110', surface: '#211c1a', text: '#f3eeec', muted: '#8f8581', line, shadow },
}
```

- **Presets:** "rose" (pink/cream), "grape" (purple/dark), "mint", "ocean", "sunset" and "mono". Each is a full hand-made light and dark pair in `src/theme/palette.ts`.
- **Custom:** the user picks the accent color for a side, and the rest is **made from it**: the neutrals are the default side's (rose's cream in light, the near-black rose and grape share in dark), accentSoft is the accent laid over the surface at 18% (less, down to 6%, when that is what keeps the rule), and onAccent is white or ink, whichever contrasts more. If the accent misses the rule, its lightness alone moves, half a percent at a time and no further than needed, darker on light and lighter on dark. Black on light and white on dark always pass, so it always ends. A palette that fails is never stored or shown.
- **The contrast rule** (`CONTRAST_RULE`), for every preset and every custom side: text and muted 4.5:1 on bg and surface, and text on accentSoft; accent 3:1 on bg, surface and accentSoft; onAccent 3:1 on accent (it is only used for large text and glyphs); warn and danger 4.5:1 on bg, surface and accentSoft and 3:1 on line; muted 3:1 on line. Unit tests check every preset and a sweep of custom accents: every 15° of hue at six lightnesses and two saturations, plus black, white, #ffff00 and #0000ff, on both sides.
- **Text size** isn't a setting: it follows the phone's own. An iPhone web app's rem ignores Settings → Text Size, so on iOS the app measures the system body font (`font: -apple-system-body`, 17px by default), clamps the ratio to 85% to 200% and scales the root font size by it, at start and each time it comes back to the front. The last scale is kept in `localStorage` under its own key, `stash.text-scale`, and applied by a second tiny inline script before the first paint. At the default nothing is set or stored. Accent words never go under 19px, since that size is what lets the accent be 3:1.
- Every color is a CSS variable, so changing the palette updates the whole app instantly. What differs by scheme beyond the palette (a light tile with money in it is tinted, a dark one is not) is a variable too, so a forced mode wins everywhere.
- **Where the choice is stored:** appearance (mode, and a palette and a custom color for each side) lives in `localStorage` under one versioned key, `stash.appearance`, owned by the theme module, never in the Dexie `settings` row. It must be known synchronously before the first paint, which an IndexedDB read can't do. Beside the choice the app stores the theme it makes: the stylesheet and the two theme-color values. The build bakes the default theme into `index.html`, and a tiny inline script in `<head>`, with no palette logic, copies the stored theme in before the app's script runs, so there is no flash. On start the app recomputes the theme from the stored choice and rewrites it, so an update that changes a preset still lands; anything unreadable or of another version is the default. Another open tab follows through the storage event. Backup and restore (Phase 11) include it explicitly.

---

## 3. Feature list

### Must-have (from your list)
- [x] Add income → Ready to Stuff
- [x] Variable, fixed (due date) and savings (goal + date) envelopes
- [x] Budget card with a stuff button that splits money across envelopes
- [x] Tap an envelope to stuff it, add an expense or move money
- [x] + sheet with expense, move and income
- [x] Month overview with calendar, spend-free days, upcoming transactions and money in/out
- [x] Settings behind (⋯)
- [x] Customizable palette for light and dark mode
- [x] Reminders with notifications, which the phone's own Calendar sends (see section 5)
- [x] Everything stored on the device, with no server

### Recommended extras
| Feature | Why it helps |
|---|---|
| **Monthly rollover** | Unspent money carries into next month, so savings build up |
| **Targets per envelope** + **fill to targets** | Budgeting a month takes one tap |
| **"Like last month"** | Same idea, using last month's actual amounts |
| **Cover overspending** | Fixes a negative envelope from another envelope |
| **Recurring fixed bills** | Rent repeats monthly with no retyping |
| **Spend-free streak** | Motivating, and already part of the overview design |
| **Undo toast** | "Expense deleted · undo" instead of confirmation pop-ups |
| **Backup & restore (JSON)** | The only safety net when there's no server (essential) |
| **Search transactions** | "How much did I spend at Target?" |
| **Onboarding** (in, Phase 12) | Currency and money → pick starter envelopes → one save, then stuffing |
| **Starter envelope templates** | groceries, eating out, fun money, rent, phone, emergency fund |
| **Celebrations** (in, Phases 8 and 12) | Confetti when a savings goal is reached and when every envelope has what it needs this month |

### Later / maybe
- Split one transaction across envelopes
- Payee memory ("Shell" → gas)
- Yearly report
- Sinking funds (yearly bills saved monthly)
- CSV import. Banks' files differ, every row would need an envelope picked, and typing an amount is already three taps. Not worth its size yet.
- PIN lock. A PIN inside a web app adds little to the phone's own lock, and a forgotten PIN would lock away the only copy of the budget. Not without a real reason.

---

## 4. Tech stack

| Part | Choice | Why |
|---|---|---|
| Build tool | **Vite** | Fast, simple, free |
| UI | **React + TypeScript** | Large community, and the skills carry over to React Native later |
| Storage | **IndexedDB through Dexie.js** | A real database in the browser that keeps data offline |
| PWA | **vite-plugin-pwa** | Service worker + manifest (offline + installable) |
| Animation | **CSS transitions** (+ Framer Motion for sheets, optional) | Smooth bottom sheets and tab changes |
| Charts | Hand-made SVG (donut, bars) | Tiny and fully themeable |
| Fonts | Free Google Fonts: a heavy rounded display font for the logo and big numbers (e.g. *Nunito Black*), a clean sans for text, a monospace for small labels (e.g. *JetBrains Mono*) | The mix of rounded bold, clean sans and mono labels gives the friendly look of the screenshots |
| Styling | **CSS variables** + CSS modules | Instant theming |
| Hosting | **GitHub Pages** or **Netlify** (free) | Only serves the app files; never sees any data |

**Money rule:** store all amounts as **whole cents** (integers), for example `$701.42 → 70142`. That avoids floating-point bugs.

**Text style:** lowercase, friendly labels ("variable envelopes", "what was it for?"), matching the screenshots' tone.

---

## 5. Important iPhone limitations (and how to handle them)

### Notifications without a server
On iPhone, a PWA **cannot schedule a notification to fire later while the app is closed** unless a server sends a push. The plan:

1. **Add to Calendar (main approach):** every reminder and every active bill has an **"add to calendar"** button. It hands a `.ics` file (one event, floating local time, a 15-minute event, an RRULE that matches the app's repeat with short months clamped to their last day, and a VALARM for the alert) to the share sheet, where Calendar or Files takes it. If sharing is missing or fails, **"open it directly instead"** puts the file in Cache Storage and opens `/stash-budget/calendar/<id>.ics`, which the service worker serves as `text/calendar` (only while it controls the page). iPhone Calendar then sends **real notifications**. No server is involved.
2. **In-app alerts:** when the app opens, home's **needs you** card shows what is due and overdue, and, if chosen in settings, the Home Screen **badge** shows the count. The badge is set again whenever the budget changes and when the app comes back to the front; it only shows on the installed app.
3. **Optional later:** a tiny free push server (e.g. a Cloudflare Worker on a schedule) for true push notifications. It breaks the "no server" rule, so leave it out unless wanted.

**Reminder options the user can choose:** the date, the **time**, a repeat (none, weekly, every 2 weeks, monthly, yearly), how early to alert (same day, 1, 3 or 7 days before) and an optional linked envelope and amount.

### Data safety
- Data lives only in that Home Screen app. **Deleting the app deletes the data.**
- Ask the browser to keep the data permanently (`navigator.storage.persist()`), after the first save rather than at launch.
- Backup to a `.json` file (Files or iCloud Drive) and restore from it, plus a "back up your budget" row on needs you after 14 days with changes. Settings → data says whether the phone promised to keep the data (`navigator.storage.persisted()`).
- A Safari tab and the Home Screen app keep **separate** data on iPhone. Install help says so, and offers a backup to carry a tab's budget into the app.

### Other limits
- No Face ID and no vibration feedback on iOS web.
- Updates: the service worker checks for a new version whenever the app comes to the front. It takes over at once only if nobody has touched the app since it opened or came to the front; otherwise at the next return to the front. Never while a sheet is open.
- The app must be opened from the **Home Screen icon** for full-screen mode, the badge and offline use.

---

## 6. Data model (IndexedDB tables)

Code: `src/budget/` (`model.ts` for the stored shapes, `derive.ts` for every derived number). Dexie schema version 3 (version 2 added `createdOn`, version 3 the `reminders` table), client-generated string ids, and each row is the domain object itself, so a backup is a straight dump of the tables.

```ts
settings   { id: 'app', currency, weekStart,
             rollover: [{ from: '2027-01', on: false }, …],   // history, empty = on
             reminderTime: '09:00', reminderLead: 1 }         // when bills alert; defaults fill older rows
             // appearance lives in localStorage, not here (see 2e)

envelopes  { id, kind, name, emoji, order, archived, createdOn,   // createdOn: the day it was made
             monthlyTarget | null,        // kind: 'variable'
             bill, dueDay, skippedBills?, // kind: 'fixed'
             goal, goalDate }             // kind: 'savings'

movements  { id, kind, date: '2026-12-11', amount, note, recordedAt, …endpoints }

reminders  { id, title, amount | null, envelopeId | null,  // both or neither
             start: '2026-12-15', time: '09:00',
             repeat: 'none' | 'weekly' | 'biweekly' | 'monthly' | 'yearly',
             leadDays: 0 | 1 | 3 | 7, active,
             doneThrough: LocalDate | null,           // occurrences up to it are done
             createdOn }                              // nothing before it is owed
```

- **Money** is whole cents. Every stored amount is positive; the movement's kind says which way it goes.
- **Envelopes** are a union by kind, so a goal can't sit on a variable envelope. The kind is the group (no groups table) and never changes after creation. `createdOn` is set by the store; a fixed envelope's first bill is the first due date on or after it. Upgrading to schema 2 filled it from the envelope's first movement, or the upgrade day.
- **Movements** are one ledger. Each kind fixes where the money comes from and goes to:

| kind | from → to | can be scheduled |
|---|---|---|
| income | outside → ready to stuff | yes |
| stuff | ready to stuff → envelope | no |
| move | envelope → envelope or ready to stuff | no |
| expense | envelope → outside | yes |
| refund | outside → envelope | no |

- **Dates** are local calendar days (`'YYYY-MM-DD'`) and months (`'YYYY-MM'`). A movement dated after today is scheduled; nothing stores a status. `recordedAt` only orders movements on the same day.
- **Entry ids.** One stuffing writes a row per envelope with the ids `<entry>/<envelope>`, and a sheet makes its id when it opens, so a double tap or a retry writes the same rows once. A move out of Ready to Stuff is a `stuff` row with a plain id, so it never restarts "since you last stuffed".
- **One change.** Adding, editing, deleting and undoing are all `store.change({ was, now })`: these rows become those. It goes through only if the stored rows are still exactly `was`, so two tabs can't overwrite each other, and it is all or nothing. The form's live preview asks the same rules.
- **The money rule.** Income and expenses are facts: always accepted, even below zero, and the screen says what they leave short. Stuffing and moves are plans: one that would leave its source below zero, and lower than it was, is refused whole. Two tabs can't spend the same money. No change may touch an archived envelope's balance.
- **Undo** is the last change turned round. It is refused only if it would leave a source below zero and below what it held just before that change. An edit keeps the entry's `recordedAt`, so it keeps its place.
- **Paying a bill** writes one expense with the id `pay:<envelope>:<month>`, so tapping pay twice pays once. This month's is dated today, last month's on its due day. The row can be edited like any other; if it was moved to another month or envelope, paying again writes `pay:<envelope>:<month>:2` beside it.
- **Reminders** are their own rows; bills are not stored as reminders but derived from fixed envelopes, so editing a bill never leaves a stale reminder. Occurrences are anchored to `start` and clamped in short months (the 31st is the 30th in April and the 31st again in May). **Done** moves `doneThrough` forward. **Pay** writes one expense with the id `remind:<reminder>:<occurrence>`, so a double tap pays once and undoing the payment makes it owed again. A backup carries the reminders; a schema 2 backup restores with none.
- **A bill that wasn't owed** is a month in the fixed envelope's optional `skippedBills`. Older data simply has none, so the schema stays 2. An edit to the bill keeps it, and never makes last month's settled bill look unpaid.
- **Backup marks** (Phase 11): the settings row also keeps `lastBackupAt` (the `exportedAt` of the last backup handed over, or of the file restored) and `changedAt` (stamped by every write except a restore, a backup and delete everything). They are about this phone, so they are never in a backup file. No schema change: older rows simply have neither.
- **A backup file** is the tables plus `app: "stash"`, `format: "stash-backup"`, `schema`, the version, `exportedAt` and the look (`stash.appearance`), pretty-printed. A restore checks every row with the store's own checks first, accepts schema 2 and 3, and writes all tables in one transaction; undo puts back what was there, look included.

**Derived values** are calculated from `(data, today)`, never stored, so they can't drift:
- `readyToStuff` = income − stuffing + moves back to ready + leftovers returned at month start. It can go negative.
- `envelope balance` = carried in + stuffed + moved in + refunds − moved out − spent, over movements dated up to today.
- **Rollover** (on by default): leftovers carry into next month, negative ones too. With rollover off, on the 1st a variable envelope's positive leftover returns to Ready to Stuff; an overspent one keeps its negative balance. Fixed and savings envelopes always carry. The setting is a history, so turning it off in March never changes January.
- `spentSinceLastStuff` = expenses recorded after the latest stuff, split by envelope kind for the stacked bar.
- `missed` = last month's bill, if it was owed and is neither paid nor skipped. It stays owed: `needed`, funded and the quick fills count it on top of this month's.
- `needed` = what an envelope still needs this month: its target, bill or monthly savings, less what was put in (added − moved out). Tiles, the stuff sheet and the quick fills all read this one number.
- `latest` = the newest entry if it was recorded today: what undo takes back after a reload. Until then undo remembers the last change itself.
- `history(pot?)` = every entry, or those that touch one envelope or Ready to Stuff, by day, with scheduled ones apart.
- `isSpendFree(day)` = a finished day, on or after the first movement, with no expense from a variable envelope.
- `moneyIn` / `moneyOut` = income + refunds / expenses dated in the month, up to today.
- `savingsNeededPerMonth` = ⌈(goal − balance at month start) ÷ months left⌉, counting this month up to but not including the goal month, at least one, so the goal month asks for all that is left. $5,000 by Jun 11 seen in December is $833.34/mo. Once the goal date has passed it is 0, so `needed` is 0 and fill to targets gives nothing, while `room` is still the rest of the goal.
- A goal's pace is the first that holds: overspent, reached (balance ≥ goal), date passed (goal date before today), on pace (`needed` is 0), needs.
- `month(m)` = all that the overview shows of a month: its days with their bills and entries, and the four values below. `monthRange` = the months it can show.
- `upcoming` = the month's scheduled movements, plus each fixed envelope's unpaid bill on its due day (clamped to short months), overdue once the day has passed, starting from its first bill month. Last month has only its missed bill, older months nothing.
- `spending` = the month's expenses by envelope, biggest first, adding up to `moneyOut`.
- `monthBefore` = what was spent in the month before, up to the same day while the shown month is this one.
- `billStatus` = paid (this month's bill is spent) › overdue (due date passed) › funded (balance covers what's owed) › upcoming.
- `reminders` = each reminder's state: settled through the later of `doneThrough` and its latest paid occurrence; `next`, the first occurrence after that on or after `start` and `createdOn`; and `shown`, the latest owed occurrence up to today (missed ones fold into it), else the next once its alert day (`next` − `leadDays`) has come. Inactive ones show nothing; a one-time reminder once settled is done.
- `needsYou` = the shown reminders and last month's and this month's unpaid bills from their alert day (due − `reminderLead`) or overdue, overdue first, then by date, bills before reminders, then by name. Its length is the badge.
- `archivePlan(id)` = whether an envelope can be archived and how much it returns to Ready to Stuff.

---

## 7. Build phases (step by step)

Each phase ends with something that runs on a phone. Phase 5 was built before Phase 4: an app that can't be given money has nothing to spend.

### Phase 0: Project setup
- Install Node.js; create a Vite + React + TypeScript project; push it to GitHub; automatic deploys to GitHub Pages or Netlify.
- ✅ **Done when:** a "hello" page opens on the iPhone from a real URL.

### Phase 1: App shell & theme system
- Header (name + ⋯), floating pill tab bar with the + button, switching between the Envelopes and Overview screens.
- CSS-variable theme with **light and dark** modes and 2 presets (rose and grape); the fonts loaded.
- Safe areas, mobile sizing, content scrolling under the tab bar.
- ✅ **Done when:** it looks and feels like the screenshots' frame on your phone, in both light and dark mode.

### Phase 2: Data layer
- Dexie tables, money helpers (cents ↔ "$1,234.56"), and the derived-value functions above, with unit tests (Vitest).
- Seed data matching the screenshots, for development: open `/stash-budget/?seed` on the dev server. Ready to Stuff reads $611.08 rather than the screenshot's $2,000.00, because $2,000 of income can't also fund $1,388.92 of envelopes.
- ✅ **Done when:** the tests pass, including an IndexedDB write → close → reopen round trip; the app opens its database in WebKit online and offline; and the production bundle contains no seed. Phase 2 has no screen that saves data, so "survives a reload" through the UI is proven in Phase 3.

### Phase 3: Envelopes screen
- Group sections with totals; variable and fixed tiles in 2 columns; full-width savings tiles; progress bars; empty, low and overspent states.
- Create and edit an envelope (kind, emoji, name, target, bill amount and due day, goal and date); reorder; archive.
- ✅ **Done when:** you can rebuild the screenshot's envelope list in the app, and a new envelope is still there after a reload. Proven by the verify-stash `envelopes` journey in WebKit, light and dark: it builds the list through starters, add tiles and the form, edits, arranges, archives and brings back, reloads, watches a second tab follow, and moves the clock so a bill turns overdue. Amounts there stay $0.00. Phase 5's `stuffing` journey shows funded bills and savings progress; Phase 4's `spending` journey shows overspent and paid; low and goal reached are proven by unit and render tests.

### Phase 4: Spending & moving money (after Phase 5)
- Expense and move join the + sheet, which Phase 5 built for income: segmented control, envelope picker with a live balance bar, the last envelope remembered. Future-dated expenses → scheduled.
- The envelope sheet gets expense, move, its history and **cover overspending**.
- Every entry can be edited or deleted, a whole stuffing too, and every change undone.
- The transaction list on the overview tab, and the breakdown behind the card's amount.
- ✅ **Done when:** you can log real spending in a few taps, and money flows income → card → envelopes → expenses with every number adding up. Proven by the verify-stash `spending`, `moving` and `transactions` journeys in WebKit, light and dark: after each step Ready to Stuff plus the group totals equal income less expenses. They count the taps for a first and a repeat expense, schedule one and let its day come, overspend and cover it from ready, from another envelope and in two parts, move money every way, edit, delete and undo each kind of entry, double tap every save, and race an edit against a delete from two tabs. Refunds have no screen yet, so editing one is proven by unit tests only, as is the property that no sequence of changes loses a cent.

### Phase 5: Budget card, income & stuffing (built before Phase 4)
- Budget card (Ready to Stuff, + income, stuff, income on its way, spent since last stuffed with the stacked bar, undo for the latest save).
- Add income: the full-screen sheet with a big amount, custom keypad, date chip and note; future dates → scheduled.
- Stuff sheet with live remaining, **fill to targets**, **like last month**, **split evenly**; the envelope sheet's **stuff** button.
- ✅ **Done when:** money flows income → card → envelopes and every number adds up. Proven by the verify-stash `income` and `stuffing` journeys in WebKit, light and dark: they add income for today, the past and a coming day, stuff by hand and with each quick fill, run short and over, undo, double tap every save, race two tabs, and check that the card, group headers and tiles add up to what came in. The bar's spent part is shown by Phase 4's `spending` journey.

### Phase 6: Months & rollover
- Month logic, rollover of leftovers, recurring fixed bills resetting each month.
- Last month's unpaid bill, **mark paid**, the new month's line on the budget card, the rollover switch, and midnight with the app open.
- ✅ **Done when:** January shows December's leftovers and the new rent due date. Proven by the verify-stash `months` journey in WebKit, light and dark: December's balances carry over midnight with the app open, a half-typed sheet survives it, December's unpaid rent is paid, skipped and undone, rollover is switched off, seen on the 1st and switched on again, and everything adds up after months away.

### Phase 7: Overview screen
- Month switcher, calendar grid with spend-free ✓, scheduled • and today markers.
- Spend-free and upcoming stat cards (expandable), money in/out totals, selected-day panel with **pay**.
- Donut by envelope, savings progress, vs last month.
- ✅ **Done when:** the overview matches the screenshot and tapping days works. Proven by the verify-stash `calendar` journey in WebKit, light and dark: marks and figures against numbers worked by hand, months by arrow and swipe, adding on a past and a coming day, editing from a day and coming back to it, paying and undoing from the card and the panel with every pay double tapped, last month's missed bill, midnight on the 31st, a reload, an iPhone's insets and a 320px screen. In WebKit the swipe is a mouse drag; the same journey in Chromium uses real touches.

### Phase 8: Savings envelopes
- Goal progress, "needs $X/mo", celebration at 100%, savings included in fill to targets.
- A goal past its date: no pace, how far short it is, and **set a new date**.
- ✅ **Done when:** the emergency fund tile shows correct progress and pace. Proven by the verify-stash `savings` journey in WebKit, light and dark: the pace before, during and after this month's share, fill to targets with savings in it, a goal reached by a stuffing (confetti and words once) and undone (nothing), reached by a move, with reduced motion (words only) and from another tab (nothing here), a reload, the goal date passing with money short, and a new date.

### Phase 9: Settings & custom palettes
- Settings sheet behind ⋯; appearance with all presets, a custom accent color for each mode with generated shades, contrast check and live preview.
- Currency, week start. (The rollover switch came with Phase 6.)
- ✅ **Done when:** picking a color changes the whole app instantly and stays after a restart. Proven by the verify-stash `appearance` journey in WebKit, light and dark: each mode with the phone set the other way, every preset on both sides (logo, +, pill, background and theme-color), a custom accent that has to move and one that doesn't, the preview of the side not on screen, a second tab following, a reload, offline, a full browser restart, and the first paint with the app's script blocked; then currency (symbol only, nothing re-valued) and week start (the calendar at once), arrange envelopes from settings, and a 320px screen. The `color-scheme` journey keeps proving the defaults.

### Phase 10: Reminders
- Reminder form (what, amount and envelope, first date, time, repeat, alert) with the schedule in words; fixed envelopes alert from the bills settings without a stored reminder.
- **Needs you** on home, reminders on overview's days and in upcoming, the reminders sheet, **pay** → expense and **done**, each with undo.
- **Add to calendar** (.ics) by the share sheet or the service worker's cache, and the Home Screen badge as a setting.
- ✅ **Done when:** the phone bill reminder shows up as a real iPhone Calendar alert. Proven in code by unit tests of the occurrences (short months, Feb 29, every 2 weeks), the alert days, needs you's order and the .ics (golden files, folding, escaping, and an RRULE expander that matches the app's dates for a year), and by the verify-stash `reminders` journey in WebKit, light and dark: making a monthly reminder, its file through a stubbed share sheet, a reload, its alert day, pay and undo, done and undo, a bill following the alert setting, overview's day, delete and undo, the file served from the cache, the badge granted, denied and missing, and 320px. The `storage` journey proves schema 3. The Calendar alert itself needs a real iPhone.

### Phase 11: PWA install, offline & backup
- Manifest (id and scope `/stash-budget/`), PNG icons drawn from `public/icon.svg` by `scripts/icons.mjs` (192, 512, a maskable 512, and an opaque 180 apple-touch-icon), splash screens for 8 iPhone sizes in light and dark, and a service worker that precaches the app, its fonts and its icons (not the splash screens: each phone uses one). The status bar stays `default`, which takes the theme-color: black-translucent's white clock disappears on the light palettes.
- Updates wait for a safe moment instead of reloading under someone.
- Install help on home in a Safari tab and in settings → about.
- Backup and restore as JSON with undo, the files it refuses, what the phone promised about keeping data, the backup nudge, and delete everything. CSV import and PIN lock moved to later / maybe.
- ✅ **Done when:** it works in airplane mode and a backup restores perfectly. Proven in code by unit tests of the backup file and every reason a file is refused (row checks, schemas 2 and 3, a round trip through the store), the backup status and nudge days, install detection from user agents, and the update moments; and by verify-stash journeys in WebKit, light and dark: `backup` (a file through a stubbed share sheet, restore through the real file input, undo, four refused files, the nudge on day 14 and later, delete everything, 320px), `install` (the card in a Safari tab, not now for 14 days, none when installed, the install prompt elsewhere, about, and every icon and splash screen at its size), `update` (a second build deployed under the preview waits through an open sheet, then takes over), and `pwa-offline` (from a cold start offline: income, stuffing, an expense, a backup file, a reload). Adding to the Home Screen, the splash at launch, saving to and restoring from Files, and whether iOS grants persistence need a real iPhone.

### Phase 12: Polish & sharing
- Polish only: no money rule and no stored shape changed (schema 3).
- First-time setup and the fully stuffed month (section 2a), share stash and the phone's text size (section 2e).
- Motion: a sheet rises from the page and slides away, a tab fades in, a new tile settles. Transform and opacity only, 250ms at most, nothing waits for it, and reduced motion turns it all off. A closing sheet is gone at once; what is seen leaving is an inert copy. The undo line and the tiles' press already felt right and stayed.
- Accessibility: every control named in words (emoji choices included), 44px targets, headings in order, focus into a sheet and back, Escape, and no status by color alone (a ring on what is picked, a diamond for an overdue day). At 200% text on a 390px and a 320px screen nothing is cut off, overlaps or scrolls sideways. Exceptions: the calendar's days are 37px wide on a 320px screen, and its numbers, the tab bar's words, the add sheet's switch, sheet titles and big amounts stop growing at what fits.
- Install: "on newer iphones it's behind ⋯" and "scroll down" in the steps, "install it" at the top of the README, and [docs/IPHONE-CHECKLIST.md](IPHONE-CHECKLIST.md), ten minutes for someone who isn't a developer.
- ✅ **Done when:** your friend installs it and sets up a budget without help. Proven in code by unit tests of the setup form, the region's currency, the one-transaction save (twice, not empty, a bad row), the full month (every save that does and doesn't reach it), the text scale and its boot script, and the shared address; and by verify-stash journeys in WebKit, light and dark: `setup` (every main button double tapped, back, leaving halfway, no money, a backup instead, another tab first, 320px, and on to a fully stuffed month with and without motion) and `a11y` (both tabs, every sheet and view, at the default size and at 200% on 390px and 320px). The rest needs a real iPhone: the checklist, and the friend.

---

## 8. UX principles to stick to
1. **Big number first:** every screen leads with the number that matters most.
2. **Two taps to log an expense:** + → amount → done (the last envelope is remembered).
3. **Never a dead end:** every empty screen says what to do next.
4. **Forgiving:** undo instead of "are you sure?" (except for deleting everything).
5. **Thumb zone:** main actions sit in the bottom half (tab bar, keypad, sheet buttons).
6. **Color plus text:** status always has words too ("overspent", "due dec 18").
7. **Calm, friendly tone:** lowercase labels, soft rounded cards, one accent color.

---

## 9. Open questions
- Should the budget follow calendar months or paychecks (e.g. every 2 weeks)? Assumed: calendar months, plus the "since you last stuffed" view for paycheck-style budgeting.
- Single currency only? Assumed: yes.
- Should a **credit card** envelope be special? The screenshot uses a variable envelope for it, which works as "money set aside to pay the card". Assumed: no special handling.
- Should paying a bill or adding to savings break a spend-free day? Assumed: no, only variable-envelope expenses do, and today only counts once it's over.
- When money is short, who gets it first? Assumed: bills by due date, then variable, then savings.
- How long should undo last? Assumed: until midnight. Anything older can be edited or deleted from its list.
- Should spending more than an envelope holds be stopped? Assumed: no. It happened, so it is recorded, shown in red and offered to be covered.
- Can a move be dated ahead? Assumed: no, only income and expenses.
- With rollover off, should a fixed envelope's surplus also return to Ready to Stuff once the bill is paid? Decided: no, fixed and savings always carry, and the switch says so.
- Currencies with no decimals (JPY, KRW)? Assumed: not offered, so a currency change never reinterprets stored cents.
