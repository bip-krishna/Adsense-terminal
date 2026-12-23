import { brandKey, knownBrand } from "../src/brands.js";

export function brandName(input, min = 1) {
  if (
    typeof input !== "string" ||
    input.length > 80 ||
    /[\x00-\x1f<>]|:\/\/|@/.test(input) ||
    brandKey(input).length < min
  )
    throw Error("Enter a company or product name, up to 80 characters.");
  return input.trim().replace(/\s+/g, " ");
}

export function publicDomain(value) {
  if (typeof value !== "string") return "";
  const u = URL.parse(value);
  if (
    !u ||
    !["http:", "https:"].includes(u.protocol) ||
    u.port ||
    u.username ||
    u.password
  )
    return "";
  const host = u.hostname.replace(/^www\./, "");
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(host) &&
    !/\.(?:internal|local|localhost|test|invalid|example)$/.test(host)
    ? host
    : "";
}

const business =
  /\b(?:compan(?:y|ies)|business|brand|firm|corporation|manufacturer|startup|retailer|enterprise|multinational|subsidiary|organization|chain|bank|automaker|airline|provider|designer|agency|publisher|developer|technology|merchant|restaurant|industry|media group)\b/i;
const product =
  /\b(?:app|application|platform|software|browser|operating system|online|website|web service|video game|smartphone|computer|network|product|device|electronics|messaging|service|editor|manager|tool|client|framework|mobile|database|e-commerce|social media|hardware|game console|marketplace|streaming|VPN)\b/i;
const noise =
  /\b(?:journal|scientific article|scholarly article|study of|thesis|research paper|Wikimedia|surname|family name|given name|film directed|song by|album by|fictional|politician|entrepreneur|biography|village|municipality|disambiguation|taxon|category of|human settlement|football player|episode of|species of|inventor|author of|CEO of|founder of|engineer|programmer)\b/i;
const clean = (s) =>
  typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "";
export function candidates(hits, query) {
  const key = brandKey(query);
  const found = new Map();
  for (const hit of hits) {
    const name = clean(hit?.label),
      description = clean(hit?.description);
    if (
      !/^Q[1-9]\d{0,11}$/.test(hit?.id) ||
      name.length > 80 ||
      !brandKey(name) ||
      noise.test(description)
    )
      continue;
    const co = business.test(description),
      app = product.test(description);
    if (!co && !app) continue;
    if (
      /\b(application programming interface|file format|computer operation|mathematical|bitwise|algorithm|software pattern|protocol)\b/i.test(
        description,
      ) &&
      !co
    )
      continue;
    const alias = clean(hit.match?.text);
    const n = brandKey(name);
    const match =
      n === key
        ? 100
        : n.startsWith(key)
          ? 60
          : brandKey(alias) === key
            ? 50
            : n.includes(key)
              ? 30
              : 0;
    if (!match) continue;
    const score =
      match +
      (co ? 10 : 0) +
      (/software|app\b|platform|manufacturer|company|brand\b/i.test(description)
        ? 6
        : 0);
    const item = {
      name,
      entity: hit.id,
      description: description.slice(0, 160),
    };
    const local = knownBrand(name);
    if (local?.entity === hit.id) Object.assign(item, local);
    if (!found.has(hit.id)) found.set(hit.id, { item, score });
  }
  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 7)
    .map((r) => r.item);
}

function values(claims, property) {
  return (claims[property] ?? [])
    .filter((x) => x.rank !== "deprecated")
    .sort(
      (a, b) => Number(b.rank === "preferred") - Number(a.rank === "preferred"),
    )
    .map((x) => x.mainsnak?.datavalue?.value)
    .filter((x) => typeof x === "string");
}
export function identityInfo(entity) {
  const claims = entity.claims || {};
  const first = (prop, pattern) =>
    values(claims, prop).find((v) => pattern.test(v));
  const site = values(claims, "P856").map(publicDomain).find(Boolean);
  const repo = first("P1324", /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/i)
    ?.replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/i, "");
  const ticker = (claims.P414 || [])
    .filter((v) => v.rank !== "deprecated" && !v.qualifiers?.P582)
    .flatMap((c) => c.qualifiers?.P249 ?? [])
    .map((v) => v.datavalue?.value)
    .find((v) => typeof v === "string" && /^[A-Z][A-Z0-9.-]{0,9}$/.test(v));
  return {
    entity: entity.id,
    domain: site,
    ticker,
    description: clean(entity.descriptions?.en?.value).slice(0, 160),
    appId: first("P3418", /^[a-z]\w*(?:\.[a-z]\w*)+$/i),
    apple: first("P3861", /^\d{4,15}$/),
    steam: first("P1733", /^\d{1,10}$/),
    repo,
    github: first("P2037", /^[a-z0-9-]{1,39}$/i),
    youtube: first("P2397", /^UC[\w-]{22}$/),
    instagram: first("P2003", /^[\w.]{1,30}$/),
    twitter: first("P2002", /^[\w]{1,15}$/),
  };
}

// Only small, typed directory results are cached, never complete entity records.
export function brandDirectory(get) {
  const cache = new Map();
  const request = (params) =>
    get(
      "https://www.wikidata.org/w/api.php?" +
        new URLSearchParams({ ...params, format: "json" }),
    );
  async function cached(key, callback) {
    const previous = cache.get(key);
    if (previous && previous.expires > Date.now()) return previous.value;
    const value = callback();
    cache.set(key, { value, expires: Date.now() + 600000 });
    if (cache.size > 100) cache.delete(cache.keys().next().value);
    try {
      return await value;
    } catch (e) {
      cache.delete(key);
      throw e;
    }
  }
  function search(raw) {
    const query = brandName(raw, 2);
    return cached("name:" + query.toLowerCase(), async () => {
      const data = await request({
        action: "wbsearchentities",
        search: query,
        language: "en",
        uselang: "en",
        type: "item",
        limit: 20,
      });
      if (!Array.isArray(data?.search))
        throw Error("Company directory unavailable.");
      return candidates(data.search, query);
    });
  }
  async function details(id) {
    if (!/^Q[1-9]\d{0,11}$/.test(id)) throw Error("Invalid company selection.");
    return cached(id, async () => {
      const data = await request({
        action: "wbgetentities",
        ids: id,
        props: "labels|descriptions|claims",
        languages: "en|mul",
        languagefallback: 1,
      });
      const info = data.entities?.[id];
      const name = info?.labels?.en?.value || info?.labels?.mul?.value;
      if (info?.id !== id || !name) throw Error("Directory entry unavailable.");
      return { ...identityInfo(info), name };
    });
  }
  return { search, details };
}
