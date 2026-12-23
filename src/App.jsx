import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useLayoutEffect,
} from "react";
import { createRoot } from "react-dom/client";
import Papa from "papaparse";
import { readReport, combineReports } from "./reports";
import { YouTubeReader } from "./YouTube";
import {
  IconLayoutDashboard,
  IconColumns2,
  IconMessages,
  IconBookmark,
  IconBookmarkFilled,
  IconDatabase,
  IconCpu,
  IconSparkles,
  IconSearch,
  IconUpload,
  IconDownload,
  IconChevronDown,
  IconCalendar,
  IconPlus,
  IconChevronRight,
  IconMessageCircle,
  IconBulb,
  IconArrowsExchange,
  IconMoodSmile,
  IconX,
  IconArrowRight,
  IconMenu2,
  IconArrowUpRight,
  IconArrowDownRight,
  IconTrash,
  IconCheck,
  IconExternalLink,
  IconSend,
} from "@tabler/icons-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { FindFeedback, FeedStrip, FetchResult } from "./Feeds";
import { PlayReviews, PlaySummary } from "./PlayReviews";
import { CompanySearch, Brief, Coverage, Highlights } from "./Competitor";
import { Trend, Ring } from "./Plots";
import { demo, products } from "./demo";
import {
  summarize,
  match,
  tones,
  types,
  number,
  fmt,
  day,
  research,
  auditRefs,
} from "./data";
const sample = demo();
const nav = {
  Overview: IconLayoutDashboard,
  Compare: IconColumns2,
  Evidence: IconMessages,
  Saved: IconBookmark,
};
const names = [
  "Mentions",
  "Positive sentiment",
  "Feature requests",
  "Switching mentions",
];
const colors = ["orange", "green", "blue", "violet"];
const toneColors = ["green", "grey", "red"];
const metricIcons = [
  IconMessageCircle,
  IconMoodSmile,
  IconBulb,
  IconArrowsExchange,
];
const periods = {
  7: "Last 7 days",
  30: "Last 30 days",
  90: "Last 90 days",
  0: "All time",
};
const filters = [
  {},
  { tone: "Positive" },
  { type: "Feature request" },
  { type: "Switching" },
];
const icons = {
  Google: "Google",
  Dropbox: "Dropbox",
  Anthropic: "Anthropic",
  "GitHub mentions": "GitHub",
  "Super User": "Superuser",
  Apple: "Apple",
  "Apple Inc.": "Apple",
  Tesla: "Tesla",
  Spotify: "Spotify",
  Duolingo: "Duolingo",
  "Duolingo, Inc": "Duolingo",
  "VLC media player": "Vlcmediaplayer",
  Nvidia: "Nvidia",
  NVIDIA: "Nvidia",
  Netflix: "Netflix",
  Discord: "Discord",
  Figma: "Figma",
  "Home Assistant": "Homeassistant",
  GitHub: "GitHub",
  Steam: "Steam",
  YouTube: "YouTube",
  "Product forums": "Forums",
  "Apple App Store": "Appstore",
  "Firefox Add-ons": "Firefox",
  "Hacker News": "HackerNews",
  Bitwarden: "Bitwarden",
  "1Password": "1Password",
  KeePassXC: "KeePassXC",
  Joplin: "Joplin",
  Notion: "Notion",
  Obsidian: "Obsidian",
  Linear: "Linear",
  ClickUp: "Clickup",
  Asana: "Asana",
  Reddit: "Reddit",
  "App Store": "Appstore",
  G2: "G2",
  "Google Play": "Googleplay",
};
const stored = (key, fallback) =>
  JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
const persist = (key, value) =>
  localStorage.setItem(key, JSON.stringify(value));
const api = async (route, body = {}, signal) => {
  const res = await fetch("/api/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const value = await res.json();
  if (!res.ok) throw Error(value.error || "Could not complete request.");
  return value;
};
function saveFile(filename, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
function Logo({ name, size = 18 }) {
  const img = Object.hasOwn(icons, name) && icons[name];
  return (
    <span
      className={"logo " + (img || "generic")}
      style={{ width: size, height: size, fontSize: size * 0.55 }}
    >
      {img ? (
        <img src={"/icons/" + img + ".svg"} alt="" />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
function Modal({ title, close, children, wide, locked }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const d = ref.current;
    if (title === "Search") {
      const anchor = document.querySelector("header .search");
      const place = () => {
        const a = anchor.getBoundingClientRect();
        const width = d.getBoundingClientRect().width;
        const left = Math.max(
          12,
          Math.min(a.left + (a.width - width) / 2, innerWidth - width - 12),
        );
        d.style.setProperty("--search-left", left + "px");
        d.style.top = (a.top > 0 ? a.top : 12) + "px";
        d.style.setProperty("--field-left", a.left - left + "px");
        d.style.setProperty("--field-width", a.width + "px");
      };
      d.showModal();
      place();
      d.querySelector("input")?.focus();
      window.addEventListener("resize", place);
      return () => {
        window.removeEventListener("resize", place);
        d.close();
      };
    }
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        if (locked) e.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        {title !== "Search" && (
          <div className="between">
            <h2>{title}</h2>
            <button aria-label="Close" disabled={locked} onClick={close}>
              <IconX />
            </button>
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
function EvidenceRow({ r, open, toggle, saved, compact = false }) {
  return (
    <div className="entry">
      <button className="entryBody" onClick={() => open(r)}>
        <div className="row meta">
          <Logo name={r.source} size={16} />
          <strong>{r.source}</strong>
          {r.rating && <span className="stars">{r.rating} ★</span>}
          <span>·</span>
          {fmt(r.date)}
          <span className={"tag " + r.tone}>
            {typeof r.recommended === "boolean"
              ? r.recommended
                ? "Recommended"
                : "Not recommended"
              : r.tone}
          </span>
        </div>
        <div className={compact ? "excerpt" : ""}>{r.text}</div>
        {!compact && (
          <small>
            {r.theme} · {r.type} · {r.date}
            {r.version && " · v" + r.version}
            {r.author && " · " + r.author}
            {["hn", "forums"].includes(r.channel) && r.title && " · " + r.title}
          </small>
        )}
      </button>
      <button
        className={saved ? "saved" : ""}
        title={saved ? "Unsave" : "Save evidence"}
        onClick={() => toggle(r)}
      >
        {saved ? <IconBookmarkFilled /> : <IconBookmark />}
      </button>
    </div>
  );
}
function Volume({ summary: s, drill, setFullHistory }) {
  const [hover, set] = useState(-1),
    [prior, show] = useState(true);
  const { bins, prev } = s;
  const longRange = s.step >= 5;
  const values = bins.map((b) => b.n[0]),
    old = bins.map((b) => b.prev);
  const max = Math.max(
    4,
    Math.ceil(Math.max(...values, ...(prior && prev.length ? old : [])) / 4) *
      4,
  );
  const x = (i) => (bins.length === 1 ? 50 : (100 * i) / (bins.length - 1));
  const b = bins[hover];
  const indexes = Array.from({ length: Math.min(6, bins.length) }, (_, i) =>
    Math.round(
      (i * (bins.length - 1)) / Math.max(1, Math.min(5, bins.length - 1)),
    ),
  );
  return (
    <article className="panel volume">
      <div className="between">
        <h3>{s.limited ? "Collected mentions" : "Mention volume"}</h3>
        <div className="legend row">
          {s.canFocus ? (
            <select
              className="plotPeriod"
              aria-label="Chart window"
              value={s.focused ? "recent" : "full"}
              onChange={(event) =>
                setFullHistory(event.target.value === "full")
              }
            >
              <option value="recent">Last 90 days</option>
              <option value="full">Full range</option>
            </select>
          ) : (
            <>
              <i />
              {s.limited
                ? s.step === 1
                  ? "Daily"
                  : s.step + "-day groups"
                : "Current"}
            </>
          )}
          {prev.length > 0 && (
            <button
              className={!prior ? "muted" : ""}
              onClick={() => show(!prior)}
              aria-pressed={prior}
            >
              <i />
              Previous
            </button>
          )}
        </div>
      </div>
      <div className="plot" role="group" aria-label="Explore mentions by date">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="gridline" style={{ top: i * 25 + "%" }}>
            <span>{number(max - (i * max) / 4)}</span>
          </div>
        ))}
        {bins.length === 1 ? (
          <div
            className="single"
            style={{ height: (values[0] / max) * 98 + "%" }}
          />
        ) : (
          <Trend
            max={max}
            values={values}
            previous={prior && prev.length ? old : null}
          />
        )}
        {bins.map((obj, i) => (
          <button
            key={i}
            className="hit"
            aria-label={obj.date + ", " + obj.n[0] + " mentions"}
            style={{
              left: x(i) + "%",
              width: 100 / Math.max(bins.length - 1, 1) + "%",
            }}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(-1)}
            onFocus={() => set(i)}
            onBlur={() => set(-1)}
            onClick={() => drill({ date: obj.date })}
          />
        ))}
        {indexes.map((i) => (
          <span
            key={i}
            className={"axis " + (i === indexes.at(-1) ? "end" : "")}
            style={{
              left: x(i) + "%",
              transform: "translateX(-" + x(i) + "%)",
            }}
          >
            {longRange
              ? new Date(bins[i].date).toLocaleDateString("en-US", {
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                })
              : fmt(bins[i].date)}
          </span>
        ))}
        <span
          className="last"
          style={{
            left: x(values.length - 1) + "%",
            top: 100 - (values.at(-1) / max) * 98 + "%",
          }}
        />
        {b && (
          <div className="cross" style={{ left: x(hover) + "%" }}>
            <div
              className="tip"
              style={x(hover) > 55 ? { right: 10 } : { left: 10 }}
            >
              {longRange ? b.date : fmt(b.date)}
              {s.step > 1 ? " + " + (s.step - 1) + "d" : ""}
              <b>{b.n[0]} mentions</b>
              {prior && !!prev.length && "Previous " + b.prev}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
function Kpi({ i, s, drill }) {
  const Icon = metricIcons[i],
    v = s.now[i],
    p = s.before[i],
    pct = i === 1;
  const diff =
    !s.prev.length || v == null || (!pct && !p)
      ? null
      : pct
        ? v - p
        : (100 * (v - p)) / p;
  const series = s.bins.map((b) =>
    pct ? (b.n[0] ? (b.n[1] / b.n[0]) * 100 : 0) : b.n[i],
  );
  const rising = diff >= 0;
  const count = new Set(s.current.map((r) => r.source)).size;
  return (
    <button className="panel metric" onClick={() => drill(filters[i])}>
      <span className="row">
        <Icon />
        {names[i]}
      </span>
      <span className="between">
        <strong>
          {v == null ? "—" : pct ? v.toFixed(1) + "%" : number(v)}
        </strong>
        <span
          className="spark"
          title={s.focused ? "Trend over the last 90 days" : undefined}
        >
          <Trend
            id={"spark" + i}
            color={"var(--" + colors[i] + ")"}
            spark
            values={series}
            max={Math.max(1, ...series)}
          />
        </span>
      </span>
      <span
        className="delta"
        title={s.limited ? "Within this sample" : "Versus the preceding period"}
      >
        {i === 0 && s.rating && count === 1 ? (
          s.rating + "/5 mean rating"
        ) : s.limited ? (
          i === 0 ? (
            count === 1 ? (
              "1 source"
            ) : (
              count + " sources"
            )
          ) : i === 1 ? (
            number(s.tones[0]) + " positive"
          ) : (
            ((100 * v) / s.current.length).toFixed(1) + "% of sample"
          )
        ) : diff != null ? (
          <>
            <b style={{ color: "var(--" + (rising ? "green" : "red") + ")" }}>
              {rising ? <IconArrowUpRight /> : <IconArrowDownRight />}
              {Math.abs(diff).toFixed(1)}
              {pct ? " pp" : "%"}
            </b>{" "}
            vs prior
          </>
        ) : (
          "No baseline"
        )}
      </span>
    </button>
  );
}
export function Overview({ s, drill, entry, setFullHistory, open }) {
  const n = s.current.length;
  return (
    <>
      <div className="metrics">
        {names.map((name, i) => (
          <Kpi key={name} {...{ s, i, drill }} />
        ))}
      </div>
      <div className="charts">
        <Volume summary={s} drill={drill} setFullHistory={setFullHistory} />
        <article className="panel sentiments">
          <h3>Sentiment breakdown</h3>
          <div className="breakdown">
            <div className="ring">
              <Ring
                positive={s.tones[0]}
                neutral={s.tones[1]}
                negative={s.tones[2]}
              />
              <div>
                <strong>{number(n)}</strong>
                <span>Mentions</span>
              </div>
            </div>
            <div className="key">
              {tones.map((t, i) => (
                <button
                  key={t}
                  title={s.tones[i] + " mentions"}
                  onClick={() => drill({ tone: t })}
                >
                  <i style={{ background: "var(--" + toneColors[i] + ")" }} />
                  {t}
                  <strong>{Math.round((100 * s.tones[i]) / n)}%</strong>
                </button>
              ))}
            </div>
          </div>
        </article>
      </div>
      {s.limited && <Highlights items={s.current} drill={drill} open={open} />}
      <div className="bottom">
        <article className="panel themes">
          <div className="between">
            <h3>Top themes</h3>
            <small>Mentions</small>
          </div>
          {s.themes.slice(0, 6).map(([theme, count]) => (
            <button key={theme} onClick={() => drill({ theme })}>
              <span>{theme}</span>
              <i>
                <em style={{ width: (count / s.themes[0][1]) * 100 + "%" }} />
              </i>
              <b>{number(count)}</b>
            </button>
          ))}
        </article>
        <article className="panel recent">
          <div className="between">
            <h3>Recent evidence</h3>
            <button className="link" onClick={() => drill({})}>
              View all <IconArrowRight />
            </button>
          </div>
          {s.current.slice(0, 3).map((r) => entry(r, true))}
        </article>
      </div>
    </>
  );
}
function ModelSetup({ model, connect }) {
  const ports = {
    Ollama: 11434,
    "LM Studio": 1234,
    "llama.cpp": 8080,
    "Test model": 18085,
  };
  const [kind, setKind] = useState(model?.kind || "Ollama"),
    [port, setPort] = useState(model?.port || 11434),
    [list, setList] = useState([]),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  async function find() {
    wait(true);
    err("");
    setList([]);
    try {
      const items = await api("models", { kind, port: +port });
      setList(items);
      if (!items.length)
        err("No models found. Load a local model and try again.");
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        Choose a model server running on this computer. Only connect a server
        you trust to process your excerpts locally.
      </p>
      {model && (
        <div className="between box">
          <span>{model.model}</span>
          <button className="link" onClick={() => connect(null)}>
            Disconnect
          </button>
        </div>
      )}
      <label>
        Provider
        <select
          disabled={busy}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPort(ports[e.target.value]);
            setList([]);
            err("");
          }}
        >
          {Object.keys(ports).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Port
        <input
          type="number"
          min={1024}
          max={65535}
          disabled={busy || kind === "Test model"}
          value={port}
          onChange={(e) => {
            setPort(e.target.value);
            setList([]);
          }}
        />
      </label>
      {kind === "Test model" && (
        <small>
          Development Mac only. Start with npm run model. This small model is
          for testing and can make mistakes.
        </small>
      )}
      <button className="primary" disabled={busy} onClick={find}>
        <IconSearch />
        {busy ? "Checking…" : "Find models"}
      </button>
      {error && <p role="alert">{error}</p>}
      {list.map((m) => (
        <button
          className="box between"
          key={m}
          onClick={() => connect({ kind, port: +port, model: m })}
        >
          {m}
          <IconCheck />
        </button>
      ))}
    </>
  );
}
function Import({ finish }) {
  const [err, set] = useState(""),
    [files, setFiles] = useState([]),
    [busy, wait] = useState(false);
  const preview = useMemo(() => {
    if (!files.length) return {};
    try {
      return { data: combineReports(files) };
    } catch (e) {
      return { issue: e.message };
    }
  }, [files]);
  const { data, issue } = preview;
  async function load(selection) {
    const list = Array.from(selection);
    set("");
    setFiles([]);
    if (!list.length) return;
    wait(true);
    try {
      if (list.reduce((n, x) => n + x.size, 0) > 8000000)
        throw Error("Select files totaling up to 8 MB.");
      setFiles(await Promise.all(list.map(readReport)));
    } catch (e) {
      set(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        Select files to compare in one local dataset. Use only reports you’re
        authorized to analyze.
      </p>
      <div className="reportFormats">
        <div className="row">
          <Logo name="Apple App Store" />
          <b>App Store Connect</b>
          <small>Customer reviews JSON</small>
        </div>
        <div className="row">
          <Logo name="Google Play" />
          <b>Google Play Console</b>
          <small>Reviews CSV</small>
        </div>
      </div>
      <input
        aria-label="Choose feedback file"
        type="file"
        multiple
        accept=".csv,.json"
        disabled={busy}
        onChange={(e) => load(e.target.files)}
      />
      {files.map(
        (file, i) =>
          file.product !== undefined && (
            <label key={i}>
              Product for {file.name}
              <input
                required
                value={file.product}
                disabled={busy}
                maxLength={80}
                onChange={(e) => {
                  set("");
                  setFiles(
                    files.map((f, j) =>
                      i === j ? { ...f, product: e.target.value } : f,
                    ),
                  );
                }}
              />
            </label>
          ),
      )}
      {data && (
        <>
          <div className="box">
            {data.rows.length} rows ·{" "}
            {new Set(data.rows.map((x) => x.product)).size} product(s) ·{" "}
            {data.removed} duplicates removed
            <p>{data.rows[0].text.slice(0, 150)}</p>
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              wait(true);
              try {
                await finish(
                  await api("import", { name: data.name, rows: data.rows }),
                );
              } catch (e) {
                set(e.message);
                wait(false);
              }
            }}
          >
            Import {data.rows.length} rows
          </button>
        </>
      )}
      {(err || issue) && <p role="alert">{err || issue}</p>}
      <small>
        You can also import CSV or JSON rows with <b>product</b> and <b>text</b>
        . Optional fields include date, source, url, theme, sentiment and type.
        Missing dates use today in UTC. Missing labels use keywords.
      </small>
      <a href="/template.csv" download>
        <IconDownload /> Download sample CSV
      </a>
    </>
  );
}
function Ask({
  model,
  onSelect,
  configure,
  product,
  rows,
  entry,
  isSample,
  previous,
  keep,
}) {
  const [q, set] = useState(previous?.question || ""),
    [busy, wait] = useState(false),
    [error, err] = useState(""),
    [result, reply] = useState(previous);
  const active = useRef(true);
  const [available, setAvailable] = useState(null);
  useEffect(() => {
    if (model) return;
    const server = { kind: "Test model", port: 18085 };
    api("models", server)
      .then(([name]) => {
        if (name) setAvailable({ ...server, model: name });
      })
      .catch(() => {
        /* The optional development model is offline. */
      });
  }, [model]);
  useEffect(
    () => () => {
      active.current = false;
    },
    [],
  );
  async function submit(e) {
    e.preventDefault();
    if (!q.trim() || busy || !rows.length) return;
    const { selected, prompt } = research(rows, q, product);
    wait(true);
    err("");
    reply(null);
    try {
      const answer = await api("ask", { ...model, prompt });
      const next = { ...answer, selected, question: q, author: model.model };
      if (active.current) {
        reply(next);
        keep(next);
      }
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="between">
        <small>
          {product} · {number(rows.length)} {isSample ? "sample " : ""}mentions
        </small>
        <button className="link" onClick={configure}>
          <IconCpu />
          {model?.model || "Connect a model"}
        </button>
      </div>
      <p>
        Ask about this product and period. The model receives your question,
        theme counts and up to six matching excerpts.
      </p>
      {!model ? (
        <>
          {available && (
            <button className="primary" onClick={() => onSelect(available)}>
              Use {available.model} locally
            </button>
          )}
          <button
            className={available ? "plain" : "primary"}
            onClick={configure}
          >
            Choose local model
          </button>
        </>
      ) : (
        <form onSubmit={submit}>
          <textarea
            maxLength="800"
            aria-label="Research question"
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Which improvements are customers asking for?"
          />
          <div className="between">
            <button
              type="button"
              className="link"
              onClick={() =>
                set("Which feature requests come up in the feedback?")
              }
            >
              Try a question
            </button>
            <button
              disabled={busy || !q.trim() || !rows.length}
              className="primary"
            >
              <IconSend />
              {busy ? "Analyzing…" : "Ask model"}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <h3>{result.question}</h3>
          <small>Generated by {result.author}</small>
          <div className="answer">{result.reply}</div>
          <small>{auditRefs(result.reply, result.selected.length)}</small>
          <button
            className="plain"
            onClick={() =>
              saveFile(
                "research.md",
                "# " +
                  product +
                  (isSample ? " (synthetic sample)" : "") +
                  "\n\n" +
                  result.question +
                  "\n\n" +
                  result.reply +
                  "\n\n" +
                  auditRefs(result.reply, result.selected.length) +
                  "\n\n" +
                  result.selected
                    .map(
                      (r, i) =>
                        "[E" +
                        (i + 1) +
                        "] " +
                        r.date +
                        " " +
                        r.source +
                        (r.author ? " by " + r.author : "") +
                        (r.rating ? " · " + r.rating + "/5" : "") +
                        (typeof r.recommended === "boolean"
                          ? r.recommended
                            ? " · Recommended"
                            : " · Not recommended"
                          : "") +
                        " — " +
                        r.text +
                        (r.url ? "\n" + r.url : ""),
                    )
                    .join("\n\n"),
              )
            }
          >
            <IconDownload /> Export answer
          </button>
          {result.selected.map((r, i) => (
            <div key={i}>
              <small>[E{i + 1}]</small>
              {entry(r, true)}
            </div>
          ))}
        </>
      )}
    </>
  );
}
function App() {
  const [last, remember] = useState(null),
    [returnToAsk, back] = useState(false);
  const [sources, setSources] = useState([]),
    [dataset, ds] = useState(0),
    [rows, setRows] = useState(sample),
    [product, choose] = useState("Notion");
  const [page, setPage] = useState("Overview"),
    [dialog, modal] = useState(""),
    [menu, sidebar] = useState(false),
    [focus, open] = useState(null);
  const [days, range] = useState(30),
    [filter, apply] = useState({}),
    [limit, more] = useState(25),
    [query, search] = useState("");
  const [saved, star] = useState(() => stored("saved", [])),
    [model, select] = useState(() => stored("model", null)),
    [err, setErr] = useState(""),
    [remove, confirm] = useState(null);
  const [live, setLive] = useState({ id: null, feeds: [] });
  const [channel, setChannel] = useState("");
  const [fullHistory, setFullHistory] = useState(false);
  const [start, setStart] = useState("");
  const [playStart, setPlayStart] = useState({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [mode, setMode] = useState("loading");
  const connected = !!dataset && dataset === live.id;
  const profile =
    connected && live.profiles?.find((x) => x.product === product);
  const archived =
    connected &&
    live.feeds.some(
      (f) => f.product === product && f.key === "play" && f.archive,
    );
  const playMode = !!dataset && dataset === live.play?.id;
  const playRun = live.play?.runs.find(
    (r) => r.product.toLowerCase() === product.toLowerCase(),
  );
  const collected = connected || playMode;
  const source = sources.find((x) => x.id === dataset);
  const searchProps = { api, Logo, live, loaded, busy, setBusy };
  function competitor(initial = "") {
    sidebar(false);
    setStart(initial);
    modal("Add competitor");
  }
  function findFeedback(value = "") {
    sidebar(false);
    setStart(value);
    modal("Find feedback");
  }
  function openPlay(product = "", app = "") {
    sidebar(false);
    setPlayStart({ product, app });
    modal("Google Play reviews");
  }
  function filterSource(key) {
    setChannel(key);
    change({});
  }
  const selectModel = (value) => {
    persist("model", value);
    select(value);
  };
  const list = useMemo(
    () =>
      connected
        ? [...new Set(live.feeds.map((f) => f.product))]
        : dataset
          ? [...new Set(rows.map((x) => x.product))]
          : products,
    [rows, dataset, connected, live],
  );
  const end = rows[0]?.date;
  const summaries = useMemo(() => {
    const groups = new Map(list.map((p) => [p, []]));
    for (const r of rows)
      if (!channel || r.channel === channel) groups.get(r.product)?.push(r);
    return new Map(
      [...groups].map(([p, items]) => {
        const lastDate = !days && items.length ? items[0].date : end;
        const summary = summarize(items, lastDate, days);
        if (collected) {
          summary.limited = true;
          summary.prev = [];
          // A few old listing highlights can flatten years of chart space.
          // Let the charts zoom independently while counts retain every row.
          if (!days && summary.step >= 5) {
            const recent = summarize(items, lastDate, 90);
            if (
              recent.current.length >= 10 &&
              recent.current.length >= items.length * 0.75
            ) {
              summary.canFocus = true;
              if (!fullHistory) {
                summary.focused = true;
                summary.bins = recent.bins;
                summary.step = recent.step;
              }
            }
          }
        }
        return [p, summary];
      }),
    );
  }, [rows, list, end, days, channel, collected, fullHistory]);
  const s = summaries.get(product);
  const marked = (r) => saved.includes(dataset + "-" + r.id);
  const toggle = (r) => {
    const key = dataset + "-" + r.id,
      next = marked(r) ? saved.filter((k) => k !== key) : [...saved, key];
    persist("saved", next);
    star(next);
  };
  const entry = (r, compact = false) => (
    <EvidenceRow
      key={r.id}
      {...{ r, open, toggle, compact }}
      saved={marked(r)}
    />
  );
  const change = (f) => {
    apply(f);
    more(25);
  };
  function go(p, activeProduct = product) {
    if (
      p !== "Compare" &&
      channel &&
      !live.feeds.some((f) => f.product === activeProduct && f.key === channel)
    )
      setChannel("");
    setPage(p);
    sidebar(false);
    modal("");
    change({});
    search("");
    window.scrollTo(0, 0);
  }
  function drill(f, activeProduct) {
    go("Evidence", activeProduct);
    change(f);
  }
  function pick(p) {
    choose(p);
    setStatus(null);
    go("Overview", p);
  }
  async function load(id, requested, allowSample = false) {
    const [fresh, publicData] = await Promise.all([api("list"), api("feeds")]);
    if (id === "play") id = publicData.play?.id;
    if (!fresh.some((d) => d.id === id))
      id = allowSample ? 0 : publicData.id || fresh[0]?.id || 0;
    const data = id ? await api("get", { id }) : sample;
    if (!data.length) throw Error("Dataset unavailable. Reload to refresh.");
    setErr("");
    setLive(publicData);
    setSources(fresh);
    setMode(id || allowSample ? "ready" : "start");
    setChannel("");
    ds(id);
    persist("dataset", id);
    setRows(data);
    range(id ? 0 : 30);
    const first =
      id === publicData.id ? publicData.feeds[0]?.product : data[0].product;
    pick(
      requested && data.some((r) => r.product === requested)
        ? requested
        : first,
    );
    if (id === publicData.id || id === publicData.play?.id) {
      const retained = new Set(data.map((r) => id + "-" + r.id));
      const next = saved.filter(
        (key) => !key.startsWith(id + "-") || retained.has(key),
      );
      persist("saved", next);
      star(next);
    }
    return id;
  }
  async function loaded(result) {
    await load(result.id, result.product);
    setStatus(result.status || null);
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const showPlay = params.get("view") === "play";
    const showSearch = params.get("view") === "search";
    if (showPlay || showSearch)
      history.replaceState(null, "", location.pathname);
    load(
      showPlay ? "play" : stored("dataset", 0),
      showPlay ? params.get("product") : undefined,
    )
      .then((id) => {
        if (showSearch && id) modal("Search");
      })
      .catch((e) => {
        setErr(e.message);
        setMode("start");
      });
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (
          !document.querySelector("dialog[open]") &&
          document.querySelector("main .search")
        )
          modal("Search");
      }
      if (e.key === "Escape") sidebar(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const close = () => {
    if (busy) return;
    modal(returnToAsk ? "Ask AI" : "");
    back(false);
    search("");
    confirm(null);
  };
  useEffect(() => {
    remember(null);
  }, [product, days, dataset, channel, rows]);
  const shown = s.current.filter(
    (r) =>
      (page !== "Saved" || marked(r)) &&
      Object.entries(filter).every(
        ([key, value]) =>
          !value ||
          (key === "q"
            ? match(r, value)
            : key === "date"
              ? r.date >= value && r.date < day(value, s.step)
              : key === "rating"
                ? r.rating === Number(value)
                : r[key] === value),
      ),
  );
  const rated =
    ["play", "mozilla"].includes(channel) ||
    (!connected && !!dataset && rows.length > 0 && rows.every((r) => r.rating));
  const table = page === "Evidence" || page === "Saved";
  const dateLabel = s.start + " – " + s.end;
  const periodLabel = (d) => (collected && !d ? "All collected" : periods[d]);
  const exportData = () => {
    const data =
      page === "Compare"
        ? list.flatMap((p) => summaries.get(p).current)
        : table
          ? shown
          : s.current;
    const csv = Papa.unparse(
      data.map(
        ({
          product,
          date,
          text,
          source,
          theme,
          type,
          tone,
          url,
          rating,
          version,
          authorUrl,
          license,
          recommended,
          author,
          externalId,
          title,
        }) => ({
          product,
          date,
          text,
          source,
          theme,
          type,
          sentiment: tone,
          url,
          rating,
          version,
          authorUrl,
          license,
          recommended,
          author,
          externalId,
          title,
          dataset: playMode
            ? "Google Play reviews"
            : connected
              ? "Public feedback"
              : dataset
                ? "Local"
                : "Synthetic sample",
        }),
      ),
      { escapeFormulae: true },
    );
    saveFile((dataset ? "" : "Sample-") + product + "-" + page + ".csv", csv);
  };
  const top = (label, C, fn) => (
    <button
      onClick={() => {
        sidebar(false);
        fn();
      }}
      className={"nav " + (page === label ? "active" : "")}
      key={label}
    >
      <C />
      {label}
    </button>
  );
  return (
    <div className="app">
      {mode === "loading" ? (
        <div className="intro">Opening your local workspace…</div>
      ) : mode === "start" ? (
        <div className="intro">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            Adspace
          </div>
          <h1>Research a competitor</h1>
          <p>
            Enter a name to discover reviews, discussions and product issues.
            Adspace builds a local dashboard from the feedback it finds.
          </p>
          {!dialog && <CompanySearch {...searchProps} inline />}
          {err && <p role="alert">{err}</p>}
          <div className="row">
            <button
              disabled={busy}
              className="plain"
              onClick={() => findFeedback()}
            >
              <IconSearch />
              Find feedback
            </button>
            <button
              disabled={busy}
              className="plain"
              onClick={() => modal("Import data")}
            >
              <IconUpload />
              Import data
            </button>
            <button
              disabled={busy}
              className="link"
              onClick={() => load(0, null, true)}
            >
              View synthetic demo
            </button>
          </div>
        </div>
      ) : (
        <>
          {menu && (
            <button
              aria-label="Dismiss navigation"
              className="veil"
              onClick={() => sidebar(false)}
            />
          )}
          <aside className={menu ? "visible" : ""}>
            <button className="brand" onClick={() => go("Overview")}>
              <img src="/mark.svg" alt="" />
              Adspace
            </button>
            <nav>
              <h4>Workspace</h4>
              {Object.entries(nav).map(([p, C]) => top(p, C, () => go(p)))}
            </nav>
            <button className="nav fetch" onClick={() => competitor()}>
              <IconPlus />
              Add competitor
            </button>
            <button className="nav" onClick={() => findFeedback()}>
              <IconDatabase />
              Find feedback
            </button>
            <div className="watch">
              <h4 className="between">
                Watchlist
                <button
                  title="Add a competitor to your watchlist"
                  onClick={() => competitor()}
                >
                  <IconPlus />
                </button>
              </h4>
              <div>
                {list.map((p) => (
                  <button
                    className={"nav " + (p === product ? "selected" : "")}
                    key={p}
                    onClick={() => pick(p)}
                  >
                    <Logo name={p} />
                    <span>{p}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="foot">
              {top("Data sources", IconDatabase, () => modal("Data sources"))}
              {top("Local models", IconCpu, () => modal("Local models"))}
              <div className="status">
                <i />
                Local workspace
              </div>
            </div>
          </aside>
          <main>
            <header>
              <button
                className="menu"
                aria-label="Open navigation"
                onClick={() => sidebar(true)}
              >
                <IconMenu2 />
              </button>
              <div className="crumb row">
                <span>Workspace</span>
                <IconChevronRight />
                {page}
              </div>
              <button
                aria-label="Search companies or tickers"
                className="search"
                onClick={() => modal("Search")}
              >
                <IconSearch />
                <span>Search companies or tickers</span>
                <kbd>⌘ K</kbd>
              </button>
              <div className="row">
                <button
                  className="plain import"
                  aria-label="Import data"
                  onClick={() => modal("Import data")}
                >
                  <IconUpload />
                  <span>Import data</span>
                </button>
                <button className="primary" onClick={() => modal("Ask AI")}>
                  <IconSparkles />
                  Ask AI
                </button>
              </div>
            </header>
            <section className="content">
              {err && <p role="alert">{err}</p>}
              <div className="between title">
                <div className="row identity">
                  <button onClick={() => modal("Products")} className="product">
                    <Logo name={product} size={40} />
                    <h1>{product}</h1>
                    <IconChevronDown />
                  </button>
                  <button
                    className={"badge " + (collected ? "publicBadge" : "")}
                    onClick={() => modal("Data sources")}
                  >
                    {source?.name || "Sample data"}
                  </button>
                </div>
                <div className="row">
                  <div className="plain period" title={dateLabel}>
                    <IconCalendar />
                    {periodLabel(days)}
                    <IconChevronDown />
                    <select
                      aria-label="Time range"
                      value={days}
                      onChange={(e) => {
                        range(+e.target.value);
                        change({});
                      }}
                    >
                      {[7, 30, 90, 0].map((d) => (
                        <option value={d} key={d}>
                          {periodLabel(d)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    className="plain"
                    disabled={
                      table
                        ? !shown.length
                        : page !== "Compare" && !s.current.length
                    }
                    onClick={exportData}
                  >
                    <IconDownload />
                    Export
                  </button>
                </div>
              </div>
              {profile && page === "Overview" && !channel && (
                <Brief
                  profile={profile}
                  items={s.current}
                  coverage={() => modal("Source coverage")}
                />
              )}
              {connected && (
                <FeedStrip
                  feeds={live.feeds}
                  product={product}
                  channel={channel}
                  choose={filterSource}
                  Logo={Logo}
                  compare={page === "Compare"}
                  discover={() => competitor(product)}
                  hasProfile={!!profile}
                  refresh={() => findFeedback(product)}
                />
              )}
              {connected && channel === "play" && (
                <div className="between playPreview">
                  <small>
                    {archived
                      ? "Recent reviews from the local Play collection"
                      : "Quick preview · Up to 3 highlights per US listing"}
                  </small>
                  {playRun ? (
                    <button
                      className="link"
                      onClick={() =>
                        loaded({
                          id: live.play.id,
                          product: playRun.product,
                        }).catch((e) => setErr(e.message))
                      }
                    >
                      View {number(playRun.stored)} {playRun.product} reviews{" "}
                      <IconArrowRight />
                    </button>
                  ) : (
                    <button
                      className="link"
                      onClick={() =>
                        openPlay(
                          product,
                          live.feeds.find(
                            (f) => f.product === product && f.key === "play",
                          )?.value,
                        )
                      }
                    >
                      Collect more Play reviews <IconArrowRight />
                    </button>
                  )}
                </div>
              )}
              {playMode && playRun && (
                <PlaySummary run={playRun} {...{ openPlay, Logo }} />
              )}
              {status && (
                <FetchResult status={status} clear={() => setStatus(null)} />
              )}
              {page === "Compare" ? (
                <article className="panel comparison">
                  <div className="between">
                    <h3>Compare products</h3>
                    <small>{days ? dateLabel : "All dates"}</small>
                  </div>
                  <p>
                    {playMode
                      ? "Mean ratings use the written reviews in each sample. Compare the dates below each app to check coverage."
                      : connected
                        ? rated
                          ? channel === "play"
                            ? "Google Play samples can include listing highlights or recent saved reviews. Check each sample size and date range."
                            : "Mean ratings use only the written reviews shown here. Check the dates below each product before comparing scores."
                          : "Samples can overlap and cover different dates. Filter by source to compare similar feedback. A dash means no records."
                        : "Choose a metric to see the feedback behind it."}
                  </p>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          {[
                            "Product",
                            ...names,
                            ...(rated ? ["Mean rating"] : []),
                            "Top theme",
                          ].map((n) => (
                            <th key={n}>{n}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((p) => {
                          const data = summaries.get(p);
                          return (
                            <tr key={p}>
                              <td>
                                <button onClick={() => pick(p)}>
                                  <Logo name={p} />
                                  {p}
                                </button>
                                {collected && !!data.current.length && (
                                  <small className="sampleDates">
                                    {data.current.at(-1).date} –{" "}
                                    {data.current[0].date}
                                  </small>
                                )}
                              </td>
                              {data.now.map((n, i) => (
                                <td key={i}>
                                  <button
                                    disabled={collected && !data.current.length}
                                    onClick={() => {
                                      choose(p);
                                      drill(filters[i], p);
                                    }}
                                  >
                                    {n == null ||
                                    (collected && !data.current.length)
                                      ? "—"
                                      : i === 1
                                        ? n.toFixed(1) + "%"
                                        : number(n)}
                                  </button>
                                </td>
                              ))}
                              {rated && (
                                <td>
                                  {data.rating ? data.rating + " / 5" : "—"}
                                </td>
                              )}
                              <td>
                                {data.themes.find(
                                  ([t]) => t !== "Other",
                                )?.[0] || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {list.length === 1 && (
                    <p>
                      {playMode ? (
                        <button className="link" onClick={() => openPlay()}>
                          Add another app to compare
                        </button>
                      ) : connected ? (
                        <button className="link" onClick={() => competitor()}>
                          Add another competitor to compare
                        </button>
                      ) : (
                        "To compare products, import a single file containing at least two products."
                      )}
                    </p>
                  )}
                </article>
              ) : table ? (
                <article className="panel evidence">
                  <div className="between">
                    <h3>
                      {page} <small>{number(shown.length)}</small>
                    </h3>
                    <button className="link" onClick={() => change({})}>
                      Clear filters
                    </button>
                  </div>
                  <div className="filters">
                    <input
                      placeholder="Filter feedback…"
                      aria-label="Filter feedback"
                      value={filter.q || ""}
                      onChange={(e) => change({ ...filter, q: e.target.value })}
                    />
                    {Object.entries({
                      tone: tones,
                      type: types,
                      theme: s.themes.map((t) => t[0]),
                      ...(playMode
                        ? { rating: [5, 4, 3, 2, 1] }
                        : !connected && {
                            source: [
                              ...new Set(s.current.map((r) => r.source)),
                            ],
                          }),
                    }).map(([k, choices]) => (
                      <select
                        aria-label={k}
                        key={k}
                        value={filter[k] || ""}
                        onChange={(e) =>
                          change({ ...filter, [k]: e.target.value })
                        }
                      >
                        <option value="">
                          All {k === "tone" ? "sentiments" : k + "s"}
                        </option>
                        {choices.map((x) => (
                          <option value={x} key={x}>
                            {k === "rating" ? x + " ★" : x}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                  {filter.date && (
                    <button
                      className="plain"
                      onClick={() => change({ ...filter, date: "" })}
                    >
                      {filter.date}
                      {s.step > 1 ? " to " + day(filter.date, s.step - 1) : ""}
                      <IconX />
                    </button>
                  )}
                  {shown.slice(0, limit).map((r) => entry(r))}
                  {limit < shown.length && (
                    <button className="plain" onClick={() => more(limit + 25)}>
                      Load more
                    </button>
                  )}
                  {!shown.length && (
                    <p>
                      {page === "Saved"
                        ? "No saved feedback here. Use the bookmark on a review to save it."
                        : "No feedback matches these filters."}
                    </p>
                  )}
                </article>
              ) : s.current.length ? (
                <Overview {...{ s, entry, drill, setFullHistory, open }} />
              ) : (
                <article className="panel">
                  No feedback in this period.{" "}
                  <button className="link" onClick={() => range(0)}>
                    Show all time
                  </button>
                </article>
              )}
              <footer>
                {playMode
                  ? "Written review sample · Sentiment from stars · Topics estimated"
                  : connected
                    ? channel === "play"
                      ? archived
                        ? "Sample from local Google Play reviews"
                        : "US listing highlights · Up to 3 per app · Reviews may be old"
                      : channel === "steam"
                        ? "English reviews · Sentiment from Steam recommendations"
                        : "Limited public sample · Topics and sentiment estimated"
                    : dataset
                      ? "Local import · Labels supplied or estimated by keyword rules"
                      : "Synthetic sample · No live reviews"}
                <span>
                  {page === "Compare" && !days ? "All dates" : dateLabel} · UTC
                </span>
              </footer>
            </section>
          </main>
        </>
      )}
      {dialog && (
        <Modal
          title={dialog}
          close={close}
          locked={busy}
          wide={[
            "Ask AI",
            "Search",
            "Source coverage",
            "YouTube comments",
            "Import data",
          ].includes(dialog)}
          key={dialog}
        >
          {dialog === "Add competitor" && (
            <>
              <CompanySearch {...searchProps} start={start} />
              <div className="row companyAlternatives">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => findFeedback(start)}
                >
                  Choose sources manually
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => modal("Import data")}
                >
                  <IconUpload />
                  Import CSV
                </button>
              </div>
            </>
          )}
          {dialog === "Source coverage" && profile && (
            <Coverage
              {...{ profile, feeds: live.feeds, Logo }}
              openVideo={() => {
                setStart(product);
                modal("YouTube comments");
              }}
              refresh={() => competitor(product)}
              manual={() => findFeedback(product)}
            />
          )}
          {dialog === "Find feedback" && (
            <FindFeedback
              {...{
                start,
                competitor,
                openPlay,
                modal,
                feeds: live.feeds,
                Logo,
                api,
                loaded,
                busy,
                setBusy,
              }}
            />
          )}
          {dialog === "Google Play reviews" && (
            <PlayReviews
              {...{
                start: playStart,
                play: live.play,
                Logo,
                loaded,
                busy,
                setBusy,
              }}
            />
          )}
          {dialog === "YouTube comments" && (
            <YouTubeReader
              api={api}
              product={start}
              configured={live.youtubeConfigured}
              Logo={Logo}
            />
          )}
          {dialog === "Import data" && <Import finish={({ id }) => load(id)} />}
          {dialog === "Data sources" && (
            <>
              <p>Add a competitor by name or open a saved dataset.</p>
              <button className="primary" onClick={() => competitor()}>
                <IconPlus />
                Add competitor
              </button>
              {[
                ...sources,
                { id: 0, name: "Sample data", count: sample.length },
              ].map((d) => (
                <div className="between" key={d.id}>
                  <button
                    className="box source"
                    onClick={() =>
                      load(d.id, null, d.id === 0).catch((e) =>
                        setErr(e.message),
                      )
                    }
                  >
                    {d.id === dataset && <IconCheck />}
                    <span>{d.name}</span> · {number(d.count)}
                  </button>
                  {!!d.id && (
                    <button title="Delete dataset" onClick={() => confirm(d)}>
                      <IconTrash />
                    </button>
                  )}
                </div>
              ))}
              {live.feeds.length > 0 && (
                <>
                  <h3>Connected products</h3>
                  {[...new Set(live.feeds.map((f) => f.product))].map((p) => (
                    <button
                      key={p}
                      className="between"
                      onClick={() => findFeedback(p)}
                    >
                      <span className="row">
                        <Logo name={p} />
                        {p}
                      </span>
                      <span className="link">
                        Manage sources <IconChevronRight />
                      </span>
                    </button>
                  ))}
                </>
              )}
              {remove && (
                <div className="box">
                  <p>Delete {remove.name} and its bookmarks?</p>
                  <div className="between">
                    <button onClick={() => confirm(null)}>Cancel</button>
                    <button
                      className="link"
                      onClick={async () => {
                        await api("delete", { id: remove.id });
                        const next = saved.filter(
                          (k) => !k.startsWith(remove.id + "-"),
                        );
                        persist("saved", next);
                        star(next);
                        confirm(null);
                        await load(remove.id === dataset ? 0 : dataset);
                      }}
                    >
                      Delete permanently
                    </button>
                  </div>
                </div>
              )}
              <button className="primary" onClick={() => modal("Import data")}>
                Import data
              </button>
            </>
          )}
          {dialog === "Local models" && (
            <ModelSetup
              model={model}
              connect={(m) => {
                selectModel(m);
                close();
              }}
            />
          )}
          {dialog === "Ask AI" && (
            <Ask
              {...{ model, product, entry }}
              onSelect={selectModel}
              previous={last}
              keep={remember}
              isSample={!dataset}
              rows={s.current}
              configure={() => {
                back(true);
                modal("Local models");
              }}
            />
          )}
          {dialog === "Search" && (
            <>
              <CompanySearch
                {...searchProps}
                main
                close={close}
                privateSearch={() => modal("Search feedback")}
              />
            </>
          )}
          {["Products", "Search feedback"].includes(dialog) && (
            <>
              <input
                autoFocus
                placeholder="Search this dataset…"
                aria-label="Search this dataset"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {list
                .filter((p) => p.toLowerCase().includes(query.toLowerCase()))
                .map((p) => (
                  <button key={p} className="nav" onClick={() => pick(p)}>
                    <Logo name={p} />
                    {p}
                  </button>
                ))}
              {dialog === "Search feedback" && query && (
                <>
                  <small>Feedback · all dates</small>
                  {rows
                    .filter((r) => match(r, query))
                    .slice(0, 8)
                    .map((r) => entry(r, true))}
                </>
              )}
              {!list.some((p) =>
                p.toLowerCase().includes(query.toLowerCase()),
              ) && <small>No matching product in this dataset.</small>}
              <button className="link" onClick={() => competitor()}>
                <IconPlus />
                Add competitor
              </button>
            </>
          )}
        </Modal>
      )}
      {focus && (
        <Modal title="Evidence" close={() => open(null)}>
          <div className="row">
            <Logo name={focus.product} />
            {focus.product} · {focus.date}
          </div>
          {["hn", "forums"].includes(focus.channel) && (
            <div className="sourceInfo">
              <b>{focus.title}</b> · {focus.author || focus.source}
            </div>
          )}
          {focus.rating && (
            <span className="link">
              {focus.rating} out of 5 stars
              {focus.version && " · v" + focus.version}
            </span>
          )}
          {typeof focus.recommended === "boolean" && (
            <b>
              {focus.recommended
                ? "Recommended on Steam"
                : "Not recommended on Steam"}
            </b>
          )}
          <div className="answer">{focus.text}</div>
          {focus.channel === "superuser" && (
            <small>
              Super User · Stack Exchange · Excerpt by{" "}
              {focus.authorUrl ? (
                <a
                  className="authorLink"
                  href={focus.authorUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {focus.author}
                </a>
              ) : (
                focus.author
              )}{" "}
              · {focus.license}
            </small>
          )}
          <small>
            {focus.source} · {focus.theme} · {focus.type} · {focus.tone}
          </small>
          <p>
            {focus.channel
              ? focus.channel === "steam"
                ? "Sentiment reflects the Steam recommendation. English keywords estimate themes and requests."
                : focus.rating
                  ? "Stars determine sentiment. English keyword rules estimate the topic, switching and feature requests."
                  : "Public excerpt. Labels use issue tags and English keyword rules. Mentions may be unrelated to the product."
              : dataset
                ? "Labels are supplied by the file or estimated with keyword rules."
                : "Fictional sample for testing only."}
          </p>
          <div className="between">
            <button className="plain" onClick={() => toggle(focus)}>
              <IconBookmark />
              {marked(focus) ? "Unsave" : "Save evidence"}
            </button>
            {focus.url && (
              <a target="_blank" rel="noreferrer" href={focus.url}>
                Open source <IconExternalLink />
              </a>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
