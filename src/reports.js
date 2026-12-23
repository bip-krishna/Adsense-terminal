import Papa from "papaparse";
import { importAppleReviews } from "./apple.js";
import { importPlayReviews, isPlayReport } from "./play-report.js";
import { normalize } from "./data.js";

// Play Console files can be UTF-16. Decode before parsing, keep only the
// normalized review fields and let the user check labels before writing SQLite.
export async function readReport(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding =
    bytes[0] === 254 && bytes[1] === 255
      ? "utf-16be"
      : (bytes[0] === 255 && bytes[1] === 254) ||
          (bytes[1] === 0 && bytes[3] === 0)
        ? "utf-16le"
        : "utf-8";
  const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  let rows, product, source;
  if (/\.json$/i.test(file.name)) {
    const payload = JSON.parse(text);
    if (
      (Array.isArray(payload) ? payload[0] : payload?.data?.[0])?.type ===
      "customerReviews"
    ) {
      product =
        file.name
          .replace(/\.json$/i, "")
          .trim()
          .slice(0, 80) || "App";
      source = "Apple App Store";
      rows = importAppleReviews(payload, product);
    } else rows = payload;
  } else {
    const csv = Papa.parse(text, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (x) => x.trim(),
    });
    if (csv.errors.length) throw Error(csv.errors[0].message);
    if (isPlayReport(csv.data)) {
      rows = importPlayReviews(csv.data);
      if (!rows.length)
        throw Error("This Play Console report has no written reviews.");
      source = "Google Play";
      if (new Set(rows.map((r) => r.product)).size === 1)
        product = rows[0].product;
    } else {
      rows = csv.data.map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
            key.toLowerCase() === "externalid"
              ? "externalId"
              : key.toLowerCase(),
            value,
          ]),
        ),
      );
    }
  }
  if (!Array.isArray(rows) || !rows.length)
    throw Error("Select a CSV or JSON report with written feedback.");
  return { name: file.name, rows, source, product };
}
export function combineReports(reports) {
  const rows = reports.flatMap((report) =>
    report.product === undefined
      ? report.rows
      : report.rows.map((row) => ({ ...row, product: report.product.trim() })),
  );
  const clean = normalize(rows);
  return {
    name:
      reports.length === 1
        ? reports[0].name
        : reports.length + " feedback files",
    rows: clean,
    removed: rows.length - clean.length,
  };
}
