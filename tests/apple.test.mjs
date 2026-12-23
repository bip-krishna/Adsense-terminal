import { test } from "node:test";
import assert from "node:assert/strict";
import { importAppleReviews } from "../src/apple.js";
import { normalize } from "../src/data.js";

const review = {
  type: "customerReviews",
  id: "00000000-0000-4000-8000-000000000011",
  attributes: {
    rating: 5,
    title: "Smooth autofill",
    body: "Works on my phone.",
    createdDate: "2026-10-01T21:00:00-07:00",
    territory: "USA",
    reviewerNickname: "private",
  },
  links: { self: "https://example.invalid/private" },
};

test("App Store Connect imports dated customer reviews, excluding identity and private API links", () => {
  const rows = importAppleReviews(
    {
      data: [review],
      included: [
        {
          type: "customerReviewResponses",
          attributes: { responseBody: "staff response" },
        },
      ],
      links: { next: "https://example.invalid/next" },
    },
    " Atlas ",
  );
  assert.deepEqual(rows, [
    {
      product: "Atlas",
      source: "Apple App Store",
      externalId: "apple:" + review.id,
      date: "2026-10-02",
      title: "Smooth autofill",
      text: "Smooth autofill\n\nWorks on my phone.",
      rating: 5,
      tone: "Positive",
    },
  ]);
  const stored = normalize(normalize(rows));
  assert.equal(stored[0].rating, 5);
  assert.equal(stored[0].externalId, rows[0].externalId);
  assert.equal(stored[0].tone, "Positive");
});

test("App Store Connect accepts the data array, deduplicates by ID and uses stars over keywords", () => {
  const rating = (n) => ({
    ...review,
    id: String(n),
    attributes: {
      ...review.attributes,
      title: null,
      rating: n,
      body: "This worked great until v" + n,
    },
  });
  const rows = importAppleReviews([1, 2, 3, 4, 5, 5].map(rating), "Atlas");
  assert.deepEqual(
    normalize(rows).map((r) => r.tone),
    ["Negative", "Negative", "Neutral", "Positive", "Positive"],
  );
});

test("App Store Connect rejects empty or foreign reports and identifies the malformed review", () => {
  assert.throws(() => importAppleReviews([review], " "), /product name/);
  for (const payload of [
    null,
    {},
    { feed: {} },
    { data: [] },
    { data: new Array(10001) },
  ]) {
    assert.throws(() => importAppleReviews(payload, "Atlas"), /JSON report/);
  }
  for (const value of [
    null,
    { ...review, type: "customerReviewResponses" },
    { ...review, id: "" },
    ...[
      { rating: 0 },
      { rating: 6 },
      { rating: "4" },
      { createdDate: "2026-02-30T02:00:00Z" },
      { createdDate: "2026-01-10T02:00:00" },
      { body: " ", title: null },
      { body: {} },
    ].map((change) => ({
      ...review,
      attributes: { ...review.attributes, ...change },
    })),
  ]) {
    assert.throws(
      () => importAppleReviews({ data: [review, value] }, "Atlas"),
      /review 2/,
    );
  }
});
