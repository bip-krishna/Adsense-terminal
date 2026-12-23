// The input can select an extension, never an arbitrary network destination.
function addonSlug(input) {
  const invalid = () =>
    Error("Enter a Firefox add-on slug or its https://addons.mozilla.org URL.");
  let slug = String(input ?? "").trim();
  if (/^https:\/\//i.test(slug)) {
    if (!URL.canParse(slug)) throw invalid();
    const url = new URL(slug);
    if (
      url.origin !== "https://addons.mozilla.org" ||
      url.username ||
      url.password
    )
      throw invalid();
    slug =
      url.pathname.match(
        /^\/(?:[a-z-]+\/)?firefox\/addon\/([^/]+)(?:\/reviews(?:\/\d+)?)?\/?$/i,
      )?.[1] ?? "";
  }
  if (!/^[a-z0-9_-]{1,100}$/i.test(slug)) throw invalid();
  return slug.toLowerCase();
}

function excerpt(body) {
  if (typeof body !== "string") return "";
  const text = body
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/(^|\s)@[\w-]+/g, "$1[account]")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 500 ? text.slice(0, 499).trimEnd() + "…" : text;
}

// AMO returns each reviewer's latest rating. The language option localizes
// add-on metadata only, so keep original-language text and derive tone from stars.
export async function fetchMozilla({ product, addon, limit = 30 }, getJSON) {
  const slug = addonSlug(addon);
  const target = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 30));
  const rows = [],
    seen = new Set();
  for (let page = 1; page <= 2; page++) {
    const url = new URL("https://addons.mozilla.org/api/v5/ratings/rating/");
    url.search = new URLSearchParams({
      addon: slug,
      filter: "without_empty_body",
      page_size: String(Math.min(50, target)),
      page: String(page),
      lang: "en-US",
    });
    const data = await getJSON(url.href);
    if (!Array.isArray(data?.results))
      throw Error("Unexpected Firefox Add-ons ratings response.");
    for (const review of data.results) {
      if (
        !review ||
        review.is_deleted ||
        review.is_developer_reply ||
        review.is_latest === false ||
        !Number.isSafeInteger(review.id) ||
        review.id < 1 ||
        seen.has(review.id) ||
        !Number.isInteger(review.score) ||
        review.score < 1 ||
        review.score > 5
      )
        continue;
      const text = excerpt(review.body);
      const created = String(review.created);
      if (
        !text ||
        !/^\d{4}-\d{2}-\d{2}(T|$)/.test(created) ||
        !Number.isFinite(Date.parse(created))
      )
        continue;
      const date = new Date(created).toISOString().slice(0, 10);
      if (
        new Date(created.slice(0, 10)).toISOString().slice(0, 10) !==
        created.slice(0, 10)
      )
        continue;
      seen.add(review.id);
      rows.push({
        product,
        text,
        date,
        source: "Firefox Add-ons",
        externalId: "mozilla:" + review.id,
        url:
          "https://addons.mozilla.org/en-US/firefox/addon/" +
          slug +
          "/reviews/" +
          review.id +
          "/",
        rating: review.score,
        tone:
          review.score >= 4
            ? "Positive"
            : review.score === 3
              ? "Neutral"
              : "Negative",
      });
      if (rows.length === target) return rows;
    }
    // Never follow a URL provided by the response. Build the next request above.
    if (!data.next || !data.results.length) break;
  }
  return rows;
}
