import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchSteam } from "../local/steam.mjs";

const options = { product: "Stardew Valley", app: "413150" };
const review = {
  recommendationid: "12345",
  author: { steamid: "76561198000000000", playtime_forever: 300 },
  timestamp_created: Date.parse("2026-08-09T23:59:00Z") / 1000,
  voted_up: false,
  review: "[b]Beautiful game[/b] but I lost my save.",
  hardware: { os: "Windows" },
};

test("Steam accepts store URLs and uses the keyless recent reviews method", async () => {
  const rows = await fetchSteam(
    {
      ...options,
      app: "https://store.steampowered.com/app/413150/Stardew_Valley/?l=en&key=ignored",
      limit: 10,
    },
    async (href) => {
      const url = new URL(href);
      assert.equal(url.origin, "https://api.steampowered.com");
      assert.equal(url.pathname, "/IUserReviewsService/GetAppReviews/v1/");
      assert.deepEqual([...url.searchParams.keys()], ["input_json"]);
      assert.deepEqual(JSON.parse(url.searchParams.get("input_json")), {
        appid: 413150,
        filter: 1,
        languages: ["english"],
        review_type: 0,
        purchase_type: 1,
        num_per_page: 10,
      });
      return { response: { reviews: [review] } };
    },
  );
  assert.deepEqual(rows, [
    {
      product: options.product,
      text: "Beautiful game but I lost my save.",
      date: "2026-08-09",
      source: "Steam",
      externalId: "steam:12345",
      url: "https://steamcommunity.com/profiles/76561198000000000/recommended/413150/",
      recommended: false,
      tone: "Negative",
    },
  ]);
});

test("Steam rejects malformed IDs, arbitrary links and ambiguous URLs before fetching", async () => {
  let called = false;
  for (const app of [
    "",
    "0",
    "4294967296",
    "1&x=7",
    "https://",
    "http://store.steampowered.com/app/5",
    "https://person@store.steampowered.com/app/5",
    "https://store.steampowered.com.invalid/app/5",
    "https://store.steampowered.com/sub/5/",
  ]) {
    await assert.rejects(
      fetchSteam({ ...options, app }, async () => {
        called = true;
      }),
      /Steam app ID/,
    );
  }
  assert.equal(called, false);
});

test("Steam filters invalid and duplicate reviews, redacts contact details and bounds excerpts", async () => {
  let calls = 0;
  const rows = await fetchSteam({ ...options, limit: 500 }, async (href) => {
    calls++;
    assert.equal(
      JSON.parse(new URL(href).searchParams.get("input_json")).num_per_page,
      100,
    );
    return {
      response: {
        cursor: "next",
        reviews: [
          null,
          { ...review, author: { steamid: "invalid" } },
          { ...review, timestamp_created: Infinity },
          { ...review, review: "https://example.org" },
          { ...review, voted_up: "false" },
          { ...review, recommendationid: 9007199254740992 },
          review,
          { ...review, recommendationid: 12345 },
          {
            ...review,
            recommendationid: "567",
            voted_up: true,
            review:
              "[url=https://example.org]More[/url] a@example.org @someone " +
              "x".repeat(600),
          },
        ],
      },
    };
  });
  assert.equal(calls, 1);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].tone, "Positive");
  assert.equal(rows[1].recommended, true);
  assert.equal(rows[1].text.length, 500);
  assert.doesNotMatch(rows[1].text, /example|someone/);
});

test("Steam distinguishes an empty page from malformed responses and request failures", async () => {
  const rows = await fetchSteam(
    { ...options, app: 413150, limit: 1 },
    async () => ({
      response: { reviews: [review, { ...review, recommendationid: "3" }] },
    }),
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(
    await fetchSteam(options, async () => ({
      response: { query_summary: { num_reviews: 0 } },
    })),
    [],
  );
  await assert.rejects(
    fetchSteam(options, async () => ({})),
    /Unexpected Steam/,
  );
  await assert.rejects(
    fetchSteam(options, async () => {
      throw Error("Offline");
    }),
    /Offline/,
  );
});
