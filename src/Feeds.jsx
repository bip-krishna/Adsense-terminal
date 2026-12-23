import React, { useState } from "react";
import {
  IconDownload,
  IconRefresh,
  IconTrash,
  IconLoader2,
  IconX,
} from "@tabler/icons-react";

import { defaults } from "./brands";
const providers = {
  play: [
    "Google Play",
    "Quick preview · Up to 3 US highlights",
    "Android package or Play Store URL",
  ],
  mozilla: [
    "Firefox Add-ons",
    "Written reviews and ratings",
    "Add-on slug or Firefox Add-ons URL",
  ],
  steam: [
    "Steam",
    "Recent English reviews and recommendations",
    "Steam app ID or store URL",
  ],
  forums: [
    "Product forums",
    "Recent posts or a public thread",
    "Forum domain or public topic URL",
  ],
  hn: [
    "Hacker News",
    "Comments matching your search",
    "Search words or a quoted phrase",
  ],
  github: [
    "GitHub",
    "Public repository issues",
    "owner/repository or GitHub URL",
  ],
  mentions: [
    "GitHub mentions",
    "Issue titles across public projects",
    "Brand mentioned on GitHub",
  ],
  superuser: [
    "Super User",
    "Questions on Stack Exchange",
    "Brand mentioned on Super User",
  ],
};
export const playPresets = Object.fromEntries(
  Object.entries(defaults)
    .filter(([, v]) => v.play)
    .map(([name, v]) => [name, v.play]),
);
function existing(feeds, product) {
  return feeds.filter(
    (f) => f.product.toLowerCase() === product.trim().toLowerCase(),
  );
}
function settings(feeds, product) {
  const current = existing(feeds, product);
  if (current.length)
    return Object.fromEntries(current.map((f) => [f.key, f.value]));
  return {
    ...(Object.hasOwn(defaults, product) ? defaults[product] : { hn: product }),
  };
}
export function FindFeedback({
  start,
  competitor,
  feeds,
  Logo,
  api,
  loaded,
  busy,
  setBusy,
  modal,
  openPlay,
}) {
  const [product, setProduct] = useState(start);
  const [channels, setChannels] = useState(() => settings(feeds, start));
  const [limit, setLimit] = useState(
    () => existing(feeds, start)[0]?.limit || 50,
  );
  const [error, fail] = useState("");
  const saved = existing(feeds, product);
  const [confirm, remove] = useState("");
  function setName(value) {
    setProduct(value);
    setChannels(settings(feeds, value));
    setLimit(existing(feeds, value)[0]?.limit || 50);
    fail("");
    remove("");
  }
  async function submit(e) {
    e.preventDefault();
    fail("");
    setBusy(true);
    try {
      const result = await api("fetch", { product, channels, limit });
      if (!result.updated) {
        fail(result.status.map((s) => s.name + " — " + s.error).join("\n"));
        return;
      }
      await loaded(result);
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function unlink(key) {
    fail("");
    setBusy(true);
    try {
      const name = saved.find((f) => f.key === key).product;
      await loaded({
        ...(await api("unlink", { product: name, key })),
        product: name,
      });
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="feedForm" onSubmit={submit}>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => competitor(product)}
      >
        Discover sources by company name
      </button>
      <div className="row moreSources">
        <button
          type="button"
          disabled={busy}
          onClick={() => openPlay(product, channels.play)}
        >
          <Logo name="Google Play" />
          Play reviews
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => modal("Import data")}
        >
          <Logo name="Apple App Store" />
          App Store &amp; Play files
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => modal("YouTube comments")}
        >
          <Logo name="YouTube" />
          YouTube comments
        </button>
      </div>
      <label>
        Product
        <input
          required
          maxLength={80}
          value={product}
          onChange={(e) => setName(e.target.value)}
          placeholder="Product name"
          disabled={busy}
        />
      </label>
      <div className="row presets">
        <small>Try</small>
        {[
          "Bitwarden",
          "1Password",
          "Joplin",
          "KeePassXC",
          "Stardew Valley",
        ].map((p) => (
          <button
            key={p}
            type="button"
            disabled={busy}
            className="link"
            onClick={() => setName(p)}
          >
            {p}
          </button>
        ))}
      </div>
      {Object.entries(providers).map(([key, [name, detail, placeholder]]) => {
        const active = Object.hasOwn(channels, key);
        const feed = saved.find((f) => f.key === key);
        return (
          <div className="feedCard" key={key}>
            <label className="row">
              <Logo name={name} size={22} />
              <b>{name}</b>
              <small>{detail}</small>
              <input
                aria-label={name}
                type="checkbox"
                checked={active}
                disabled={busy}
                onChange={(e) => {
                  const updated = { ...channels };
                  if (e.target.checked)
                    updated[key] =
                      feed?.value ||
                      defaults[feed?.product || saved[0]?.product || product]?.[
                        key
                      ] ||
                      (["hn", "mentions", "superuser"].includes(key)
                        ? product
                        : "");
                  else delete updated[key];
                  setChannels(updated);
                  remove("");
                  fail("");
                }}
              />
            </label>
            {active && (
              <input
                required
                maxLength={key === "hn" ? 160 : 180}
                aria-label={placeholder}
                placeholder={placeholder}
                list={key === "forums" ? "forumList" : undefined}
                value={channels[key]}
                disabled={busy}
                onChange={(e) =>
                  setChannels({ ...channels, [key]: e.target.value })
                }
              />
            )}
            {active && key === "forums" && (
              <>
                <datalist id="forumList">
                  {Object.values(defaults)
                    .filter((x) => x.forums)
                    .map((x) => (
                      <option key={x.forums} value={x.forums} />
                    ))}
                </datalist>
                <div className="row forumLinks">
                  {Object.entries(defaults)
                    .filter(([, x]) => x.forums)
                    .map(([name, x]) => (
                      <button
                        key={name}
                        type="button"
                        className="link"
                        disabled={busy}
                        onClick={() =>
                          setChannels({ ...channels, forums: x.forums })
                        }
                      >
                        {name}
                      </button>
                    ))}
                </div>
              </>
            )}
            {active && key === "play" && (
              <button
                className="link"
                type="button"
                disabled={busy}
                onClick={() => openPlay(product, channels.play)}
              >
                Collect more Play reviews
              </button>
            )}
            {feed && (
              <div className="between">
                <small>
                  {feed.count} saved · {new Date(feed.updated).toLocaleString()}
                </small>
                <button
                  type="button"
                  title={"Remove " + name + " from " + product}
                  disabled={busy}
                  onClick={() => remove(key)}
                >
                  <IconTrash size={15} />
                </button>
              </div>
            )}
            {feed && confirm === key && (
              <div className="between">
                <small>Delete these {feed.count} records?</small>
                <button type="button" onClick={() => remove("")}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="link"
                  onClick={() => unlink(key)}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        );
      })}
      <small>
        Only selected searches and IDs go to public sources. Results stay on
        this device.{" "}
        {saved.length > 0 &&
          "Refresh replaces selected samples. Bookmarks remain for matching items. Empty or failed searches keep prior data."}
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="between feedActions">
        <select
          aria-label="Maximum records per source"
          disabled={busy}
          value={limit}
          onChange={(e) => setLimit(+e.target.value)}
        >
          {[10, 25, 50, 100].map((n) => (
            <option value={n} key={n}>
              Up to {n} per source
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={busy || !product.trim() || !Object.keys(channels).length}
        >
          {busy ? (
            <>
              <IconLoader2 />
              Fetching…
            </>
          ) : (
            <>
              <IconDownload />
              Fetch feedback
            </>
          )}
        </button>
      </div>
    </form>
  );
}
export function FeedStrip({
  feeds,
  product,
  channel,
  choose,
  Logo,
  refresh,
  discover,
  hasProfile,
  compare,
}) {
  const options = Object.entries(providers).filter(([key]) =>
    feeds.some((f) => (compare || f.product === product) && f.key === key),
  );
  return (
    <div className="between feedStrip">
      <div className="row">
        <button aria-pressed={!channel} onClick={() => choose("")}>
          All sources
        </button>
        {options.map(([key, [name]]) => {
          const f = feeds.find((f) => f.product === product && f.key === key);
          return (
            <button
              key={key}
              aria-pressed={channel === key}
              onClick={() => choose(key)}
              title={
                f
                  ? f.value +
                    " · Retrieved " +
                    new Date(f.updated).toLocaleString()
                  : name
              }
            >
              <Logo name={name} size={15} />
              {name}
            </button>
          );
        })}
      </div>
      <button className="refresh" onClick={compare ? refresh : discover}>
        <IconRefresh />
        {compare
          ? "Edit " + product
          : hasProfile
            ? "Refresh sources"
            : "Discover sources"}
      </button>
    </div>
  );
}
export function FetchResult({ status, clear }) {
  return (
    <div className="between result">
      <div role="status">
        {status.map((s) => (
          <div key={s.key} className={s.error ? "failed" : ""}>
            {s.name} · {s.error || s.count + " saved"}
          </div>
        ))}
      </div>
      <button onClick={clear} aria-label="Dismiss results">
        <IconX />
      </button>
    </div>
  );
}
