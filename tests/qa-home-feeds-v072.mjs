import fs from "node:fs";
import { chromium } from "playwright-core";

const BASE = "http://127.0.0.1:5173";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const results = [];
const errors = [];
const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const browser = await chromium.launch({ executablePath: EDGE, headless: true });

function check(name, pass, detail = "") {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? " :: " + String(detail).slice(0, 300) : ""}`);
  if (!pass) process.exitCode = 1;
}

const roadmapFixture = {
  data: {
    name: "Release View",
    description:
      "Live Version: 5.0 ([more info](https://robertsspaceindustries.com/comm-link/Patch-Notes/21486-Star-Citizen-Alpha-50)) ▪ Latest Roadmap Roundup: 12/16/2026 ([more info](https://robertsspaceindustries.com/spectrum/community/SC/forum/3/thread/roadmap-roundup-december-16-2026))",
    last_updated: 1797609428,
    releases: [
      { name: "5.0", description: "Q4 2026", status: "Released", released: 0, cards: [] },
      {
        name: "5.1",
        description: "Q1 2027",
        status: "Tentative",
        released: 0,
        cards: [
          { name: "Nyx II", status: "Tentative" },
          { name: "ASD Shotgun", status: "Tentative" },
          { name: "Science Guild Mission Pack", status: "Tentative" },
          { name: "Extra feature", status: "Tentative" },
        ],
      },
      { name: "Star Citizen 1.0", description: null, status: "Tentative", released: 0, cards: [{ name: "Mercenary Guild", status: "Tentative" }] },
    ],
  },
};

const campaignFixture = {
  data: [
    { funds: "1099141069.26", fans: 6803201, fleet: 6803201, timestamp: "2026-12-25T04:00:22.000000Z" },
    { funds: "1098574091.60", fans: 6802099, fleet: 6802099, timestamp: "2026-12-24T04:00:34.000000Z" },
  ],
};

async function openHome(language, feedMode = "ok") {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await context.addInitScript((lang) => {
    try {
      localStorage.setItem("starport.language.v1", lang);
      localStorage.setItem("starport.data.auto.v1", "0");
      localStorage.setItem("starport.data.lastCheck.v1", String(Date.now()));
      localStorage.setItem(
        "starport.liveCounts.v1",
        JSON.stringify({ uexItems: 7938, blueprints: 1634, commodities: 209, fetchedAt: Date.now() }),
      );
    } catch {
      // ignore
    }
  }, language);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error" && feedMode === "ok") errors.push(message.text());
  });
  const status = feedMode === "ok" ? 200 : 500;
  await page.route("**/rsi-proxy/api/roadmap/v1/boards/1", (route) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: feedMode === "ok" ? JSON.stringify(roadmapFixture) : JSON.stringify({ error: "fixture failure" }),
    }),
  );
  await page.route(
    (url) => url.hostname === "api.star-citizen.wiki" && url.pathname.endsWith("/api/stats"),
    (route) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: feedMode === "ok" ? JSON.stringify(campaignFixture) : JSON.stringify({ error: "fixture failure" }),
      }),
  );
  if (feedMode !== "ok") {
    await page.route(
      (url) => url.hostname === "api.allorigins.win",
      (route) => route.fulfill({ status: 500, contentType: "text/plain", body: "fixture relay failure" }),
    );
  }
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  if (feedMode === "ok") {
    await page.waitForSelector(".roadmap-next-name", { timeout: 30000 });
    await page.waitForSelector(".campaign-stats b", { timeout: 30000 });
  } else {
    await page.waitForSelector(".roadmap-placeholder", { timeout: 20000 });
    await page.waitForSelector(".campaign-placeholder", { timeout: 20000 });
  }
  return { context, page };
}

// ---------- Chinese fixture rendering ----------
const zh = await openHome("zh-CN");
const zhRoadmap = norm(await zh.page.locator("#home-roadmap").innerText());
const zhCampaign = norm(await zh.page.locator("#home-campaign").innerText());
check("home has six sections and no desktop promo", (await zh.page.locator(".home-body > section").count()) === 6 && (await zh.page.locator("#home-desktop, .home-body .desktop-card").count()) === 0);
check(
  "roadmap renders live version, next release, features and later release",
  zhRoadmap.includes("LIVE 5.0") &&
    zhRoadmap.includes("下一版本 5.1") &&
    zhRoadmap.includes("Q1 2027") &&
    zhRoadmap.includes("4 项计划特性") &&
    zhRoadmap.includes("尼克斯 II") &&
    zhRoadmap.includes("ASD Shotgun") &&
    zhRoadmap.includes("Science Guild Mission Pack") &&
    zhRoadmap.includes("还有 1 项计划特性") &&
    zhRoadmap.includes("Star Citizen 1.0") &&
    zhRoadmap.includes("1 项计划特性") &&
    zhRoadmap.includes("路线图更新于 2026/12/18") &&
    zhRoadmap.includes("Roadmap Roundup · 12/16/2026"),
  zhRoadmap.slice(0, 450),
);
check(
  "roadmap roundup link uses the URL parsed from the official board description",
  (await zh.page.locator("#home-roadmap .roadmap-foot a").getAttribute("href")) ===
    "https://robertsspaceindustries.com/spectrum/community/SC/forum/3/thread/roadmap-roundup-december-16-2026",
);
check(
  "campaign renders total, next $100M milestone, progress, supporters and deltas",
  zhCampaign.includes("$1,099,141,069") &&
    zhCampaign.includes("下一里程碑") &&
    zhCampaign.includes("$1.1B") &&
    zhCampaign.includes("还差 $858,931") &&
    zhCampaign.includes("99.1%") &&
    zhCampaign.includes("6,803,201") &&
    zhCampaign.includes("+$567K") &&
    zhCampaign.includes("+1,102") &&
    zhCampaign.includes("上次统计 2026/12/24") &&
    (await zh.page.locator("#home-campaign .campaign-progress").getAttribute("aria-valuenow")) === "99.1",
  zhCampaign.slice(0, 420),
);
check(
  "feed caches are persisted for offline use",
  Boolean(await zh.page.evaluate(() => localStorage.getItem("starport.rsi.roadmap.v1"))) &&
    Boolean(await zh.page.evaluate(() => localStorage.getItem("starport.campaign.v1"))),
);
const me = await zh.page.evaluate(() => {
  history.pushState({}, "", "/me");
  window.dispatchEvent(new PopStateEvent("popstate"));
  return true;
});
await zh.page.waitForSelector(".desktop-card", { timeout: 10000 });
check("Me still owns the desktop preview section", me && (await zh.page.locator(".desktop-card").count()) === 1 && (await zh.page.locator("body").innerText()).includes("桌面端预告"));
await zh.context.close();

// ---------- English and Japanese chrome ----------
const en = await openHome("en");
const enRoadmap = norm(await en.page.locator("#home-roadmap").innerText());
const enCampaign = norm(await en.page.locator("#home-campaign").innerText());
check(
  "English home translates roadmap chrome and keeps feature names",
  enRoadmap.includes("Development Roadmap") &&
    enRoadmap.toLowerCase().includes("next release") &&
    enRoadmap.includes("Tentative") &&
    enRoadmap.includes("planned features") &&
    enRoadmap.includes("Roadmap updated 2026/12/18") &&
    !/[\u4e00-\u9fff]/.test(enRoadmap),
  enRoadmap.slice(0, 350),
);
check(
  "English home translates crowdfunding chrome",
  enCampaign.includes("Crowdfunding Milestones") &&
    enCampaign.includes("Total raised") &&
    enCampaign.includes("Next milestone") &&
    enCampaign.includes("Remaining") &&
    enCampaign.includes("Backers") &&
    !/[\u4e00-\u9fff]/.test(enCampaign),
  enCampaign.slice(0, 350),
);
await en.context.close();

const ja = await openHome("ja");
const jaRoadmap = norm(await ja.page.locator("#home-roadmap").innerText());
const jaCampaign = norm(await ja.page.locator("#home-campaign").innerText());
check(
  "Japanese home translates roadmap and crowdfunding chrome",
  jaRoadmap.includes("開発ロードマップ") &&
    jaRoadmap.includes("次のバージョン 5.1") &&
    jaCampaign.includes("クラウドファンディングのマイルストーン") &&
    jaCampaign.includes("支援者") &&
    jaCampaign.includes("残り"),
  `${jaRoadmap.slice(0, 130)} | ${jaCampaign.slice(0, 130)}`,
);
await ja.context.close();

// ---------- Failure fallbacks ----------
const fallback = await openHome("zh-CN", "fail");
const fallbackText = norm(await fallback.page.locator("#home-roadmap").innerText()) + " | " + norm(await fallback.page.locator("#home-campaign").innerText());
check(
  "failed feeds show retry-friendly placeholders without blanking home",
  fallbackText.includes("官方路线图暂时无法读取") && fallbackText.includes("众筹统计暂时无法读取") && (await fallback.page.locator(".home-body > section").count()) === 6,
  fallbackText.slice(0, 280),
);
await fallback.context.close();

check("no JavaScript errors were logged", errors.length === 0, errors.slice(0, 3).join(" | "));
const passed = results.filter((item) => item.pass).length;
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync(
  "docs/qa/home-feeds-v072-results.json",
  JSON.stringify({ generatedAt: new Date().toISOString(), checks: results, errors }, null, 2),
);
console.log(`Home feeds QA: ${passed}/${results.length} passed; errors=${errors.length}`);
await browser.close();
