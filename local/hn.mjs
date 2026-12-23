// https://hn.algolia.com/api — public search over HN items. Each explicit
// search retrieves one page of recent comments, including direct permalinks.
const entities = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
};

// HN comment bodies use a small HTML subset. Return plain text for React text
// nodes, never markup. Decode entities once, after removing HN formatting.
function plain(html) {
  if (typeof html !== "string") return "";
  return html
    .replace(/<\/?[a-z][^<>]*>/gi, " ")
    .replace(/&(#[0-9]{1,7}|#x[\da-f]{1,6}|[a-z]+);/gi, (entity, key) => {
      if (key[0] !== "#")
        return Object.hasOwn(entities, key.toLowerCase())
          ? entities[key.toLowerCase()]
          : entity;
      const code =
        key[1].toLowerCase() === "x"
          ? parseInt(key.slice(2), 16)
          : Number(key.slice(1));
      if (code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff))
        return " ";
      return String.fromCodePoint(code);
    })
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/\s+/gu, " ")
    .trim();
}

function termPattern(value) {
  const literal = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "iu");
}

function excerpt(text, at) {
  const start = Math.max(0, at - 120);
  const end = start + 360;
  return (
    (start ? "…" : "") +
    text.slice(start, end).trim() +
    (text.length > end ? "…" : "")
  );
}

export async function fetchHN({ product, query, limit = 40 }, getJSON) {
  const name = String(product ?? "")
    .trim()
    .replace(/\s+/g, " ");
  const phrase =
    String(query ?? "")
      .trim()
      .replace(/\s+/g, " ") || name;
  const search =
    phrase.toLowerCase() === name.toLowerCase() &&
    phrase.includes(" ") &&
    !phrase.includes('"')
      ? '"' + phrase + '"'
      : phrase;
  if (!name || !/[\p{L}\p{N}]/u.test(search) || phrase.length > 180)
    throw Error(
      "Choose a product and enter a Hacker News search of up to 180 characters.",
    );
  limit = Number(limit);
  if (!Number.isInteger(limit) || limit < 1)
    throw Error("Choose a positive comment limit.");
  const endpoint = new URL("https://hn.algolia.com/api/v1/search_by_date");
  endpoint.search = new URLSearchParams({
    query: search,
    tags: "comment",
    restrictSearchableAttributes: "comment_text",
    typoTolerance: "false",
    hitsPerPage: String(Math.min(100, Math.max(30, limit * 2))),
  });
  const { hits } = (await getJSON(endpoint.href)) ?? {};
  if (!Array.isArray(hits))
    throw Error("Hacker News returned an unexpected response.");

  // Algolia also matches word prefixes. Require the requested terms in the
  // visible comment, so "Slack" does not pick up "Slackware" or link targets.
  const terms = (search.match(/"[^"]+"|[^"\s]+/g) || [])
    .map((s) => s.replace(/"/g, "").trim())
    .filter(Boolean)
    .map(termPattern);
  const rows = [],
    seen = new Set();
  for (const hit of hits.slice(0, 100)) {
    const id = String(hit?.objectID ?? "");
    if (!/^\d{1,16}$/.test(id) || seen.has(id) || hit.deleted || hit.dead)
      continue;
    const title = plain(hit.story_title).slice(0, 200);
    if (
      /^Ask HN: (Who is hiring|Who wants to be hired|Freelancer)/i.test(title)
    )
      continue;
    const timestamp = Date.parse(hit.created_at);
    if (!Number.isFinite(timestamp)) continue;
    const prose = plain(hit.comment_text)
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
      .replace(/\s+/g, " ")
      .trim();
    if (prose.length < 15 || !terms.every((t) => t.test(prose))) continue;
    // Lowercase "notion" and "linear" are frequently ordinary words. A
    // brand-form spelling or a more specific product query reduces noise.
    if (/^notion$/i.test(search) && !/\bNotion\b/.test(prose)) continue;
    if (
      /^linear$/i.test(search) &&
      !/linear\.app|\b(?:jira|asana|trello|notion|slack|tickets?|kanban|issue tracker|issue tracking)\b/i.test(
        prose,
      )
    )
      continue;
    seen.add(id);
    rows.push({
      product,
      text: excerpt(prose, prose.search(terms[0])),
      date: new Date(timestamp).toISOString().slice(0, 10),
      source: "Hacker News",
      url: "https://news.ycombinator.com/item?id=" + id,
      externalId: "hn:" + id,
      author: plain(hit.author).slice(0, 80),
      title,
    });
    if (rows.length >= limit) break;
  }
  return rows;
}
