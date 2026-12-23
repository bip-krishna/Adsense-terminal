// Used only by the in-memory UI test and adapter tests.
export const product = "Quill Orbit";
const hit = {
  id: "Q991020",
  label: product,
  description: "Productivity software",
};
const claim = (value) => [{ mainsnak: { datavalue: { value } } }];
export function directoryFixture(url) {
  const { hostname, pathname, searchParams: params } = new URL(url);
  if (hostname === "www.wikidata.org") {
    if (params.has("search")) return { search: [hit] };
    return {
      entities: {
        [hit.id]: {
          id: hit.id,
          labels: { en: { value: product } },
          descriptions: { en: { value: hit.description } },
          claims: {
            P856: claim("https://quill-orbit.dev/"),
            P1324: claim("https://github.com/quill-orbit/editor"),
            P3418: claim("dev.quill.orbit"),
            P3861: claim("12347658"),
            P2002: claim("quillorbit"),
            P2397: claim("UC" + "a".repeat(22)),
          },
        },
      },
    };
  }
  if (hostname === "addons.mozilla.org")
    return pathname.includes("search")
      ? {
          results: [
            {
              slug: "third-party",
              name: product + " downloader",
              authors: [{ name: "Different publisher" }],
            },
            {
              slug: "quill-orbit",
              name: product,
              authors: [{ name: product }],
            },
          ],
        }
      : {
          results: [
            {
              id: 31,
              score: 5,
              body: "Great interface, a very easy way to search my notes.",
              created: "2026-05-01",
            },
          ],
        };
  if (hostname === "hn.algolia.com") {
    if (params.get("tags") === "story")
      return {
        hits: [
          {
            objectID: "23",
            title: product + " releases a new version",
            created_at: "2026-04-01",
          },
        ],
      };
    return {
      hits: [
        {
          objectID: "42",
          comment_text:
            "I wish Quill Orbit would add a Markdown export feature",
          author: "Example",
          created_at: "2026-05-02",
        },
      ],
    };
  }
  if (
    hostname === "api.github.com" &&
    pathname.endsWith("/issues") &&
    !pathname.includes("search")
  )
    return [
      {
        number: 1,
        title: "The latest version is slow to load",
        user: { type: "User", login: "reader" },
        created_at: "2026-06-01",
        labels: [{ name: "bug" }],
      },
    ];
  if (hostname === "api.stackexchange.com")
    return {
      items: [
        {
          question_id: 152,
          body: "<p>How do I reload the cache?</p>",
          title: product + " keeps freezing",
          owner: { display_name: "Example author", user_id: 331 },
          creation_date: 1769000000,
          content_license: "CC BY-SA 4.0",
        },
      ],
    };
  if (hostname === "play.google.com") return "<html>no highlights</html>";
  if (hostname === "api.github.com" || hostname === "store.steampowered.com")
    return { items: [] };
  if (hostname === "itunes.apple.com") return { results: [] };
  throw Error("Unexpected test host");
}
