# College tasks v2 — design and acceptance spec

**Status: planning only.** Design A selected. Release as a separate ZIP after BUILD. Keep the existing Windows ZIP, installed app, phone site, tracker workbook and v1 JSON exports available through acceptance. V1 remains the working system during testing.

## What changes

One Supabase Auth account for both devices. Sign in online once on each device with the same email and password. Later launches on that trusted device use a local copy. Tasks, attendance, marks and project evidence sync automatically when the app can reach the project. No Plus dependency, AI features, file transfers, uploads, paid services or custom hosting server. Keep existing OneDrive and code permissions. A saved link grants no extra access.

Use Python, Tkinter and the standard SQLite module on Windows. Use a static installable HTML/CSS/JavaScript PWA, IndexedDB for records and a service worker for offline app files on Android. Supabase provides Auth and Postgres through HTTPS. Use a maintained Auth client on each platform, pin versions and bundle browser dependencies locally. Document free installation steps and dependency licences. Do not require Node to run the phone app.

## Screens

| Screen | What you see and do |
|---|---|
| Windows pill | Design A, dark rounded panel, mint accent, top centre, always on top. Course, nearest open deadline and remaining days, then fixed Previous, Play/Pause, Next and expand controls. Show the oldest overdue item first. Show “Date unknown” for undated-only lists and “No open tasks” when empty. Keep music available in all states. |
| Windows card | Click the pill to expand in about 150 ms. Drag the background to move. Show Overdue, Upcoming and Undated sections, checkboxes, Add, Edit, Delete, Import, Export, Hide and Close. Put music and the 85–100% opacity slider in the footer. Default 94%. Keep text opaque where supported. Use a tinted fallback if blur is unavailable. Remember position and opacity locally. |
| Android home | Regular PWA with a task list, course filter, Add and a Done checkbox. No overlay. Both clients provide Tasks, Attendance, Marks and Portfolio views, plus account, sync and backup settings. Show pending count, conflicts and last successful sync. |
| Task details | Title, course, optional local calendar date, notes, labelled HTTPS links for OneDrive or code, and completion status. Confirm deletion. Preserve existing edit and completion actions. Open links externally on request. Offline, allow viewing and copying stored URLs. |
| Attendance | Choose term and course. Enter date, held and attended counts. Show totals, recorded percentage and the confirmed what-if target. Support corrections and cancellations. |
| Marks | Choose course and assessment. Record earned and possible marks and optional confirmed weight. Show raw marks and missing entries. Keep unconfirmed grade, final-score, credit and cumulative grade average rules in the workbook marked CHECK THIS. |
| Portfolio | Completing a project offers “Save project evidence” or “Skip”. Reuse its title and selected code link. Save screenshot URL, code URL and what I learned. Allow later edits, including after task deletion. Keep evidence private. |
| Sync and recovery | Show this account, last contact, pending changes, conflicts, Retry, Export backup, Restore preview, migration status and sign out. Explain failures in plain language. |

**Pill sizing.** Target 440–500 logical pixels wide and 44–48 high. Reserve the music buttons and deadline text first. Measure text using actual Tk font metrics. Shorten the course badge, then ellipsize the title to fit. At narrow widths hide the badge and shorten day labels. Never size the bar from task text. Show full text on expansion. Media clicks must neither drag nor expand. Send one standard Windows media key press and release per click, targeting the active system media session. Use a fixed play/pause symbol without guessing playback status. Omit song titles unless reliable and approved before any pip dependency for metadata. Animate only during transitions. Stop animation timers afterwards. Keep network work off the Tk UI thread.

## Records and access

Every synced row has an owner, durable ID, server revision, server change time and optional deletion marker. Use an owner-plus-ID primary key. Retain deletion markers so a month-old replica cannot recreate deleted rows. Store dates as YYYY-MM-DD and audit times in UTC. Enforce the same validation on the server and both clients.

| Table | Contents and constraints |
|---|---|
| courses | Term, course key, name, active/dropped state, optional attendance target in hundredths of a percentage point and confirmation time. Unique key per owner and term. |
| tasks | Course reference, title, due date, notes, done flag, labelled links and original v1 identity where applicable. Preserve free-text course labels through mapped courses. |
| attendance | Course, date, held and attended whole counts. One daily total per course. Enforce 0 ≤ attended ≤ held. Preserve individual source rows in the private migration archive. |
| marks | Course, assessment ID and label, optional task reference, earned, possible, weight and component type. Blank means unknown, zero means recorded zero. Preserve partial rows for review. No automatic threshold assumptions. |
| portfolio | Independent project title, optional source task ID, screenshot URL, code URL and learning note. One capture per source project. |
| applied_operations | Owner, unique device-generated operation ID, record ID and accepted revision. Used only to recognise retries after a lost response. |

Local-only storage holds the last accepted records, pending edits with their base revisions, unresolved alternatives, migration history, preferences and backups. Keep v2 under its own Windows data directory and a separate PWA origin with its own manifest, storage and service worker. Prefer a dedicated free static hosting origin. A different path on one origin is insufficient isolation from another script on that origin.

**Security boundary.** Turn on Row Level Security before exposing every table. Deny anonymous access. Only an authenticated user whose Supabase user ID equals the row owner may read it. Check both the original and resulting owner on updates. Reject ownership changes, cross-owner references and direct hard deletes. Include owner in foreign keys, uniqueness rules and lookup conditions. A signed-in client must never choose another owner. No public views or file buckets.

Use a small transactional Postgres function for writes. Revoke direct client writes and public execution. Permit execution only to authenticated users. Derive owner from auth.uid(), reject a missing identity, whitelist record types, use fixed schema-qualified queries and a fixed search path. Run as a dedicated restricted role subject to RLS, without table ownership or BYPASSRLS. Guard every operation including retries. Return only the caller’s rows. Verify policies and grants via actual client sessions before importing personal data.

Ship only the project URL and publishable key. Never include secret, service-role or database credentials, passwords, live sessions or exports in code, GitHub, logs or ZIPs. Store Windows refresh credentials using Windows-protected storage. Keep browser sessions scoped to the dedicated app origin. Render user text as text, restrict URLs to HTTPS and load only the app’s own scripts. Cache static assets only. No task data or Auth responses in the service-worker cache. RLS protects remote access. Device access and exported files still need local privacy.

For a personal project, create the account using the project owner's email and disable open registration after setup. Verify the recovery email route before relying on it. Default Supabase email delivery is limited to team addresses and currently two messages per hour. Use dashboard-created confirmed test accounts for isolation tests. Never give a test user project administration rights. [Auth email limits](https://supabase.com/docs/guides/auth/auth-smtp) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Client keys](https://supabase.com/docs/guides/api/api-keys)

## Offline changes and conflicts

1. On first use sign in online and complete an initial download. Keep each local store separate by project and user ID. A previously authorised trusted device can edit its own cached data offline. Sign-out locks the cache. Warn about pending edits and offer export before removing any local data.
2. Save the new record and queued change together in one local transaction. If it fails, show “Couldn’t save. Previous data kept.” Keep the draft visible. Never show “Synced” before acknowledgement.
3. Sync immediately after changes, on launch, reconnect, focus and manual retry. While visible check for remote changes about once per minute with backoff on failure. On Android, suspended or closed apps catch up on reopening. Windows resumes on launch if closed. Avoid continuous background polling. [Browser background sync limits](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
4. Use one sync worker per account. For this small dataset, fetch a full account snapshot in stable, paginated ID order including tombstones. Stage all pages before applying. Preserve dirty local rows and their original base versions. Never infer deletion from absence. Retry safely after a connection loss. Recheck after pushes and on the next pass.
5. Each queued operation has a unique ID. Apply it and record its receipt in one server transaction only when the expected base revision matches. A retry of the same operation returns its existing receipt. Mark only the acknowledged local change sent. Preserve newer edits made while sending. Fetch current data again after acknowledgement.
6. On a revision mismatch, identical results converge automatically. Otherwise keep both copies in a conflict list. Show the original, device and server values. Choose mine, theirs or a manually combined version. Never add competing attendance totals together. A deletion against an edit also requires a choice. Submit the resolution against the latest revision and retry comparison if it changed again. Unrelated rows continue syncing. Device clocks never determine v2 winners.
7. If authentication expires, request reauthentication for the original account before transmission. On quota, outage or pause, keep the queue and local reads, show a specific status and retry with increasing delays. A fresh or unexpectedly empty cloud project must trigger recovery review before replacing an existing cache.

## Attendance what-if

Count only confirmed actual held and attended entries for the selected course. A cancelled class adds 0/0. Missing or disputed counts must be resolved before a definitive forecast. Show “Recorded sessions only” and the last logged date. Display CHECK THIS until the user explicitly enters and confirms a course target above 0% and at most 100%. Any change requires reconfirmation. Never prefill a college threshold.

Let H be held, A attended, and P the confirmed percentage in hundredths, so a hypothetical 80% is 8000. Use integer arithmetic and round only the displayed percentage.

- With no held sessions show “No classes recorded”. At or above target, the maximum consecutive misses is floor((10000 × A − P × H) / P). This keeps attendance at or above the target after those absences.
- Below target, the minimum consecutive attendances is ceil((P × H − 10000 × A) / (10000 − P)). At a 100% target with a past absence, show “Cannot reach exactly 100% with future attendance alone”.
- Synthetic checks at 80%: 9/10 allows one miss, 8/10 allows zero, 7/10 needs five consecutive attendances. These are scenarios for recorded classes, with no claim about exam eligibility or remaining classes.

## Migration, backup and rollback

**Before testing**, keep v1 running. Export both v1 devices separately and preserve the original JSON files, workbook and Windows state in a private dated folder. Use synthetic fixtures in development. Never write to v1 storage or modify the workbook. Keep v2 sign-in, local data and install paths separate.

**Dry run on Windows.** Read both exports, retain stable task IDs, completed rows and deleted records. Reconcile matching revisions once. Show conflicting revisions side by side with the v1 newest-edit result as a suggestion. Keep all alternatives until confirmed. Flag similar titles with distinct IDs for review. Preserve all notes and links added during v2 testing. Import from one device and let the phone download the result.

Read the latest saved workbook by header names. Map Courses, Attendance and Work marks to their term and course keys. Preserve zeroes, blanks, dropped-course history and final markers. Handle Excel serial dates and ISO dates. Aggregate multiple genuine attendance rows for the same day only after review. Map assessment rows to existing tasks when confirmed. Do not recreate tasks from stale Work deadlines. Offer unmatched unfinished rows individually. Keep the original workbook for cumulative grade average, formulas, plan dates, comments and any unsupported data.

Show source and destination counts for open, completed, deleted, courses, attendance rows and assessments. Compare held/attended totals and each raw mark per course. List invalid rows by sheet and row with a reason. Keep them in the migration report and block final acceptance until resolved or explicitly archived. Save a source fingerprint and row mapping to prevent repeat imports. Reconcile changed sources using a preview. Commit validated imports locally as one transaction with a pre-import backup. Keep every pending record until cloud acknowledgement.

**Export backup** works offline on both devices. Save a dated versioned JSON file with all local records, tombstones, base revisions, unsent actions, unresolved conflicts and migration mappings. Exclude all credentials. Include the source account ID for restore checks. Show last sync time, pending count and record counts. An offline export covers that device only. Export both when disconnected. Keep a private copy outside the browser weekly and before migration, restore or sign-out. A link backup does not copy the linked file.

**Restore** checks schema, identity, counts and references in a staging store first. Offer a preview and save a pre-restore backup. Block on validation or backup failure. Reconcile against current server revisions before sending any changes. A different account requires a separate explicit recovery review and new ownership mapping. Never replay one account’s pending requests under another login.

**Cutover gate.** Test with both devices for one week, plus a simulated 30-day disconnection. Keep v1 and the workbook authoritative during trial. Before switching, freeze edits briefly, repeat the source comparison, import the reviewed delta and verify both devices agree with no pending writes or conflicts. Require a successful restore rehearsal and all security tests. Until then use v1. To roll back after cutover, pause v2 sync, export both caches, resume the untouched v1 setup and reconcile newer tasks and academic entries from a readable change report. Retain v2-only notes, links and evidence in the backup. V1 cannot represent all v2 data.

## Free-plan operating limits

Supabase Free currently lists two active projects, 500 MB database size per project, 50,000 monthly active users, 5 GB egress and 5 GB cached egress, plus 1 GB file storage. This design uses links only. Review usage monthly, especially snapshot traffic and retained history. If traffic grows, reduce polling and switch to incremental reads only after testing. No paid upgrade assumed. [Supabase pricing](https://supabase.com/pricing)

Free projects may pause after one week of inactivity. A month offline can therefore require manual project restoration in the Supabase dashboard. Open the dashboard, restore the project if available, wait for it to be healthy, reauthenticate and run Retry on each device. If restoration is unavailable, retain both exports, recreate the schema and access policies in a free project, repeat isolation tests, then use reviewed recovery. Free does not include automatic database backups. Keep the schema files with the release and private app exports separately. The project owner can also create an offline database dump with the Supabase CLI. [Project availability](https://supabase.com/docs/guides/platform/going-into-prod) · [Backup guidance](https://supabase.com/docs/guides/platform/backups)

## Small build sessions

Give a free coding assistant one numbered stage at a time together with this spec and the relevant source files. Use fake data. End each session with changed files, a repeatable test and any gaps recorded in the handoff. No real secrets or private exports in prompts.

1. Copy v1 into isolated v2 paths. Verify a v2 launch leaves v1 files untouched. Build Design A with stub tasks and media controls first.
2. Add the local Windows store, task bundles and offline export/restore. Test failed writes and restart.
3. Add the equivalent phone store and offline shell. Check the same versioned fixtures on both devices.
4. Add courses, attendance and marks locally, then the what-if examples. Add portfolio capture as a separate small session.
5. Prepare Supabase schema, grants, RLS, Auth and retry-safe writes. Pass two-user tests before personal migration.
6. Connect one record type on Windows, then Android. Test conflicts and disconnects before enabling the other tables.
7. Build migration preview, row reconciliation, backup recovery and rollback report. Rehearse with copies.
8. Package a separate v2 ZIP with Windows, phone-only publishing folder, schema, setup, recovery and test results. Update the guide and handoff after acceptance. Keep all v1 releases.

## Release tests — pending until BUILD

| Test | Pass condition |
|---|---|
| Account isolation | Use A and B with real user sessions and the publishable key. Populate every table as A. B gets no A rows through lists, known IDs, relations, sync endpoints, export or receipt replay. B cannot insert as A, link to A records, change owner, edit or delete A rows. Anonymous requests fail. A’s data is unchanged and B can edit B’s own rows. Repeat after switching accounts on one device. |
| Offline and retry | Disconnect both clients for a simulated month. Edit different courses, close and reopen, expire a session, pause connectivity mid-write and drop an acknowledgement. Each edit survives, applies once and converges after reconnect. Test project recovery without deleting the queue. |
| Conflicts | Edit the same mark, change the same notes and delete versus edit offline. Verify both versions survive until choice, no duplicate counts and a repeated import is idempotent. |
| Workbook and v1 | Try empty, malformed and repeated inputs, mismatched course keys, missing dates, zero marks, dropped classes, duplicates, negative counts and changed rows. Compare original files byte for byte and reconcile counts. |
| What-if | Check no target, unconfirmed target, 0/0, cancellation, invalid counts, decimal targets, exact boundary, 100% and the three synthetic 80% examples. Verify one more miss or one fewer attendance breaks the stated bound. |
| Backup and failure | Simulate disk full, denied backup, corrupt input, wrong account and lost network. Old data remains accessible. Restore a clean export on a fresh profile and compare all fields including pending edits. |
| Windows and phone | At 100%, 125% and 150% scaling try a 200-character title, a long course, empty, overdue and undated tasks. Music buttons stay visible and send one command each. Check small screens, drag, hide, animation, opacity endpoints and idle timers. On Motorola install, relaunch offline and verify sync after resume. |
| Release | Run v1 alongside v2 with independent storage. Scan ZIP and public assets for secrets and personal data. Record actual Windows and Motorola results separately from automated checks. No cutover until the user accepts the comparison. |
