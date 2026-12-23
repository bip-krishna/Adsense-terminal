import React, { useRef, useState } from "react";
import { IconDownload, IconPlus, IconRefresh } from "@tabler/icons-react";
import { number } from "./data";
import { playPresets } from "./Feeds";

async function collect(body, signal, progress) {
  const res = await fetch("/api/play-reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw Error("Could not start Google Play collection.");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done)
      throw Error(
        "The collection connection closed. Check saved reviews before trying again.",
      );
    const parts = (buffer + value).split("\n");
    buffer = parts.pop();
    for (const part of parts) {
      const event = JSON.parse(part);
      if (event.error) throw Error(event.error);
      if (event.result) return event.result;
      progress(event);
    }
  }
}

export function PlayReviews({ start, play, Logo, loaded, busy, setBusy }) {
  const known = (name) =>
    play.runs.find(
      (r) => r.product.toLowerCase() === name.trim().toLowerCase(),
    );
  const packageFor = (name) =>
    known(name)?.appId ||
    (Object.hasOwn(playPresets, name) ? playPresets[name] : "");
  const [product, setName] = useState(start.product);
  const [app, changeApp] = useState(start.app || packageFor(start.product));
  const [limit, setLimit] = useState(play.limits[0]);
  const [status, setStatus] = useState(null);
  const [error, fail] = useState("");
  const controller = useRef(null);
  const saved = known(product);
  function choose(value) {
    setName(value);
    changeApp(packageFor(value) || (app === packageFor(product) ? "" : app));
    fail("");
    setStatus(null);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const task = new AbortController();
    controller.current = task;
    setBusy(true);
    fail("");
    setStatus({ count: 0, pages: 0 });
    try {
      const result = await collect(
        { product, app, limit },
        task.signal,
        setStatus,
      );
      controller.current = null;
      await loaded(result);
    } catch (e) {
      fail(
        task.signal.aborted
          ? "Collection stopped. Earlier saved reviews are still available."
          : e.message,
      );
      setStatus(null);
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }
  return (
    <form className="feedForm playForm" onSubmit={submit}>
      <label>
        Product
        <input
          required
          maxLength={80}
          disabled={busy}
          placeholder="Product name"
          value={product}
          onChange={(e) => choose(e.target.value)}
        />
      </label>
      <div className="row presets">
        <small>Try</small>
        {Object.keys(playPresets).map((p) => (
          <button
            key={p}
            type="button"
            className="link"
            disabled={busy}
            onClick={() => choose(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="feedCard">
        <label className="row" htmlFor="playPackage">
          <Logo name="Google Play" size={22} />
          <b>Google Play</b>
          <small>US store · English · Newest first</small>
        </label>
        <input
          id="playPackage"
          aria-label="Android package or Play Store URL"
          placeholder="Android package or Play Store URL"
          required
          disabled={busy}
          maxLength={500}
          value={app}
          onChange={(e) => changeApp(e.target.value)}
        />
        {saved && (
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={() =>
              loaded({ id: play.id, product: saved.product }).catch((e) =>
                fail(e.message),
              )
            }
          >
            View {number(saved.stored)} saved reviews
          </button>
        )}
      </div>
      <small>
        This unofficial reader sends the package ID to Google Play.{" "}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://policies.google.com/terms"
        >
          Google’s terms
        </a>{" "}
        restrict automated access to{" "}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://play.google.com/robots.txt"
        >
          this endpoint
        </a>
        , including local runs. Reviews are saved separately and merged by ID.
      </small>
      {error && <div role="alert">{error}</div>}
      {status && (
        <div className="playProgress">
          <div role="status">
            {status.pages
              ? number(status.count) +
                (status.count === 1 ? " review · " : " reviews · ") +
                number(status.pages) +
                (status.pages === 1 ? " page" : " pages")
              : "Requesting the first page…"}
          </div>
          <progress
            aria-label="Reviews collected"
            value={status.count}
            max={limit}
          />
        </div>
      )}
      <div className="between feedActions">
        <select
          aria-label="Maximum Play reviews"
          disabled={busy}
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value))}
        >
          {play.limits.map((n) => (
            <option key={n} value={n}>
              Up to {number(n)} reviews
            </option>
          ))}
        </select>
        {busy ? (
          <button
            key="stop"
            type="button"
            className="plain"
            onClick={(event) => {
              event.preventDefault();
              controller.current?.abort();
            }}
          >
            Stop collection
          </button>
        ) : (
          <button key="collect" type="submit" className="primary">
            <IconDownload />
            Collect reviews
          </button>
        )}
      </div>
    </form>
  );
}

export function PlaySummary({ run, openPlay, Logo }) {
  return (
    <div className="between feedStrip playSummary">
      <div
        className="row"
        title={run.appId + " · " + new Date(run.updated).toLocaleString()}
      >
        <Logo name="Google Play" size={16} />
        <span>US store · English · {number(run.stored)} saved</span>
        <small>
          {run.updated.slice(0, 10)} ·{" "}
          {run.stored !== run.count && number(run.count) + " fetched · "}
          {number(run.pages)} {run.pages === 1 ? "page" : "pages"} ·{" "}
          {run.message}
        </small>
      </div>
      <div className="row">
        <button onClick={() => openPlay()}>
          <IconPlus />
          Add app
        </button>
        <button onClick={() => openPlay(run.product, run.appId)}>
          <IconRefresh />
          Refresh reviews
        </button>
      </div>
    </div>
  );
}
