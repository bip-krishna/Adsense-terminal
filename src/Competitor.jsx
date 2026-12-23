import React, { useState, useRef, useEffect, useId } from "react";
import {
  IconSearch,
  IconArrowUpRight,
  IconChevronRight,
  IconArrowRight,
  IconX,
  IconRefresh,
  IconLoader2,
  IconExternalLink,
} from "@tabler/icons-react";
import { brandKey, quickBrands, knownBrand } from "./brands";
import { number } from "./data";

function suggestions(input, live, remote, main) {
  const q = brandKey(input);
  const tracked = [...new Set(live.feeds.map((f) => f.product))].map((name) => {
    const info =
      live.profiles?.find((p) => p.product === name) || knownBrand(name);
    const activity = live.activity?.find((r) => r.product === name);
    return {
      ...info,
      name,
      tracked: true,
      count: activity?.count,
      positive: activity?.positive,
      description: info?.description || "Saved public feedback",
    };
  });
  if (main && !q) tracked.sort((a, b) => b.count - a.count);
  const available = [...tracked, ...quickBrands, ...remote];
  const matches = [],
    seen = new Set();
  const priority = (item) => {
    const key = brandKey(item.name),
      ticker = brandKey(item.ticker);
    if (!q) return 0;
    if (key === q || ticker === q) return 4;
    if (key.startsWith(q) || ticker.startsWith(q)) return 3;
    if (key.includes(q) || brandKey(item.domain).startsWith(q)) return 2;
    return remote.includes(item) ? 1 : 0;
  };
  for (const item of available.sort((a, b) => priority(b) - priority(a))) {
    if (q && !priority(item)) continue;
    const key = brandKey(item.name);
    if (
      seen.has(item.entity || key) ||
      (seen.has(key) && !remote.includes(item))
    )
      continue;
    if (
      matches.some(
        (r) => brandKey(r.name) === key && (!r.entity || !item.entity),
      )
    )
      continue;
    seen.add(key);
    if (item.entity) seen.add(item.entity);
    matches.push(item);
  }
  return matches.slice(0, q ? 7 : main ? 5 : 3);
}

export function CompanySearch({
  api,
  live,
  loaded,
  Logo,
  busy,
  setBusy,
  start = "",
  main = false,
  inline = false,
  privateSearch,
  close,
}) {
  const [recent, remember] = useState(() =>
    JSON.parse(localStorage.getItem("recentCompanies") || "null"),
  );
  const recentNames =
    recent ??
    [
      ...new Set(
        [...live.feeds]
          .sort((a, b) => b.updated.localeCompare(a.updated))
          .map((f) => f.product),
      ),
    ].slice(0, 3);
  function saveRecent(names) {
    localStorage.setItem("recentCompanies", JSON.stringify(names));
    remember(names);
  }
  async function openResult(result) {
    saveRecent(
      [
        result.product,
        ...recentNames.filter((n) => n !== result.product),
      ].slice(0, 4),
    );
    await loaded(result);
  }
  const [query, setQuery] = useState(start),
    [hits, setHits] = useState([]),
    [state, setState] = useState("");
  const [active, highlight] = useState(-1),
    [error, fail] = useState(""),
    [choices, setChoices] = useState(null);
  const [empty, setEmpty] = useState(null),
    [working, setWorking] = useState("");
  const request = useRef(null),
    field = useRef(),
    list = useId();
  const options = choices || suggestions(query, live, hits, main);
  const recentOptions = recentNames.filter((name) =>
    live.feeds.some((f) => f.product === name),
  );
  const picked = options[active];
  const term = brandKey(query);
  const exact = term
    ? options.filter(
        (item) =>
          brandKey(item.name) === term || brandKey(item.ticker) === term,
      )
    : [];
  const selection = picked || (exact.length === 1 ? exact[0] : undefined);
  useEffect(() => {
    if (
      brandKey(query).length < 2 ||
      busy ||
      choices ||
      query === start ||
      /@|:\/\//.test(query)
    )
      return;
    const task = new AbortController();
    const timer = setTimeout(async () => {
      setState("Searching…");
      try {
        const results = await api("suggest", { query }, task.signal);
        if (!task.signal.aborted) {
          setHits(results);
          setState("");
        }
      } catch {
        if (!task.signal.aborted)
          setState("Directory offline · showing local matches");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      task.abort();
    };
  }, [query, start, busy, choices]);
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(list + "-" + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, list]);
  function update(value) {
    setQuery(value);
    highlight(-1);
    setHits([]);
    setChoices(null);
    setState("");
    fail("");
    setEmpty(null);
  }
  async function select(item) {
    const product = item?.name || query.trim();
    if (!product || busy) return;
    if (main && item?.tracked) {
      try {
        await openResult({ id: live.id, product });
      } catch (e) {
        fail(e.message);
      }
      return;
    }
    const task = new AbortController();
    request.current = task;
    setBusy(true);
    setWorking(product);
    fail("");
    setEmpty(null);
    setState("");
    try {
      const result = await api(
        "competitor",
        { product, entity: item?.entity },
        task.signal,
      );
      if (result.choices) {
        setChoices(result.choices);
        highlight(-1);
        return;
      }
      if (!result.updated) {
        setEmpty(result);
        return;
      }
      await openResult(result);
    } catch (e) {
      if (!task.signal.aborted) fail(e.message);
    } finally {
      setBusy(false);
      setWorking("");
      request.current = null;
    }
  }
  function submit(e) {
    e.preventDefault();
    if (choices && !picked) {
      field.current?.focus();
      return;
    }
    if (!picked && exact.length > 1) {
      setChoices(exact);
      highlight(-1);
      return;
    }
    select(selection);
  }
  return (
    <form
      className={"companySearch" + (main ? " topCompanies" : "")}
      onSubmit={submit}
    >
      <div className="companyControls">
        <div className="companyInput">
          <IconSearch />
          <input
            ref={field}
            type="text"
            autoComplete="off"
            autoFocus={!inline}
            disabled={busy}
            placeholder="Company, product or ticker"
            aria-label="Company, product or ticker"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={!!options.length && !busy && !empty}
            aria-controls={list}
            aria-activedescendant={picked ? list + "-" + active : undefined}
            maxLength={80}
            value={working || query}
            onChange={(e) => update(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !options.length || empty) return;
              if (e.key === "Enter") return submit(e);
              if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                e.preventDefault();
                highlight(
                  e.key === "ArrowDown"
                    ? (active + 1) % options.length
                    : active < 1
                      ? options.length - 1
                      : active - 1,
                );
              }
            }}
          />
          {(main || query) && !busy && (
            <button
              aria-label={query ? "Clear company search" : "Close search"}
              type="button"
              onClick={() => {
                if (!query && main) {
                  close();
                  return;
                }
                update("");
                field.current?.focus();
              }}
            >
              <IconX />
            </button>
          )}
        </div>
        {busy ? (
          <button
            key="cancel"
            type="button"
            className="plain"
            onClick={(e) => {
              e.preventDefault();
              request.current?.abort();
            }}
          >
            Cancel
          </button>
        ) : (
          !main && (
            <button
              key="analyze"
              className="primary"
              disabled={(!query.trim() && !picked) || (choices && !picked)}
            >
              Analyze
            </button>
          )
        )}
      </div>
      <div className="companyResults">
        {main && !query && !busy && recentOptions.length > 0 && (
          <div className="recentCompanies">
            <div className="between">
              <span>{recent ? "Recent" : "Recently updated"}</span>
              <button type="button" onClick={() => saveRecent([])}>
                Clear
              </button>
            </div>
            <div>
              {recentOptions.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => select({ name, tracked: true })}
                >
                  <Logo name={name} size={17} />
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
        {busy ? (
          <div className="row scanStatus" role="status">
            <IconLoader2 />
            Finding sources and collecting feedback for {working}…
          </div>
        ) : empty ? (
          <div className="emptyCompany">
            <b>No new feedback found for {empty.product}</b>
            <p>
              Try a more specific company or product name. Your saved data is
              unchanged.
            </p>
            <ProfileLinks profile={empty.profile} />
            {empty.status.map((x) => (
              <small key={x.key}>
                {x.name} · {x.error}
              </small>
            ))}
          </div>
        ) : (
          <div>
            <div className="between companyCaption">
              <h4>
                {choices
                  ? "Choose the right match"
                  : query
                    ? "Companies & products"
                    : main && options[0]?.tracked
                      ? "Most discussed in your watchlist"
                      : "Suggested"}
              </h4>
              <small role="status">{state}</small>
            </div>
            <div
              role="listbox"
              id={list}
              aria-label="Company suggestions"
              className="companyList"
            >
              {options.map((item, i) => (
                <React.Fragment key={item.entity || item.name}>
                  {main &&
                    !query &&
                    options[i - 1]?.tracked &&
                    !item.tracked && (
                      <div className="companyCaption" role="presentation">
                        <h4>Suggested</h4>
                      </div>
                    )}
                  <button
                    role="option"
                    tabIndex={-1}
                    id={list + "-" + i}
                    aria-selected={active === i}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => select(item)}
                  >
                    <Logo name={item.name} size={26} />
                    <span className="companyText">
                      <b>
                        {item.name} {item.ticker && <code>{item.ticker}</code>}
                      </b>
                      <small>
                        {main && item.domain ? item.domain + " · " : ""}
                        {item.description || "Company"}
                      </small>
                    </span>
                    {main && item.count ? (
                      <span
                        className="companyStats"
                        title="Positive share of collected feedback"
                      >
                        <span>{number(item.count)} mentions</span>
                        <span>
                          {Math.round((item.positive / item.count) * 100)}%
                          positive
                        </span>
                      </span>
                    ) : (
                      <span className="companyDomain">
                        {item.tracked
                          ? main
                            ? "Open saved"
                            : "On watchlist"
                          : main
                            ? "Analyze"
                            : item.domain}
                      </span>
                    )}
                    {main ? <IconChevronRight /> : <IconArrowUpRight />}
                  </button>
                </React.Fragment>
              ))}
            </div>
            {!options.length && !state && (
              <small>
                Press Enter to search supported sources for this name.
              </small>
            )}
          </div>
        )}
        {error && <div role="alert">{error}</div>}
        {main ? (
          <div className="between lookupFooter">
            <button type="button" disabled={busy} onClick={privateSearch}>
              <IconSearch /> Search this dataset privately
            </button>
            {query && !busy && !choices ? (
              <button type="submit" className="link">
                {selection?.tracked ? "Open" : "Analyze"} <IconArrowRight />
              </button>
            ) : (
              <small>Wikidata suggestions</small>
            )}
          </div>
        ) : (
          <small>
            Suggestions use Wikidata. Analyze searches public sources and saves
            results locally.
          </small>
        )}
      </div>
    </form>
  );
}

export function ProfileLinks({ profile }) {
  return (
    <>
      {profile.links.length > 0 && (
        <div className="profileLinks">
          {profile.links.map((x) => (
            <a href={x.url} key={x.label} target="_blank" rel="noreferrer">
              {x.label} <IconExternalLink />
            </a>
          ))}
        </div>
      )}
      {profile.stories.length > 0 && (
        <div className="relatedLinks">
          <h3>Stories on Hacker News</h3>
          {profile.stories.map((x) => (
            <a key={x.url} href={x.url} target="_blank" rel="noreferrer">
              <small>{x.date}</small>
              {x.title}
            </a>
          ))}
        </div>
      )}
    </>
  );
}

export function Coverage({ profile, feeds, Logo, openVideo, refresh, manual }) {
  const linked = feeds.filter((f) => f.product === profile.product);
  const services = {
    play: "Google Play",
    mozilla: "Firefox Add-ons",
    steam: "Steam",
    forums: "Product forums",
    github: "GitHub",
    mentions: "GitHub mentions",
    hn: "Hacker News",
    superuser: "Super User",
  };
  return (
    <div className="coverage">
      <div className="row">
        <Logo name={profile.product} size={28} />
        <div>
          <b>{profile.product}</b> {profile.ticker}
          <p>{profile.description}</p>
        </div>
      </div>
      <div className="coverageList">
        {Object.entries(services)
          .filter(
            ([key]) =>
              key !== "mentions" ||
              linked.some((f) => f.key === key) ||
              profile.keys.includes(key),
          )
          .map(([key, name]) => {
            const feed = linked.find((f) => f.key === key);
            const error = profile.status.find((f) => f.key === key)?.error;
            const problem = profile.failures.includes(name) || !!error;
            const detail = feed?.archive
              ? "From saved Play reviews"
              : key === "play"
                ? "US listing highlights"
                : key === "mentions"
                  ? "Across public repositories"
                  : feed?.value;
            return (
              <div key={key} className="between">
                <Logo name={name} />
                <div>
                  <b>{name}</b>
                  <small>
                    {feed
                      ? detail + " · " + feed.updated.slice(0, 10)
                      : problem
                        ? error || "Directory unavailable"
                        : "No confident match"}
                  </small>
                  {feed && error && (
                    <small>Previous results kept · {error}</small>
                  )}
                </div>
                {feed && <strong>{number(feed.count)}</strong>}
              </div>
            );
          })}
      </div>
      <div className="between">
        <h3>Web presence</h3>
        <button className="link" onClick={openVideo}>
          Find YouTube videos <IconChevronRight />
        </button>
      </div>
      <small>
        Listings, profiles and stories are reference links. Only collected
        feedback counts toward analytics.
      </small>
      <ProfileLinks profile={profile} />
      {profile.failures.length > 0 && (
        <small>
          Unavailable during discovery · {profile.failures.join(", ")}
        </small>
      )}
      <div className="between">
        <button className="link" onClick={manual}>
          Manage sources
        </button>
        <button className="plain" onClick={refresh}>
          <IconRefresh />
          Refresh research
        </button>
      </div>
    </div>
  );
}

export function Brief({ profile, items, coverage }) {
  const sources = new Set(items.map((r) => r.source)).size;
  return (
    <section className="brandBrief between">
      <div>
        <b>{profile.domain || profile.product}</b>
        <small>
          {profile.description || "Public feedback"} ·{" "}
          {profile.checked.slice(0, 10)}
        </small>
      </div>
      <button className="link" onClick={coverage}>
        {sources} {sources === 1 ? "source" : "sources"} · View coverage{" "}
        <IconChevronRight />
      </button>
    </section>
  );
}

export function Highlights({ items, drill, open }) {
  const groups = [
    ["What works", "green", "tone", "Positive"],
    ["Pain points", "red", "tone", "Negative"],
    ["Feature requests", "orange", "type", "Feature request"],
  ];
  return (
    <div className="highlights">
      {groups.map(([title, color, key, value]) => {
        const examples = items.filter((item) => item[key] === value);
        const topics = new Map();
        for (const r of examples)
          if (r.theme !== "Other")
            topics.set(r.theme, (topics.get(r.theme) || 0) + 1);
        const [theme, count] = [...topics].sort((a, b) => b[1] - a[1])[0] || [];
        const cited = examples.filter((x) => !theme || x.theme === theme);
        const quote = cited.find((x) => x.text.length >= 42) || cited[0];
        return (
          <article key={title} style={{ "--accent": "var(--" + color + ")" }}>
            <h4>{title}</h4>
            {quote ? (
              <>
                <button
                  onClick={() =>
                    drill({ [key]: value, ...(theme ? { theme } : {}) })
                  }
                  className="between"
                >
                  <b>{theme || value}</b>
                  <span className="row">
                    {number(count || examples.length)} <IconArrowRight />
                  </span>
                </button>
                <button className="briefQuote" onClick={() => open(quote)}>
                  <span>{quote.text}</span>
                  <small>
                    {quote.source} · {quote.date}
                  </small>
                </button>
              </>
            ) : (
              <small>No matching feedback in this period.</small>
            )}
          </article>
        );
      })}
    </div>
  );
}
