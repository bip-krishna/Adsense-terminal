// Only the two public Discourse readers on these hosts are supported.
// Both the input parser and the network transport use this list.
export const forumHosts = Object.freeze([
  "community.bitwarden.com",
  "forum.obsidian.md",
  "discourse.joplinapp.org",
  "community.home-assistant.io",
]);

function forumTarget(input) {
  const invalid = () =>
    Error("Choose a supported forum or paste its public HTTPS topic URL.");
  const value = String(input ?? "").trim();
  const url = URL.parse(
    /^https:\/\//i.test(value) ? value : "https://" + value,
  );
  if (
    !url ||
    !forumHosts.includes(url.hostname) ||
    url.username ||
    url.password ||
    url.port ||
    /[\\\x00-\x1f]/.test(value)
  )
    throw invalid();
  const host = url.hostname;
  if (/^\/(?:latest\/?|posts\.json)?$/.test(url.pathname)) return { host };
  // The optional last number in a shared Discourse link identifies a reply.
  // A topic fetch samples the thread, independent of that reply and URL query.
  const match = url.pathname.match(
    /^\/t\/(?:(?!\d+\/)[^/]+\/)?([1-9]\d{0,12})(?:\/[1-9]\d{0,12})?(?:\.json)?\/?$/,
  );
  if (!match) throw invalid();
  return { host, topic: Number(match[1]) };
}

const entities = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
};

// cooked is server-rendered HTML. Keep the poster's own prose only and
// discard quoted replies, embedded previews, code blocks and markup.
function excerpt(html, maxLength) {
  if (typeof html !== "string") return "";
  const text = html
    .slice(0, 24000)
    .replace(
      /<(aside|blockquote|pre|code|script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,
      " ",
    )
    .replace(/<[^>]*(?:>|$)/g, " ")
    .replace(/&(#\d{1,7}|#x[\da-f]{1,6}|[a-z]+);/gi, (entity, key) => {
      if (key[0] !== "#")
        return Object.hasOwn(entities, key) ? entities[key] : entity;
      const code =
        key[1].toLowerCase() === "x"
          ? parseInt(key.slice(2), 16)
          : Number(key.slice(1));
      return code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
        ? " "
        : String.fromCodePoint(code);
    })
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/(^|\s)@[\w-]+/g, "$1[account]")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLength
    ? text.slice(0, maxLength - 1).trimEnd() + "…"
    : text;
}

const validId = (value) => Number.isSafeInteger(value) && value > 0;

export async function fetchForums({ product, forum, limit = 30 }, getJSON) {
  const { host, topic } = forumTarget(forum);
  const target = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 30));
  const rows = [],
    seen = new Set();
  let before;
  // Fetch the first page of a topic or up to two pages of recent posts.
  for (let page = 0; page < 2; page++) {
    const path = topic
      ? "/t/" + topic + ".json"
      : "/posts.json" + (before ? "?before=" + before : "");
    const data = await getJSON("https://" + host + path);
    const posts = topic ? data?.post_stream?.posts : data?.latest_posts;
    if (!Array.isArray(posts) || (topic && data.id !== topic))
      throw Error("Unexpected product forum response.");
    let oldest;
    for (const post of posts) {
      if (!validId(post?.id) || seen.has(post.id)) continue;
      seen.add(post.id);
      if (!oldest || post.id < oldest) oldest = post.id;
      if (
        !validId(post.topic_id) ||
        (topic && post.topic_id !== topic) ||
        post.post_type !== 1 ||
        post.hidden ||
        post.deleted_at ||
        post.user_deleted ||
        post.user_id <= 0 ||
        /^(?:system|discobot)$/i.test(post.username)
      )
        continue;
      const created = post.created_at;
      if (
        typeof created !== "string" ||
        !/^\d{4}-\d\d-\d\dT/.test(created) ||
        !Number.isFinite(Date.parse(created)) ||
        new Date(created.slice(0, 10)).toISOString().slice(0, 10) !==
          created.slice(0, 10)
      )
        continue;
      const text = excerpt(post.cooked, 500);
      if (!text) continue;
      rows.push({
        product,
        source: "Product forums",
        externalId: "forums:" + host + ":" + post.id,
        url: "https://" + host + "/p/" + post.id,
        date: new Date(created).toISOString().slice(0, 10),
        title: excerpt(post.topic_title ?? data.title, 200),
        author:
          typeof post.username === "string" ? post.username.slice(0, 80) : "",
        text,
      });
      if (rows.length === target) return rows;
    }
    if (topic || posts.length < 50 || !oldest) break;
    before = oldest;
  }
  return rows;
}
