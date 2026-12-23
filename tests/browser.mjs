import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = spawn(
  process.execPath,
  ["--import", "./tests/play-fixture.mjs", "server.mjs"],
  {
    env: { ...process.env, PORT: 4319, ADSP_TEST: 1, YOUTUBE_API_KEY: "" },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Test server failed");
    }),
  ]);
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1340, height: 850 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4319/")) errors.push(r.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = async (name) => button(name).first().click();
  await page.goto("http://127.0.0.1:4319");
  const company = page.getByRole("combobox", {
    name: "Company, product or ticker",
  });
  await company.fill("Quill");
  await page.getByRole("option", { name: /Quill Orbit/ }).waitFor();
  await company.press("ArrowDown");
  await company.press("Enter");
  await page.locator("h1").filter({ hasText: "Quill Orbit" }).waitFor();
  assert.equal(await page.locator(".metric strong").first().innerText(), "4");
  await page.getByText(/View coverage/).click();
  await page.getByText("Web presence").waitFor();
  assert.equal(
    await page.getByRole("link", { name: "App Store" }).getAttribute("href"),
    "https://apps.apple.com/us/app/id12347658",
  );
  await click("Find YouTube videos");
  assert.equal(
    await page.locator("dialog input").first().inputValue(),
    "Quill Orbit",
  );
  await page.keyboard.press("Escape");
  await page.locator(".highlights .briefQuote").first().click();
  await page.getByRole("dialog", { name: "Evidence" }).waitFor();
  await page.keyboard.press("Escape");
  if (process.env.ADSP_PREVIEW)
    await page.screenshot({
      path: process.env.ADSP_PREVIEW + "-dashboard.png",
    });
  await click("Search companies or tickers");
  await page.locator(".recentCompanies").getByText("Quill Orbit").waitFor();
  assert.match(await page.locator(".companyStats").innerText(), /4 mentions/);
  await page.getByRole("option", { name: /Bitwarden/ }).waitFor();
  await page
    .locator(".topCompanies img")
    .evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
  if (process.env.ADSP_PREVIEW)
    await page.screenshot({ path: process.env.ADSP_PREVIEW + "-search.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await page.locator(".topCompanies .companyResults").boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  if (process.env.ADSP_PREVIEW)
    await page.screenshot({ path: process.env.ADSP_PREVIEW + "-mobile.png" });
  await page.setViewportSize({ width: 1340, height: 850 });
  await click("Clear");
  await company.fill("NVDA");
  await page.getByRole("option", { name: /Nvidia/ }).waitFor();
  await page.keyboard.press("Escape");
  await page.goto("http://127.0.0.1:4319/?view=search");
  await page.getByRole("dialog", { name: "Search" }).waitFor();
  assert.equal(await page.locator(".recentCompanies").count(), 0);
  await company.fill("Quill Orbit");
  await page.getByRole("button", { name: "Open", exact: true }).waitFor();
  await company.press("Enter");
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.locator("h1").filter({ hasText: "Quill Orbit" }).waitFor();
  await click("Add competitor");
  await company.fill("Bitw");
  await page.getByRole("option", { name: /Bitwarden/ }).waitFor();
  await page.keyboard.press("Escape");
  await click("Data sources");
  await page.locator('[title="Delete dataset"]').click();
  await click("Delete permanently");
  await click("Find feedback");
  await click("Stardew Valley");
  assert.equal(
    await page.getByLabel("Steam app ID or store URL").inputValue(),
    "413150",
  );
  await click("Bitwarden");
  assert.equal(
    await page.getByLabel("Android package or Play Store URL").inputValue(),
    "com.x8bit.bitwarden",
  );
  assert.equal(
    await page.getByLabel("Forum domain or public topic URL").inputValue(),
    "community.bitwarden.com",
  );
  await click("Play reviews");
  assert.equal(
    await page.getByLabel("Android package or Play Store URL").inputValue(),
    "com.x8bit.bitwarden",
  );
  await page.getByLabel("Maximum Play reviews").selectOption("30000");
  let submissions = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/play-reviews")) submissions++;
  });
  await click("Collect reviews");
  await page
    .getByRole("status")
    .filter({ hasText: "1 review · 1 page" })
    .waitFor();
  await click("Stop collection");
  await page.getByText(/Collection stopped/).waitFor();
  assert.equal(submissions, 1);
  await click("Collect reviews");
  await page.getByText("3.50/5 mean rating").waitFor();
  assert.equal(submissions, 2);
  await click("Evidence");
  await page.getByLabel("rating", { exact: true }).selectOption("2");
  assert.equal(await page.locator(".entryBody").count(), 1);
  assert.match(await page.locator(".entryBody").innerText(), /v1\.2\.3/);
  await click("Data sources");
  await page.locator('[title="Delete dataset"]').click();
  await click("Delete permanently");
  await click("Find feedback");
  await click("YouTube comments");
  await page.route("**/api/youtube", (route) =>
    route.fulfill({
      json: {
        url: "https://www.youtube.com/watch?v=abc123def45",
        comments: [
          {
            text: "Reader-only paragraph",
            date: "2026-11-01",
            author: "Example",
            url: "https://www.youtube.com/watch?v=abc123def45&lc=sample",
          },
        ],
      },
    }),
  );
  await page.getByLabel("Video link or ID").fill("abc123def45");
  await page
    .getByLabel("YouTube Data API key")
    .fill("testing-no-real-credentials");
  await click("Read comments");
  await page.getByText("Reader-only paragraph").waitFor();
  await page.keyboard.press("Escape");
  await click("Find feedback");
  await click("App Store & Play files");
  await page.locator("input[type=file]").setInputFiles([
    {
      name: "AppleDemo.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          data: [
            {
              type: "customerReviews",
              id: "review1",
              attributes: {
                body: "Very convenient",
                rating: 5,
                createdDate: "2026-11-01T10:00:00Z",
              },
            },
          ],
        }),
      ),
    },
    {
      name: "AndroidDemo.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "\ufeffPackage Name,Review Submit Date and Time,Star Rating,Review Text\r\ncom.demo,2026-10-11T00:00:00Z,2,Stops responding",
        "utf16le",
      ),
    },
  ]);
  await page.getByLabel("Product for AndroidDemo.csv").fill("PlayDemo");
  await click("Import 2 rows");
  await click("Compare");
  assert.match(await page.locator("tbody").innerText(), /PlayDemo/);
  assert.match(await page.locator("tbody").innerText(), /5.00 \/ 5/);
  await click("Data sources");
  await page.locator('[title="Delete dataset"]').click();
  await click("Delete permanently");
  await click("View synthetic demo");
  await page.waitForSelector(".ring");
  await click("Obsidian");
  await page.locator(".metric").nth(2).click();
  assert.equal(
    await page.getByLabel("type", { exact: true }).inputValue(),
    "Feature request",
  );
  await page.locator(".entry button[title]").first().click();
  await click("Saved");
  assert.equal(await page.locator(".entry").count(), 1);
  await click("Overview");
  await page.getByLabel("Time range").selectOption("7");
  assert.equal(await page.locator(".hit").count(), 7);
  await page.locator(".hit").nth(1).click();
  assert.ok((await page.locator(".entry").count()) > 0);
  await click("Import data");
  const file = page.locator("input[type=file]");
  await file.setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,source\ne,f"),
  });
  await page.waitForSelector("[role=alert]");
  await file.setInputFiles("public/template.csv");
  await click("Import 5 rows");
  await page.waitForSelector(".ring");
  await click("Compare");
  assert.equal(await page.locator("tbody tr").count(), 2);
  const download = page.waitForEvent("download");
  await click("Export");
  const csv = await readFile(await (await download).path(), "utf8");
  assert.match(csv, /I switched to Notebook/);
  assert.doesNotMatch(csv, /Notion/);
  await page.reload();
  await page.getByText("template.csv", { exact: true }).waitFor();
  assert.equal(await page.locator("h1").innerText(), "Atlas");
  await page.keyboard.press("Control+k");
  await click("Search this dataset privately");
  await page.getByLabel("Search this dataset").fill("offline");
  await page.locator("dialog .entryBody").first().click();
  await page.getByText("Offline access", { exact: false }).last().waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await click("Local models");
  await page.getByLabel("Port", { exact: true }).fill("99999");
  await click("Find models");
  await page.waitForSelector("[role=alert]");
  if (process.env.REAL_MODEL) {
    await page.getByLabel("Provider").selectOption("Test model");
    await click("Find models");
    await page.locator("dialog button.box").first().click();
    await click("Ask AI");
    await page
      .getByLabel("Research question")
      .fill("Why did the customer switch to Notebook? Cite the source.");
    await click("Ask model");
    await page.waitForSelector("dialog .answer", { timeout: 120000 });
    const answer = await page.locator("dialog .answer").innerText();
    console.log("Local model:", answer.slice(0, 400));
    assert.match(answer, /sync/i);
    const report = page.waitForEvent("download");
    await click("Export answer");
    const markdown = await readFile(await (await report).path(), "utf8");
    assert.match(markdown, /\[E1\]/);
    assert.match(markdown, /unreliable/);
    await page.keyboard.press("Escape");
    await click("Local models");
    await click("Disconnect");
    await click("Ask AI");
    await click("Use Qwen2.5-0.5B locally");
    await page.getByLabel("Research question").waitFor();
  }
  await page.keyboard.press("Escape");
  await click("Data sources");
  await page.locator('[title="Delete dataset"]').click();
  await click("Delete permanently");
  await click("View synthetic demo");
  await page.waitForSelector('.badge:text("Sample data")');
  for (const width of [320, 390, 768, 890, 1095, 1280, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    if (width === 390) {
      await click("Open navigation");
      await click("Linear");
      await page.locator("footer").scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  }
  if (process.env.LIVE_FEEDS) {
    for (const [name, source, others] of [
      ["Stardew Valley", "Steam", []],
      [
        "Bitwarden",
        "Google Play",
        ["Firefox Add-ons", "Hacker News", "GitHub"],
      ],
    ]) {
      await click("Find feedback");
      await page
        .locator("dialog")
        .getByRole("button", { name, exact: true })
        .click();
      for (const c of others)
        await page.getByRole("checkbox", { name: c, exact: true }).uncheck();
      await page.getByLabel("Maximum records per source").selectOption("10");
      await click("Fetch feedback");
      await page
        .locator("dialog")
        .waitFor({ state: "detached", timeout: 50000 });
      await page.locator(".result").waitFor({ timeout: 50000 });
      assert.match(
        await page.locator(".result").innerText(),
        new RegExp(source + " · [1-9]"),
      );
      console.log("Live", await page.locator(".result").innerText());
      await click(source);
      if (name === "Bitwarden") await click("Product forums");
      await click("Evidence");
      await page.locator(".entryBody").first().click();
      assert.match(
        await page.locator("dialog a").getAttribute("href"),
        name === "Bitwarden"
          ? /community\.bitwarden\.com/
          : /steamcommunity\.com/,
      );
      await page.keyboard.press("Escape");
    }
  }
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser?.close();
  server.kill();
}
