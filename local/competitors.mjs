import { brandDirectory, brandName } from "./directory.mjs";
import { discover } from "./discovery.mjs";
import { brandKey, knownBrand } from "../src/brands.js";

export function competitorService({ feeds, plays, get }) {
  const directory = brandDirectory((url) => get(url));
  const busy = new Set();
  async function analyze({ product, entity }, signal) {
    const name = brandName(product);
    const key = brandKey(knownBrand(name)?.name || name);
    if (busy.has(key))
      throw Error("This competitor is already being analyzed.");
    busy.add(key);
    try {
      const start = feeds.read();
      const previous = feeds
        .profiles()
        .find((p) => brandKey(p.product) === key);
      const connections = start.feeds.filter(
        (f) => brandKey(f.product) === key,
      );
      const archive = plays.read();
      const match = await discover(
        { product: name, entity },
        {
          directory,
          get: (url) => get(url, undefined, { signal }),
          previous,
          connections,
          playRuns: archive.runs,
        },
      );
      signal?.throwIfAborted();
      if (match.choices) return match;
      if (start.id && feeds.read().id !== start.id)
        throw Error(
          "The workspace changed during discovery. Retry this search.",
        );
      const result = await feeds.sync(
        {
          product: connections[0]?.product || match.product,
          channels: match.channels,
          limit: 100,
        },
        { profile: match.profile, archive, signal },
      );
      return result.updated
        ? { id: result.id, product: result.product, updated: true }
        : { ...result, profile: match.profile };
    } finally {
      busy.delete(key);
    }
  }
  return { suggest: directory.search, analyze };
}
