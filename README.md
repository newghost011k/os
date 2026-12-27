# College task tracker

**Built today** — Windows Design A and an installable Android web app. Each keeps a local list with course, title, optional due date and completion. A manual JSON exchange merges changes. Windows includes media keys and one-time workbook import.

**Planned only** — [Version 2](V2_SPEC.md) proposes login, automatic sync, attendance, marks, project links and portfolio capture. Those services are inactive. See [maintenance notes](HANDOFF.md).

## Run

- Windows: install Python 3.10+ with Tcl/Tk. From the project root run `py windows/bar.pyw` or open bar.pyw. Close any earlier bar first. See [Windows setup](windows/SETUP.txt).
- Phone: publish only the contents of phone/ on a trusted static HTTPS host. Keep this source repository private. Open the site in Android Chrome, wait for offline readiness, install from the browser menu and reopen once online. Use the same site address and browser profile. Clearing browser storage may remove tasks.
- Local desktop preview: run `python -m http.server 8080 --bind 127.0.0.1 --directory phone` and open http://127.0.0.1:8080 on that computer.

## Transfer and recovery

Export JSON on one device, transfer it with Smart Connect and import on the other. Send a fresh export back and import it on the first device. Stable IDs prevent reimport duplicates. Latest edit wins. Ties favour deletion, then the higher revision ID. Keep clocks accurate and retain deletion records.

Before each merge the app saves a local backup. On Windows follow SETUP.txt for recovery. On Android use Transfer and backups → Restore selected backup. Keep external exports private. A restore changes local state. A subsequent import still compares revision times.

## Test

From this directory with Python 3.12 and Node.js 24, run these commands. No package installation is needed.

```powershell
python -B -m unittest discover -s tests -v
node --test tests/phone.test.mjs
```

Windows GitHub Actions runs both suites on push, pull request or manual dispatch. Tests create synthetic records in temporary storage. See [test results and device checklist](TEST_REPORT.md).

