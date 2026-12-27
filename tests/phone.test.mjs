import test from "node:test";
import assert from "node:assert/strict";
import {edit, empty, merge, daysLeft, backupKeys, saveState} from "../phone/model.js";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {runInNewContext} from "node:vm";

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

const prefix = "test:backup:";
function storageFixture(failAt) {
  const operations = [];
  const storage = {
    state: JSON.stringify(empty()),
    "other:backup:1": "keep",
    setItem(key, value) {
      operations.push(key);
      if (operations.length === failAt) throw new DOMException("full", "QuotaExceededError");
      this[key] = value;
    },
    removeItem(key) {
      operations.push("remove " + key);
      delete this[key];
    }
  };
  for (let i = 0; i < 12; i++) {
    storage[prefix + new Date(i).toISOString() + ":fake"] = String(i);
  }
  return {storage, operations};
}

test("prune only after both writes, keeping ten newest scoped backups", () => {
  const {storage, operations} = storageFixture();
  const incoming = doc(sample());
  saveState(storage, "state", prefix, empty(), incoming, true);
  assert.ok(operations[0].startsWith(prefix));
  assert.equal(operations[1], "state");
  assert.ok(operations[2].startsWith("remove "));
  assert.deepEqual(backupKeys(storage, prefix).map(k => storage[k]),
    [JSON.stringify(empty()), "11", "10", "9", "8", "7", "6", "5", "4", "3"]);
  assert.equal(storage["other:backup:1"], "keep");
  assert.deepEqual(JSON.parse(storage.state), incoming);
});

for (const failAt of [1, 2]) {
  test("quota failure at write " + failAt + " preserves state and every old backup", () => {
    const {storage} = storageFixture(failAt);
    const before = {...storage};
    assert.throws(() => saveState(storage, "state", prefix, empty(), doc(sample()), true),
                  /storage is full/i);
    assert.deepEqual(storage, before);
  });
}

const worker = readFileSync(new URL("../phone/sw.js", import.meta.url), "utf8");

test("the worker cache ID matches the released phone assets", () => {
  const hash = createHash("sha256");
  for (const file of ["index.html", "app.js", "model.js", "style.css",
                      "manifest.webmanifest", "icon-192.png", "icon-512.png"]) {
    const bytes = readFileSync(new URL("../phone/" + file, import.meta.url));
    hash.update(file.endsWith(".png") ? bytes : bytes.toString().replaceAll("\r\n", "\n"));
  }
  const expected = "shell-" + hash.digest("hex").slice(0, 16);
  assert.ok(worker.includes('prefix+"' + expected + '"'), "Set sw.js cache ID to " + expected);
});

test("a failed shell fetch cannot replace the active offline release", async () => {
  const events = {};
  const scope = "https://example.org/app/";
  let activated = false;
  let newCache;
  const self = {
    registration: {scope},
    addEventListener(name, fn) { events[name] = fn; },
    skipWaiting() { activated = true; }
  };
  const caches = {
    async open(name) {
      newCache = name;
      return {async addAll(requests) {
        assert.ok(requests.every(r => r.cache === "reload"));
        assert.ok(requests.some(r => r.url === scope + "app.js"));
        throw Error("offline");
      }};
    }
  };
  runInNewContext(worker, {self, caches, Request, URL});
  let install;
  events.install({waitUntil(promise) { install = promise; }});
  await assert.rejects(install, /offline/);
  assert.notEqual(newCache, "college-tasks:" + scope + ":v1");
  assert.equal(activated, false);
});

