// Shared hints for known products. New brands use the live directory.
export const defaults = {
  Bitwarden: {
    play: "com.x8bit.bitwarden",
    forums: "community.bitwarden.com",
    mozilla: "bitwarden-password-manager",
    hn: "Bitwarden",
    github: "bitwarden/clients",
  },
  "1Password": {
    play: "com.onepassword.android",
    mozilla: "1password-x-password-manager",
    hn: "1Password",
  },
  KeePassXC: {
    mozilla: "keepassxc-browser",
    hn: "KeePassXC",
    github: "keepassxreboot/keepassxc",
  },
  Joplin: {
    forums: "discourse.joplinapp.org",
    github: "laurent22/joplin",
    hn: "Joplin notes",
  },
  Notion: { hn: "Notion workspace", play: "notion.id" },
  Obsidian: { forums: "forum.obsidian.md", hn: "Obsidian notes" },
  "Home Assistant": { forums: "community.home-assistant.io" },
  "Stardew Valley": { steam: "413150" },
  Hades: { steam: "1145360" },
};

// Available instantly while the live company search is pending or offline.
export const quickBrands = [
  ["Bitwarden", "Password manager", "bitwarden.com", "Q56319818"],
  ["1Password", "Password manager", "1password.com"],
  ["KeePassXC", "Password manager", "keepassxc.org"],
  ["Joplin", "Note-taking software", "joplinapp.org"],
  ["Notion", "Productivity software", "notion.com", "Q60747998"],
  ["Obsidian", "Note-taking software", "obsidian.md"],
  ["Linear", "Issue tracking software", "linear.app"],
  ["Home Assistant", "Home automation", "home-assistant.io"],
  ["Stardew Valley", "Farming game", "stardewvalley.net"],
  ["Hades", "Video game", "supergiantgames.com"],
  ["Spotify", "Audio streaming service", "spotify.com", "Q689141"],
  ["Apple", "Consumer technology", "apple.com", "Q312", "AAPL"],
  [
    "Microsoft",
    "Software and cloud services",
    "microsoft.com",
    "Q2283",
    "MSFT",
  ],
  ["Tesla", "Electric vehicles and energy", "tesla.com", "Q478214", "TSLA"],
  ["Amazon", "E-commerce and cloud computing", "amazon.com", "Q3884", "AMZN"],
  [
    "Nvidia",
    "Graphics and computing hardware",
    "nvidia.com",
    "Q182477",
    "NVDA",
  ],
  ["Anthropic", "AI research and products", "anthropic.com", "Q116758847"],
  ["OpenAI", "AI research and products", "openai.com", "Q21708200"],
  ["Google", "Internet services and software", "google.com", "Q95"],
  [
    "Dropbox",
    "Cloud storage and file sharing",
    "dropbox.com",
    "Q142539",
    "DBX",
  ],
  ["Canva", "Graphic design software", "canva.com", "Q23498528"],
  [
    "Duolingo",
    "Language learning platform",
    "duolingo.com",
    "Q2918660",
    "DUOL",
  ],
  ["Discord", "Chat and voice communication", "discord.com", "Q22907849"],
  ["VLC media player", "Media player", "videolan.org", "Q171477"],
].map(([name, description, domain, entity, ticker]) => ({
  name,
  description,
  domain,
  entity,
  ticker,
}));

export function brandKey(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[,\s]+(?:inc|corp|corporation|ltd|llc|limited|plc)\.?$/i, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}
export function knownBrand(value) {
  const key = brandKey(value);
  return quickBrands.find(
    (b) => brandKey(b.name) === key || (b.ticker && brandKey(b.ticker) === key),
  );
}
