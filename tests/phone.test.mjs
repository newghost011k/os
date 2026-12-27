import test from "node:test";
import assert from "node:assert/strict";
import {edit, empty, merge, daysLeft} from "../phone/model.js";

const doc = (...tasks) => ({version: 1, tasks});
const sample = () => edit(null, {title: "Example", course: "AA"});

test("add, rename and complete retain identity", () => {
  const original = sample();
  assert.deepEqual(merge(empty(), doc(original)), doc(original));
  const renamed = edit(original, {title: "Updated"});
  const done = edit(renamed, {done: true});
  assert.equal(done.title, "Updated");
  assert.equal(done.id, original.id);
  assert.equal(done.done, true);
});

test("newer edit wins duplicate imports in either order", () => {
  const a = sample();
  const b = edit(a, {course: "BB"});
  assert.deepEqual(merge(doc(a, a), doc(b)), doc(b));
  assert.deepEqual(merge(doc(b), doc(a, a)), doc(b));
});

test("deletion survives older export and wins a time tie", () => {
  const a = sample();
  const deleted = edit(a, {deleted: true});
  assert.equal(deleted.deleted, true);
  assert.deepEqual(merge(doc(deleted), doc(a)), doc(deleted));
  assert.deepEqual(merge(doc({...a, updated: deleted.updated}), doc(deleted)), doc(deleted));
});

test("calendar dates use the local day", () => {
  const now = new Date(2030, 0, 2, 0, 5);
  assert.equal(daysLeft("2030-01-01", now), -1);
  assert.equal(daysLeft("2030-01-02", now), 0);
  assert.equal(daysLeft("", now), null);
});

test("damaged record is rejected without changing the source", () => {
  const a = doc(sample());
  const before = structuredClone(a);
  assert.throws(() => merge(a, doc({title: "broken"})));
  assert.deepEqual(a, before);
});

