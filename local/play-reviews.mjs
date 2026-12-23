import play from "google-play-scraper";
import { setTimeout as sleep } from "node:timers/promises";
import { packageName, playRow } from "./play.mjs";

const maxPages = 200;
export const playLimits = [150, 750, 1500, 5000, 10000, 30000];

function failure(error) {
  const code = error?.status;
  if (code === 429) return "Google Play rate limit reached.";
  if (code === 401 || code === 403) return "Google Play declined access.";
  if (code === 404) return "Package not found in the US store.";
  if (Number.isInteger(code)) return "Google Play returned HTTP " + code + ".";
  if (error instanceof SyntaxError) return "Unexpected Google Play response.";
  return "Could not read the next reviews page.";
}

// One app, one locale and one ordered cursor. No account, proxy, concurrent
// fan-out or attempts to continue after Google refuses a request.
export async function collectPlayReviews(
  { product, app, limit = 150, signal, onProgress = () => {} },
  { page = play.reviews, wait = sleep } = {},
) {
  if (
    typeof product !== "string" ||
    !product.trim() ||
    product.length > 80 ||
    /[\x00-\x1f]/.test(product)
  )
    throw Error("Enter a product name of up to 80 characters.");
  if (!playLimits.includes(limit))
    throw Error("Choose a supported Play review limit.");
  const appId = packageName(app);
  const rows = [];
  const ids = new Set(),
    tokens = new Set();
  const stats = {
    product: product.trim(),
    appId,
    country: "us",
    language: "en",
    limit,
    pages: 0,
    received: 0,
    duplicates: 0,
    skipped: 0,
    count: 0,
    more: false,
  };
  let token = null;
  const finish = (reason, message) => ({
    rows,
    stats: { ...stats, reason, message, updated: new Date().toISOString() },
  });
  while (stats.pages < maxPages) {
    if (token) await wait(1000, undefined, { signal });
    signal?.throwIfAborted();
    let response;
    try {
      response = await page({
        appId,
        country: "us",
        lang: "en",
        sort: play.sort.NEWEST,
        paginate: true,
        nextPaginationToken: token,
        requestOptions: {
          followRedirect: false,
          retry: 0,
          timeout: { request: 15000 },
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            "User-Agent": "AdspaceTerminal/0.3 (local feedback reader)",
          },
          ...(signal ? { signal } : {}),
        },
      });
    } catch (error) {
      signal?.throwIfAborted();
      return finish("error", failure(error));
    }
    signal?.throwIfAborted();
    if (!Array.isArray(response?.data))
      return finish("error", "Unexpected Google Play response.");
    stats.pages++;
    const { data, nextPaginationToken: next } = response;
    const before = rows.length;
    for (const item of data) {
      stats.received++;
      const row = item && playRow(stats.product, appId, item);
      if (!row) {
        stats.skipped++;
        continue;
      }
      if (ids.has(row.externalId)) {
        stats.duplicates++;
        continue;
      }
      ids.add(row.externalId);
      rows.push(row);
    }
    stats.count = Math.min(limit, rows.length);
    stats.more = !!next || rows.length > limit;
    onProgress({ ...stats });
    if (rows.length >= limit && stats.more) {
      rows.length = limit;
      return finish("limit", "Selected limit reached.");
    }
    if (!next) return finish("end", "No next page returned.");
    if (typeof next !== "string" || tokens.has(next) || rows.length === before)
      return finish("stalled", "Pagination stopped advancing.");
    tokens.add(next);
    token = next;
  }
  return finish("pageLimit", "Reached the 200-page safety limit.");
}
