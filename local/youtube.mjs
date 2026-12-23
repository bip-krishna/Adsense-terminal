import { publicClient } from "./public-api.mjs";
const client = publicClient();
function credential(key) {
  const token = (
    process.env.YOUTUBE_API_KEY || (typeof key === "string" ? key : "")
  ).trim();
  if (!/^[\w-]{16,160}$/.test(token))
    throw Error(
      "Enter a YouTube Data API key, or configure YOUTUBE_API_KEY on the local server.",
    );
  return token;
}
export async function youtubeSearch({ product, key }, getJSON = client) {
  if (typeof product !== "string" || !product.trim() || product.length > 80)
    throw Error("Enter a company name.");
  const params = new URLSearchParams({
    part: "snippet",
    q: product.trim() + " review",
    type: "video",
    maxResults: "6",
    fields: "items(id/videoId,snippet(title,channelTitle))",
  });
  const data = await getJSON(
    "https://youtube.googleapis.com/youtube/v3/search?" + params,
    credential(key),
  );
  if (!Array.isArray(data?.items))
    throw Error("Video search unavailable. Check your key and quota.");
  return data.items
    .filter(
      (x) =>
        /^[\w-]{11}$/.test(x?.id?.videoId) &&
        typeof x.snippet?.title === "string",
    )
    .map((x) => ({
      id: x.id.videoId,
      title: x.snippet.title,
      channel: x.snippet.channelTitle,
    }));
}
function videoId(input) {
  let id = String(input ?? "").trim();
  if (/^https:/i.test(id)) {
    const url = URL.parse(id);
    id = "";
    if (url && !url.port && !url.username && !url.password) {
      if (url.hostname === "youtu.be") id = url.pathname.slice(1);
      if (
        ["www.youtube.com", "m.youtube.com", "youtube.com"].includes(
          url.hostname,
        )
      )
        id =
          url.pathname === "/watch"
            ? url.searchParams.get("v")
            : url.pathname.match(
                /^\/(?:shorts|live|embed)\/([\w-]{11})\/?$/,
              )?.[1];
    }
  }
  if (!id || !/^[\w-]{11}$/.test(id))
    throw Error("Enter a public YouTube video link or 11-character video ID.");
  return id;
}

// YouTube data is displayed for one video in a temporary reader. It never
// goes through the research dataset, metrics, model or export pipeline.
export async function youtubeComments({ video, key }, getJSON = client) {
  const id = videoId(video);
  const apiKey = credential(key);
  const endpoint = new URL(
    "https://youtube.googleapis.com/youtube/v3/commentThreads",
  );
  endpoint.search = new URLSearchParams({
    part: "snippet",
    videoId: id,
    order: "time",
    maxResults: "50",
    textFormat: "plainText",
    fields:
      "items(snippet(topLevelComment(id,snippet(authorDisplayName,authorChannelUrl,textDisplay,publishedAt))))",
  });
  const { items, error } = (await getJSON(endpoint.href, apiKey)) ?? {};
  if (error) {
    if (error.reason === "commentsDisabled")
      throw Error("Comments are turned off for this video.");
    if (error.code === 404)
      throw Error("Video unavailable. Check the public video ID.");
    if (error.code === 429 || /quota|rateLimit/i.test(error.reason))
      throw Error("YouTube quota reached. Try again later.");
    throw Error(
      "YouTube declined this request. Check the API key, project settings and video visibility.",
    );
  }
  if (!Array.isArray(items)) throw Error("Unexpected YouTube response.");
  const url = "https://www.youtube.com/watch?v=" + id;
  const comments = [];
  for (const item of items.slice(0, 50)) {
    const comment = item?.snippet?.topLevelComment;
    const detail = comment?.snippet;
    if (
      !/^[\w-]{1,200}$/.test(comment?.id || "") ||
      typeof detail?.textDisplay !== "string" ||
      !detail.textDisplay.trim() ||
      !Number.isFinite(Date.parse(detail.publishedAt))
    )
      continue;
    comments.push({
      url: url + "&lc=" + comment.id,
      author:
        typeof detail.authorDisplayName === "string"
          ? detail.authorDisplayName
          : "YouTube user",
      profile: /^https:\/\/www\.youtube\.com\/channel\/[\w-]+$/.test(
        detail.authorChannelUrl,
      )
        ? detail.authorChannelUrl
        : null,
      date: detail.publishedAt.slice(0, 10),
      text: detail.textDisplay,
    });
  }
  return { url, comments };
}
