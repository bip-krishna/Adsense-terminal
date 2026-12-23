import { test } from "node:test";
import assert from "node:assert/strict";
import {
  auditRefs,
  classify,
  normalize,
  research,
  summarize,
} from "../src/data.js";
import { demo } from "../src/demo.js";
import { provider } from "../local/providers.mjs";
const a = {
  product: "Editor",
  text: "I wish editing worked offline",
  date: "2026-10-09",
};
const b = { product: "Editor", text: "Great search", date: "2026-10-02" };
test("normalizes, respects explicit labels and deduplicates within product and date", () => {
  const rows = normalize([
    b,
    a,
    a,
    {
      ...a,
      product: "Other",
      theme: "Custom",
      type: "Other",
      sentiment: "positive",
    },
  ]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].type, "Feature request");
  assert.equal(rows[0].theme, "Offline access");
  assert.equal(rows[1].theme, "Custom");
  assert.equal(rows[1].tone, "Positive");
  assert.equal(rows[2].type, "Praise");
  assert.equal(classify("I switched because of pricing").type, "Switching");
  assert.deepEqual(normalize(rows), rows);
});
test("missing text, impossible dates and unsafe links do not import", () => {
  for (const row of [
    { text: "" },
    { date: "2026-02-31" },
    { url: "javascript:alert(1)" },
    { type: "bogus" },
  ])
    assert.throws(() => normalize([{ ...a, ...row }]));
});
test("separates adjacent periods and charts counts once", () => {
  const data = normalize([a, b, { ...b, date: "2026-09-25" }]);
  const s = summarize(data, a.date, 7);
  assert.deepEqual(s.now, [1, 0, 1, 0]);
  assert.deepEqual(s.before, [1, 100, 0, 0]);
  assert.equal(s.bins[6].n[0], 1);
  assert.equal(s.bins[6].prev, 1);
  assert.equal(summarize(data, a.date, 0).now[0], 3);
  assert.equal(summarize([], a.date, 7).now[1], null);
});
test("all-time bins cover long histories and missing days", () => {
  const data = normalize([a, { ...b, date: "2023-01-03" }]);
  const s = summarize(data, a.date, 0);
  assert.ok(s.bins.length <= 90);
  assert.equal(
    s.bins.reduce((n, b) => n + b.n[0], 0),
    2,
  );
});
test("reproducible demo, excerpt retrieval and reference checks", () => {
  const items = demo().filter((x) => x.product === "Notion");
  const { selected, prompt } = research(
    items,
    "What features do people request?",
    "Notion",
  );
  assert.equal(selected.length, 6);
  assert.equal(selected[0].type, "Feature request");
  assert.match(prompt, /\[E1\]/);
  assert.match(auditRefs("Hi", 6), /did not cite/);
  assert.match(auditRefs("[E7]", 6), /unknown/);
  assert.match(auditRefs("[E1]", 6), /IDs exist/);
});
test("Ollama adapter filters known cloud entries and only calls loopback", async () => {
  const config = { kind: "Ollama", port: 11434 };
  const models = await provider(config, async (url, init) => {
    assert.equal(url, "http://127.0.0.1:11434/api/tags");
    assert.equal(init.redirect, "error");
    return Response.json({
      models: [
        { name: "local" },
        { name: "abc:cloud" },
        { name: "xyz", remote_host: "somewhere" },
      ],
    });
  });
  assert.deepEqual(models, ["local"]);
  const answer = await provider(
    { ...config, prompt: "hello", model: "local" },
    async (url, init) => {
      assert.ok(url.endsWith("/api/chat"));
      assert.equal(JSON.parse(init.body).stream, false);
      return Response.json({ message: { content: "done" } });
    },
  );
  assert.equal(answer, "done");
  await assert.rejects(provider({ ...config, port: 80 }));
});
test("LM Studio discovers models and parses completions", async () => {
  const cfg = { kind: "LM Studio", port: 1234 };
  assert.deepEqual(
    await provider(cfg, async () =>
      Response.json({ data: [{ id: "example" }] }),
    ),
    ["example"],
  );
  assert.equal(
    await provider({ ...cfg, model: "example", prompt: "Question" }, async () =>
      Response.json({ choices: [{ message: { content: "Answer" } }] }),
    ),
    "Answer",
  );
});
