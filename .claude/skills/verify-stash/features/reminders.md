# Reminders

A reminder is something to remember on a date, once or on a repeat (weekly, every 2 weeks, monthly, yearly), at a time, with an alert on the day or 1, 3 or 7 days before. With an amount and an envelope it can be paid, which spends the amount from that envelope today. Bills are not reminders: every active fixed envelope alerts from its due date less the "alert for bills" setting. From its alert day until it is paid or marked done, a reminder is on home's "needs you" card, and so is a bill. Overdue ones come first and say "2 days late". The card is gone when nothing needs you. Missed repeats fold into the latest one, so a monthly reminder is never on the card twice. Reminders also show on overview: a dot on their day, a row in the day's panel, and a count in upcoming. "add to calendar" makes an .ics whose repeat and alert match the app's, and gives it to the share sheet. "open it directly instead" serves it from the service worker's cache at `/stash-budget/calendar/<id>.ics`. The "app icon count" switch puts the number of things that need you on the installed app's icon.

## Sub-features

- `needs-you` the home card: its rows, pay and done chips, undo lines, and "all reminders".
- `reminder-form` new and edit: what, amount, from envelope, first date, time, repeat and alert, with the schedule in words. Edit adds an "on" switch, add to calendar and delete. After saving a new one, the sheet offers add to calendar at once.
- `reminders-sheet` from settings or the card: "bills", "your reminders" and "done", each row with its next date and schedule.
- `reminder-pay` pay spends from the envelope once per occurrence, with the shared undo line. Done marks the occurrence done, with an undo line of its own that also covers delete.
- `bill-alerts` the "alert time for bills" and "alert for bills" settings, which decide when bills come onto the card and the time and alarm in a bill's calendar file.
- `add-to-calendar` the share sheet path, and the cached-file path for when sharing is missing or fails.
- `icon-count` the badge switch: granted, denied or not there.

## How to get to it (user POV)

- Home: the "needs you" card under the budget card, while something needs you.
- ⋯ settings, "reminders": `alert time for bills`, `alert for bills`, `app icon count` and `all reminders`, which opens the reminders sheet. `+ new reminder` is at its top.
- A reminder's row opens its edit form. A bill's row opens the envelope sheet, which has `add to calendar` for an active bill.
- Overview: a day with a reminder, and the upcoming card.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README, on a preview instance (the journey sets `meta.mode = 'preview'`, because the cached file needs the service worker).
- The journey stubs `navigator.share` to keep what it is given, and stubs `navigator.setAppBadge`, `clearAppBadge` and `Notification` to record the count and answer the permission. It makes groceries ($300) and phone bill ($12.50 due the 18th), adds $500 and stuffs both, with the clock on Dec 10, 2026.

- **Make one.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/reminders.mjs`. The reminders sheet lists phone bill with `the 18th of each month · alert 1 day before at 9:00 am`. A new "car insurance", $40 from groceries, first Dec 15, monthly, 1 day before, reads `every month on the 15th at 9:00 am, alert 1 day before`. A double tap on save makes one. The saved sheet's `add to calendar` hands the share sheet `stash-car-insurance.ics` (text/calendar) with `DTSTART:20261215T090000`, `RRULE:FREQ=MONTHLY`, `TRIGGER:-P1D`, `SUMMARY:car insurance` and `DURATION:PT15M`, and no line over 75 octets. It survives a reload.
- **Pay and done.** On Dec 14 the card reads `car insurance, $40.00, due tomorrow`. Pay takes groceries to $260.00 and offers `undo: spent $40.00 from groceries`. Undo brings it back. Done says `car insurance marked done` and keeps the card for `undo: car insurance marked done`, and undo brings the row back.
- **Bills.** On Dec 17 the card has the reminder `2 days late` and `phone bill, $12.50, due tomorrow`. "on the day" takes the bill off, and "3 days before" with 07:30 brings it back, also after a reload. The bill's `add to calendar` gives `stash-phone-bill-bill.ics` with `SUMMARY:phone bill bill`, `DTSTART:20261218T073000` and `TRIGGER:-P3D`.
- **Overview.** Dec 15's label ends in `car insurance late` and has the late dot. Upcoming counts 2. The day's panel has pay and done, and done there is undone from the line over the tab bar.
- **Delete.** The edit form's delete leaves `car insurance deleted` with an undo in the sheet, which brings it back.
- **Cached file.** With the service worker in control, `open it directly instead` goes to `/stash-budget/calendar/<uuid>.ics`. Fetching it answers `text/calendar; charset=utf-8` with the event. A calendar url that was never made is not answered by the app shell.
- **Icon count.** Granted: the switch turns on, says `the icon shows how many things need you.`, and the icon shows 2. After a reload it is set again. Paying the bill makes it 1, and marking the reminder done clears it. Denied: the switch stays off with `notifications are off for stash in your phone's settings.` and nothing reaches the icon. Not there: the switch is disabled with `add stash to your home screen to show a count on its icon.`
- **320px.** Nothing is wider than 320px and every button in the card is at least 44px tall.
- **Proof.** `reminders-sheet`, `needs-you` and `settings` `.aria.txt` files. Screenshots `01-reminders-sheet.png` through `14-badge-granted.png`, plus `badge-denied.png` and `badge-unsupported.png`. Run again with `--color-scheme dark`.

## Gotchas

- A bill alerts only while it is payable, which is last month's and this month's. A bill due on the 2nd can't alert on the 30th before, and comes onto the card on the 1st.
- The "open it directly" link is there only while a service worker controls the page. That is never true on a dev instance, so it is preview only.
- Playwright reports the cached file as a download, because WebKit on a desktop doesn't open .ics. The journey reads the url from the download and fetches it. What iOS does with it (Calendar's "add all") can't be seen here.
- The badge stubs are prototype-free: WebKit on a desktop has no `setAppBadge`, so the "not there" case deletes nothing real. Notification permission is kept in localStorage by the stub so a reload remembers it, as a phone would.
- Pin the clock with `driveApp(…, '2026-12-10T12:00:00')` and move it with `app.goTo` and a reload, never by waiting.
