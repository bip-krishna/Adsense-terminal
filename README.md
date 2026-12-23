# Adspace Terminal

Adspace is a single-user local research prototype. Enter a company or product name to discover public feedback, compare competitors and ask a local model about the evidence. Links and CSV files are optional. Imports and the synthetic demo stay in separate datasets.

## Run locally

Use Node.js 24 or newer. From the project folder, run the following on a fresh checkout.

```sh
npm ci
npm run dev
```

Open [Adspace Terminal](http://127.0.0.1:4317/). The dev command builds a static bundle and starts the local Node server. To restart an existing build, use `npm start`. Run `npm run build` and reload the page after frontend changes. Restart the server for backend changes. Use Ctrl+C in the terminal running each process to stop it.

## Research a company

1. Open [company search](http://127.0.0.1:4317/?view=search) or press **Cmd+K** or **Ctrl+K** in a dashboard. In a new workspace, start in the company field. Type a name such as **Bitwarden**, or a supported ticker such as **NVDA**. Select a suggestion with the mouse or use the arrow keys and Enter. If no suggestion fits, submit the full name. Pick a specific match when several companies share a name.
2. In the toolbar, selecting a saved company opens its existing public dashboard. To run a fresh search for a saved company, use **Add competitor** or **Discover sources**, then **Analyze**. The sidebar plus button opens the same flow. No model, keys or uploads are required for the automatic search.
3. Review **What works**, **Pain points** and **Feature requests**. Click the leading topic to see its matching records or the excerpt to check the original source. Names can refer to unrelated products. Inspect sample matches before drawing conclusions.
4. Open **View coverage** to see which sources returned feedback, which could not be matched or reached, and which retained earlier results. Company pages, social profiles, App Store listings and related Hacker News stories are separate reading links. They contribute no mentions or sentiment. Reddit is not connected. YouTube has a separate optional reader.

The toolbar ranks tracked companies by saved public mention count. Positive share uses that same sample. Recent selections stay in this browser and can be cleared. Typing at least two characters sends the search term to Wikidata after a 300 ms pause. Local matches appear immediately. **Search this dataset privately** searches saved text without making directory requests.

On analysis, Adspace uses local product hints, previous connections, Wikidata and public catalogs to find supported apps, games, forums and repositories. It searches for matching discussion titles and comments, even if a dedicated tracker cannot be identified. The server sends the name or corresponding identifiers to the participating services. It collects up to 100 items per matched source. For Google Play it takes up to 100 recent reviews from a matching local collection, or up to three US listing highlights if no collection exists. The bulk collector only runs manually. This is a sample of supported sources. A name alone cannot identify every consumer review or guarantee that every mention concerns the selected company.

## Collect and compare feedback

1. For manual control, open **Find feedback**. Pick a preset such as Bitwarden or enter a product name. Check the sources you want, review the identifiers and choose **Fetch feedback**. Choose a maximum of 10, 25, 50 or 100 items per source. Source limits and filtering can reduce this number.
2. Repeat for another product. Try **Compare → Firefox Add-ons** for a comparison of written reviews. Check the dates under each product. A sample of 50 reviews might cover weeks for one product and years for another. A dash indicates an empty selection.
3. Select a metric, date, sentiment or theme to inspect the evidence. Open an individual excerpt for the original link. Use **Saved** for bookmarks. **Ask AI** uses the current product, source and period.
4. Use **Refresh sources** to update selected sources. A successful nonempty response replaces that product's sample for that source. Items with the same provider ID keep their bookmarks. Items that leave the sample also leave Saved. Failed or empty sources keep their previous data and retrieval time. Use the trash icon to remove one connection or **Data sources** to delete a dataset.
5. **Export** saves CSV for the current selection. Compare includes all products in the selected period and source. Evidence and Saved also apply their own filters. Export before a refresh if you need a historical snapshot.

### Public sources

| Source | What to enter | What the sample contains |
| --- | --- | --- |
| [Google Play quick preview](https://play.google.com/store/apps/details?id=com.x8bit.bitwarden) | A package such as `com.x8bit.bitwarden` or the app's Play Store URL | Up to three highlighted written reviews visible on the public US listing. Highlights can be years old. The separate [Play reviews reader](#google-play-reviews) supports larger samples. |
| [Steam](https://partner.steamgames.com/doc/webapi/IUserReviewsService#GetAppReviews) | App ID such as `413150` for Stardew Valley or the game's Steam store URL | One page of recent English reviews including recommendations from Steam users. The sample includes purchases made outside Steam. The original link contains the reviewer's public Steam ID. |
| [Discourse product forums](https://meta.discourse.org/t/get-last-n-new-updated-posts-using-api/307427/1?tl=en) | Enter a supported domain or paste an HTTPS topic link | Up to two pages of recent posts or the first page of one thread. Includes public handles, replies and support discussions. Supported forums are [Bitwarden](https://community.bitwarden.com/), [Obsidian](https://forum.obsidian.md/), [Joplin](https://discourse.joplinapp.org/) and [Home Assistant](https://community.home-assistant.io/). |
| [Firefox Add-ons](https://mozilla.github.io/addons-server/topics/api/ratings.html) | Add-on slug such as `bitwarden-password-manager` or Firefox Add-ons URL | Written extension reviews in their original language with 1–5 stars. The displayed average only includes these reviews. |
| [Hacker News via Algolia](https://hn.algolia.com/api) | Search words or a quoted phrase | Recent matching comments with author, story title when available and link to discussion. A mention can refer to more than one product. |
| [GitHub Issues](https://docs.github.com/en/rest/issues/issues#list-repository-issues) | Public repository such as `bitwarden/clients` or GitHub repository URL | Recent issues across open and closed states. Excludes pull requests and filters likely bot reports. |
| [GitHub mentions](https://github.com/search?type=issues) | Company or product name | Up to 50 recent matching issue titles and excerpts across public repositories. A mention does not imply that the company owns the repository. |
| [Super User](https://superuser.com/) | Company or product name | Up to 50 matching Stack Exchange questions, with shortened excerpts, author attribution, license and links to the originals. |

These sources work without keys or Reddit access. On **Fetch feedback**, the local Node server sends the selected queries and identifiers to the corresponding public endpoints. It reads one search page from Algolia and up to two pages each from GitHub and Mozilla. A dropped connection can be retried once. The client observes rate limit headers. [GitHub's unauthenticated limit](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) is typically 60 requests per hour per IP address. There is no background polling. You can browse saved results offline.

Treat the data as a limited sample. A row represents a product mention. A single discussion can appear under multiple products. Issue trackers skew toward problems, and comment authors may never have used the product. Public samples omit prior-period changes because retrieval limits can truncate the baseline. The chart counts collected items by publication date. When most feedback falls within 90 days and a few much older records stretch the range, the charts initially focus on the latest 90 days of that sample. Choose **Full range** on the chart to zoom out. The main date selector controls counts and exports. Star ratings of 4–5 are positive, 3 neutral and 1–2 negative. Steam sentiment comes from the reviewer's recommendation. Other sentiment and topics use English keywords, with limited coverage for other languages. GitHub feature and bug labels inform issue types. Check inferred labels and short excerpts against original sources.

These connectors support local evaluation. Free access alone does not establish redistribution or commercial licensing rights. Review the relevant [GitHub policies](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies#7-information-usage-restrictions), [Mozilla terms](https://www.mozilla.org/en-US/about/legal/terms/mozilla/) and [Y Combinator terms](https://www.ycombinator.com/legal) before changing how you use the content. Public text may contain personal information. Inspect exports before sharing.

### Google Play reviews

The local prototype includes an experimental collector using [google-play-scraper](https://github.com/facundoolano/google-play-scraper#reviews). [Google's terms](https://policies.google.com/terms) prohibit automated access that conflicts with machine-readable instructions. [Google Play’s robots.txt](https://play.google.com/robots.txt) disallows the `/_` path used by [the reader](https://github.com/facundoolano/google-play-scraper/blob/master/lib/reviews.js). Running locally gives no additional permission. Use an authorized feed or publisher export for production.

**Data sources → Google Play reviews** opens saved results offline. **Find feedback → Play reviews** opens the manual collector. Choose an app and maximum count (150 to 30,000). Only **Collect reviews** starts the reader. It sends the package ID to the US storefront with English selected and requests newest reviews first. It needs no Google account, paid API key or Play Console access. No scheduled collection runs.

The reader waits a second between pages, stops at the chosen count or 200 pages and reports when Google returns no next page. Locale settings influence which written reviews appear. Ending pagination cannot establish global coverage or reproduce the store rating. The collector stops on refused requests, stalled pagination or network errors. A failed or cancelled collection leaves earlier results intact. A successful refresh merges by package and review ID, updating edited reviews and retaining older records even when they no longer appear upstream.

**Evidence** supports star filters and search by version. **Add app** enables comparison across apps. The full Play dataset remains separate when an automatic analysis copies a small sample into Public feedback. Removing one dataset leaves the other dataset intact. The archive stores review dates in UTC, scores, version when available, sanitized excerpts up to 500 characters, IDs and source links. Reviewer names, profile photos and developer replies are discarded. The text can still contain personal information. **Export** saves the selected data to CSV. Deleting a dataset leaves exported files in place.

The local Bitwarden measurement on 23 December 2026 returned 17,467 distinct written reviews in 117 pages over 159 seconds. It reached the end of the returned pages before the 30,000 limit. The reviews spanned 10 October 2016 to 22 December 2026 and averaged 4.15/5. All three original highlights were already present. Future results can vary. [Open the local Bitwarden sample](http://127.0.0.1:4317/?view=play&product=Bitwarden) on the machine holding the dataset.

### YouTube comments

**Find feedback → YouTube comments** opens a temporary reader for one video at a time. Enable the [YouTube Data API v3](https://developers.google.com/youtube/v3/getting-started) in a Google Cloud project and restrict a project key to that API. Enter it in the local reader or set `YOUTUBE_API_KEY` in the server environment before starting Adspace. Keep it out of source control. Enter a public watch, Shorts, live or youtu.be link or an 11-character video ID. No OAuth login is required for [public video comments](https://developers.google.com/youtube/v3/docs/commentThreads/list).

Alternatively, use **View coverage → Find YouTube videos**. Search by company name and select a video. The local server sends the key in a header to Google's video search or comments endpoint and requests up to 50 recent top-level comments per video. Requests use the project's quota. Disabled comments, private videos or an exhausted quota can prevent access. The reader does not write keys or comments to disk. Closing the reader drops its temporary state. To respect [YouTube's restrictions on aggregation and derived metrics](https://developers.google.com/youtube/terms/developer-policies), comments are excluded from the product dataset, AI, bookmarks and exports. The [YouTube terms](https://www.youtube.com/t/terms) and [Google Privacy Policy](https://policies.google.com/privacy) apply.

### Store reports

Use **Find feedback → App Store & Play files** or **Import data**. Select multiple files together to create one comparison dataset. Check product labels, rename as needed and inspect the preview before importing.

- For Apple, choose authorized [App Store Connect customer review JSON](https://developer.apple.com/documentation/appstoreconnectapi/customer-reviews) with a `data` array or an array of `customerReviews` resources. Include ID, rating, created date and review title or body. The suggested product label comes from the file name. The importer discards nicknames, API links and publisher responses. There is no automated collection from Apple's storefront. See [Apple Media Services terms, section F](https://www.apple.com/legal/internet-services/itunes/us/terms.html).
- For Google Play, select a [Play Console monthly review report](https://support.google.com/googleplay/android-developer/answer/6135870?hl=en) with English headers in UTF-8 or UTF-16. Play reports skip ratings without text and ignore private console links, device details and developer replies. Single-package reports allow renaming. Multiple packages retain their original names. The [publisher API](https://developers.google.com/android-publisher/reply-to-reviews) requires app permissions.

### Offline examples

Choose **View synthetic demo** from an empty workspace or **Sample data** under **Data sources**. Alternatively, use **Import data** with [the example CSV](public/template.csv). The file contains two fictional products and five reviews. Select Atlas, open **Ask AI** with a local model and ask "Why did the Atlas customer switch to Notebook?" Check the answer against the excerpt about unreliable syncing. Use **Export answer** to save a Markdown copy.

## Bring your own model

Start your local inference server and load a chat model. In **Local models**, select the provider, set its port, click **Find models** and choose one of the returned names. The server must accept requests from this computer without custom API authentication. The built-in test profile has its own local authentication.

| Provider | Default port | Discovery | Inference |
| --- | --- | --- | --- |
| Ollama | 11434 | /api/tags | /api/chat |
| LM Studio | 1234 | /v1/models | /v1/chat/completions |
| llama.cpp | 8080 | /v1/models | /v1/chat/completions |

The optional **Test model** profile is specific to the development Mac. Start it in a second terminal with `npm run model` if needed. It uses a local copy of llama.cpp b13338 and [Qwen2.5 0.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) on 127.0.0.1 port 18085. The weights, runtime and key are excluded from source control under `.local/`. The model is small and intended for smoke testing. For research, choose a stronger model and inspect the excerpts.

Model requests go only to 127.0.0.1. Choose a trusted offline server. A local server can itself forward requests elsewhere. No ChatGPT credentials, remote inference fallback, hosted telemetry or background collection are configured. The local service has no user login. Keep it on a trusted single-user computer and do not forward its port.

## Import format

Select CSV files with headers or JSON arrays of objects together for one dataset. The combined selection is limited to 10,000 rows and 8 MB. The normalized JSON request must also fit within 10 MB.

| Field | Meaning |
| --- | --- |
| product | Required product name, up to 80 characters |
| text | Required feedback, up to 6,000 characters |
| date | YYYY-MM-DD, defaults to the current UTC date |
| source | Feedback origin, such as Support or Survey |
| url | Optional HTTP or HTTPS link |
| sentiment | Positive, Neutral or Negative |
| type | Praise, Complaint, Feature request, Switching or Other |
| theme | A primary topic such as Pricing |
| version | Optional app version |

Rows with an external ID are deduplicated by product, source and external ID. Otherwise, exact duplicates within a product and date are collapsed after case and whitespace normalization. The first matching record wins. Use consistent product spelling. Missing labels are estimated with English keyword rules. Each record has one primary theme and one feedback type. A mention represents a row. Switching can include intent and does not establish a completed migration. Positive sentiment is the percentage of rows labeled positive. A change in this share is in percentage points. Other changes use relative percentages. Time windows end at the latest date in the dataset. Missing days count as zero. A partial previous period can bias comparisons.

**Ask AI** uses the selected product, source and period, irrespective of individual evidence filters. It sends the question, counts for up to seven themes and up to six distinct excerpts of 280 characters each, ranked by keyword and feedback type. The app checks whether citation IDs exist. Inspect the excerpts for factual support. The latest answer stays in memory for the current product and time range until refresh. Export it to keep it.

## Storage and development

- Public snapshots, company profiles, connection settings and imports live in `.local/adspace.sqlite` in plaintext. Browser local storage holds recent company names, bookmark IDs, the active dataset ID and the provider selection. Treat exports and backups as sensitive.
- Edit [the overview](design/overview.elyx), [company search](design/search.elyx), [Add competitor](design/competitor.elyx), [Find feedback](design/find-feedback.elyx), [Play reviews](design/play-reviews.elyx), [provider settings](design/models.elyx) and [palette](design/palette.elyx) in Elyx. [Charts](src/Plots.jsx) are shared React components. The live interface adds responsive layout, interactive controls and calculated values.
- [Data processing](src/data.js), [source management](local/feeds.mjs), [local providers](local/providers.mjs), [server](server.mjs) and [UI](src/App.jsx) are separate modules. Assets use Tabler Icons and Simple Icons. Brand names belong to their respective owners.
- Run `npm test` for data and adapter tests. Run `npm run build` then `npm run test:ui` with Chrome installed for an isolated in-memory browser test. Use `REAL_MODEL=1 npm run test:ui` to include the development model. Use `LIVE_FEEDS=1 npm run test:ui` to fetch a live sample from Steam, the Google Play quick preview and the Bitwarden forum in the test database. The paginated Play reader, YouTube and publisher report tests use fixtures. Run `elyx diagnostics` for design validation.
