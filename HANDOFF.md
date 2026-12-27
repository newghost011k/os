# Maintenance handoff

Current release is v1. Windows Design A replaces only the presentation layer. The phone app uses manual JSON transfer. Use v2 for development only. Never merge or deploy v2 until the owner has tested it and explicitly approves. The final checkpoint below gives the next action. Keep v1 authoritative and use synthetic fixtures until cloud isolation and restore tests pass.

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

## Publish the phone app

The GitHub Pages address is [College tasks](https://newghost011k.github.io/os/). The site uses the same repository as the source. The owner must select **Settings → Pages → Build and deployment → Source → GitHub Actions** once. For a first deployment or a retry, open **Actions → Publish phone app → Run workflow**, select **main**, then click **Run workflow**.

1. Edit the app under phone/. Run the Node test command above and update the service worker cache ID if prompted. Rerun the tests.
2. Push the reviewed phone changes to main. The Pages workflow tests the phone app and publishes only the eight named assets from phone/ directly at the site root. If the asset list changes, review the workflow allowlist and the service worker cache list together.
3. Check the deployment job in Actions. Open the HTTPS address online, wait for offline readiness and reopen after activation. Check an example task survives an offline restart. Keep the site address and browser profile stable. Export from the old address before moving to a different URL and import at the new address if needed.


### Stage 1 — Verify the current Windows editor and offline release

11 Python and 10 JS tests passed. Run python tests/windows_smoke.py in the checkout on Windows to exercise a mapped bar and editor with temporary synthetic tasks. Add, edit, completion, Undo, opacity and minimize/restore passed. Live Edge HTTPS checks passed for all eight files and offline reopening. Physical Motorola, actual playback and any newer UI ZIP are UNVERIFIED. No newer attachment was available. Next build isolated storage, migration and account sync under v2/.

### Stage 2 — Isolate local workspaces and add Supabase sync scaffolding

Run py v2/desktop.py for the v2 bar and local workspace. See v2/SETUP.md before enabling cloud. Four v2 Node tests passed. On Windows, temporary SQLite and Tk plus Edge passed synthetic tasks, marks, attendance and completion/undo. Standalone mobile-width Edge passed offline reopening. PostgreSQL 19 with mock auth passed isolation.sql. Real account isolation, cloud sync, phone install, Windows credential protection and personal cutover are UNVERIFIED. Uses one records table per project with per-owner RLS and kinds. No real migration performed. Next add task details, routines, attendance forecasts and portfolio.

### Stage 3 — Add task details, scheduling, attendance scenarios and portfolio capture

Six v2 Node tests and local desktop plus offline mobile-width Edge passed. Fixed the Tk edit adapter rejecting extra bundle fields. The retry test now waits for the subtask save before completion and checks the advanced reminder date. Repeats create one next occurrence. Reminders are in Today while open. Use distinct term/course labels. Resolve overlapping daily totals before forecasting. Next implement independent practice and goal review.

### Stage 4 — Add weekly actions and evidence-based retry practice

Seven Node tests and both browser paths passed. Tested creating a goal, asking for one hint, logging a practice attempt and scheduling a smaller action. Progress uses self-attested passes with evidence, a two-day interval and zero app hints. It cannot verify external assistance. Next add explicit copy-only AI prompts and reviewed task drafts.

### Stage 5 — Prepare portable prompts and require individual draft approval

Eight Node tests and desktop and standalone Edge passed. Tested clipboard copy and approving one of two synthetic notice drafts. A transient detached checkbox in the browser harness required checking the rerendered element. AI help uses selected text only. No external requests, live model or automatic document extraction. Next implement exam packs, checks and Windows drop handling.

### Stage 6 — Add exam packs and local Windows submission checks

Nine Node tests and both browser paths passed. Tested tkinterdnd2 0.4.3 registration and a simulated single-file drop, size and extension checks using a temporary file. Physical Explorer drop, real link permissions and Smart Connect remain UNVERIFIED. Next add a preview of numeric weekly counts with explicit copy only.

### Stage 7 — Limit study partner sharing to reviewed weekly totals

Ten Node tests and both Edge paths passed. On Windows the clipboard supplies CRLF. The retest normalised line endings and verified every label and count. No external send or access to records is offered. Next complete release checks, verify hosted account isolation and perform a supervised migration rehearsal.
