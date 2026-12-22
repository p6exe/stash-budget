# Backup & restore

Everything Stash knows lives in this phone's browser storage, so settings → **data** is how it leaves and comes back. **back up now** makes `stash-backup-YYYY-MM-DD.json`, a pretty-printed file with the budget, its settings, the look and the version, and gives it to the share sheet with the hint `save to files or icloud drive` (or downloads it where there is no share sheet). Under it, one line says `never backed up`, `last backup dec 20, 2026` or `changed since your last backup`. **restore from a backup** opens the file picker. A file it can restore opens a sheet that says what is in it and that it replaces everything on this phone, with **replace with backup** and **cancel**. After a restore, home says `restored · undo` until the app closes or something new is saved. A file it can't restore says why, and nothing changes. When there is data and no backup, or none for 14 days with saves since, the needs-you card ends with `back up your budget` and its **back up** and **later** chips (later is 3 days). **delete everything** asks first, offers **back up first**, and leaves a first launch.

## Sub-features

- `backup-file` the shared file: its name, type, shape and what it leaves out (what this phone knows about backups).
- `backup-status` the line under back up now.
- `restore-preview` the restore sheet and its counts.
- `restore-undo` the line on home, and undo putting back the budget and the look.
- `restore-refusals` not JSON, not a stash backup, from a newer stash, damaged (naming the part and row).
- `backup-nudge` the needs-you row, 14 days after, and later.
- `delete-everything` the confirm, back up first, and the first launch after.

## How to get to it (user POV)

- ⋯ settings, **data**: back up now, restore from a backup, whether the browser has promised to keep the data, delete everything.
- Home: `restored · undo` above the budget card after a restore; `back up your budget` at the end of the needs-you card.

## Driving it with verify-stash

Preconditions:

- Baseline preconditions from the README on a preview instance. The journey stubs `navigator.share` to keep each file's name, type and text. The clock starts on Dec 20, 2026.

- **Back up.** Run `npm run verify -s -- run .claude/skills/verify-stash/journeys/backup.mjs`. With groceries ($300) and phone bill ($12.50, due the 28th) stuffed from $500, needs you says `back up your budget`, `never backed up`. With ocean (light) and mint (dark) chosen, back up now hands over `stash-backup-2026-12-20.json` (`application/json`), beginning `"app": "stash"`, `"format": "stash-backup"`, `"schema": 3`, with 2 envelopes, 3 rows of entries, no reminders, the look and the version, and no `lastBackupAt` or `changedAt`. Data says `last backup dec 20, 2026` and the nudge is gone.
- **Restore and undo.** After spending $40 and picking sunset, data says `changed since your last backup`. The file through the real file input opens `restore from a backup` with `backup from dec 20, 2026 at 12:0x pm: 2 envelopes, 2 entries, no reminders. it replaces everything on this phone.` and `its colors come too.` Cancel goes back to settings. A double tap on replace with backup restores once: groceries $300.00, ocean. Home says `restored` with undo, which brings back $260.00 and sunset. Restored again and reloaded, it stays, the undo line is gone, and data says `last backup dec 20, 2026`.
- **Refusals.** A file with a negative amount: `that backup is damaged in its entries (entry 2), so it can't be restored. nothing changed.` `{"hello":"world"}`: `that file isn't a stash backup. nothing changed.` Schema 4: `that backup is from a newer stash. update stash first, then restore it. nothing changed.` Cut-off JSON: `that file can't be read. stash backups are .json files. nothing changed.` None opens a sheet.
- **Nudge.** A save on Dec 21 asks nothing, nor does Jan 2. Jan 3 says `last one 14 days ago`. Later hides it through a reload; Jan 6 says `last one 17 days ago`.
- **Delete everything.** At 320px the confirm says `this deletes every envelope, entry and reminder on this phone. it can't be undone.` Back up first shares a file and the confirm says `last backup jan 6, 2027`. Delete everything shows `no envelopes yet`, clears `stash.appearance` and `stash.backup-later`, and after a reload data says `never backed up` with rose chosen.
- **Proof.** `01-nudge-never.png` to `13-deleted.png`, with 320px shots of home, data, the restore sheet and the delete sheet; `restore-sheet.aria.txt`, `delete-sheet.aria.txt`; the shared file's start in `steps.log`.

## Gotchas

- The file input is real: `setInputFiles` on the label `restore from a backup`. The files are written to a temp folder first.
- The phone bill comes due during the nudge checks, so count the nudge row, not the needs-you card.
- Saving to Files and picking from Files on an iPhone can't be driven here; the share sheet and file picker are where the journey stops.
