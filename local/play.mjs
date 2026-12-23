import { parse } from "parse5";

export function packageName(input) {
  let value = String(input ?? "").trim();
  if (/^https:/i.test(value)) {
    const u = URL.parse(value);
    value =
      u?.origin === "https://play.google.com" &&
      u.pathname === "/store/apps/details" &&
      !u.username &&
      !u.password
        ? u.searchParams.get("id")
        : "";
  }
  if (!value || value.length > 150 || !/^[a-z]\w*(?:\.[a-z]\w*)+$/i.test(value))
    throw Error(
      "Enter a Play Store app URL or Android package such as com.x8bit.bitwarden.",
    );
  return value;
}

const attr = (node, key) => node?.attrs?.find((a) => a.name === key)?.value;
function* walk(node) {
  if (
    !node ||
    ["script", "style", "svg", "template", "noscript"].includes(node.tagName)
  )
    return;
  yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}
const text = (node) =>
  Array.from(walk(node), (n) => (n.nodeName === "#text" ? n.value : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
function dateFor(label) {
  if (!/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(label)) return;
  const time = Date.parse(label + " UTC");
  if (!Number.isFinite(time)) return;
  const date = new Date(time);
  if (
    date.toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "long" }) !==
    label
  )
    return;
  return date.toISOString().slice(0, 10);
}

// Never retain profile, avatar, contact or publisher response fields.
// The two readers share stable review IDs even when Google changes the order.
export function playRow(
  product,
  id,
  { id: review, text: body, date, score: rating, version },
) {
  if (
    typeof review !== "string" ||
    !/^[\w-]{8,100}$/.test(review) ||
    typeof body !== "string" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    typeof date !== "string" ||
    !/^20\d\d-\d\d-\d\d(?:T|$)/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date.slice(0, 10)).toISOString().slice(0, 10) !== date.slice(0, 10)
  )
    return;
  const message = body
    .slice(0, 6000)
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/(^|\s)@[\w-]+/g, "$1[account]")
    .replace(/(?<!\w)\+?(?:\d[ ().-]*){9,14}\d(?!\w)/g, "[phone]")
    .replace(/\s+/g, " ")
    .trim();
  if (!message) return;
  return {
    product,
    source: "Google Play",
    externalId: "play:" + id + ":" + review,
    text: message.length > 500 ? message.slice(0, 499) + "…" : message,
    url:
      "https://play.google.com/store/apps/details?id=" +
      id +
      "&hl=en&gl=US&reviewId=" +
      review,
    date: new Date(date).toISOString().slice(0, 10),
    rating,
    tone: rating >= 4 ? "Positive" : rating === 3 ? "Neutral" : "Negative",
    ...(typeof version === "string" && /^[\w.+() -]{1,80}$/.test(version)
      ? { version }
      : {}),
  };
}

// Read only the highlighted review cards rendered on the public US listing.
// No browser scripts, private endpoints, reviewer profiles or pagination.
export async function fetchPlay({ product, app, limit = 3 }, getPublic) {
  const id = packageName(app);
  const listing =
    "https://play.google.com/store/apps/details?id=" + id + "&hl=en&gl=US";
  const html = await getPublic(listing);
  if (typeof html !== "string" || !/<html\b/i.test(html))
    throw Error("Google Play listing unavailable.");
  const rows = [],
    seen = new Set();
  for (const header of walk(parse(html))) {
    if (header.tagName !== "header") continue;
    const review = attr(header, "data-review-id");
    if (!review || !/^[\w-]{8,100}$/.test(review) || seen.has(review)) continue;
    const parts = header.parentNode.childNodes.filter((n) => n.tagName);
    const body = parts[parts.indexOf(header) + 1];
    if (body?.tagName !== "div" || attr(body, "data-review-id")) continue;
    const stars = Array.from(walk(header)).find((n) =>
      /^Rated [1-5] stars? out of five stars$/.test(attr(n, "aria-label")),
    );
    if (!stars) continue;
    const rating = Number(attr(stars, "aria-label")[6]);
    const line = stars.parentNode.childNodes.filter((n) => n.tagName);
    const date = dateFor(text(line[line.indexOf(stars) + 1]));
    const row = playRow(product, id, {
      id: review,
      text: text(body),
      date,
      score: rating,
    });
    if (!row) continue;
    rows.push(row);
    seen.add(review);
    if (rows.length >= Math.min(limit, 3)) break;
  }
  if (!rows.length)
    throw Error(
      "No readable reviews on this US listing. Try another app or import a Play Console CSV.",
    );
  return rows;
}
