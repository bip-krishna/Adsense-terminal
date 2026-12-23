// Preloaded only by the in-memory browser test. Exercise the real HTTP stream,
// cancellation, collection and storage without a Google request.
import play from "google-play-scraper";

play.reviews = async ({ appId, nextPaginationToken }) => {
  if (appId !== "com.x8bit.bitwarden") throw Error("Unexpected test app");
  const review = {
    id: "review-test-001",
    text: "Test review of autofill",
    score: 2,
    date: "2025-04-12T00:00:00.000Z",
    version: "1.2.3",
  };
  return !nextPaginationToken
    ? { data: [review], nextPaginationToken: "page-2" }
    : {
        data: [
          review,
          { ...review, id: "review-test-002", score: 5, text: "Easy setup" },
        ],
        nextPaginationToken: null,
      };
};

import { directoryFixture } from "./directory-fixture.mjs";
if (process.env.ADSP_TEST === "1") {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    if (
      u.hostname === "127.0.0.1" ||
      (process.env.LIVE_FEEDS &&
        [
          "community.bitwarden.com",
          "api.steampowered.com",
          "play.google.com",
        ].includes(u.hostname) &&
        !u.href.includes("dev.quill.orbit"))
    )
      return original(url, options);
    const result = directoryFixture(url);
    return typeof result === "string"
      ? new Response(result)
      : Response.json(result);
  };
}
