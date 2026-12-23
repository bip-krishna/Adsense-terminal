// Only the app ID is used, never URL parameters or links in review text.
function steamApp(input) {
  const invalid = () =>
    Error("Enter a numeric Steam app ID or a Steam store app URL.");
  let id = String(input ?? "").trim();
  if (/^https:\/\//i.test(id)) {
    if (!URL.canParse(id)) throw invalid();
    const url = new URL(id);
    if (
      url.origin !== "https://store.steampowered.com" ||
      url.username ||
      url.password
    )
      throw invalid();
    id = url.pathname.match(/^\/app\/(\d+)(?:\/[^/]+)?\/?$/)?.[1] ?? "";
  }
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 4294967295) throw invalid();
  return Number(id);
}

function excerpt(body) {
  if (typeof body !== "string") return "";
  const text = body
    .slice(0, 12000)
    .replace(
      /\[\/?(?:b|i|u|h[1-3]|strike|spoiler|quote|url|list|olist|\*|code|hr|previewyoutube|img|table|tr|th|td)(?:=[^\]\r\n]{1,1000})?\]/gi,
      " ",
    )
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/(^|\s)@[\w-]+/g, "$1[account]")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 500 ? text.slice(0, 499).trimEnd() + "…" : text;
}

// https://partner.steamgames.com/doc/webapi/IUserReviewsService#GetAppReviews
// One public page, newest first, with Valve's default off-topic filtering.
export async function fetchSteam({ product, app, limit = 30 }, getJSON) {
  const appid = steamApp(app);
  const target = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 30));
  const url = new URL(
    "https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/",
  );
  url.searchParams.set(
    "input_json",
    JSON.stringify({
      appid,
      filter: 1, // Recent
      languages: ["english"],
      review_type: 0, // All recommendations
      purchase_type: 1, // Include purchases outside Steam
      num_per_page: target,
    }),
  );
  const { response } = (await getJSON(url.href)) ?? {};
  // Steam may omit a repeated field when the list is empty.
  if (
    response?.reviews == null &&
    (response?.query_summary?.num_reviews === 0 ||
      response?.total_matching === 0)
  )
    return [];
  if (!Array.isArray(response?.reviews))
    throw Error("Unexpected Steam reviews response. Check the Steam app ID.");
  const rows = [],
    seen = new Set();
  for (const item of response.reviews) {
    const id = item?.recommendationid;
    const profile = item?.author?.steamid;
    const created = item?.timestamp_created;
    if (
      (typeof id !== "string" && !Number.isSafeInteger(id)) ||
      !/^[1-9]\d{0,19}$/.test(id) ||
      seen.has(String(id)) ||
      typeof profile !== "string" ||
      !/^\d{17}$/.test(profile) ||
      typeof item.voted_up !== "boolean" ||
      !Number.isSafeInteger(created) ||
      created <= 0 ||
      created >= 4102444800
    )
      continue;
    const text = excerpt(item.review);
    if (!text) continue;
    seen.add(String(id));
    rows.push({
      product,
      text,
      date: new Date(created * 1000).toISOString().slice(0, 10),
      source: "Steam",
      externalId: "steam:" + id,
      url:
        "https://steamcommunity.com/profiles/" +
        profile +
        "/recommended/" +
        appid +
        "/",
      recommended: item.voted_up,
      tone: item.voted_up ? "Positive" : "Negative",
    });
    if (rows.length === target) break;
  }
  return rows;
}
