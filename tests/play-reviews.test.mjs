import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import play from "google-play-scraper";
import { collectPlayReviews } from "../local/play-reviews.mjs";
import { playStore } from "../local/play-store.mjs";
import { normalize } from "../src/data.js";

const input = { product: "Example", app: "com.example.app" };
const review = (id, fields = {}) => ({
  id: "review-" + id,
  date: "2026-06-30T21:02:30Z",
  text: "A real comment",
  score: 4,
  version: "1.0.1",
  userName: "private",
  userImage: "private",
  replyText: "private",
  ...fields,
});
const noWait = async () => {};
function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "PRAGMA foreign_keys=ON; CREATE TABLE datasets (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, items TEXT, count INTEGER); INSERT INTO datasets(name,items,count) VALUES('Original','[]',0)",
  );
  return db;
}

test("Play reads one page at a time, cleans written reviews and counts unique IDs", async () => {
  const requests = [],
    progress = [],
    delays = [];
  const { rows, stats } = await collectPlayReviews(
    {
      ...input,
      app:
        "https://play.google.com/store/apps/details?id=" +
        input.app +
        "&extra=private",
      onProgress: (s) => progress.push(s.count),
    },
    {
      page: async (options) => {
        requests.push(options);
        return requests.length === 1
          ? {
              data: [
                review(1),
                review(1),
                review(2, { text: "   " }),
                review(3, { score: 0 }),
              ],
              nextPaginationToken: "opaque",
            }
          : {
              data: [
                review(1),
                review(4),
                review(5, {
                  text: "Hello @account first@example.org +1 555 555 5555 https://example.com",
                }),
                review(6, { date: "2026-02-31" }),
              ],
            };
      },
      wait: async (n) => delays.push(n),
    },
  );
  assert.deepEqual(
    requests.map((r) => r.nextPaginationToken),
    [null, "opaque"],
  );
  assert.deepEqual(delays, [1000]);
  for (const r of requests) {
    assert.equal(r.paginate, true);
    assert.equal(r.appId, input.app);
    assert.equal(r.sort, play.sort.NEWEST);
    assert.equal(r.lang, "en");
    assert.equal(r.country, "us");
    assert.equal(r.requestOptions.retry, 0);
    assert.equal(r.requestOptions.followRedirect, false);
  }
  assert.deepEqual(progress, [1, 3]);
  assert.deepEqual(
    [stats.received, stats.duplicates, stats.skipped, stats.count, stats.pages],
    [8, 2, 3, 3, 2],
  );
  assert.equal(stats.reason, "end");
  assert.equal(rows[0].version, "1.0.1");
  assert.equal(rows[2].text, "Hello [account] [email] [phone]");
  assert.doesNotMatch(JSON.stringify({ rows, stats }), /private|opaque/);
});

test("Play honors the selected row limit and stops stalled cursors", async () => {
  const many = Array.from({ length: 150 }, (_, i) => review(i));
  const limited = await collectPlayReviews(input, {
    page: async () => ({ data: many, nextPaginationToken: "more" }),
  });
  assert.equal(limited.stats.reason, "limit");
  assert.equal(limited.rows.length, 150);
  assert.equal(limited.stats.pages, 1);
  for (const repeatToken of [true, false]) {
    let calls = 0;
    const { stats } = await collectPlayReviews(input, {
      wait: noWait,
      page: async () => {
        calls++;
        return {
          data: [review(repeatToken ? calls : 1)],
          nextPaginationToken: repeatToken ? "same" : String(calls),
        };
      },
    });
    assert.equal(stats.reason, "stalled");
    assert.equal(calls, 2);
  }
  let page = 0;
  const capped = await collectPlayReviews(
    { ...input, limit: 30000 },
    {
      wait: noWait,
      page: async () => ({
        data: [review(++page)],
        nextPaginationToken: String(page),
      }),
    },
  );
  assert.equal(capped.stats.reason, "pageLimit");
  assert.equal(page, 200);
});

test("Play validates input before sending, never retries denials and honors cancellation", async () => {
  let calls = 0;
  const page = async () => {
    calls++;
    throw Object.assign(Error("internal url or token"), { status: 429 });
  };
  for (const fields of [
    { app: "https://elsewhere.example" },
    { limit: 999999 },
    { product: "  " },
  ]) {
    await assert.rejects(collectPlayReviews({ ...input, ...fields }, { page }));
  }
  assert.equal(calls, 0);
  const { stats } = await collectPlayReviews(input, { page });
  assert.match(stats.message, /rate limit/);
  assert.doesNotMatch(stats.message, /token/);
  const task = new AbortController();
  task.abort();
  await assert.rejects(
    collectPlayReviews({ ...input, signal: task.signal }, { page }),
    { name: "AbortError" },
  );
  assert.equal(calls, 1);
});

test("A large Play batch leaves file import validation intact", () => {
  const rows = Array.from({ length: 10001 }, (_, i) => ({
    ...input,
    text: "ok",
    date: "2025-12-01",
    externalId: "review-" + i,
  }));
  assert.throws(() => normalize(rows), /10,000/);
  assert.equal(normalize(rows, { fromAPI: true }).length, 10001);
});

test("Play merges edits, retains history and other apps, and isolates the original dataset", async () => {
  const db = database();
  let batch = [review(1), review(2)];
  const store = playStore(db, (options) =>
    collectPlayReviews(options, { page: async () => ({ data: batch }) }),
  );
  const { id } = await store.sync(input);
  const read = () =>
    JSON.parse(
      db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
    );
  const first = read();
  batch = [review(1, { text: "Edited" }), review(3)];
  const refreshed = await store.sync({ ...input, product: "example" });
  assert.equal(refreshed.stats.count, 2);
  assert.equal(refreshed.stats.stored, 3);
  assert.equal(read().find((r) => r.id === first[0].id).text, "Edited");
  assert.equal(read()[0].product, "Example");
  await assert.rejects(
    store.sync({ ...input, product: "Other" }),
    /already saved/,
  );
  await assert.rejects(
    store.sync({ ...input, app: "another.app" }),
    /different name/,
  );
  await store.sync({ product: "Other", app: "another.app" });
  assert.equal(read().length, 5);
  assert.equal(new Set(read().map((r) => r.id)).size, 5);
  const existing = store.read();
  batch = [];
  await assert.rejects(store.sync(input), /No written/);
  assert.deepEqual(store.read(), existing);
  db.prepare("DELETE FROM datasets WHERE id=?").run(id);
  assert.deepEqual(store.read(), { id: null, runs: [] });
  assert.equal(db.prepare("SELECT name FROM datasets").get().name, "Original");
  db.close();
});

test("A failed second page, a concurrent request and a removed dataset cannot overwrite saved data", async () => {
  const db = database();
  let mode = "good";
  const store = playStore(db, (options) =>
    collectPlayReviews(options, {
      wait: noWait,
      page: async ({ nextPaginationToken }) => {
        if (nextPaginationToken)
          throw Object.assign(Error("refused"), { status: 403 });
        return {
          data: [review(1)],
          nextPaginationToken: mode === "fail" ? "second" : null,
        };
      },
    }),
  );
  const { id } = await store.sync(input);
  const initial = store.read();
  mode = "fail";
  await assert.rejects(store.sync(input), /declined access/);
  assert.deepEqual(store.read(), initial);
  mode = "good";
  const pending = store.sync(input);
  const concurrent = assert.rejects(store.sync(input), /already running/);
  db.prepare("DELETE FROM datasets WHERE id=?").run(id);
  await assert.rejects(pending, /changed/);
  await concurrent;
  assert.equal(store.read().id, null);
  db.close();
});
