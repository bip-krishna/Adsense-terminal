import { test } from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { importPlayReviews, isPlayReport } from "../src/play-report.js";
import { normalize } from "../src/data.js";

const example = {
  "Package Name": "com.example.notes",
  "Review Submit Date and Time": "2026-04-02T10:30:00Z",
  "Star Rating": "4",
  "Review Text": "Smooth sync",
};

test("Play Console report detection distinguishes review reports from normal imports and rating aggregates", () => {
  for (const input of [
    null,
    {},
    [],
    [null],
    [{ product: "App", text: "Fine" }],
    [{ "Package Name": "a.b", "Star Rating": "3" }],
  ])
    assert.equal(isPlayReport(input), false);
  assert.equal(isPlayReport([example]), true);
  assert.throws(() => importPlayReviews([{}]), /Play Console/);
});

test("Play Console import takes only public review fields and strips obvious contact details", () => {
  const csv = Papa.unparse([
    {
      ...example,
      "App Version Code": "10",
      Device: "hammerhead",
      "Reviewer Language": "en",
      "Review Submit Millis Since Epoch": "1775125800000",
      "Review Last Update Date and Time": "2026-04-09T12:00:00Z",
      "Review Title": "Smooth, fast",
      "Review Text":
        "私のノート. Email abc@example.com, call +1 (123) 456-7890 or @name. https://private.invalid/secret",
      "Developer Reply Text": "Confidential",
      "Review Link": "https://play.google.com/apps/publish/?dev_acc=secret",
    },
  ]);
  const { data } = Papa.parse(csv, { header: true });
  const rows = importPlayReviews(data, " My Notes ");
  assert.deepEqual(rows, [
    {
      product: "My Notes",
      source: "Google Play",
      date: "2026-04-02",
      rating: 4,
      sentiment: "Positive",
      text: "Smooth, fast\n\n私のノート. Email [email], call [phone] or [account].",
    },
  ]);
  const normalized = normalize(rows);
  assert.equal(normalized[0].rating, 4);
  assert.equal(normalized[0].tone, "Positive");
  assert.equal(normalized[0].url, "");
});

test("Play Console preserves separate packages, skips star-only rows, supports titles and epoch submission dates", () => {
  const rows = importPlayReviews(
    [
      {
        ...example,
        "Star Rating": 1,
        "Review Text": "Great idea but unusable",
      },
      { ...example, "Review Text": "   " },
      {
        "Package Name": "com.example.notes2",
        "Review Title": "Neutral",
        "Review Submit Millis Since Epoch": Date.parse("2026-03-01T23:35:00Z"),
        "Star Rating": 3,
      },
    ],
    "Combined",
  );
  assert.deepEqual(
    rows.map((r) => [r.product, r.sentiment, r.date]),
    [
      ["com.example.notes", "Negative", "2026-04-02"],
      ["com.example.notes2", "Neutral", "2026-03-01"],
    ],
  );
  assert.equal(rows[1].text, "Neutral");
  assert.equal(
    importPlayReviews([example])[0].product,
    example["Package Name"],
  );
  assert.deepEqual(importPlayReviews([{ ...example, "Review Text": "" }]), []);
});

test("Play Console import flags invalid ratings, missing packages and impossible submission dates", () => {
  for (const invalid of [
    { "Package Name": "" },
    { "Star Rating": "0" },
    { "Star Rating": "2.5" },
    { "Review Submit Date and Time": "" },
    { "Review Submit Date and Time": "2026-02-30T12:00:00Z" },
  ]) {
    assert.throws(
      () => importPlayReviews([example, { ...example, ...invalid }]),
      /line 3/,
    );
  }
});
