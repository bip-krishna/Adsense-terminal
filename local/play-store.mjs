import { normalize } from "../src/data.js";
import { packageName } from "./play.mjs";
import { collectPlayReviews } from "./play-reviews.mjs";

// Keep the bulk corpus separate from the small, mixed-source snapshots.
export function playStore(db, collect = collectPlayReviews) {
  db.exec(`CREATE TABLE IF NOT EXISTS play_collection (
    singleton INTEGER PRIMARY KEY CHECK (singleton=1),
    dataset INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    runs TEXT NOT NULL
  )`);
  const select = db.prepare(
    "SELECT dataset,runs FROM play_collection WHERE singleton=1",
  );
  function read() {
    const record = select.get();
    return {
      id: record?.dataset ?? null,
      runs: JSON.parse(record?.runs || "[]"),
    };
  }

  let busy = false;
  async function sync({ product, app, limit }, { signal, onProgress } = {}) {
    if (busy) throw Error("A Google Play collection is already running.");
    const appId = packageName(app);
    const before = read();
    const previous = before.runs.find((r) => r.appId === appId);
    const label =
      typeof product === "string" ? product.trim().toLowerCase() : "";
    if (previous && previous.product.toLowerCase() !== label)
      throw Error("This package is already saved as " + previous.product + ".");
    if (!previous && before.runs.some((r) => r.product.toLowerCase() === label))
      throw Error("Choose a different name for this package.");

    busy = true;
    try {
      const { rows, stats } = await collect({
        product: previous?.product ?? product,
        app: appId,
        limit,
        signal,
        onProgress,
      });
      signal?.throwIfAborted();
      if (["error", "stalled"].includes(stats.reason))
        throw Error(
          stats.message +
            " Stopped after " +
            stats.count +
            " reviews. No changes saved.",
        );
      if (!rows.length)
        throw Error(
          "No written reviews returned for this US listing. No changes saved.",
        );
      const fresh = normalize(rows, { fromAPI: true });
      db.exec("BEGIN IMMEDIATE");
      try {
        const { id, runs } = read();
        if (id !== before.id)
          throw Error(
            "The Play dataset changed during collection. No changes saved.",
          );
        const old = id
          ? JSON.parse(
              db.prepare("SELECT items FROM datasets WHERE id=?").get(id).items,
            )
          : [];
        // Repeated requests update edited reviews and retain older history.
        const merged = new Map(
          fresh.map((row) => [
            row.externalId,
            { ...row, id: row.externalId, channel: "play" },
          ]),
        );
        for (const row of old)
          if (!merged.has(row.externalId)) merged.set(row.externalId, row);
        const items = [...merged.values()].sort((a, b) =>
          b.date.localeCompare(a.date),
        );
        const run = {
          ...stats,
          stored: items.filter((r) => r.product === stats.product).length,
        };
        const json = JSON.stringify(items);
        const dataset =
          id ??
          db
            .prepare("INSERT INTO datasets (name,items,count) VALUES(?,?,?)")
            .run("Google Play reviews", json, items.length).lastInsertRowid;
        if (id)
          db.prepare("UPDATE datasets SET items=?,count=? WHERE id=?").run(
            json,
            items.length,
            id,
          );
        db.prepare("INSERT OR REPLACE INTO play_collection VALUES(1,?,?)").run(
          dataset,
          JSON.stringify([run, ...runs.filter((r) => r.appId !== appId)]),
        );
        db.exec("COMMIT");
        return { id: dataset, product: run.product, stats: run };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } finally {
      busy = false;
    }
  }
  return { read, sync };
}
