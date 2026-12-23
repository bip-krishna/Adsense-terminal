import { fetchHN } from "./hn.mjs";
import { fetchGitHub, fetchMentions } from "./github.mjs";
import { articleLinks, fetchQuestions } from "./discussions.mjs";
import { fetchPlay, packageName } from "./play.mjs";
import { fetchMozilla } from "./mozilla.mjs";
import { fetchSteam } from "./steam.mjs";
import { fetchForums } from "./forums.mjs";
import { publicClient } from "./public-api.mjs";
import { normalize, refreshLabels } from "../src/data.js";

const sources = {
  hn: { name: "Hacker News", run: fetchHN, field: "query" },
  github: { name: "GitHub", run: fetchGitHub, field: "repo" },
  mentions: { name: "GitHub mentions", run: fetchMentions, field: "query" },
  superuser: { name: "Super User", run: fetchQuestions, field: "query" },
  mozilla: { name: "Firefox Add-ons", run: fetchMozilla, field: "addon" },
  play: { name: "Google Play", run: fetchPlay, field: "app" },
  steam: { name: "Steam", run: fetchSteam, field: "app" },
  forums: { name: "Product forums", run: fetchForums, field: "forum" },
};
const sourceKey = (p, k) => JSON.stringify([p.toLowerCase(), k]);
const localId = (p, k, id) => JSON.stringify([p.toLowerCase(), k, id]);
function validate(input) {
  if (
    typeof input !== "string" ||
    !input.trim() ||
    input.length > 80 ||
    /[\x00-\x1f]/.test(input)
  )
    throw Error("Enter a product name of up to 80 characters.");
  return input.trim();
}

// A dedicated data source keeps file imports and sample feedback isolated. The
// latest nonempty snapshot for each product and provider is replaceable.
export function publicFeeds(db, getJSON = publicClient()) {
  db.exec(`CREATE TABLE IF NOT EXISTS public_feed (
   singleton INTEGER PRIMARY KEY CHECK (singleton=1),
   dataset INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
   connections TEXT NOT NULL
 )`);
  db.exec(`CREATE TABLE IF NOT EXISTS brand_profile (
    dataset INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    product TEXT NOT NULL, detail TEXT NOT NULL, PRIMARY KEY(dataset,product)
  )`);
  const profiles = () =>
    db
      .prepare("SELECT detail FROM brand_profile")
      .all()
      .map((row) => JSON.parse(row.detail));
  const select = db.prepare(
    "SELECT dataset,connections FROM public_feed WHERE singleton=1",
  );
  const read = () => {
    const record = select.get();
    return {
      id: record?.dataset ?? null,
      feeds: JSON.parse(record?.connections || "[]"),
    };
  };
  const busy = new Set();
  async function sync(
    { product, channels, limit = 50 },
    { profile, archive, signal } = {},
  ) {
    product = validate(product);
    const before = read();
    product =
      before.feeds.find(
        (f) => f.product.toLowerCase() === product.toLowerCase(),
      )?.product || product;
    if (![10, 25, 50, 100].includes(limit)) throw Error("Invalid sample size.");
    const entries = Object.entries(channels || {});
    if (
      !entries.length ||
      entries.some(
        ([k, v]) =>
          !Object.hasOwn(sources, k) ||
          typeof v !== "string" ||
          !v.trim() ||
          v.length > 180,
      )
    )
      throw Error("Select a source and enter its search term or identifier.");
    const lock = product.toLowerCase();
    if (busy.has(lock)) throw Error("This product is already refreshing.");
    busy.add(lock);
    try {
      const request = profile
        ? (url) => getJSON(url, undefined, { signal })
        : getJSON;
      const fetched = await Promise.all(
        entries.map(async ([key, raw]) => {
          const value = raw.trim(),
            { name, run, field } = sources[key];
          try {
            const appId =
              key === "play" && archive?.id ? packageName(value) : null;
            const stored = appId && archive.runs.find((r) => r.appId === appId);
            const results = stored
              ? JSON.parse(
                  db
                    .prepare("SELECT items FROM datasets WHERE id=?")
                    .get(archive.id)?.items || "[]",
                )
                  .filter((r) => r.externalId.startsWith("play:" + appId + ":"))
                  .slice(0, limit)
                  .map((r) => ({ ...r, product }))
              : await run({ product, [field]: value, limit }, request);
            // Both HN endpoints share a host. Start optional stories only
            // after comments respond so an outage costs just one lookup.
            if (profile && key === "hn" && !signal?.aborted) {
              try {
                profile.stories = await articleLinks(product, request);
              } catch {
                profile.failures.push("Hacker News stories");
              }
            }
            if (!results.length)
              throw Error("No matches. Try a different search or identifier.");
            const records = normalize(results, { fromAPI: true }).map(
              (row) => ({
                ...row,
                channel: key,
                id: localId(product, key, row.externalId),
              }),
            );
            return { key, name, value, records, stored };
          } catch (e) {
            return { key, name, error: e.message || "Request failed." };
          }
        }),
      );
      signal?.throwIfAborted();
      const status = fetched.map(({ key, name, error, records }) => ({
        key,
        name,
        error,
        count: records?.length || 0,
      }));
      if (fetched.every((x) => x.error))
        return { product, status, updated: false };
      const current = read();
      if (before.id && before.id !== current.id)
        throw Error(
          "This dataset was removed during refresh. Please try again.",
        );
      let id = current.id;
      const now = new Date().toISOString();
      const connections = new Map(
        current.feeds.map((f) => [sourceKey(f.product, f.key), f]),
      );
      const rows = id
        ? JSON.parse(
            db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
          )
        : [];
      const replace = new Set();
      const incoming = [];
      for (const { key, name, value, records, stored } of fetched) {
        if (!records) continue;
        const k = sourceKey(product, key);
        replace.add(k);
        incoming.push(...records);
        connections.set(k, {
          product,
          key,
          name,
          value,
          limit,
          count: records.length,
          ...(stored ? { archive: true } : {}),
          updated: stored?.updated || now,
        });
      }
      const merged = [
        ...incoming,
        ...rows.filter((r) => !replace.has(sourceKey(r.product, r.channel))),
      ].sort((a, b) => b.date.localeCompare(a.date));
      if (merged.length > 10000)
        throw Error(
          "This collection is full. Reduce the sample size or remove a product.",
        );
      id = store(
        id,
        merged,
        [...connections.values()],
        profile && { ...profile, product, status },
      );
      return { id, product, status, updated: true };
    } finally {
      busy.delete(lock);
    }
  }
  function store(id, rows, feeds, profile) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const json = JSON.stringify(rows);
      if (!rows.length) {
        db.prepare("DELETE FROM datasets WHERE id=?").run(id);
        id = null;
      } else {
        if (!id)
          id = db
            .prepare(
              "INSERT INTO datasets (name,items,count) VALUES('Public feedback',?,?)",
            )
            .run(json, rows.length).lastInsertRowid;
        else
          db.prepare("UPDATE datasets SET items=?,count=? WHERE id=?").run(
            json,
            rows.length,
            id,
          );
        db.prepare("INSERT OR REPLACE INTO public_feed VALUES(1,?,?)").run(
          id,
          JSON.stringify(feeds),
        );
        if (profile)
          db.prepare("INSERT OR REPLACE INTO brand_profile VALUES(?,?,?)").run(
            id,
            profile.product,
            JSON.stringify(profile),
          );
        for (const saved of profiles()) {
          if (!feeds.some((f) => f.product === saved.product))
            db.prepare(
              "DELETE FROM brand_profile WHERE dataset=? AND product=?",
            ).run(id, saved.product);
        }
      }
      db.exec("COMMIT");
      return id;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function remove({ product, key }) {
    const { id, feeds } = read();
    product = validate(product);
    if (busy.has(product.toLowerCase()))
      throw Error("Wait for this product to finish refreshing.");
    const keep = (f) => f.product !== product || f.key !== key;
    if (!id || !feeds.some((f) => !keep(f))) throw Error("Unknown connection.");
    const rows = JSON.parse(
      db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
    );
    return {
      id: store(
        id,
        rows.filter((r) => keep({ product: r.product, key: r.channel })),
        feeds.filter(keep),
      ),
    };
  }
  function activity() {
    const { id } = read();
    if (!id) return [];
    const groups = new Map();
    for (const row of JSON.parse(
      db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
    )) {
      if (!groups.has(row.product))
        groups.set(row.product, {
          product: row.product,
          count: 0,
          positive: 0,
        });
      const group = groups.get(row.product);
      group.count++;
      if (refreshLabels(row).tone === "Positive") group.positive++;
    }
    return [...groups.values()].sort((a, b) => b.count - a.count);
  }
  return { read, sync, remove, profiles, activity };
}
