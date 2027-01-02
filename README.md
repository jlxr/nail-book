# Nail Book

A small iPhone home-screen app for a solo nail tech: type a visit the way you'd type it in Notes, tap the circle when the client pays, and see who owes, what's coming this week and what came in this month.

- **Add:** `ava nails jan 12 6pm deposit sent` (a booking) or `ava removal dec 11 40` (a visit and its price). A live preview shows how the line will read before it's added. The price, the time and the deposit each go to their own spot on the row.
- **Paid:** tap the circle. A past visit with no tick shows under **Owes** (no shows and service exchanges never owe).
- **Book tab:** Owes, Today, This week, Upcoming, Earlier this month, and older months folded under Earlier.
- **Calendar tab:** a month grid with a dot per visit (booked, paid, owes, no show or trade); tap a day to see it or add a visit on that day.
- **Change or delete:** tap the visit. The sheet opens at the top with the preview above the box, so it stays in view above the keyboard.
- **Import:** paste the whole note. Years come from the note's order (newest first, bookings at the top), lines after the hashtags are left out, repeated lines are dropped, and lines already in the book are skipped.
- **Backups:** a copy is kept on the phone after every change (the newest 12, under ⋯ > Earlier copies). A web app on iPhone can't save a file without a tap, so once a week after changes a banner offers **Save copy** (Files or iCloud Drive). **Restore** brings a file back.

## Saved data

Visits are kept in the phone's own storage for this site under `nailbook.v2`. The first version's `nailbook.v1` is left untouched; on first open the new version reads it, re-reads each line, fixes import years from the import's order, and offers Undo.

## Updates

Updates load by themselves: each time Nail Book comes to the front it asks the site which version is live (`version.json`) and, if it's newer, reloads, unless she's typing or a sheet is open, in which case it waits for the next open. A small "Nail Book updated" note shows after. The service worker checks every file with the site while online and uses the phone's copy offline. Before a new version first runs, a copy of the book is kept under Menu > Earlier copies ("Before an app update"). Her visits stay in the phone's storage, which updates never touch.

To publish: `node tools/bump-version.js` (sets one version in `app.js`, `sw.js`, `version.json` and the `?v=` links in `index.html`), `node tests/test.js`, then push to `main`.

**Never change** the app's name, `apple-touch-icon` or manifest icon addresses (`?v=3`), manifest `id`, `start_url` or `scope`, or the site address. An iPhone saves the name and icon when the app is added and never reads them again, and a new address is a different app with empty storage. Changing any of them is the one thing that would need removing and re-adding the app (Save a copy to Files first, then Restore). The tests check these.

## Privacy

There is no server, no account, no analytics and no outside requests (the page's security policy blocks them). This repository holds only the app's code; no client data is ever stored here. Deleting the app from the Home Screen deletes its visits, so keep a copy in Files.

## Files

`index.html`, `styles.css`, `parse.js` (reads a typed line or a whole note), `model.js` (sections, calendar, totals, moving old data forward), `app.js` (the screen), `sw.js` (works offline, checks for fresh files when online), `version.json` (the live version), `tools/bump-version.js`, `manifest.webmanifest` and `icons/`.

## Tests

`node tests/test.js` (made-up names only).
