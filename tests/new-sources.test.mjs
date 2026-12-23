import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchPlay } from "../local/play.mjs";
import { youtubeComments } from "../local/youtube.mjs";
import { publicClient } from "../local/public-api.mjs";
import { normalize, refreshLabels } from "../src/data.js";
import { readReport, combineReports } from "../src/reports.js";

const product = "Example";
const app = "com.example.demo";
function playCard(id, when = "March 11, 2025") {
  return `<section><header data-review-id="review-${id}"><div>private-name</div><div><div aria-label="Rated 1 stars out of five stars"></div><span>${when}</span></div></header><div>Great &amp; easy<script>ignored</script> hi@example.com</div><div>Reply</div></section>`;
}
test("Play reads public listing highlights only, ignoring author, scripts and replies", async () => {
  const html =
    "<html>" +
    playCard(0, "March 34, 2026") +
    playCard(1) +
    playCard(1) +
    playCard(2) +
    playCard(3) +
    playCard(4) +
    "</html>";
  const rows = await fetchPlay(
    {
      product,
      app:
        "https://play.google.com/store/apps/details?id=" +
        app +
        "&token=do-not-forward",
      limit: 50,
    },
    async (link) => {
      assert.equal(
        link,
        "https://play.google.com/store/apps/details?id=" + app + "&hl=en&gl=US",
      );
      return html;
    },
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].text, "Great & easy [email]");
  assert.equal(rows[0].date, "2025-03-11");
  assert.equal(rows[0].rating, 1);
  assert.match(rows[0].url, /reviewId=review-1$/);
  assert.equal(refreshLabels({ ...rows[0], channel: "play" }).tone, "Negative");
  assert.equal(normalize(rows).length, 3);
});
test("Play rejects untrusted URLs and missing review cards", async () => {
  for (const value of [
    "https://www.example.org/store/apps/details?id=foo.bar",
    "https://play.google.com/store/search?id=a.b",
    "a.b?c",
    "no package",
  ])
    await assert.rejects(
      fetchPlay({ product, app: value }, () => assert.fail()),
      /Android package/,
    );
  await assert.rejects(
    fetchPlay({ product, app }, async () => "<html>no reviews</html>"),
    /No readable/,
  );
});
test("Steam recommendations preserve false through normalization and label refresh", () => {
  const row = normalize([
    {
      product,
      text: "Great",
      source: "Steam",
      recommended: false,
      tone: "Negative",
    },
  ])[0];
  const labeled = refreshLabels({ ...row, channel: "steam" });
  assert.equal(labeled.recommended, false);
  assert.equal(labeled.tone, "Negative");
  assert.equal(labeled.rating, undefined);
});
test("Read App Store JSON and UTF-16 Play report together while dropping private fields", async () => {
  const apple = await readReport(
    new File(
      [
        JSON.stringify({
          data: [
            {
              type: "customerReviews",
              id: "id1",
              attributes: {
                rating: 4,
                createdDate: "2026-11-15T11:17:00Z",
                body: "Useful",
                reviewerNickname: "private-name",
              },
            },
          ],
        }),
      ],
      "One.json",
    ),
  );
  const play = await readReport(
    new File(
      [
        Buffer.from(
          "\ufeffPackage Name,Review Submit Date and Time,Star Rating,Review Text\r\ncom.app,2026-10-11T00:00:00Z,1,Does not work",
          "utf16le",
        ),
      ],
      "Two.csv",
    ),
  );
  const result = combineReports([apple, { ...play, product: "Two" }]);
  assert.deepEqual(
    result.rows.map((x) => [x.product, x.rating, x.tone]),
    [
      ["One", 4, "Positive"],
      ["Two", 1, "Negative"],
    ],
  );
  assert.ok(!JSON.stringify(result).includes("private-name"));
});
const video = "abc123def45";
const key = "example-key-for-testing";
test("YouTube sends a key header only to the fixed comments endpoint, strips tracking and renders plain comment data", async (t) => {
  const { YOUTUBE_API_KEY: original } = process.env;
  delete process.env.YOUTUBE_API_KEY;
  t.after(() => {
    if (original) process.env.YOUTUBE_API_KEY = original;
  });
  const transport = publicClient(async (url, opts) => {
    assert.equal(
      url.origin + url.pathname,
      "https://youtube.googleapis.com/youtube/v3/commentThreads",
    );
    assert.equal(url.searchParams.get("videoId"), video);
    assert.equal(url.searchParams.get("textFormat"), "plainText");
    assert.ok(!url.href.includes("tracking") && !url.href.includes(key));
    assert.equal(opts.headers["X-Goog-Api-Key"], key);
    assert.equal(opts.redirect, "error");
    return Response.json({
      items: [
        {
          snippet: {
            topLevelComment: {
              id: "abc-1",
              snippet: {
                textDisplay: "I have a question",
                authorDisplayName: "Viewer",
                authorChannelUrl: "javascript:bad",
                publishedAt: "2026-01-01T01:00:00Z",
              },
            },
          },
        },
      ],
    });
  });
  for (const link of [
    "https://youtu.be/" + video + "?tracking=yes",
    "https://www.youtube.com/watch?v=" + video,
    "https://youtube.com/shorts/" + video,
    video,
  ]) {
    const result = await youtubeComments({ video: link, key }, transport);
    assert.equal(
      result.comments[0].url,
      "https://www.youtube.com/watch?v=" + video + "&lc=abc-1",
    );
    assert.equal(result.comments[0].profile, null);
    assert.ok(!JSON.stringify(result).includes(key));
  }
  await assert.rejects(
    transport("https://play.google.com/store/apps/details", key),
    /credential destination/,
  );
  await assert.rejects(
    youtubeComments({ video, key: "" }, transport),
    /API key/,
  );
});
test("YouTube surfaces useful errors without echoing secrets", async () => {
  await assert.rejects(
    youtubeComments({ video: "https://fake.example/watch?v=" + video, key }),
    /public YouTube/,
  );
  for (const [reason, pattern] of [
    ["commentsDisabled", /turned off/],
    ["quotaExceeded", /quota reached/],
    ["other", /declined/],
  ]) {
    await assert.rejects(
      youtubeComments(
        { video, key },
        publicClient(async () =>
          Response.json(
            { error: { message: key, errors: [{ reason }] } },
            { status: 403 },
          ),
        ),
      ),
      (e) => pattern.test(e.message) && !e.message.includes(key),
    );
  }
});
