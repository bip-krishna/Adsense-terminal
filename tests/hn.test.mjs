import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchHN } from "../local/hn.mjs";

const hit = {
  objectID: "123",
  author: "reviewer",
  created_at: "2026-09-01T22:47:00Z",
  story_title: "Editing &amp; workflows",
  story_url: "https://untrusted.example/",
  comment_text:
    'I&#x27;d like <i>Obsidian</i> to support more formats.<p>Which <a href="https://example.com/">plugins</a> work?',
};
const fetchHits = (hits, config = { product: "Obsidian" }) =>
  fetchHN(config, async () => ({ hits }));
test("HN searches once for recent comments and keeps attributed source permalinks", async () => {
  let calls = 0;
  const rows = await fetchHN(
    { product: "Obsidian", query: "Obsidian plugins", limit: 1 },
    async (url) => {
      const target = new URL(url);
      assert.equal(target.origin, "https://hn.algolia.com");
      assert.equal(target.pathname, "/api/v1/search_by_date");
      assert.equal(target.searchParams.get("tags"), "comment");
      assert.equal(target.searchParams.get("query"), "Obsidian plugins");
      assert.equal(
        target.searchParams.get("restrictSearchableAttributes"),
        "comment_text",
      );
      calls++;
      return { hits: [hit, { ...hit, objectID: "124" }] };
    },
  );
  assert.equal(calls, 1);
  assert.deepEqual(rows, [
    {
      product: "Obsidian",
      source: "Hacker News",
      date: "2026-09-01",
      author: "reviewer",
      title: "Editing & workflows",
      externalId: "hn:123",
      url: "https://news.ycombinator.com/item?id=123",
      text: "I'd like Obsidian to support more formats. Which plugins work?",
    },
  ]);
});

test("HN drops duplicate, invalid, deleted, hiring, link-only and unrelated results", async () => {
  const rows = await fetchHits([
    { ...hit, deleted: true },
    { ...hit, dead: true },
    { ...hit, objectID: "123&x=1" },
    { ...hit, created_at: "oops" },
    { ...hit, story_title: "Ask HN: Who is hiring? (September 2026)" },
    { ...hit, comment_text: "Related project https://obsidian.md/" },
    { ...hit, comment_text: "The obsidianite is quite unusual." },
    {
      ...hit,
      comment_text:
        '<a href="https://obsidian.md">A generic message about notes</a>',
    },
    { ...hit, comment_text: "[deleted]" },
    null,
    hit,
    hit,
  ]);
  assert.equal(rows.length, 1);
  assert.match(rows[0].text, /support more formats/);
});
test("HN retains search context in long excerpts and redacts emails", async () => {
  const [row] = await fetchHits([
    {
      ...hit,
      comment_text:
        "Start ".repeat(90) +
        "user@example.net uses Obsidian for notes. " +
        "End ".repeat(90),
    },
  ]);
  assert.match(row.text, /\[email\] uses Obsidian/);
  assert.ok(row.text.length <= 362);
  assert.ok(row.text.startsWith("…") && row.text.endsWith("…"));
});
test("HN disambiguates common product names and multiword products", async () => {
  for (const [product, reject, keep] of [
    [
      "Notion",
      "The notion of a local-first project",
      "Our notes live in Notion.",
    ],
    [
      "Linear",
      "The Linear Algebra class was fun",
      "We moved from Jira to Linear.",
    ],
    [
      "VS Code",
      "Developers vs the code they ship.",
      "I switched from vim to VS Code.",
    ],
    ["C++", "I code daily in C or Python.", "I code daily in C++ and Python."],
  ]) {
    const rows = await fetchHits(
      [
        { ...hit, comment_text: reject },
        { ...hit, comment_text: keep },
      ],
      { product },
    );
    assert.deepEqual(
      rows.map((r) => r.text),
      [keep],
    );
  }
});
test("HN bounds result size and rejects empty searches and malformed responses", async () => {
  const results = await fetchHN(
    { product: "Obsidian", limit: 1000 },
    async (url) => {
      assert.equal(new URL(url).searchParams.get("hitsPerPage"), "100");
      return {
        hits: Array.from({ length: 105 }, (_, i) => ({
          ...hit,
          objectID: i + 1,
        })),
      };
    },
  );
  assert.equal(results.length, 100);
  await assert.rejects(fetchHits([], { product: "" }), /Choose a product/);
  await assert.rejects(fetchHits("bad payload"), /unexpected response/);
  assert.deepEqual(await fetchHits([]), []);
});
