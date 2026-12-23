// Read an existing App Store Connect customerReviews response offline.
// Discard reviewerNickname, API links, included developer responses and paging
// metadata. App Store Connect IDs do not identify public web permalinks.
export function importAppleReviews(payload, product) {
  const name = typeof product === "string" ? product.trim() : "";
  if (!name || name.length > 80)
    throw Error("Enter a product name of up to 80 characters for this report.");

  const data = Array.isArray(payload) ? payload : payload?.data;
  if (!Array.isArray(data) || !data.length || data.length > 10000)
    throw Error(
      "Choose an App Store Connect JSON report with 1–10,000 customer reviews.",
    );

  const rows = [];
  const seen = new Set();
  for (const [index, review] of data.entries()) {
    const invalid = (detail) =>
      Error(`App Store review ${index + 1} ${detail}.`);
    if (review?.type !== "customerReviews" || !review.attributes)
      throw invalid("must be a customerReviews resource with attributes");
    if (
      typeof review.id !== "string" ||
      !/^[a-z0-9_.:-]{1,230}$/i.test(review.id)
    )
      throw invalid("has a missing or invalid resource ID");

    const { rating, createdDate, title, body } = review.attributes;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      throw invalid("needs a star rating from 1 to 5");
    if (
      typeof createdDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)$/.test(
        createdDate,
      ) ||
      !Number.isFinite(Date.parse(createdDate)) ||
      new Date(createdDate.slice(0, 10)).toISOString().slice(0, 10) !==
        createdDate.slice(0, 10)
    )
      throw invalid("needs a valid createdDate with a time zone");
    if (
      (title != null && typeof title !== "string") ||
      (body != null && typeof body !== "string")
    )
      throw invalid("has a malformed title or body");
    const heading = title?.trim() || "";
    const text = [heading, body?.trim()].filter(Boolean).join("\n\n");
    if (!text) throw invalid("needs a title or body");
    if (seen.has(review.id)) continue;
    seen.add(review.id);
    rows.push({
      product: name,
      source: "Apple App Store",
      externalId: "apple:" + review.id,
      date: new Date(createdDate).toISOString().slice(0, 10),
      title: heading,
      text,
      rating,
      tone: rating >= 4 ? "Positive" : rating === 3 ? "Neutral" : "Negative",
    });
  }
  return rows;
}
