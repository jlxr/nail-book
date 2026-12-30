# Nail Book

A small iPhone home-screen app for a solo nail tech: type a visit the way you'd type it in Notes, tap the circle when the client pays, and see who owes and what came in this month.

- **Add:** `ava nails jan 12 6pm` (a booking) or `ava nails dec 11 105` (a visit and its price). A time and a price can both go on one line.
- **Paid:** tap the circle. A past visit with no tick shows under **Owes**.
- **Change or delete:** tap the visit.
- **Import:** paste the lines from a note; check the ticks before adding.
- **Backup:** saves a file to Files or iCloud Drive; **Restore** brings it back.

## Privacy

All visits are kept only in the phone's own storage for this app. There is no server, no account, no analytics and no outside requests (the page's security policy blocks them). This repository holds only the app's code; no client data is ever stored here. Deleting the app from the Home Screen deletes its visits, so keep a backup.

## Files

`index.html`, `styles.css`, `parse.js` (reads a typed line), `model.js` (groups and totals), `app.js` (the screen), `sw.js` (works offline), `manifest.webmanifest` and `icons/`.

## Tests

`node tests/test.js` (made-up names only).
