import { parseFragment } from "parse5";

function plain(input) {
  if (typeof input !== "string") return "";
  const visit = (node) =>
    node.nodeName === "#text"
      ? node.value
      : ["script", "style", "code", "pre", "blockquote"].includes(node.nodeName)
        ? ""
        : (node.childNodes || []).map(visit).join(" ");
  return visit(parseFragment(input.slice(0, 12000)))
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/\s+/g, " ")
    .trim();
}
export function term(name) {
  return new RegExp(
    "(?<![\\p{L}\\p{N}])" + RegExp.escape(name.trim()) + "(?![\\p{L}\\p{N}])",
    "iu",
  );
}

// Public Q&A is attributed to the original author and links back to the post.
export async function fetchQuestions({ product, query, limit = 50 }, get) {
  const params = new URLSearchParams({
    site: "superuser",
    title: query,
    order: "desc",
    sort: "creation",
    pagesize: Math.min(limit, 50),
    filter: "withbody",
  });
  const data = await get(
    "https://api.stackexchange.com/2.3/search/advanced?" + params,
  );
  if (!Array.isArray(data?.items))
    throw Error("Super User search unavailable.");
  const rows = [],
    matches = term(query);
  for (const question of data.items) {
    const id = question?.question_id,
      title = plain(question?.title),
      created = question?.creation_date;
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isSafeInteger(created) ||
      created < 1 ||
      created >= 4102444800 ||
      !matches.test(title)
    )
      continue;
    const author =
      plain(question.owner?.display_name).slice(0, 80) || "Deleted user";
    const license = /^CC BY-SA [234]\.0$/.test(question.content_license)
      ? question.content_license
      : "CC BY-SA";
    const body = plain(question.body).slice(0, 360);
    rows.push({
      product,
      source: "Super User",
      title: title.slice(0, 200),
      text: [title.slice(0, 200), body].filter(Boolean).join("\n\n"),
      author,
      license,
      authorUrl:
        Number.isSafeInteger(question.owner?.user_id) &&
        question.owner.user_id > 0
          ? "https://superuser.com/users/" + question.owner.user_id
          : "",
      date: new Date(created * 1000).toISOString().slice(0, 10),
      externalId: "superuser:" + id,
      url: "https://superuser.com/questions/" + id,
    });
    if (rows.length === limit) break;
  }
  return rows;
}

// Articles are reading material. A headline is not a customer opinion.
export async function articleLinks(name, get) {
  const params = new URLSearchParams({
    query: name,
    tags: "story",
    restrictSearchableAttributes: "title",
    typoTolerance: "false",
    hitsPerPage: "30",
  });
  const data = await get(
    "https://hn.algolia.com/api/v1/search_by_date?" + params,
  );
  if (!Array.isArray(data?.hits)) throw Error("Story search unavailable.");
  const pattern = term(name),
    links = [];
  for (const hit of data.hits) {
    const title = plain(hit?.title);
    if (
      !pattern.test(title) ||
      hit.dead ||
      hit.deleted ||
      !/^\d{1,16}$/.test(hit?.objectID) ||
      !Number.isFinite(Date.parse(hit.created_at))
    )
      continue;
    links.push({
      title: title.slice(0, 180),
      url: "https://news.ycombinator.com/item?id=" + hit.objectID,
      date: new Date(hit.created_at).toISOString().slice(0, 10),
    });
    if (links.length === 5) break;
  }
  return links;
}
