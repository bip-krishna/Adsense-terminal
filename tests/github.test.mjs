import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchGitHub } from "../local/github.mjs";

const base = { product: "Joplin", repo: "laurent22/joplin" };
const issue = (number, props = {}) => ({
  number,
  title: "Need offline mode",
  body: "Please add it.",
  created_at: "2026-10-15T21:10:02Z",
  user: { login: "sample-user", type: "User" },
  ...props,
});

test("GitHub imports public issues only, with canonical IDs and reduced metadata", async () => {
  const rows = await fetchGitHub(
    { ...base, repo: "https://github.com/laurent22/Joplin.git/" },
    async (url) => {
      const parsed = new URL(url);
      assert.equal(parsed.origin, "https://api.github.com");
      assert.equal(parsed.pathname, "/repos/laurent22/Joplin/issues");
      assert.equal(parsed.searchParams.get("state"), "all");
      return [
        issue(1, { pull_request: {} }),
        issue(2, { user: { login: "ci", type: "Bot" } }),
        issue(3, { user: { login: "ci[bot]", type: "User" } }),
        issue(4, { user: null }),
        issue(5, { created_at: "invalid" }),
        issue(6, {
          labels: [{ name: "enhancement" }],
          html_url: "https://thirdparty.invalid",
        }),
        issue(6),
        issue(7, { body: null, labels: ["bug"] }),
      ];
    },
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    product: "Joplin",
    source: "GitHub",
    externalId: "github:laurent22/joplin#6",
    author: "",
    title: "Need offline mode",
    date: "2026-10-15",
    url: "https://github.com/laurent22/Joplin/issues/6",
    text: "Need offline mode\n\nPlease add it.",
    type: "Feature request",
  });
  assert.equal(rows[1].text, "Need offline mode");
  assert.equal(rows[1].type, "Complaint");
});

test("GitHub strips form metadata, logs and contact information, and limits excerpts", async () => {
  const rows = await fetchGitHub(base, async () => [
    issue(1, {
      body: "<!-- developer notes -->\n## Environment\nWindows\n### Description\nSync breaks.\n```txt\nverbose log\n```\nSend to foo@example.org or @someone\n### Logs\nUnrelated",
    }),
    issue(2, { body: "x".repeat(8000) }),
  ]);
  assert.equal(
    rows[0].text,
    "Need offline mode\n\nSync breaks. Send to [email] or [account]",
  );
  assert.ok(rows[1].text.length <= 702);
});

test("GitHub never sends keyword filters and bounds pagination", async () => {
  let count = 0;
  const result = await fetchGitHub(
    { ...base, query: "offline TEST", limit: 20 },
    async (url) => {
      count++;
      assert.equal(url.includes("offline"), false);
      assert.equal(new URL(url).searchParams.get("page"), String(count));
      return Array.from({ length: 100 }, (_, n) =>
        issue(n + 1 + 100 * count, { body: n === 42 ? "test" : "mismatch" }),
      );
    },
  );
  assert.equal(count, 2);
  assert.equal(result.length, 2);
  assert.equal(
    (await fetchGitHub({ ...base, limit: 1 }, async () => [issue(1), issue(2)]))
      .length,
    1,
  );
});
test("GitHub rejects malformed repository names, traversal and malformed API payloads", async () => {
  for (const repo of [
    "owner",
    "owner/..",
    "owner/.",
    "https://site.invalid/owner/repo",
    "owner/repo?auth=x",
    "a/a%2Fb",
    "a/b/c",
    "a/b#frag",
  ]) {
    await assert.rejects(
      fetchGitHub({ ...base, repo }, () => assert.fail()),
      /owner\/repository/,
    );
  }
  await assert.rejects(
    fetchGitHub(base, async () => ({ message: "bad" })),
    /Unexpected/,
  );
  await assert.rejects(
    fetchGitHub(base, async () => {
      throw Error("Rate limit reached");
    }),
    /Rate limit/,
  );
});
