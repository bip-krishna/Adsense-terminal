import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { publicFeeds } from "../local/feeds.mjs";
import { publicClient } from "../local/public-api.mjs";
import { refreshLabels, summarize } from "../src/data.js";

const date = "2026-09-01";
const channels = { hn: "Atlas", mozilla: "atlas", github: "org/atlas" };
const product = "Atlas";
const review = {
  id: 1,
  score: 1,
  body: "Not great at autofill",
  created: date,
};
const hit = {
  objectID: "50",
  comment_text: "I tried Atlas but now use another app.",
  created_at: date,
  author: "reader",
};
const issue = {
  number: 1,
  title: "Support more passkeys",
  user: { login: "user", type: "User" },
  created_at: date,
  labels: [{ name: "enhancement" }],
};

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE datasets (id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT, items TEXT, count INTEGER);
  INSERT INTO datasets VALUES(1,'Imported','[{"text":"File"}]',1);`);
  const responses = {
    "hn.algolia.com": { hits: [hit] },
    "addons.mozilla.org": { results: [review, review] },
    "api.github.com": [issue],
  };
  const feeds = publicFeeds(db, async (u) => {
    const result = responses[new URL(u).hostname];
    if (result instanceof Error) throw result;
    return result;
  });
  const rows = (id = feeds.read().id) =>
    JSON.parse(
      db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
    ).map(refreshLabels);
  return { feeds, rows, responses, db };
}

test("Product refresh replaces only successful sources, retaining IDs on edits and isolating imports", async (t) => {
  const { rows, feeds, responses } = fixture(t);
  const result = await feeds.sync({ product, channels });
  assert.equal(result.id, 2);
  assert.deepEqual(
    result.status.map((s) => s.count),
    [1, 1, 1],
  );
  const first = rows();
  const rating = first.find((r) => r.channel === "mozilla");
  assert.equal(rating.theme, "Autofill");
  assert.equal(rating.type, "Complaint");
  assert.equal(
    first.find((r) => r.channel === "github").type,
    "Feature request",
  );
  assert.equal(summarize(first, date, 0).rating, "1.00");
  responses["hn.algolia.com"] = { hits: [] };
  responses["api.github.com"] = Error("Try later");
  responses["addons.mozilla.org"] = {
    results: [{ ...review, body: "Works with passkeys", score: 5 }],
  };
  const refresh = await feeds.sync({ product: "atlas", channels });
  assert.equal(refresh.id, result.id);
  assert.deepEqual(
    refresh.status.map((s) => s.count),
    [0, 1, 0],
  );
  assert.match(refresh.status[0].error, /No matches/);
  assert.match(refresh.status[2].error, /Try later/);
  const updated = rows();
  assert.equal(updated.length, 3);
  const edited = updated.find((r) => r.id === rating.id);
  assert.equal(edited.product, product);
  assert.equal(edited.rating, 5);
  assert.equal(edited.theme, "Passkeys");
  assert.equal(edited.tone, "Positive");
  assert.equal(edited.type, "Praise");
  assert.deepEqual(
    first.filter((r) => !r.rating),
    updated.filter((r) => !r.rating),
  );
  assert.deepEqual(rows(1), [{ text: "File" }]);
  assert.equal(feeds.read().feeds.length, 3);
  assert.equal(
    (await feeds.sync({ product, channels: { hn: "No results" } })).updated,
    false,
  );
  assert.deepEqual(rows(), updated);
});
test("Removing connections preserves other products and deletes an empty public dataset", async (t) => {
  const { feeds, rows, db } = fixture(t);
  const input = { product, channels: { hn: "Atlas" } };
  const { id } = await feeds.sync(input);
  await feeds.sync({ ...input, product: "Second" });
  assert.equal(rows().length, 2);
  assert.notEqual(rows()[0].id, rows()[1].id);
  assert.equal(feeds.remove({ product, key: "hn" }).id, id);
  assert.equal(rows()[0].product, "Second");
  assert.equal(feeds.remove({ product: "Second", key: "hn" }).id, null);
  assert.deepEqual(feeds.read(), { id: null, feeds: [] });
  const next = await feeds.sync(input);
  db.prepare("DELETE FROM datasets WHERE id=?").run(next.id);
  assert.deepEqual(feeds.read(), { id: null, feeds: [] });
  assert.equal(rows(1).length, 1);
});
test("Invalid requests and empty sources never create a dataset", async (t) => {
  const { feeds, responses } = fixture(t);
  await assert.rejects(
    feeds.sync({ product, channels, limit: 500 }),
    /sample size/,
  );
  await assert.rejects(
    feeds.sync({ product, channels: { url: "anything" } }),
    /Select a source/,
  );
  await assert.rejects(feeds.sync({ product: " ", channels }), /product name/);
  responses["hn.algolia.com"] = { hits: [] };
  assert.equal(
    (await feeds.sync({ product, channels: { hn: "Atlas" } })).updated,
    false,
  );
  assert.equal(feeds.read().id, null);
});
const endpoint = "https://hn.algolia.com/api/v1/search_by_date";
test("Only approved HTTPS paths are reachable, rate limits block subsequent requests", async () => {
  let n = 0;
  const client = publicClient(async (url, options) => {
    n++;
    assert.equal(options.redirect, "error");
    return new Response(null, {
      status: 429,
      headers: { "retry-after": "30" },
    });
  });
  for (const url of [
    "http://hn.algolia.com/api/v1/search_by_date",
    endpoint + "/more",
    "https://other.test/",
    "https://api.github.com/user",
    "https://addons.mozilla.org:8888/api/v5/ratings/rating/",
  ]) {
    await assert.rejects(client(url), /Unsupported public source/);
  }
  assert.equal(n, 0);
  await assert.rejects(client(endpoint), /Rate limit/);
  await assert.rejects(client(endpoint), /Rate limit/);
  assert.equal(n, 1);
});
test("Retries a dropped connection only once", async () => {
  let n = 0;
  const client = publicClient(async () => {
    n++;
    if (n !== 2) throw Error("test", { cause: { code: "ECONNRESET" } });
    return Response.json({ hits: [] });
  });
  assert.deepEqual(await client(endpoint), { hits: [] });
  assert.equal(n, 2);
  await assert.rejects(client(endpoint), /Cannot reach/);
  assert.equal(n, 4);
});
