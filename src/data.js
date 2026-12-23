export const tones = ["Positive", "Neutral", "Negative"];
export const types = [
  "Praise",
  "Complaint",
  "Feature request",
  "Switching",
  "Other",
];
const topics = {
  Performance:
    /\b(slow\w*|freez\w*|crash\w*|lag\w*|speed|fast|performance|loading|unresponsive|latency|memory leak|cpu usage)\b/i,
  Pricing:
    /\b(price\w*|pricing|pricy|pay\w*|plans?|subscriptions?|costs?|expensive|afford\w*|billing|free tier)\b/i,
  Autofill:
    /\b(auto[- ]?fill\w*|auto[- ]?type|fill (a |the )?(login|password|field)\w*)\b/i,
  Passkeys: /\b(passkeys?|webauthn|fido2?)\b/i,
  "Sign-in":
    /\b(log[ -]?in[s]?|log[ -]?out|sign[ -]?in|sign[ -]?out|unlock\w*|authenticat\w*|two[- ]factor|2fa|totp|biometrics?)\b/i,
  "Security & privacy":
    /\b(insecure|security|secure|privacy|tracking|encrypt\w*|breach\w*|phishing|vulnerabilit\w*|vaults?)\b/i,
  "Offline access": /offline|internet|connection|airplane/i,
  Collaboration: /team|shar|comment|collab|permission|invite/i,
  "Mobile app": /\b(mobile|i?phone|ipad|android|ios|tablet)\b/i,
  Sync: /sync|conflict/i,
  Search: /search|find|filter/i,
  "Ease of use": /interface|easy|complex|onboard|intuitive|confusing|learn/i,
  Export: /export|backup|pdf|markdown/i,
  Integrations: /\b(integrations?|apis?|plug-?ins?|connect to)\b/i,
  Installation: /\b(install\w*|updat\w*|upgrad\w*|downgrad\w*)\b/i,
  "Browser support":
    /\b(browsers?|firefox|chrome|extensions?|safari|add-ons?)\b/i,
  "Desktop app": /\b(linux|wayland|windows|macos|desktop|flatpak)\b/i,
  "User interface":
    /\b(ux|ui|buttons?|toolbars?|pop-?ups?|menus?|shortcuts?|layouts?|click\w*|theme|sidebar|dialog)\b/i,
};
export function classify(text) {
  const positive =
    /\b(love|useful|easy|helpful|great|smooth|excellent|best|fast|intuitive|reliable|good|perfect|fantastic)\b/i.test(
      text,
    );
  const negative =
    /\b(bad|poor|hate|slow|crash\w*|expensive|lag\w*|broken|frustrat\w*|annoy\w*|confusing|terrible|freez\w*|lost|bug\w*|fails?|unreliable|missing|can't|cannot|doesn't|too much|not (?:good|easy|great|reliable))\b/i.test(
      text,
    );
  const tone = negative ? "Negative" : positive ? "Positive" : "Neutral";
  const type =
    /\b(switch(?:ed|ing)?|migrat\w*|moved (to|from)|alternative to|replaced|leaving)\b/i.test(
      text,
    )
      ? "Switching"
      : /\b(please|wish|would love|can you|should add|need|request|could you|would be nice)\b/i.test(
            text,
          )
        ? "Feature request"
        : negative
          ? "Complaint"
          : positive
            ? "Praise"
            : "Other";
  return {
    tone,
    type,
    theme: Object.keys(topics).find((t) => topics[t].test(text)) || "Other",
  };
}
// Re-evaluate local heuristics for existing snapshots without making another
// network request. Never change user-provided labels in imported datasets.
export function refreshLabels(row) {
  if (!row.channel) return row;
  const labels = classify(row.text);
  if (row.channel === "github") labels.type = row.type;
  if (row.rating || row.channel === "steam") {
    labels.tone = row.tone;
    if (!["Switching", "Feature request"].includes(labels.type)) {
      labels.type =
        row.tone === "Positive"
          ? "Praise"
          : row.tone === "Negative"
            ? "Complaint"
            : "Other";
    }
  }
  return { ...row, ...labels };
}
export const day = (iso, n) =>
  new Date(Date.parse(iso) + 86400000 * n).toISOString().slice(0, 10);
export const today = () => new Date().toISOString().slice(0, 10);
export const fmt = (d) =>
  new Date(d + "T00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
export const number = (n) => n.toLocaleString("en-US");
export const match = (r, q) =>
  [r.text, r.theme, r.source, r.type, r.tone, r.product, r.title, r.version]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
export function normalize(rows, { fromAPI = false } = {}) {
  const maxRows = fromAPI ? 30000 : 10000;
  if (!Array.isArray(rows) || !rows.length || rows.length > maxRows)
    throw Error("Import 1–" + number(maxRows) + " rows at a time.");
  const seen = new Set(),
    out = [];
  for (const [i, row] of rows.entries()) {
    const get = (name, len = 80) => {
      const v = String(row?.[name] ?? "").trim();
      if (v.length > len)
        throw Error(
          "Row " +
            (i + 1) +
            " has a long " +
            name +
            " field (max " +
            len +
            ").",
        );
      return v;
    };
    const product = get("product"),
      text = get("text", 6000),
      date = get("date") || today(),
      url = get("url", 1500);
    if (!product || !text)
      throw Error("Row " + (i + 1) + " needs both product and text.");
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      day(date, 0) !== date ||
      date < "1900-01-01" ||
      date > "2100-01-01"
    )
      throw Error("Row " + (i + 1) + " needs a valid date (YYYY-MM-DD).");
    if (url && !/^https?:\/\//i.test(url))
      throw Error("Use http or https links only.");
    const fields = classify(text);
    for (const [k, list] of [
      ["tone", tones],
      ["type", types],
    ]) {
      const value = get(k) || (k === "tone" ? get("sentiment") : "");
      if (value) {
        fields[k] = list.find((x) => x.toLowerCase() === value.toLowerCase());
        if (!fields[k])
          throw Error(
            "Row " + (i + 1) + " needs " + k + " from " + list.join(", ") + ".",
          );
      }
    }
    const metadata = {};
    if (fromAPI && row.source === "Super User") {
      const link = get("authorUrl", 130);
      if (/^https:\/\/superuser\.com\/users\/\d+$/.test(link))
        metadata.authorUrl = link;
      metadata.license = get("license");
    }
    for (const name of ["author", "title", "externalId", "version"]) {
      const value = get(name, name === "externalId" ? 320 : 240);
      if (value) metadata[name] = value;
    }
    const rating = Number(get("rating"));
    if (Number.isInteger(rating) && rating >= 1 && rating <= 5)
      metadata.rating = rating;
    if (typeof row.recommended === "boolean")
      metadata.recommended = row.recommended;
    else if (/^(true|false)$/i.test(get("recommended")))
      metadata.recommended = get("recommended").toLowerCase() === "true";
    const key =
      fromAPI || metadata.externalId
        ? JSON.stringify([
            product.toLowerCase(),
            row.source,
            metadata.externalId,
          ])
        : JSON.stringify([
            product,
            date,
            text.replace(/\s+/g, " "),
          ]).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      product,
      text,
      date,
      url,
      source: get("source") || "Import",
      ...metadata,
      ...fields,
      theme: get("theme") || fields.theme,
    });
  }
  return out
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((row, i) => ({ ...row, id: i + 1 }));
}
export function summarize(rows, end, days) {
  const start = days ? day(end, 1 - days) : rows.at(-1)?.date || end;
  const current = rows.filter((r) => r.date >= start && r.date <= end);
  const prev = days
    ? rows.filter((r) => r.date < start && r.date >= day(start, -days))
    : [];
  const counts = (list) => [
    list.length,
    list.filter((x) => x.tone === "Positive").length,
    list.filter((x) => x.type === "Feature request").length,
    list.filter((x) => x.type === "Switching").length,
  ];
  const metrics = (list) => {
    const n = counts(list);
    n[1] = list.length ? (100 * n[1]) / list.length : null;
    return n;
  };
  const duration = days || 1 + (Date.parse(end) - Date.parse(start)) / 86400000;
  const step = Math.ceil(duration / 90);
  const bins = Array.from({ length: Math.ceil(duration / step) }, (_, i) => ({
    date: day(start, i * step),
    n: [0, 0, 0, 0],
    prev: 0,
  }));
  for (const r of current) {
    const b =
      bins[
        Math.floor((Date.parse(r.date) - Date.parse(start)) / 86400000 / step)
      ];
    counts([r]).forEach((v, i) => (b.n[i] += v));
  }
  for (const r of prev)
    bins[(Date.parse(r.date) - Date.parse(start)) / 86400000 + days].prev++;
  const themes = new Map();
  for (const r of current) themes.set(r.theme, (themes.get(r.theme) || 0) + 1);
  const ratings = current.filter((r) => r.rating);
  return {
    current,
    prev,
    bins,
    start,
    end,
    step,
    now: metrics(current),
    before: metrics(prev),
    rating: ratings.length
      ? (
          ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length
        ).toFixed(2)
      : null,
    themes: [...themes].sort((a, b) => b[1] - a[1]),
    tones: tones.map((t) => current.filter((x) => x.tone === t).length),
  };
}
export function research(rows, q, product) {
  const terms = [
    ...new Set(q.toLowerCase().match(/[a-z0-9]{4,}/g) || []),
  ].filter(
    (x) =>
      ![
        "what",
        "when",
        "which",
        "that",
        "this",
        "most",
        "from",
        "with",
        "about",
        "would",
        "have",
        "people",
        "users",
        product.toLowerCase(),
      ].includes(x),
  );
  const key = /switch|leav|migrat/i.test(q)
    ? "Switching"
    : /request|feature/i.test(q)
      ? "Feature request"
      : /complain|problem|frustrat/i.test(q)
        ? "Complaint"
        : "";
  const ranked = rows
    .map((r) => ({
      r,
      score: (r.type === key ? 4 : 0) + terms.filter((t) => match(r, t)).length,
    }))
    .sort((a, b) => b.score - a.score);
  const selected = [],
    used = new Set();
  for (const { r } of ranked) {
    if (used.has(r.text)) continue;
    selected.push(r);
    used.add(r.text);
    if (selected.length === 6) break;
  }
  const summary = summarize(rows, rows[0].date, 0);
  const prompt =
    "Product: " +
    product +
    ". Feedback items: " +
    rows.length +
    ". Themes with counts: " +
    JSON.stringify(summary.themes.slice(0, 7)) +
    ".\nEvidence excerpts:\n" +
    selected
      .map(
        (r, i) =>
          "[E" +
          (i + 1) +
          "] " +
          (r.channel
            ? r.source +
              (r.rating
                ? " (" + r.rating + "/5)"
                : typeof r.recommended === "boolean"
                  ? r.recommended
                    ? " (recommended)"
                    : " (not recommended)"
                  : "") +
              " — "
            : "") +
          r.text.slice(0, 280),
      )
      .join("\n") +
    "\nQuestion: " +
    q +
    "\nGive a short answer based only on these excerpts. Reference each supporting ID like [E1].";
  return { selected, prompt };
}

export function auditRefs(reply, count) {
  const ids = [...reply.matchAll(/\[E(\d+)\]/gi)].map((match) =>
    Number(match[1]),
  );
  if (!ids.length)
    return "The model did not cite any excerpts. Check its claims against the evidence below.";
  if (ids.some((id) => id < 1 || id > count))
    return "The model cited an unknown excerpt. Check each claim before using this answer.";
  return "These IDs exist. Check whether the excerpts support the answer.";
}
