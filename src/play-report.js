// Monthly Play Console Reviews reports, using Google's English column names.
// https://support.google.com/googleplay/android-developer/answer/6135870?hl=en
const submitted = "Review Submit Date and Time";
const millis = "Review Submit Millis Since Epoch";

export function isPlayReport(rows) {
  const first = Array.isArray(rows) && rows[0];
  if (!first || typeof first !== "object") return false;
  const has = (field) => Object.hasOwn(first, field);
  return (
    has("Package Name") &&
    has("Star Rating") &&
    (has(submitted) || has(millis)) &&
    (has("Review Text") || has("Review Title"))
  );
}

const field = (row, key) => String(row?.[key] ?? "").trim();

function submittedDate(row) {
  const iso = field(row, submitted);
  const epoch = field(row, millis);
  // Never let a missing timestamp turn into today's date during normalization.
  if (iso) {
    const day = iso.slice(0, 10);
    if (
      !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d))?$/.test(
        iso,
      ) ||
      !Number.isFinite(Date.parse(iso)) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      return null;
    return new Date(iso).toISOString().slice(0, 10);
  }
  return /^\d{13}$/.test(epoch)
    ? new Date(Number(epoch)).toISOString().slice(0, 10)
    : null;
}

function clean(text) {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/(^|\s)@[\w-]+/g, "$1[account]")
    .replace(/(?<!\w)\+?(?:\d[ ().-]*){9,14}\d(?!\w)/g, "[phone]")
    .replace(/\s+/g, " ")
    .trim();
}

export function importPlayReviews(rows, product = "") {
  if (!isPlayReport(rows))
    throw Error(
      "Choose a Google Play Console reviews report with English headers.",
    );
  const packages = new Set(rows.map((row) => field(row, "Package Name")));
  const override = packages.size === 1 ? String(product ?? "").trim() : "";
  const output = [];
  for (const [i, row] of rows.entries()) {
    const title = clean(field(row, "Review Title"));
    const body = clean(field(row, "Review Text"));
    if (!title && !body) continue;
    const name = field(row, "Package Name");
    const stars = field(row, "Star Rating");
    const date = submittedDate(row);
    if (!name || !/^[1-5]$/.test(stars) || !date)
      throw Error(
        "Play report line " +
          (i + 2) +
          " needs a package name, submission date and a 1–5 star rating.",
      );
    const rating = Number(stars);
    // Construct a new record. Review Link opens the private publisher console.
    // Omit it along with device details, author metadata and developer replies.
    output.push({
      product: override || name,
      source: "Google Play",
      text:
        title && body && title !== body ? title + "\n\n" + body : title || body,
      date,
      rating,
      sentiment:
        rating >= 4 ? "Positive" : rating === 3 ? "Neutral" : "Negative",
    });
  }
  return output;
}
