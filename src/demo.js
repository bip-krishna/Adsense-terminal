import { day, today } from "./data.js";
export const products = ["Notion", "Obsidian", "Linear", "ClickUp", "Asana"];
const examples = [
  [
    "Performance",
    "Pages open instantly even in our larger workspace.",
    "Large databases take too long to load on mobile.",
    "Could you add a lightweight view for large projects?",
    "I switched because opening my project took too long.",
  ],
  [
    "Pricing",
    "The free plan covers almost everything I need.",
    "Adding guest editors to our workspace costs too much.",
    "Please offer a smaller plan for two-person teams.",
    "I am looking for an alternative after the price increase.",
  ],
  [
    "Offline access",
    "Offline editing made my commute much more productive.",
    "I lost my notes after editing without a connection.",
    "I wish I could pin entire folders for offline access.",
    "I moved to another app for more reliable offline editing.",
  ],
  [
    "Collaboration",
    "Our team keeps meeting notes and project plans in one place.",
    "Sharing a single page gives guests too much access.",
    "Can we get a read-only link with an expiration date?",
    "We switched so everyone could edit the same document.",
  ],
  [
    "Mobile app",
    "The phone shortcuts make quick capture easy.",
    "Editing tables on a tablet feels clumsy.",
    "Please add a home screen widget for quick notes.",
    "The mobile editor convinced me to switch.",
  ],
  [
    "Search",
    "I can finally find notes I wrote last year.",
    "Search keeps returning archived pages first.",
    "Please let me save a set of search filters.",
    "I left because I could never find my old notes.",
  ],
  [
    "Integrations",
    "Connecting our calendar was quick and easy.",
    "Our calendar integration stops working every week.",
    "Could you add an integration with our issue tracker?",
    "I switched to a tool that connects to my calendar.",
  ],
];
export function demo() {
  const result = [],
    end = today();
  let seed = 72;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  products.forEach((product, p) => {
    for (let d = 0; d < 90; d++) {
      const amount = Math.round(
        (d < 30
          ? [
              65, 48, 54, 43, 60, 53, 39, 34, 42, 56, 37, 48, 44, 32, 25, 30,
              44, 39, 33, 28, 49, 36, 29, 23, 33, 28, 36, 22, 26, 18,
            ][d]
          : 13 + rand() * 31) *
          (1 - 0.13 * p) *
          (p ? 0.6 + 0.8 * rand() : 1),
      );
      for (let j = 0; j < amount; j++) {
        const a = rand(),
          b = rand(),
          index = (Math.floor(7 * a ** 1.62) + p) % 7;
        const [theme, ...texts] = examples[index];
        const t =
          b < 0.58 - p * 0.049
            ? 0
            : b < 0.74 - p * 0.029
              ? 1
              : b < 0.93
                ? 2
                : 3;
        const text =
          t === 0 && rand() < 0.09
            ? "I use " + product + " for " + theme.toLowerCase() + " every day."
            : texts[t];
        result.push({
          id: result.length + 1,
          product,
          theme,
          text,
          date: day(end, -d),
          type: ["Praise", "Complaint", "Feature request", "Switching"][t],
          tone: [
            "Positive",
            "Negative",
            "Neutral",
            rand() < 0.45 ? "Negative" : "Neutral",
          ][t],
          source: ["Reddit", "App Store", "G2", "Google Play"][(j + d + p) % 4],
        });
      }
    }
  });
  return result.sort((a, b) => b.date.localeCompare(a.date));
}
