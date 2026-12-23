import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  brandDirectory,
  candidates,
  identityInfo,
} from "../local/directory.mjs";
import { competitorService } from "../local/competitors.mjs";
import { publicFeeds } from "../local/feeds.mjs";
import { playRow } from "../local/play.mjs";
import { playStore } from "../local/play-store.mjs";
import { youtubeSearch } from "../local/youtube.mjs";
import { fetchMentions } from "../local/github.mjs";
import { directoryFixture, product } from "./directory-fixture.mjs";

function setup(t, get = directoryFixture, collect) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(
    "PRAGMA foreign_keys=ON; CREATE TABLE datasets(id INTEGER PRIMARY KEY,name TEXT,items TEXT,count INTEGER)",
  );
  const feeds = publicFeeds(db, get);
  const plays = playStore(db, collect);
  const items = (id) =>
    JSON.parse(
      db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
    );
  return {
    db,
    feeds,
    plays,
    items,
    ...competitorService({ feeds, plays, get }),
  };
}

test("suggestions rank exact names, remove noise, deduplicate and cache searches", async () => {
  const match = {
    id: "Q32",
    label: product,
    description: "note taking software",
  };
  const results = candidates(
    [
      {
        ...match,
        id: "Q15",
        label: product + " Group",
        description: "technology company",
      },
      { ...match, id: "Q31", description: "founder of a technology company" },
      {
        ...match,
        id: "Q16",
        description: "computer operation on binary numerals",
      },
      match,
      match,
    ],
    product,
  );
  assert.deepEqual(
    results.map((r) => r.entity),
    ["Q32", "Q15"],
  );
  let count = 0;
  const directory = brandDirectory(async (url) => {
    count++;
    return directoryFixture(url);
  });
  const [a, b] = await Promise.all([
    directory.search("quill"),
    directory.search(" Quill "),
  ]);
  assert.deepEqual(a, b);
  assert.equal(a[0].name, product);
  assert.equal(count, 1);
  assert.throws(() => directory.search("https://private.local"), /company/);
  await assert.rejects(directory.details("../items"), /selection/);
  assert.equal(count, 1);
});

test("analyze by name discovers the right extension, real evidence types and separate reading links", async (t) => {
  const { analyze, feeds, items, db } = setup(t);
  const result = await analyze({ product: "quill orbit" });
  assert.equal(result.product, product);
  assert.equal(result.updated, true);
  const [profile] = feeds.profiles();
  assert.equal(profile.domain, "quill-orbit.dev");
  assert.equal(profile.stories.length, 1);
  assert.equal(
    profile.links.find((x) => x.label === "App Store").url,
    "https://apps.apple.com/us/app/id12347658",
  );
  assert.equal(
    feeds.read().feeds.find((x) => x.key === "mozilla").value,
    "quill-orbit",
  );
  const rows = items(result.id);
  assert.deepEqual(rows.map((r) => r.channel).sort(), [
    "github",
    "hn",
    "mozilla",
    "superuser",
  ]);
  const question = rows.find((r) => r.channel === "superuser");
  assert.equal(question.authorUrl, "https://superuser.com/users/331");
  assert.equal(question.license, "CC BY-SA 4.0");
  assert.doesNotMatch(question.text, /<p>/);
  assert.equal(feeds.activity()[0].count, 4);
  assert.ok(feeds.activity()[0].positive > 0);
  await analyze({ product });
  assert.equal(items(result.id).length, 4);
  db.prepare("DELETE FROM datasets WHERE id=?").run(result.id);
  assert.deepEqual(feeds.profiles(), []);
  assert.deepEqual(feeds.activity(), []);
});

test("an ambiguous company needs a selection and cannot silently switch entity", async (t) => {
  const { analyze, feeds } = setup(t, (url) => {
    const data = directoryFixture(url);
    if (data.search)
      data.search.push({
        id: "Q202",
        label: product,
        description: "Hardware company",
      });
    return data;
  });
  const { choices } = await analyze({ product });
  assert.equal(choices.length, 2);
  assert.equal(feeds.read().id, null);
  assert.equal((await analyze({ product, entity: "Q991020" })).updated, true);
  await assert.rejects(
    analyze({ product, entity: "Q202" }),
    /different company/,
  );
  await assert.rejects(
    analyze({ product: "Another Brand", entity: "Q991020" }),
    /changed/,
  );
});

test("automatic Play sample uses the existing local archive without changing it or sending a Play request", async (t) => {
  const app = "dev.quill.orbit",
    updated = "2026-05-05T00:00:00.000Z";
  let playCalls = 0;
  const { plays, items, feeds, analyze } = setup(
    t,
    (url) => {
      if (new URL(url).hostname === "play.google.com") playCalls++;
      return directoryFixture(url);
    },
    async () => ({
      rows: Array.from({ length: 150 }, (_, i) =>
        playRow(product, app, {
          id: "review-id-" + i,
          score: 5,
          text: "Great app " + i,
          date: "2026-05-02",
        }),
      ),
      stats: { product, appId: app, reason: "limit", updated },
    }),
  );
  const archive = await plays.sync({ app, product, limit: 150 });
  const before = items(archive.id);
  const { id } = await analyze({ product });
  assert.notEqual(id, archive.id);
  const linked = feeds.read().feeds.find((f) => f.key === "play");
  assert.equal(linked.archive, true);
  assert.equal(linked.updated, updated);
  assert.equal(playCalls, 0);
  assert.equal(items(id).filter((r) => r.channel === "play").length, 100);
  assert.equal(before.length, 150);
  assert.deepEqual(items(archive.id), before);
});

test("offline, concurrent or cancelled analysis preserves the last saved results", async (t) => {
  let offline = false;
  const { analyze, feeds, items } = setup(t, async (url) => {
    if (offline) throw Error("Offline");
    return directoryFixture(url);
  });
  const pending = analyze({ product });
  await assert.rejects(analyze({ product }), /already/);
  const { id } = await pending;
  const before = items(id),
    sources = feeds.read();
  offline = true;
  assert.equal((await analyze({ product })).updated, false);
  assert.deepEqual(feeds.read(), sources);
  assert.deepEqual(items(id), before);
  offline = false;
  const abort = new AbortController();
  const request = analyze({ product }, abort.signal);
  abort.abort();
  await assert.rejects(request, { name: "AbortError" });
  assert.deepEqual(feeds.read(), sources);
});

test("GitHub mentions require the correct title, issue and public repo", async () => {
  const good = {
    title: product + " editor freezes",
    number: 42,
    user: { type: "User", login: "test-user" },
    repository_url: "https://api.github.com/repos/other/project",
    created_at: "2026-05-10",
  };
  const rows = await fetchMentions({ product, query: product }, async () => ({
    items: [
      good,
      { ...good, title: product + "er" },
      { ...good, user: { type: "Bot" } },
      { ...good, pull_request: {} },
      { ...good, repository_url: "https://elsewhere.invalid/" },
    ],
  }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].url, "https://github.com/other/project/issues/42");
  assert.equal(rows[0].source, "GitHub mentions");
});

test("directory fields do not turn malformed links into profile destinations", () => {
  const claims = Object.fromEntries(
    Object.entries({
      P856: "https://private.local",
      P1324: "https://example.org/repo",
      P3418: "?redirect=home",
      P2397: "fake",
      P2002: "user/name",
    }).map(([key, value]) => [key, [{ mainsnak: { datavalue: { value } } }]]),
  );
  const info = identityInfo({ claims });
  for (const name of ["domain", "repo", "appId", "youtube", "twitter"])
    assert.equal(info[name], undefined);
});

test("video lookup sends a name and returns video IDs without including the key in the URL", async () => {
  const key = "development_key_fixture";
  const results = await youtubeSearch({ product, key }, async (url, token) => {
    const dest = new URL(url);
    assert.equal(dest.origin, "https://youtube.googleapis.com");
    assert.equal(dest.searchParams.get("q"), product + " review");
    assert.ok(token);
    assert.equal(dest.searchParams.has("key"), false);
    return {
      items: ["abc12345_Xy", "/bad"].map((videoId) => ({
        id: { videoId },
        snippet: { title: product, channelTitle: "Reviews" },
      })),
    };
  });
  assert.deepEqual(results, [
    { id: "abc12345_Xy", title: product, channel: "Reviews" },
  ]);
});

test("a failed HN request skips optional stories and preserves other sources", async (t) => {
  const tags = [];
  const { analyze, feeds } = setup(t, (url) => {
    const u = new URL(url);
    if (u.hostname === "hn.algolia.com") {
      tags.push(u.searchParams.get("tags"));
      throw Error("Host unavailable");
    }
    return directoryFixture(url);
  });
  assert.equal((await analyze({ product })).updated, true);
  assert.deepEqual(tags, ["comment"]);
  assert.equal(feeds.activity()[0].count, 3);
  assert.deepEqual(feeds.profiles()[0].stories, []);
  assert.equal(
    feeds.profiles()[0].status.find((s) => s.key === "hn").error,
    "Host unavailable",
  );
});
