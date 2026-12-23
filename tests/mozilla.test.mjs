import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchMozilla } from "../local/mozilla.mjs";

const options = { product: "Bitwarden", addon: "bitwarden-password-manager" };
const review = {
  id: 51,
  body: "Fast sync",
  score: 5,
  created: "2026-11-01T15:04:05Z",
};

test("Mozilla accepts official extension URLs, requests written ratings and links each review", async () => {
  const rows = await fetchMozilla(
    {
      ...options,
      addon:
        "https://addons.mozilla.org/en-US/firefox/addon/bitwarden-password-manager/?utm_source=test",
    },
    async (href) => {
      const url = new URL(href);
      assert.equal(url.origin, "https://addons.mozilla.org");
      assert.equal(url.pathname, "/api/v5/ratings/rating/");
      assert.equal(url.searchParams.get("addon"), options.addon);
      assert.equal(url.searchParams.get("filter"), "without_empty_body");
      return { results: [{ ...review, user: { name: "Private" } }] };
    },
  );
  assert.deepEqual(rows, [
    {
      product: "Bitwarden",
      source: "Firefox Add-ons",
      date: "2026-11-01",
      text: "Fast sync",
      tone: "Positive",
      rating: 5,
      externalId: "mozilla:51",
      url: "https://addons.mozilla.org/en-US/firefox/addon/bitwarden-password-manager/reviews/51/",
    },
  ]);
});

test("Mozilla rejects foreign, malformed and ambiguous add-on identifiers before fetching", async () => {
  let called = false;
  for (const addon of [
    "",
    "https://",
    "fake?attack=1",
    "https://addons.mozilla.org.evil.test/firefox/addon/abc/",
    "https://foo@addons.mozilla.org/firefox/addon/abc/",
    "https://addons.mozilla.org/firefox/user/123/",
  ]) {
    await assert.rejects(
      fetchMozilla({ ...options, addon }, async () => {
        called = true;
      }),
      /add-on slug/,
    );
  }
  assert.equal(called, false);
});

test("Mozilla omits deleted, duplicate, empty, invalid and reply records and uses bounded pages", async () => {
  const calls = [];
  const rows = await fetchMozilla({ ...options, limit: 500 }, async (href) => {
    const url = new URL(href);
    calls.push(url.searchParams.get("page"));
    assert.equal(url.origin, "https://addons.mozilla.org");
    assert.equal(url.searchParams.get("page_size"), "50");
    const results =
      calls.length === 1
        ? [
            null,
            { ...review, is_deleted: true },
            { ...review, is_developer_reply: true },
            { ...review, is_latest: false },
            { ...review, body: "  " },
            { ...review, score: 7 },
            { ...review, created: "bad date" },
            { ...review, created: "2026-02-30T00:00:00Z" },
            { ...review, body: "很棒", score: 4 },
          ]
        : [
            review,
            {
              ...review,
              id: 52,
              body: "Contact abc@example.com. " + "x".repeat(600),
              score: 3,
            },
            { ...review, id: 53, score: 2 },
            { ...review, id: 54, score: 1 },
          ];
    return { next: "https://example.invalid/2", results };
  });
  assert.deepEqual(calls, ["1", "2"]);
  assert.deepEqual(
    rows.map((r) => r.tone),
    ["Positive", "Neutral", "Negative", "Negative"],
  );
  assert.equal(rows[0].text, "很棒");
  assert.equal(rows[1].text.length, 500);
  assert.doesNotMatch(rows[1].text, /example.com/);
});

test("Mozilla honors sample size and surfaces provider failures", async () => {
  const rows = await fetchMozilla({ ...options, limit: 1 }, async () => ({
    results: [review, { ...review, id: 52 }],
  }));
  assert.equal(rows.length, 1);
  await assert.rejects(
    fetchMozilla(options, async () => ({})),
    /Unexpected Firefox/,
  );
  await assert.rejects(
    fetchMozilla(options, async () => {
      throw Error("Offline");
    }),
    /Offline/,
  );
});
