import { forumHosts } from "./forums.mjs";
// Outbound requests are opt-in. Only these public read endpoints can be reached.
const allowed = new Map([
  [
    "api.github.com",
    /^\/(?:repos\/[a-z0-9-]+\/[a-z0-9_.-]+\/issues|search\/(?:repositories|issues))$/i,
  ],
  ["www.wikidata.org", /^\/w\/api\.php$/],
  ["itunes.apple.com", /^\/search$/],
  ["store.steampowered.com", /^\/api\/storesearch\/$/],
  ["api.stackexchange.com", /^\/2\.3\/search\/advanced$/],
  ["hn.algolia.com", /^\/api\/v1\/search_by_date$/],
  ["addons.mozilla.org", /^\/api\/v5\/(?:ratings\/rating|addons\/search)\/$/],
  ["api.steampowered.com", /^\/IUserReviewsService\/GetAppReviews\/v1\/$/],
  ["play.google.com", /^\/store\/apps\/details$/],
  ["youtube.googleapis.com", /^\/youtube\/v3\/(?:commentThreads|search)$/],
  ...forumHosts.map((host) => [host, /^\/(?:posts|t\/[1-9]\d{0,12})\.json$/]),
]);
export function publicClient(request = fetch) {
  const blockedUntil = new Map();
  return async function getPublic(endpoint, youtubeKey, { signal } = {}) {
    const url = new URL(endpoint);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      !allowed.get(url.hostname)?.test(url.pathname)
    )
      throw Error("Unsupported public source.");
    const host = url.hostname;
    const suggesting =
      host === "www.wikidata.org" &&
      url.searchParams.get("action") === "wbsearchentities";
    if (
      host === "www.wikidata.org" &&
      !["wbsearchentities", "wbgetentities"].includes(
        url.searchParams.get("action"),
      )
    )
      throw Error("Unsupported directory request.");
    const html = host === "play.google.com";
    const youtube = host === "youtube.googleapis.com";
    if (youtubeKey && !youtube)
      throw Error("Unsupported credential destination.");
    if (youtube && !youtubeKey)
      throw Error("A YouTube Data API key is required.");
    const until = blockedUntil.get(host);
    if (until > Date.now())
      throw Error(
        "Rate limit reached. Try again after " +
          new Date(until).toISOString() +
          ".",
      );
    let res;
    // One retry for a dropped connection on an idempotent GET. Never retry
    // rate limits or follow redirects to an unapproved endpoint.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await request(url, {
          redirect: "error",
          signal: AbortSignal.any([
            AbortSignal.timeout(suggesting ? 6000 : 15000),
            ...(signal ? [signal] : []),
          ]),
          headers: {
            Accept: html ? "text/html" : "application/json",
            ...(youtube ? { "X-Goog-Api-Key": youtubeKey } : {}),
            "User-Agent": "AdspaceTerminal/0.2 (local feedback reader)",
          },
        });
        break;
      } catch (error) {
        if (
          !attempt &&
          !suggesting &&
          !signal?.aborted &&
          [
            "ECONNRESET",
            "ETIMEDOUT",
            "EAI_AGAIN",
            "UND_ERR_CONNECT_TIMEOUT",
            "UND_ERR_SOCKET",
          ].includes(error.cause?.code)
        )
          continue;
        throw Error(
          error.name === "TimeoutError"
            ? "The source took too long. Try again later."
            : "Cannot reach this source. Check your connection or try again later.",
        );
      }
    }
    const exhausted = res.headers.get("x-ratelimit-remaining") === "0";
    if (exhausted || res.status === 429 || res.headers.has("retry-after")) {
      const raw = res.headers.get("retry-after");
      const delay = /^\d+$/.test(raw)
        ? Number(raw) * 1000
        : Date.parse(raw) - Date.now();
      const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
      blockedUntil.set(
        host,
        Math.max(
          Number.isFinite(reset) ? reset : 0,
          Date.now() + (delay > 0 ? delay : 60000),
        ),
      );
    }
    if (!res.ok && !youtube) {
      await res.body?.cancel();
      if (res.status === 404)
        throw Error("Not found. Check the identifier or public URL.");
      if (blockedUntil.get(host) > Date.now())
        throw Error(
          "Rate limit reached. Try again after " +
            new Date(blockedUntil.get(host)).toISOString() +
            ".",
        );
      throw Error(
        "The source returned HTTP " +
          res.status +
          ". Check the identifier or try again later.",
      );
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > 8000000)
        throw Error("Response too large. Try a smaller sample.");
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString("utf8");
    if (html) return raw;
    try {
      const data = JSON.parse(raw);
      if (
        host === "api.stackexchange.com" &&
        Number.isInteger(data?.backoff) &&
        data.backoff > 0
      )
        blockedUntil.set(host, Date.now() + data.backoff * 1000);
      if (youtube && !res.ok) {
        // Do not forward Google error messages or request values.
        return {
          error: { code: res.status, reason: data?.error?.errors?.[0]?.reason },
        };
      }
      return data;
    } catch {
      throw Error("Invalid response from source.");
    }
  };
}
