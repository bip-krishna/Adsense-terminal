import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, statSync, createReadStream } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { normalize, refreshLabels } from "./src/data.js";
import { provider } from "./local/providers.mjs";
import { publicFeeds } from "./local/feeds.mjs";
import { playStore } from "./local/play-store.mjs";
import { playLimits } from "./local/play-reviews.mjs";
import { youtubeComments, youtubeSearch } from "./local/youtube.mjs";
import { publicClient } from "./local/public-api.mjs";
import { competitorService } from "./local/competitors.mjs";

const port = Number(process.env.PORT || 4317);
const root = resolve("dist");
if (!existsSync(root + "/index.html")) throw Error("Run npm run build first");
process.umask(0o077);
mkdirSync(".local", { recursive: true });
const db = new DatabaseSync(
  process.env.ADSP_TEST === "1" ? ":memory:" : ".local/adspace.sqlite",
);
db.exec(
  "CREATE TABLE IF NOT EXISTS datasets (id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT, items TEXT, count INTEGER)",
);
db.exec("PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON");
const getPublic = publicClient();
const feeds = publicFeeds(db, getPublic);
const plays = playStore(db);
const competitors = competitorService({ feeds, plays, get: getPublic });
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".csv": "text/csv",
};
const address = "127.0.0.1:" + port;
const send = (res, data, code = 200) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
};
async function api(path, body, signal) {
  switch (path) {
    case "/api/feeds":
      return {
        ...feeds.read(),
        profiles: feeds.profiles(),
        activity: feeds.activity(),
        play: { ...plays.read(), limits: playLimits },
        youtubeConfigured: Boolean(process.env.YOUTUBE_API_KEY),
      };
    case "/api/suggest":
      return competitors.suggest(body.query);
    case "/api/competitor":
      return competitors.analyze(body, signal);
    case "/api/youtube-search":
      return youtubeSearch(body);
    case "/api/youtube":
      return youtubeComments(body);
    case "/api/fetch":
      return feeds.sync(body);
    case "/api/unlink":
      return feeds.remove(body);
    case "/api/list":
      return db
        .prepare("SELECT id,name,count FROM datasets ORDER BY id DESC")
        .all();
    case "/api/get":
      return JSON.parse(
        db.prepare("SELECT items FROM datasets WHERE id=?").get(body.id)
          ?.items || "[]",
      ).map(refreshLabels);
    case "/api/import": {
      const rows = normalize(body.rows);
      const name = String(body.name || "Feedback").slice(0, 90);
      const id = db
        .prepare("INSERT INTO datasets (name,items,count) VALUES(?,?,?)")
        .run(name, JSON.stringify(rows), rows.length).lastInsertRowid;
      return { id, count: rows.length };
    }
    case "/api/delete":
      db.prepare("DELETE FROM datasets WHERE id=?").run(body.id);
      return {};
    case "/api/models":
      return provider({ kind: body.kind, port: body.port });
    case "/api/ask": {
      if (
        !body.prompt ||
        typeof body.prompt !== "string" ||
        body.prompt.length > 8000
      )
        throw Error("Shorten your question.");
      const models = await provider({ kind: body.kind, port: body.port });
      if (!models.includes(body.model))
        throw Error("Choose an available local model.");
      return { reply: await provider(body) };
    }
    default:
      throw Error("Unknown request.");
  }
}
async function streamPlay(body, res) {
  const controller = new AbortController();
  res.once("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  res.writeHead(200, { "Content-Type": "application/x-ndjson" });
  const sendLine = (value) => {
    if (!res.destroyed) res.write(JSON.stringify(value) + "\n");
  };
  try {
    const result = await plays.sync(body, {
      signal: controller.signal,
      onProgress: ({ count, pages }) => sendLine({ count, pages }),
    });
    sendLine({ result });
  } catch (e) {
    sendLine({ error: e.message });
  }
  res.end();
}
createServer(async (req, res) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.headers.host !== address) return send(res, {}, 403);
  try {
    const path = new URL(req.url, "http://" + address).pathname;
    if (path.startsWith("/api/")) {
      if (
        req.method !== "POST" ||
        req.headers.origin !== "http://" + address ||
        req.headers["content-type"] !== "application/json"
      )
        return send(res, {}, 403);
      const chunks = [];
      let n = 0;
      for await (const chunk of req) {
        n += chunk.length;
        if (n > 10_000_000)
          return send(
            res,
            { error: "Import a smaller file (under 10 MB)." },
            413,
          );
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks));
      if (path === "/api/play-reviews") return await streamPlay(body, res);
      const controller = new AbortController();
      res.once("close", () => {
        if (!res.writableEnded) controller.abort();
      });
      const data = await api(path, body, controller.signal);
      return send(res, data);
    }
    const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    if (
      req.method !== "GET" ||
      !file.startsWith(root + sep) ||
      !mime[extname(file)] ||
      !existsSync(file) ||
      !statSync(file).isFile()
    )
      return send(res, {}, 404);
    res.writeHead(200, { "Content-Type": mime[extname(file)] });
    createReadStream(file).pipe(res);
  } catch (e) {
    send(res, { error: e.message }, 400);
  }
}).listen(port, "127.0.0.1", () =>
  console.log("Adspace Terminal · http://" + address),
);
