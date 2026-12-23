import React, { useState } from "react";
import { IconExternalLink } from "@tabler/icons-react";

export function YouTubeReader({ api, configured, Logo, product = "" }) {
  const [video, setVideo] = useState("");
  const [query, setQuery] = useState(product);
  const [videos, setVideos] = useState(null);
  const [key, setKey] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function findVideos() {
    if (busy || !query.trim()) return;
    setError("");
    setBusy(true);
    setData(null);
    setVideos(null);
    try {
      setVideos(
        await api("youtube-search", {
          product: query,
          key: configured ? undefined : key.trim(),
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function read(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setData(null);
    try {
      setData(
        await api("youtube", {
          video,
          key: configured ? undefined : key.trim(),
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="row">
        <Logo name="YouTube" size={24} />
        <b>YouTube</b>
        <small>Public video comments</small>
      </div>
      <p>
        Read up to 50 recent top-level comments from one video. Comments stay in
        this window and are excluded from analytics, AI and exports.
      </p>
      <form className="feedForm" onSubmit={read}>
        <label>
          Find videos by company
          <div className="row">
            <input
              maxLength={80}
              disabled={busy}
              placeholder="Company or product name"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVideos(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  findVideos();
                }
              }}
            />
            <button
              type="button"
              className="plain"
              disabled={busy || !query.trim() || (!configured && !key.trim())}
              onClick={findVideos}
            >
              Find videos
            </button>
          </div>
        </label>
        {videos && (
          <div className="relatedLinks">
            {videos.length === 0 && <small>No matching videos</small>}
            {videos.map((item) => (
              <button
                type="button"
                disabled={busy}
                key={item.id}
                className="box"
                aria-pressed={video === item.id}
                onClick={() => {
                  setVideo(item.id);
                  setData(null);
                }}
              >
                {item.title} · {item.channel}
              </button>
            ))}
          </div>
        )}
        <label>
          Video link or ID
          <input
            required
            value={video}
            maxLength={512}
            disabled={busy}
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(e) => {
              setData(null);
              setVideo(e.target.value);
              setError("");
            }}
          />
        </label>
        {!configured && (
          <label>
            YouTube Data API key
            <input
              autoComplete="off"
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              disabled={busy}
              maxLength={160}
              required
              placeholder="Used only while this window is open"
            />
          </label>
        )}
        <small>
          The local server sends the search term or video ID and{" "}
          {configured ? "its configured API key" : "your key"} to Google.
          Adspace does not save them.{" "}
          <a
            href="https://developers.google.com/youtube/v3/getting-started"
            target="_blank"
            rel="noreferrer"
          >
            Key setup
          </a>
        </small>
        <small>
          By using the reader you agree to the{" "}
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noreferrer"
          >
            YouTube Terms of Service
          </a>
          . See the{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noreferrer"
          >
            Google Privacy Policy
          </a>
          .
        </small>
        <button
          className="primary"
          disabled={busy || !video.trim() || (!configured && !key.trim())}
        >
          {busy ? "Loading…" : "Read comments"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <a href={data.url} target="_blank" rel="noreferrer">
            Watch on YouTube <IconExternalLink size={14} />
          </a>
          {!data.comments.length && <p>No public comments found.</p>}
          {data.comments.map((c) => (
            <section key={c.url} className="comment">
              <div className="between">
                {c.profile ? (
                  <a href={c.profile} target="_blank" rel="noreferrer">
                    {c.author}
                  </a>
                ) : (
                  <b>{c.author}</b>
                )}
                <small>{c.date}</small>
              </div>
              <div className="answer">{c.text}</div>
              <a href={c.url} target="_blank" rel="noreferrer">
                View comment on YouTube <IconExternalLink size={14} />
              </a>
            </section>
          ))}
        </>
      )}
    </>
  );
}
