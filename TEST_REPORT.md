# Test report

Tested source commit `1eb7d4722659de04ad177abec3c6a36cc4a61c4a` on Windows. The follow-up documentation commit adds this report and updates the handoff. A ZIP-only reimport creates a different Git history.

## Commands and results

From the repository root, with python pointing to Python 3.12 (the local run used the bundled executable) and Node v24.18.0:

```powershell
python -B -m unittest discover -s tests -v
node --test tests/phone.test.mjs
```

| Suite | Passed | Failed | Scope |
|---|---:|---:|---|
| Python unittest | 8 | 0 | Empty list, add/edit/complete/delete, overdue, due today, undated, interrupted save and backup, damaged JSON, invalid dates, duplicates, newest edit, deletion tie, synthetic workbook filtering, serial date and malformed row |
| Node test | 5 | 0 | Add/edit/complete, identity, newer edit, duplicate imports, deletion and stale data, calendar days, damaged task rejection |

Both commands exited 0. Synthetic temporary XML workbook parts exercise the parser. These suites test model and import functions. They do not drive the desktop UI, install the PWA or simulate an actual device transfer. GitHub Actions was pending the first private push when this report was written. Check the Actions tab for the commit actually pushed.

## Manual checklist — outstanding

- [ ] Play existing audio in a Windows app. Press Previous, Play/Pause and Next once each. Check the intended session responds once and the bar stays collapsed.
- [ ] Drag the pill and expanded card. Test hide/restore, a long title and the display scaling you use.
- [ ] Move opacity between 85% and 100% over light and dark backgrounds. Check text and controls remain readable.
- [ ] On Motorola, install the PWA using HTTPS, wait for offline readiness and reopen in airplane mode. Add, edit and complete a fake task. Restart and verify persistence.
- [ ] Exchange a synthetic JSON file through Smart Connect both ways. Reimport it, check there is one row per ID, then delete on one side and confirm an older export cannot revive it. Verify recovery using a backup.
- [ ] Confirm the Windows Actions job passes for the pushed commit.

