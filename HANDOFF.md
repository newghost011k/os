# Maintenance handoff

Current release is v1. Windows Design A replaces only the presentation layer. The phone app uses manual JSON transfer. Keep v2 on hold until separately authorised. Its spec is a design document.

- Windows entry point: windows/bar.pyw. island.py draws the pill and sends Windows media keys. model.py validates, merges and atomically replaces local files. migration.py reads the Work and Courses sheets of an optional workbook. An empty migration leaves the flag available.
- Phone entry point: phone/index.html. app.js handles browser storage and update checks. model.js defines merge and backup rules. sw.js caches the static files separately from tasks.
- Both clients use schema version 1. Preserve id, rev, updated (UTC milliseconds), course, title, due, done and deleted. Keep tombstones. Test both clients together before changing the format.
- Keep local data and backup files outside Git. Use fake fixtures only. The ignore file permits a short list of paths. Review new files explicitly before expanding it.
- See README.md for setup, test commands and recovery. Check TEST_REPORT.md before release. Pending device checks include playback, dragging, opacity and Android offline transfer.

## Current maintenance rules

- The repository is public. Keep the same phone origin, directory and browser profile. Run the Node suite after changing assets and copy the ID printed by the release test into sw.js when it changes. Rerun both suites. Publish all phone files together, with sw.js last for manual uploads. An incomplete installation leaves the previous worker available. On the first upgrade, open online and reopen after activation. Later releases check on resume and reconnect and announce when ready. Avoid clearing site storage.
- Windows Undo covers the last local completion in this running session. It saves a new revision using the same ID. A superseding imported revision invalidates Undo. A failed undo save can be retried. The sync format is unchanged.
- Phone imports and restores save a recovery copy before writing state. Only after a successful state write are backups trimmed to the latest ten. A failed state write rolls back its pending backup. On quota errors, export first, free space and retry. Preserve existing site data.
- Source ab26c03 passed 11 Python and 10 Node tests locally. See TEST_REPORT.md for separate browser checks and remaining device checks.
