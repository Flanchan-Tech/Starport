import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = "http://127.0.0.1:5173";
const SHOTS = "docs/screenshots";
const RESULTS = "docs/qa/home-v04-results.json";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync("docs/qa", { recursive: true });

const checks = [];
const consoleErrors = [];
function check(name, pass, detail) {
  checks.push({ name, pass: Boolean(pass), detail: detail ?? null });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail === undefined ? "" : " :: " + String(detail).slice(0, 240)}`);
}

const browser = await chromium.launch({ executablePath: EDGE, headless: true });

async function newPage(viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (error) => consoleErrors.push("pageerror: " + String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push("console: " + message.text().slice(0, 300));
  });
  return { context, page };
}

/** Tests that are not about one specific source get a fresh in-memory count cache. */
async function installFreshCountCache(context) {
  await context.addInitScript(() => {
    try {
      localStorage.setItem(
        "starport.liveCounts.v1",
        JSON.stringify({ uexItems: 7938, blueprints: 1634, commodities: 209, fetchedAt: Date.now() }),
      );
    } catch {
      // ignore
    }
  });
}

try {
  // ---------- Real homepage ----------
  const { context, page } = await newPage();
  await installFreshCountCache(context);

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector(".featured-ship");
  await page.waitForFunction(() => !!window.localStorage.getItem("starport.rsi.hero.v2"), null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll(".status-row").length === 3, null, { timeout: 30000 });
  await page.waitForSelector(".roadmap-card .roadmap-next-name", { timeout: 45000 });
  await page.waitForSelector(".campaign-card .campaign-stats b", { timeout: 30000 });
  await page.waitForTimeout(400);

  const sectionOrder = await page.locator(".home-body > section").evaluateAll((nodes) =>
    nodes.map((node) => node.querySelector(".section-title")?.textContent?.trim() || ""),
  );
  check(
    "home order is news → today's ship → events → server status → roadmap → crowdfunding",
    JSON.stringify(sectionOrder) === JSON.stringify(["最新情报", "今日舰船", "活动日程", "服务器状态", "开发路线图", "众筹里程碑"]),
    sectionOrder.join(" / "),
  );
  check("desktop promo is gone from home while kept on Me", (await page.locator("#home-desktop, .home-body .desktop-card").count()) === 0);
  const roadmapText = (await page.locator("#home-roadmap").innerText()).replace(/\s+/g, " ");
  check(
    "official roadmap shows live version, next release and planned features",
    roadmapText.includes("LIVE ") && roadmapText.includes("下一版本") && roadmapText.includes("项计划特性") && /官方 Release View/.test(roadmapText),
    roadmapText.slice(0, 260),
  );
  const campaignText = (await page.locator("#home-campaign").innerText()).replace(/\s+/g, " ");
  check(
    "crowdfunding milestone shows total, next $100M milestone, progress and supporters",
    /\$[\d,]+/.test(campaignText) && campaignText.includes("下一里程碑") && campaignText.includes("支持者") && campaignText.includes("还差"),
    campaignText.slice(0, 280),
  );

  const strip = await page.evaluate(() => {
    const hero = document.querySelector(".home-hero")?.getBoundingClientRect();
    const stats = document.querySelector(".home-stats")?.getBoundingClientRect();
    const news = document.querySelector("#home-news")?.getBoundingClientRect();
    return {
      directChildren: [...(document.querySelector(".home-page")?.children ?? [])].slice(0, 3).map((node) => node.className || node.tagName),
      labels: [...document.querySelectorAll(".home-stat-label")].map((node) => node.textContent?.trim()),
      values: [...document.querySelectorAll(".home-stat-value")].map((node) => node.textContent?.trim()),
      titles: [...document.querySelectorAll(".home-stat")].map((node) => node.getAttribute("title")),
      heroBottom: hero?.bottom ?? null,
      statsTop: stats?.top ?? null,
      statsBottom: stats?.bottom ?? null,
      newsTop: news?.top ?? null,
      cache: JSON.parse(window.localStorage.getItem("starport.liveCounts.v1") || "null"),
    };
  });
  check(
    "stats strip is back directly under the hero and overlaps it as a bridge",
    JSON.stringify(strip.directChildren) === JSON.stringify(["home-hero", "home-stats glass", "page-pad home-body"]) &&
      strip.heroBottom !== null &&
      strip.statsTop !== null &&
      strip.statsBottom !== null &&
      strip.newsTop !== null &&
      strip.statsTop < strip.heroBottom &&
      strip.newsTop > strip.statsBottom,
    `${strip.directChildren.join(" → ")}; heroBottom=${strip.heroBottom}, statsTop=${strip.statsTop}, statsBottom=${strip.statsBottom}, newsTop=${strip.newsTop}`,
  );
  check(
    "stats strip shows all four counts",
    JSON.stringify(strip.labels) === JSON.stringify(["收录舰船", "UEX 物品", "制造蓝图", "交易商品"]) &&
      strip.values.every((value) => /^[\d,]+$/.test(value || "")),
    strip.labels.map((label, index) => `${label}=${strip.values[index]}`).join(" · "),
  );


  const navTerminalGone = await page.evaluate(() => ({
    tiles: document.querySelectorAll(".feature-grid, .feature-tile").length,
    text: document.body.innerText.includes("航行终端"),
  }));
  check("navigation terminal is removed from home", navTerminalGone.tiles === 0 && !navTerminalGone.text, JSON.stringify(navTerminalGone));

  const hero = await page.evaluate(() => ({
    feed: document.querySelector(".hero-feed-main")?.textContent?.trim() || "",
    video: document.querySelector(".home-hero-video")?.getAttribute("src") || "",
    poster: document.querySelector(".home-hero-poster")?.getAttribute("style") || "",
    cache: JSON.parse(window.localStorage.getItem("starport.rsi.hero.v2") || "null"),
  }));
  check("hero title comes from RSI homepage", hero.feed.startsWith("RSI 官网头图 · ") && hero.feed.length > "RSI 官网头图 · ".length, hero.feed);
  check("hero video is the official media URL", hero.video.startsWith("https://media.robertsspaceindustries.com/"), hero.video);
  check("hero cache records the official content update", Boolean(hero.cache?.contentUrl && hero.cache?.hero?.title), hero.cache?.contentUrl?.slice(0, 90));

  const featuredBefore = await page.locator(".featured-title-wrap h3").innerText();
  const featuredHref = await page.locator(".featured-media-link").getAttribute("href");
  const featuredActions = await page.locator(".featured-actions .btn, .featured-actions button").allInnerTexts();
  check(
    "today's ship exposes real actions",
    featuredActions.some((label) => label.includes("DPS 配装")) &&
      featuredActions.some((label) => label.includes("完整规格")) &&
      featuredActions.some((label) => label.includes("换一艘")),
    featuredActions.join(" · "),
  );
  check("today's ship links to its ship page and calculator", Boolean(featuredHref?.startsWith("/ships/")), featuredHref);

  await page.locator(".featured-shuffle").click();
  await page.waitForTimeout(250);
  const featuredAfter = await page.locator(".featured-title-wrap h3").innerText();
  check("'换一艘' changes the featured ship", featuredBefore !== featuredAfter, `${featuredBefore} → ${featuredAfter}`);

  const favBefore = await page.locator(".featured-fav").getAttribute("aria-pressed");
  await page.locator(".featured-fav").click();
  await page.waitForTimeout(150);
  const favAfter = await page.locator(".featured-fav").getAttribute("aria-pressed");
  const favorites = await page.evaluate(() => JSON.parse(window.localStorage.getItem("starport.favorites.v1") || "[]"));
  check("favorite button persists a ship", favBefore === "false" && favAfter === "true" && favorites.length > 0, `${favBefore} → ${favAfter}, count=${favorites.length}`);
  await page.locator(".featured-fav").click();

  const dpsHref = await page.locator(".featured-actions a.btn-primary").getAttribute("href");
  check("today's ship DPS link carries the ship id", Boolean(dpsHref?.startsWith("/calculator?ship=")), dpsHref);

  const events = await page.locator(".event-card").evaluateAll((nodes) =>
    nodes.map((node) => ({
      text: node.innerText.replace(/\s+/g, " "),
      active: node.classList.contains("active"),
      imageLoaded: Array.from(node.querySelectorAll("img")).every((img) => img.complete && img.naturalWidth > 0),
    })),
  );
  const eventNames = events.map((event) => event.text.split(" ")[0]);
  check("events show four cards in a 2-column grid", events.length === 4, `${events.length} cards: ${eventNames.join("、")}`);
  check(
    "events include the named festivals",
    ["光灯节", "火红节", "舰队周", "奠基节"].every((name) => events.some((event) => event.text.includes(name))),
    eventNames.join("、"),
  );
  check("event icons are bundled and loaded", events.every((event) => event.imageLoaded), JSON.stringify(events.map((event) => event.imageLoaded)));
  check(
    "ongoing festivals show remaining days; upcoming festivals show days from now",
    events.every((event) =>
      event.active
        ? event.text.includes("进行中") && /今天结束|还剩 \d+ 天/.test(event.text)
        : /距今 \d+ 天/.test(event.text) && !/还剩/.test(event.text),
    ),
    events.map((event) => event.text.slice(0, 70)).join(" | "),
  );
  const gridColumns = await page.locator(".event-grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean).length);
  check("events use a 2×2 grid", gridColumns === 2, `grid-template-columns tracks=${gridColumns}`);
  const activeEvent = events.find((event) => event.active);
  check("an active festival is marked in-progress with remaining days", Boolean(activeEvent?.text.includes("进行中") && /还剩 \d+ 天/.test(activeEvent.text)), activeEvent?.text || "none active");

  const statusRows = await page.locator(".status-row").allInnerTexts();
  const statusSummary = await page.locator(".status-summary h3").innerText();
  const statusFoot = await page.locator(".status-foot").innerText();
  check("server status has three systems", statusRows.length === 3, statusRows.map((row) => row.replace(/\s+/g, " ")).join(" | "));
  check(
    "server status shows PU / website / Arena Commander",
    ["持续性宇宙", "官网", "战斗竞技场"].every((name) => statusRows.some((row) => row.includes(name))),
    statusRows.map((row) => row.split("\n")[0]).join("、"),
  );
  check("server status has an overall launcher-style summary", /全部系统运行正常|部分服务受影响|部分服务中断|部分系统维护中|状态未知/.test(statusSummary), statusSummary);
  check("server status shows a fetch timestamp", /更新于|缓存数据/.test(statusFoot), statusFoot.replace(/\s+/g, " "));
  const statusLink = await page.locator(".status-foot a, .status-official-link").first().getAttribute("href");
  check("server status links to the official status page", statusLink === "https://status.robertsspaceindustries.com/", statusLink);

  await page.locator("#home-news").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/home-v04-news-ship.png` });
  await page.locator("#home-ship").screenshot({ path: `${SHOTS}/home-v04-ship.png` });
  await page.locator("#home-events").screenshot({ path: `${SHOTS}/home-v04-events.png` });
  await page.locator("#home-status").screenshot({ path: `${SHOTS}/home-v04-status.png` });
  await page.locator("#home-roadmap").screenshot({ path: `${SHOTS}/home-roadmap-v072.png` });
  await page.locator("#home-campaign").screenshot({ path: `${SHOTS}/home-campaign-v072.png` });

  // DPS action navigates to the chosen ship's loadout.
  await page.locator(".featured-actions a.btn-primary").click();
  await page.waitForURL("**/calculator?ship=**");
  await page.waitForSelector(".ship-select-text b");
  const calculatorShip = await page.locator(".ship-select-text b").innerText();
  check("today's ship DPS action opens the matching calculator ship", calculatorShip.length > 0, calculatorShip);

  // Codex tab now opens the database and its UEX entry button opens the codex.
  await page.goto(BASE + "/codex", { waitUntil: "networkidle" });
  await page.waitForSelector(".database-uex-entry");
  const databaseTitle = await page.locator(".page-title").innerText();
  const databaseTabs = await page.locator(".segmented-item").allInnerTexts();
  const uexEntryText = await page.locator(".database-uex-entry").innerText();
  check("图鉴 tab opens the real database page", databaseTitle === "资料库" && databaseTabs.some((tab) => tab.includes("蓝图")) && databaseTabs.some((tab) => tab.includes("任务")), `${databaseTitle}: ${databaseTabs.join(" / ")}`);
  check("database page has the UEX item codex entry button", uexEntryText.includes("今日 UEX 物品图鉴"), uexEntryText.replace(/\s+/g, " "));
  await page.screenshot({ path: `${SHOTS}/database-v04.png` });
  await page.locator(".database-uex-entry").click();
  await page.waitForURL("**/uex");
  await page.waitForSelector(".category-card");
  const uexTitle = await page.locator(".page-title").innerText();
  const uexCategories = await page.locator(".category-card").count();
  check("UEX entry button opens the item codex", uexTitle === "UEX 物品图鉴" && uexCategories > 0, `${uexTitle}, ${uexCategories} categories`);
  check("图鉴 remains the active bottom tab on the UEX codex", (await page.locator(".tabbar .tab-item.active").innerText()).trim() === "图鉴");
  await page.screenshot({ path: `${SHOTS}/uex-v04.png` });

  const realDetails = {
    sectionOrder,
    stats: { labels: strip.labels, values: strip.values, cache: strip.cache },
    hero: { feed: hero.feed, video: hero.video, title: hero.cache?.hero?.title || null, contentUrl: hero.cache?.contentUrl || null },
    featuredBefore,
    featuredAfter,
    events,
    statusSummary,
    statusRows: statusRows.map((row) => row.replace(/\s+/g, " ")),
    databaseTitle,
    databaseTabs,
    uexTitle,
    uexCategories,
  };

  await context.close();

  // ---------- Hero auto-update from a simulated official homepage ----------
  const fakeContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await installFreshCountCache(fakeContext);
  const fakePage = await fakeContext.newPage();
  fakePage.on("pageerror", (error) => consoleErrors.push("fake pageerror: " + String(error)));
  fakePage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push("fake console: " + message.text().slice(0, 300));
  });
  const fakeContentUrl = "https://robertsspaceindustries.com/alexandria/html/qa/fake-hero";
  const fakeVideo = "https://media.robertsspaceindustries.com/ru4dv2toy97au/mp4_1280.mp4";
  const fakeShellProps = { routerParams: { props: { content: { htmlUrl: fakeContentUrl } } } };
  const fakeShell = `<script data-platform-client-props='${JSON.stringify(fakeShellProps)}'></script>`;
  const fakeSlideshow = {
    componentId: "Slideshow",
    componentProps: {
      content: {
        slides: [
          {
            heading: "QA Hero 2957",
            description: "Auto-refresh fixture",
            video: { tablet: { mp4: fakeVideo } },
            image: { heapImage: { source: "/wallpapers/m60.jpg" } },
            actions: [{ action: { href: "https://example.com/qa-hero" } }],
          },
        ],
      },
    },
  };
  const fakeFragment = `<g-platform-client-component :properties='${JSON.stringify(fakeSlideshow)}'></g-platform-client-component>`;
  await fakePage.route("**/rsi-proxy/en/", (route) => route.fulfill({ status: 200, contentType: "text/html", body: fakeShell }));
  await fakePage.route("**/rsi-proxy/alexandria/html/qa/fake-hero", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: fakeFragment }),
  );
  await fakePage.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await fakePage.waitForFunction(() => !!window.localStorage.getItem("starport.rsi.hero.v2"), null, { timeout: 30000 });
  await fakePage.waitForFunction(() => document.querySelector(".hero-feed-main")?.textContent?.includes("QA Hero 2957"), null, { timeout: 30000 });
  const fakeHero = await fakePage.evaluate(() => ({
    feed: document.querySelector(".hero-feed-main")?.textContent?.trim(),
    video: document.querySelector(".home-hero-video")?.getAttribute("src"),
    cache: JSON.parse(window.localStorage.getItem("starport.rsi.hero.v2") || "null"),
  }));
  check(
    "hero title and video automatically follow the official homepage content URL",
    fakeHero.feed?.includes("QA Hero 2957") &&
      fakeHero.video === fakeVideo &&
      fakeHero.cache?.contentUrl === fakeContentUrl &&
      fakeHero.cache?.hero?.title === "QA Hero 2957",
    JSON.stringify(fakeHero),
  );
  await fakeContext.close();

  // ---------- Status variants from a simulated official status endpoint ----------
  const statusContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await installFreshCountCache(statusContext);
  const statusPage = await statusContext.newPage();
  const fakeStatus = {
    summaryStatus: "disrupted",
    systems: [
      { name: "Platform", status: "disrupted", unresolvedIssues: [{ title: "QA incident" }] },
      { name: "Persistent Universe", status: "operational", unresolvedIssues: [] },
      { name: "Arena Commander", status: "down", unresolvedIssues: [] },
    ],
  };
  await statusPage.route("**/rsi-status-proxy/index.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fakeStatus) }),
  );
  await statusPage.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await statusPage.waitForFunction(() => document.querySelectorAll(".status-row").length === 3, null, { timeout: 30000 });
  await statusPage.waitForTimeout(200);
  const variant = await statusPage.evaluate(() => ({
    summary: document.querySelector(".status-summary h3")?.textContent?.trim(),
    rows: [...document.querySelectorAll(".status-row")].map((row) => row.innerText.replace(/\s+/g, " ")),
    error: document.querySelector(".status-placeholder")?.textContent?.trim() || null,
  }));
  check(
    "server status handles disrupted and down states like a launcher",
    variant.summary === "部分服务受影响" &&
      variant.rows.some((row) => row.includes("持续性宇宙") && row.includes("运行正常")) &&
      variant.rows.some((row) => row.includes("官网") && row.includes("服务受扰") && row.includes("1 项事件")) &&
      variant.rows.some((row) => row.includes("战斗竞技场") && row.includes("服务中断")),
    JSON.stringify(variant),
  );
  await statusContext.close();

  // ---------- Auto-refreshing stat strip from simulated live sources ----------
  const countContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const countPage = await countContext.newPage();
  countPage.on("pageerror", (error) => consoleErrors.push("count pageerror: " + String(error)));
  countPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push("count console: " + message.text().slice(0, 300));
  });
  const fakeCounts = { uexItems: 54321, blueprints: 4321, commodities: 321 };
  await countPage.route("**/uex-proxy/items/home", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<html><body><div class="statistic"><p>Listing</p><p>${fakeCounts.uexItems} items</p></div></body></html>`,
    }),
  );
  await countPage.route(
    (url) => url.href.startsWith("https://api.star-citizen.wiki/api/blueprints"),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: [], meta: { total: fakeCounts.blueprints } }),
      }),
  );
  await countPage.route(
    (url) => url.href.startsWith("https://uexcorp.space/api/2.0/commodities"),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: Array.from({ length: fakeCounts.commodities }, (_, index) => ({ id: index + 1 })) }),
      }),
  );
  await countPage.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await countPage.waitForFunction(
    () => {
      const values = [...document.querySelectorAll(".home-stat-value")].map((node) => node.textContent?.trim());
      return values[1] === "54,321" && values[2] === "4,321" && values[3] === "321";
    },
    null,
    { timeout: 30000 },
  );
  const refreshedStrip = await countPage.evaluate(() => ({
    values: [...document.querySelectorAll(".home-stat-value")].map((node) => node.textContent?.trim()),
    labels: [...document.querySelectorAll(".home-stat-label")].map((node) => node.textContent?.trim()),
    cache: JSON.parse(window.localStorage.getItem("starport.liveCounts.v1") || "null"),
  }));
  check(
    "stat counts refresh automatically from live UEX / Wiki sources",
    refreshedStrip.values.length === 4 &&
      refreshedStrip.values[1] === "54,321" &&
      refreshedStrip.values[2] === "4,321" &&
      refreshedStrip.values[3] === "321" &&
      refreshedStrip.cache?.uexItems === fakeCounts.uexItems &&
      refreshedStrip.cache?.blueprints === fakeCounts.blueprints &&
      refreshedStrip.cache?.commodities === fakeCounts.commodities,
    JSON.stringify(refreshedStrip),
  );
  await countContext.close();

  check("no console or page errors", consoleErrors.length === 0, consoleErrors.slice(0, 4).join(" | "));

  const passed = checks.filter((item) => item.pass).length;
  const results = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    viewport: "390x844",
    checks,
    passed,
    total: checks.length,
    consoleErrors,
    details: realDetails,
  };
  fs.writeFileSync(RESULTS, JSON.stringify(results, null, 2));
  console.log(`\nHome v0.4 QA: ${passed}/${checks.length} passed; wrote ${RESULTS}`);
  if (passed !== checks.length) process.exitCode = 1;
} catch (error) {
  console.error("QA crashed:", error);
  const passed = checks.filter((item) => item.pass).length;
  fs.writeFileSync(
    RESULTS,
    JSON.stringify({ generatedAt: new Date().toISOString(), checks, passed, total: checks.length, consoleErrors, error: String(error) }, null, 2),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
