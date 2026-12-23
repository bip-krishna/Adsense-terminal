import { defaults, brandKey, knownBrand } from "../src/brands.js";
import { brandName, publicDomain } from "./directory.mjs";
import { forumHosts } from "./forums.mjs";

const localized = (value) =>
  typeof value === "string" ? value : (value?.["en-US"] ?? value?.en ?? "");
const companyDomain = (host, site) =>
  site && (host === site || host.endsWith("." + site));
const begins = (title, name) =>
  brandKey(title) === brandKey(name) ||
  String(title)
    .toLowerCase()
    .startsWith(name.toLowerCase() + " ") ||
  String(title)
    .toLowerCase()
    .startsWith(name.toLowerCase() + ":");
function extensionFor(list, name, domain) {
  const matches = list.filter((x) => {
    if (!/^[\w-]{1,100}$/.test(x?.slug) || !begins(localized(x.name), name))
      return false;
    const host = publicDomain(localized(x.homepage?.url));
    return (
      companyDomain(host, domain) ||
      x.authors?.some((a) => brandKey(a.name) === brandKey(name)) ||
      (!domain && brandKey(host.split(".")[0]) === brandKey(name))
    );
  });
  return matches.sort(
    (a, b) => (b.average_daily_users || 0) - (a.average_daily_users || 0),
  )[0]?.slug;
}
function repoFor(items, name, identity) {
  const wanted = brandKey(name);
  return items.find((r) => {
    if (
      !/^[\w-]+\/[\w.-]+$/.test(r?.full_name) ||
      r.fork ||
      r.archived ||
      !r.has_issues
    )
      return false;
    const [owner, repo] = r.full_name.split("/");
    const official =
      identity.github?.toLowerCase() === owner.toLowerCase() ||
      companyDomain(publicDomain(r.homepage), identity.domain);
    return (
      (brandKey(repo) === wanted && (official || brandKey(owner) === wanted)) ||
      (official &&
        brandKey(owner) === wanted &&
        ["app", "desktop", "clients", "android", "mobile"].includes(
          repo.toLowerCase(),
        ))
    );
  })?.full_name;
}

async function resolve(input, directory, previous) {
  const entered = brandName(input.product);
  let local = knownBrand(entered);
  const selected = input.entity || previous?.entity || local?.entity;
  let entry = selected ? { entity: selected } : null;
  let directoryFailed = false;
  if (!entry && !local && brandKey(entered).length >= 2) {
    const matches = await directory.search(entered).catch(() => {
      directoryFailed = true;
      return [];
    });
    const exact = matches.filter(
      (item) => brandKey(item.name) === brandKey(entered),
    );
    if (exact.length > 1) return { choices: exact };
    entry = exact[0];
  }
  let info = {};
  if (entry) {
    if (
      typeof entry.entity !== "string" ||
      !/^Q[1-9]\d{0,11}$/.test(entry.entity)
    )
      throw Error("Invalid company selection.");
    info = await directory.details(entry.entity).catch(() => {
      directoryFailed = true;
      return {};
    });
    if (
      info.name &&
      brandKey(info.name) !== brandKey(entered) &&
      local?.entity !== entry.entity &&
      previous?.entity !== entry.entity
    )
      throw Error("The selected company changed. Search for it again.");
    if (input.entity && !info.name && !previous && !local)
      throw Error("Could not confirm that company. Retry or search by name.");
    if (local && entry.entity !== local.entity && input.entity)
      local = undefined;
  }
  if (previous?.entity && input.entity && previous.entity !== input.entity)
    throw Error(
      "A different company with this name is already saved. Choose its full brand name.",
    );
  const product = previous?.product || local?.name || info.name || entered;
  const identity = {
    ...info,
    entity: info.entity || previous?.entity || local?.entity,
    description:
      local?.description || info.description || previous?.description || "",
    domain: local?.domain || info.domain || previous?.domain,
    ticker: info.ticker || local?.ticker || previous?.ticker,
  };
  return { product, identity, directoryFailed };
}

export async function discover(
  input,
  { directory, get, previous, connections = [], playRuns = [] },
) {
  const resolved = await resolve(input, directory, previous);
  if (resolved.choices) return resolved;
  const { product, identity, directoryFailed } = resolved;
  const name =
    product
      .replace(/[,\s]+(?:inc|corp|corporation|ltd|llc|limited|plc)\.?$/i, "")
      .trim() || product;
  const presets = Object.hasOwn(defaults, product) ? defaults[product] : {};
  const saved = Object.fromEntries(connections.map((c) => [c.key, c.value]));
  const failures = [];
  if (directoryFailed) failures.push("Wikidata");
  async function lookup(label, url, params, field) {
    try {
      const data = await get(url + "?" + new URLSearchParams(params));
      if (!Array.isArray(data?.[field])) throw Error();
      return data[field];
    } catch {
      failures.push(label);
      return [];
    }
  }
  const query = name.replace(/["\\:]/g, " ").trim();
  const [firefox, steam, repos, ios] = await Promise.all([
    !presets.mozilla && !saved.mozilla
      ? lookup(
          "Firefox Add-ons",
          "https://addons.mozilla.org/api/v5/addons/search/",
          { q: name, type: "extension", lang: "en-US", page_size: "10" },
          "results",
        )
      : [],
    !identity.steam && !presets.steam && !saved.steam
      ? lookup(
          "Steam",
          "https://store.steampowered.com/api/storesearch/",
          { term: name, l: "english", cc: "US" },
          "items",
        )
      : [],
    !identity.repo && !presets.github && !saved.github
      ? lookup(
          "GitHub",
          "https://api.github.com/search/repositories",
          {
            q: '"' + query + '" in:name fork:false archived:false',
            per_page: 10,
          },
          "items",
        )
      : [],
    !identity.apple
      ? lookup(
          "App Store",
          "https://itunes.apple.com/search",
          { term: name, entity: "software", country: "us", limit: 8 },
          "results",
        )
      : [],
  ]);
  const archive = playRuns.find(
    (r) => brandKey(r.product) === brandKey(product),
  );
  const channels = { superuser: saved.superuser || name };
  const app = saved.play || archive?.appId || presets.play || identity.appId;
  if (app) channels.play = app;
  const forum =
    saved.forums ||
    presets.forums ||
    forumHosts.find((host) => companyDomain(host, identity.domain));
  if (forum) channels.forums = forum;
  const addon =
    saved.mozilla ||
    presets.mozilla ||
    extensionFor(firefox, name, identity.domain);
  if (addon) channels.mozilla = addon;
  const repo =
    saved.github ||
    presets.github ||
    identity.repo ||
    repoFor(repos, name, identity);
  if (repo) channels.github = repo;
  else channels.mentions = saved.mentions || name;
  const steamHit = steam.find(
    (x) =>
      x.type === "app" &&
      brandKey(x.name) === brandKey(name) &&
      /^[1-9]\d{0,9}$/.test(x.id),
  );
  const steamId =
    saved.steam ||
    presets.steam ||
    identity.steam ||
    (!identity.appId && !identity.ticker ? steamHit?.id : null);
  if (steamId) channels.steam = String(steamId);
  channels.hn = saved.hn || presets.hn || name;

  const listing = ios.find(
    (x) =>
      Number.isSafeInteger(x?.trackId) &&
      begins(x.trackName, name) &&
      (brandKey(x.trackName) === brandKey(name) ||
        companyDomain(publicDomain(x.sellerUrl), identity.domain) ||
        brandKey(x.sellerName) === brandKey(name)),
  );
  const apple = identity.apple || listing?.trackId;
  const { entity, domain, ticker, description, instagram, twitter, youtube } =
    identity;
  const links = [];
  const add = (label, url) => links.push({ label, url });
  if (domain) add(domain, "https://" + domain + "/");
  if (apple) add("App Store", "https://apps.apple.com/us/app/id" + apple);
  if (app && /^[a-z][\w.]+$/i.test(app))
    add("Google Play", "https://play.google.com/store/apps/details?id=" + app);
  if (steamId && /^\d+$/.test(steamId))
    add("Steam", "https://store.steampowered.com/app/" + steamId + "/");
  if (repo && /^[\w-]+\/[\w.-]+$/.test(repo))
    add("GitHub", "https://github.com/" + repo);
  if (forum && forumHosts.includes(forum))
    add("Community", "https://" + forum + "/");
  if (youtube) add("YouTube", "https://www.youtube.com/channel/" + youtube);
  if (instagram)
    add("Instagram", "https://www.instagram.com/" + instagram + "/");
  if (twitter) add("X", "https://x.com/" + twitter);
  if (entity) add("Wikidata", "https://www.wikidata.org/wiki/" + entity);
  const profile = {
    product,
    entity,
    domain,
    ticker,
    description,
    links,
    stories: [],
    failures,
    checked: new Date().toISOString(),
    keys: Object.keys(channels),
  };
  return { product, channels, profile };
}
