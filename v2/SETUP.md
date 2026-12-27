# V2 trial only

Use synthetic data and a separate browser profile. Keep the main installation as the working copy until isolation, sync and backup recovery have been tested on both devices.

## Local

For optional Windows file drops, install the free Tk extension using `py -m pip install tkinterdnd2==0.4.3` with the same Python used for the bar. Restart and drag a single file from Explorer onto the bar. Enter only the limits in the actual brief. The checker reads the file name and size locally. Add your own OneDrive HTTPS links to tasks or Packs. Use Smart Connect separately to move originals. Physical drag from Explorer is UNVERIFIED.

On Windows run `py v2/desktop.py` with Python 3.12 including Tk. Leave the bar and its local workspace tab open. The bar and browser share SQLite under %LOCALAPPDATA%/StudySpaceV2. Reopen Workspace v2 to use the full interface. Desktop sync runs in that tab. Launch a single workspace tab per device. Browser storage holds the session on this trusted profile. Native credential protection is UNVERIFIED. The local bridge trusts the Windows user and the loopback origin. Avoid shared machines.

For a standalone trial run `python -m http.server 8082 --bind 127.0.0.1 --directory v2/web` and open http://127.0.0.1:8082/. For Motorola, publish only v2/web on a dedicated separate HTTPS origin, open it online and install in Chrome. Never replace the main phone site during the trial. The standalone app uses IndexedDB and caches only app assets. Bump the cache name in sw.js after asset changes. Offline reopening on your Motorola is UNVERIFIED.

## Supabase — UNVERIFIED until run on your own free project

1. In the Supabase dashboard create a new Free project and store its database password privately. Open SQL Editor → New query, paste only schema.sql and run once. The local isolation fixture must never run there.
2. Under Authentication → Users create two temporary test users with confirmed email addresses. Disable public signups under Authentication settings. Verify password recovery using the project owner's authorised email.
3. In Connect or Settings → API Keys copy the project HTTPS URL and publishable key beginning sb_publishable_. Enter these only in the running app under Account → Sign in with a test email and password. Never paste secrets or actual exports in Git or an AI chat.
4. Use two isolated browser profiles. With A, add tasks, marks and attendance, wait for zero pending, sign in as A on a second device and verify. B must see none of A's rows. Test conflicting edits offline and reconnect. Export both profiles, restore a synthetic copy and check records including deleted rows. Repeat the full acceptance matrix in V2_SPEC.md before personal use.
5. Export v1 on both devices first. In a throwaway v1 copy reconcile conflicts and preserve both originals. In the intended signed-in v2 profile choose Account → Preview, select the agreed JSON and compare totals before confirming. Import once and sync. The local trial and cloud accounts are separate. Repeated imports with differing revisions stop for manual review. Recovery merges existing records and retains additions. Archive the workbook separately. Automatic workbook migration is pending.
6. If Supabase pauses, restore the project in the dashboard and use Retry sync. An exported backup contains private records, never credentials. Keep backups outside Git.

## Maintenance

Run `node --test v2/test.mjs` plus the main tests in README.md. For a fresh disposable local PostgreSQL cluster run `psql -X -v ON_ERROR_STOP=1 -f v2/isolation.sql` from the repo root as its temporary admin. This creates mock roles and checks row policies. It cannot validate a hosted Supabase session.

The client is the pinned @supabase/supabase-js 2.121.0 browser bundle from npm, distributed under MIT with web/SUPABASE-LICENSE.txt. No server secrets are included. Records are separated by owner and kind in one table. Receipts and revisions guard retries. Links and data stay under the user's control.

