import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchForums, forumHosts } from "../local/forums.mjs";

const options = { product: "Joplin", forum: "discourse.joplinapp.org" };
const post = {
  id: 41,
  topic_id: 17,
  topic_title: "Sync &amp; backup",
  username: "tester",
  user_id: 55,
  created_at: "2026-10-21T23:30:00-04:00",
  post_type: 1,
  cooked:
    '<aside class="quote">Another user</aside><p>I wish <strong>sync</strong> worked offline&#33;</p><pre>Logs</pre>',
};

test("Discourse samples public post excerpts with attribution and permalink", async () => {
  const rows = await fetchForums(options, async (url) => {
    assert.equal(url, "https://discourse.joplinapp.org/posts.json");
    return { latest_posts: [post] };
  });
  assert.deepEqual(rows, [
    {
      product: "Joplin",
      source: "Product forums",
      externalId: "forums:discourse.joplinapp.org:41",
      title: "Sync & backup",
      text: "I wish sync worked offline!",
      author: "tester",
      date: "2026-10-22",
      url: "https://discourse.joplinapp.org/p/41",
    },
  ]);
});

test("Discourse accepts supported shared topic URLs and drops query strings", async () => {
  for (const host of forumHosts) {
    for (const path of [
      "/t/17",
      "/t/17/3",
      "/t/sync-problem/17/3?u=person",
      "/t/sync-problem/17/",
    ]) {
      const rows = await fetchForums(
        { ...options, forum: "https://" + host + path },
        async (url) => {
          assert.equal(url, "https://" + host + "/t/17.json");
          return {
            id: 17,
            title: "Topic title",
            post_stream: {
              posts: [
                { ...post, topic_title: undefined },
                { ...post, id: 42, topic_id: 4 },
              ],
            },
          };
        },
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].title, "Topic title");
    }
  }
});

test("Discourse rejects unsupported forum locations and inputs before making a request", async () => {
  let called = false;
  for (const forum of [
    "",
    "https://",
    "http://forum.obsidian.md",
    "https://forum.obsidian.md.example.com",
    "https://attacker@forum.obsidian.md",
    "https://community.bitwarden.com:9300/",
    "https://forum.obsidian.md/t/name/0",
    "https://community.home-assistant.io/admin",
    "discourse.joplinapp.org/t/bad",
  ]) {
    await assert.rejects(
      fetchForums({ ...options, forum }, async () => {
        called = true;
      }),
      /supported forum/,
    );
  }
  assert.equal(called, false);
});

test("Discourse filters hidden, system, duplicate, malformed and empty posts", async () => {
  const rows = await fetchForums(options, async () => ({
    latest_posts: [
      null,
      post,
      post,
      ...[
        { hidden: true },
        { post_type: 2 },
        { user_id: -1 },
        { username: "discobot" },
        { user_deleted: true },
        { created_at: "2026-02-30T00:00:00Z" },
        { created_at: "bad" },
        { deleted_at: "2026-01-01" },
        { cooked: "<code>text</code>" },
        { cooked: "<p>test@example.com @reader " + "a".repeat(600) + "</p>" },
      ].map((patch, i) => ({ ...post, id: i + 1, ...patch })),
    ],
  }));
  assert.equal(rows.length, 2);
  assert.equal(rows[1].text.length, 500);
  assert.doesNotMatch(rows[1].text, /@/);
});

test("Discourse bounds paging and uses only the numeric cursor from a full page", async () => {
  const urls = [];
  const rows = await fetchForums({ ...options, limit: 500 }, async (url) => {
    const top = urls.length ? 149 : 200;
    urls.push(url);
    return {
      latest_posts: Array.from({ length: 50 }, (_, i) => ({
        ...post,
        id: top - i,
      })),
      next: "https://example.org/",
    };
  });
  assert.equal(rows.length, 100);
  assert.deepEqual(urls, [
    "https://discourse.joplinapp.org/posts.json",
    "https://discourse.joplinapp.org/posts.json?before=151",
  ]);
  const limited = await fetchForums({ ...options, limit: 1 }, async () => ({
    latest_posts: [post, { ...post, id: 51 }],
  }));
  assert.equal(limited.length, 1);
});

test("Discourse propagates errors and rejects invalid or unrelated topic payloads", async () => {
  await assert.rejects(
    fetchForums(options, async () => ({})),
    /Unexpected/,
  );
  await assert.rejects(
    fetchForums({ ...options, forum: options.forum + "/t/42" }, async () => ({
      id: 17,
      post_stream: { posts: [post] },
    })),
    /Unexpected/,
  );
  await assert.rejects(
    fetchForums(options, async () => {
      throw Error("Rate limit");
    }),
    /Rate limit/,
  );
});
