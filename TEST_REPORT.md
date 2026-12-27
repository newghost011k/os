# Test report

Tested source commit `ab26c03` on Windows. The next commit records the results and maintenance steps. See the Actions tab for the run on the pushed revision.

## Commands and results

From the repository root, with python pointing to Python 3.12 (the local run used the bundled executable) and Node v24.18.0:

```powershell
python -B -m unittest discover -s tests -v
node --test tests/phone.test.mjs
```

| Suite | Passed | Failed | Scope |
|---|---:|---:|---|
| Python unittest | 11 | 0 | Original eight model and workbook tests plus undo persistence, stale export, newer imported deletion and failed undo retry |
| Node test | 10 | 0 | Original five model tests plus backup order and retention, quota failures during backup and task writes, release ID freshness and interrupted worker installation |

Both commands exited 0. All fixtures were synthetic. The asset guard initially flagged the provisional cache ID. The release now uses the ID calculated from its actual files.

## Additional local checks outside CI

- Hidden Tk on Windows passed completion and Undo through the canvas click handlers with a 200-character title in temporary storage.
- Headless Edge served the old phone app on localhost, saved a task and a backup, then served the updated files at the same URL. The first check went offline too early and found 13 backups while the old worker was still active. After waiting for the new cache to replace the old one, an offline reopen preserved both the task and its backup. Twelve more imports left ten backups. Simulated quota failures on both writes preserved all earlier data. Restore and offline reopen passed.
- A second Edge run passed offline add, edit, completion, deadline display, duplicate and stale imports, conflicts, deletion, malformed input, failed save and export.

## Manual checklist — outstanding

- [ ] On a Motorola with the previous app installed, save a fake task and export a copy. Publish at exactly the same site and path. Open online, allow the worker to activate, close and reopen offline. Verify the task and backup remain. Live deployment and Android behaviour were not verified.

- [ ] Play existing audio in a Windows app. Press Previous, Play/Pause and Next once each. Check the intended session responds once and the bar stays collapsed.
- [ ] Drag the pill and expanded card. Test hide/restore, a long title and the display scaling you use.
- [ ] Move opacity between 85% and 100% over light and dark backgrounds. Check text and controls remain readable.
- [ ] On Motorola, install the PWA using HTTPS, wait for offline readiness and reopen in airplane mode. Add, edit and complete a fake task. Restart and verify persistence.
- [ ] Exchange a synthetic JSON file through Smart Connect both ways. Reimport it, check there is one row per ID, then delete on one side and confirm an older export cannot revive it. Verify recovery using a backup.
