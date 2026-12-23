import { term } from "./discussions.mjs";
// Read a small, user-requested sample of the public repository's issue tracker.
function repository(input) {
  const name = String(input ?? "")
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/i, "");
  if (
    !/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?\/[a-z\d_.-]{1,100}$/i.test(name) ||
    /^\.{1,2}$/.test(name.split("/")[1])
  )
    throw Error("Enter a public GitHub repository as owner/repository.");
  return name;
}

// Retain a short excerpt. Filter common issue forms, diagnostic dumps, and
// obvious contact details. Text may still need review before sharing.
function compact(text) {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]{1,100}@[\w.-]+\.[a-z]+/gi, "[email]")
    .replace(/(^|\s)@[\w-]+/g, "$1[account]")
    .replace(/\s+/g, " ")
    .trim();
}

function excerpt(body) {
  if (typeof body !== "string") return "";
  const lines = body
    .slice(0, 12000)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .split(/\r?\n/);
  const content = [];
  let skip = false,
    fenced = false;
  for (const line of lines) {
    const value = line.trim();
    if (/^(```|~~~)/.test(value)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (/^#{1,6}\s/.test(value)) {
      skip =
        /^#+\s*(?:environment|logs?|stack trace|screenshots?|versions?|operating system|system info|device|platform|debug|checklist|additional context|relevant log)/i.test(
          value,
        );
      continue;
    }
    if (
      skip ||
      !value ||
      /^(?:<|!\[|> |[-*] \[[x ]\]|_?no response|\|.*\||(?:os|version|device|platform):)/i.test(
        value,
      )
    )
      continue;
    content.push(value.replace(/\[([^\]]{1,180})\]\([^)]+\)/g, "$1"));
  }
  const text = compact(content.join(" "));
  return text.length > 500 ? text.slice(0, 499).trimEnd() + "…" : text;
}

function issueType(labels) {
  const names = (Array.isArray(labels) ? labels : []).map((label) =>
    String(label?.name ?? label).toLowerCase(),
  );
  if (
    names.some((name) =>
      /\b(feature[ -]?request|enhancement|feature)\b/.test(name),
    )
  )
    return "Feature request";
  if (names.some((name) => /\b(bug|regression|defect)\b/.test(name)))
    return "Complaint";
}

export async function fetchGitHub(
  { product, repo, limit = 30, query = "" },
  getJSON,
) {
  const name = repository(repo);
  const target = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 30));
  // Filter on-device so search terms stay private and repository qualifiers
  // cannot be overridden by query syntax.
  const terms = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  const perPage = terms.length ? 100 : Math.min(100, Math.max(30, target * 2));
  const seen = new Set(),
    rows = [];
  for (let page = 1; page <= 2; page++) {
    const url = new URL("https://api.github.com/repos/" + name + "/issues");
    url.search = new URLSearchParams({
      state: "all",
      sort: "created",
      direction: "desc",
      per_page: String(perPage),
      page: String(page),
    });
    const issues = await getJSON(url.href);
    if (!Array.isArray(issues))
      throw Error("Unexpected GitHub issues response.");
    for (const issue of issues) {
      if (
        !issue ||
        issue.pull_request ||
        issue.user?.type !== "User" ||
        /(?:\[bot\]|-bot)$/i.test(issue.user.login) ||
        !Number.isSafeInteger(issue.number) ||
        issue.number < 1 ||
        typeof issue.title !== "string" ||
        seen.has(issue.number)
      )
        continue;
      const title = compact(issue.title).slice(0, 200);
      const date = String(issue.created_at).slice(0, 10);
      if (
        !title ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        continue;
      const text = [title, excerpt(issue.body)].filter(Boolean).join("\n\n");
      const lower = text.toLowerCase();
      if (!terms.every((term) => lower.includes(term))) continue;
      seen.add(issue.number);
      const type = issueType(issue.labels);
      rows.push({
        product,
        text,
        date,
        source: "GitHub",
        url: "https://github.com/" + name + "/issues/" + issue.number,
        externalId: "github:" + name.toLowerCase() + "#" + issue.number,
        author: "",
        title,
        ...(type ? { type } : {}),
      });
      if (rows.length === target) return rows;
    }
    if (issues.length < perPage) break;
  }
  return rows;
}

// When a brand has no identified public tracker, look for users discussing
// the brand elsewhere. A mention never implies ownership of that repository.
export async function fetchMentions({ product, query, limit = 50 }, getJSON) {
  const literal = query.replace(/["\\:]/g, " ").trim();
  if (!literal) throw Error("Enter a search term.");
  const params = new URLSearchParams({
    q: '"' + literal + '" in:title is:issue',
    sort: "created",
    order: "desc",
    per_page: Math.min(50, limit),
  });
  const data = await getJSON("https://api.github.com/search/issues?" + params);
  if (!Array.isArray(data?.items)) throw Error("GitHub mentions unavailable.");
  const matches = term(query),
    rows = [];
  for (const issue of data.items) {
    const path = issue?.repository_url?.match?.(
      /^https:\/\/api\.github\.com\/repos\/([\w-]+\/[\w.-]+)$/,
    )?.[1];
    if (
      !path ||
      !matches.test(issue.title) ||
      issue.user?.type !== "User" ||
      /(?:\[bot\]|-bot)$/i.test(issue.user.login) ||
      issue.pull_request ||
      !Number.isSafeInteger(issue.number) ||
      issue.number < 1 ||
      !Number.isFinite(Date.parse(issue.created_at))
    )
      continue;
    const title = compact(issue.title).slice(0, 200);
    rows.push({
      product,
      source: "GitHub mentions",
      title,
      text: [title, excerpt(issue.body)].filter(Boolean).join("\n\n"),
      date: new Date(issue.created_at).toISOString().slice(0, 10),
      url: "https://github.com/" + path + "/issues/" + issue.number,
      externalId: "github:" + path.toLowerCase() + "#" + issue.number,
    });
    if (rows.length === limit) break;
  }
  return rows;
}
