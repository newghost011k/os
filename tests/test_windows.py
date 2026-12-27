"""Offline tests with synthetic records and temporary files only."""
import json
import os
import runpy
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "windows"))
import model
from migration import read_workbook


def document(*tasks):
    return {"version": 1, "tasks": list(tasks)}


def make_workbook(path, due):
    """Minimal Excel XML parts read by the importer, generated in a temp folder."""
    def sheet(rows):
        parts = []
        for index, row in enumerate(rows, 1):
            cells = []
            for column, value in zip("ABCD", row):
                cells.append(f'<c r="{column}{index}" t="inlineStr"><is><t>{value}</t></is></c>')
            parts.append(f'<row r="{index}">{"".join(cells)}</row>')
        return "<worksheet><sheetData>" + "".join(parts) + "</sheetData></worksheet>"

    with ZipFile(path, "w") as book:
        book.writestr("xl/workbook.xml",
                      '<workbook xmlns:r="urn:test"><sheets><sheet name="Courses" r:id="a"/>'
                      '<sheet name="Work" r:id="b"/></sheets></workbook>')
        book.writestr("xl/_rels/workbook.xml.rels",
                      '<Relationships><Relationship Id="a" Target="worksheets/a.xml"/>'
                      '<Relationship Id="b" Target="worksheets/b.xml"/></Relationships>')
        book.writestr("xl/worksheets/a.xml", sheet([
            ("Course", "Title", "State"), ("AA", "Example", "Active"),
            ("BB", "Other", "Dropped")]))
        book.writestr("xl/worksheets/b.xml", sheet([
            ("Course", "Task / assessment", "Due date", "Done? (Yes)"),
            ("AA", "Open", due, ""), ("BB", "Old", "", ""),
            ("AA", "Closed", "", "Yes"), ("AA", "Undated", "", "")]))


class TrackerTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "state.json"
        self.task = model.edited(title="Example", course="AA", due="2030-01-02")
        self.initial = document(self.task)

    def test_empty_add_edit_complete(self):
        self.assertEqual(model.merge(model.empty(), self.initial), self.initial)
        changed = model.edited(self.task, title="Revised")
        self.assertEqual(changed["id"], self.task["id"])
        self.assertEqual(changed["title"], "Revised")
        done = model.edited(changed, done=True)
        self.assertTrue(done["done"])
        self.assertEqual(model.merge(document(done), self.initial), document(done))

    def test_delete_blocks_stale_import(self):
        deleted = model.edited(self.task, deleted=True)
        self.assertTrue(deleted["deleted"])
        self.assertEqual(deleted["title"], "")
        self.assertEqual(model.merge(document(deleted), self.initial), document(deleted))

    def test_deadlines(self):
        today = date(2030, 1, 2)
        self.assertEqual(model.deadline("2030-01-01", today), "1 day overdue")
        self.assertEqual(model.deadline("2030-01-02", today), "Due today")
        self.assertEqual(model.deadline("", today), "Date unknown")

    def test_duplicates_and_conflicts(self):
        changed = model.edited(self.task, title="Newest")
        duplicate = document(self.task, self.task)
        self.assertEqual(model.merge(duplicate, document(changed)), document(changed))
        self.assertEqual(model.merge(document(changed), duplicate), document(changed))
        deletion = dict(model.edited(changed, deleted=True), updated=changed["updated"])
        self.assertEqual(model.merge(document(deletion), document(changed)), document(deletion))

    def test_failed_replace_keeps_old_state_and_backup(self):
        original = model.commit(self.path, model.empty(), self.initial, False)
        replace = os.replace

        def deny_state(source, target):
            if target == self.path:
                raise PermissionError("Simulated failure")
            return replace(source, target)

        with patch("model.os.replace", side_effect=deny_state):
            with self.assertRaises(PermissionError):
                model.commit(self.path, original, model.empty(), True, backup=True)
        self.assertEqual(model.read(self.path), original)
        backup, = (self.path.parent / "backups").glob("*.json")
        self.assertEqual(model.read(backup), original)

    def test_damaged_file_and_invalid_record(self):
        self.path.write_text("{bad", encoding="utf-8")
        with self.assertRaises(json.JSONDecodeError):
            model.read(self.path)
        with self.assertRaises(ValueError):
            model.merge(self.initial, document(dict(self.task, due="2030-02-30")))
        self.assertEqual(self.path.read_text(encoding="utf-8"), "{bad")
        self.assertEqual(self.task["due"], "2030-01-02")

    def test_workbook_open_only_and_serial_date(self):
        path = self.path.with_suffix(".xlsx")
        make_workbook(path, "45292")
        before = path.read_bytes()
        rows = read_workbook(path)["tasks"]
        self.assertEqual([(r["course"], r["title"], r["due"]) for r in rows],
                         [("AA", "Open", "2024-01-01"), ("AA", "Undated", "")])
        self.assertEqual(path.read_bytes(), before)

    def test_workbook_bad_date(self):
        make_workbook(self.path, "invalid")
        with self.assertRaisesRegex(ValueError, "Work row 2"):
            read_workbook(self.path)


@unittest.skipUnless(sys.platform == "win32", "Windows bar uses msvcrt")
class CompletionTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "state.json"
        bar_type = runpy.run_path(str(Path(model.__file__).with_name("bar.pyw")))["Bar"]
        bar_type.save.__globals__["STORE"] = self.path
        self.bar = bar_type.__new__(bar_type)
        self.bar.draw = lambda: None
        self.bar.index = 0
        self.bar.choice = None
        self.bar.last_completion = None
        self.task = model.edited(course="AA", title="Sample")
        self.bar.state = dict(document(self.task), migrated=True)
        self.bar.refresh()
        self.bar.complete(self.task)
        self.assertEqual(self.bar.rows, [])
        self.completed = self.bar.last_completion
        self.assertTrue(self.completed["done"])

    def test_undo_beats_old_export_and_survives_restart(self):
        self.bar.undo_completion()
        reopened, = self.bar.rows
        self.assertEqual(reopened["id"], self.task["id"])
        self.assertGreater(reopened["updated"], self.completed["updated"])
        self.assertNotEqual(reopened["rev"], self.completed["rev"])
        self.assertFalse(reopened["done"])
        self.assertIsNone(self.bar.last_completion)
        self.assertEqual(model.read(self.path), dict(document(reopened), migrated=True))
        self.assertEqual(model.merge(document(self.completed), document(reopened)),
                         document(reopened))

    def test_newer_import_cancels_undo(self):
        deletion = model.edited(self.completed, deleted=True)
        self.bar.save(document(deletion), backup=True)
        self.assertIsNone(self.bar.last_completion)
        self.bar.undo_completion()
        self.assertEqual(model.read(self.path)["tasks"], [deletion])

    def test_failed_undo_can_be_retried(self):
        with patch("model.os.replace", side_effect=PermissionError("denied")), \
                patch.object(self.bar, "error") as error:
            self.bar.undo_completion()
            error.assert_called_once()
        self.assertEqual(self.bar.last_completion, self.completed)
        self.assertEqual(model.read(self.path)["tasks"], [self.completed])
        self.bar.undo_completion()
        self.assertEqual(len(self.bar.rows), 1)

