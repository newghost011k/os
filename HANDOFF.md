# Maintenance handoff

Current release is v1. Windows Design A replaces only the presentation layer. The phone app uses manual JSON transfer. Keep v2 on hold until separately authorised. Its spec is a design document.

- Windows entry point: windows/bar.pyw. island.py draws the pill and sends Windows media keys. model.py validates, merges and atomically replaces local files. migration.py reads the Work and Courses sheets of an optional workbook. An empty migration leaves the flag available.
- Phone entry point: phone/index.html. app.js handles browser storage and backups, model.js defines matching merge rules, and sw.js caches static resources. Bump the cache version after asset changes.
- Both clients use schema version 1. Preserve id, rev, updated (UTC milliseconds), course, title, due, done and deleted. Keep tombstones. Test both clients together before changing the format.
- Keep local data and backup files outside Git. Use fake fixtures only. The ignore file permits a short list of paths. Review new files explicitly before expanding it.
- See README.md for setup, test commands and recovery. Check TEST_REPORT.md before release. Record the real Actions outcome separately after a private push. Pending device checks include playback, dragging, opacity and Android offline transfer.

Local release baseline: 8 Python tests and 5 Node tests passed against 1eb7d47. See TEST_REPORT.md for outstanding checks. The first private push requires file-list approval and a verified writable private destination.
