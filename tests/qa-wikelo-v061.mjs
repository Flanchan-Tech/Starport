import fs from "node:fs";
import { chromium } from "playwright-core";

const base = "http://127.0.0.1:5173";
const gameZh = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const L = (text) => gameZh[text] ?? text;
const results = [];
const runtimeErrors = [];
const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
});

function check(name, pass, detail = "") {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` :: ${detail}` : ""}`);
  if (!pass) process.exitCode = 1;
}
const norm = (value) => value.replace(/\s+/g, " ").trim();
const wikeloData = JSON.parse(fs.readFileSync("src/datasets/wikelo.json", "utf8"));

const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  try {
    localStorage.setItem("starport.language.v1", "zh-CN");
    localStorage.setItem("starport.data.auto.v1", "0");
    localStorage.setItem("starport.data.lastCheck.v1", String(Date.now()));
    localStorage.setItem(
      "starport.liveCounts.v1",
      JSON.stringify({ uexItems: 7938, blueprints: 1634, commodities: 209, fetchedAt: Date.now() }),
    );
  } catch {
    // ignore
  }
});
const page = await context.newPage();
page.on("pageerror", (error) => runtimeErrors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") runtimeErrors.push(message.text());
});

async function openWikelo() {
  await page.goto(`${base}/ships?view=wikelo`, { waitUntil: "networkidle" });
  await page.waitForSelector(".wikelo-card");
  await page.waitForTimeout(200);
}
async function tabLabels() {
  return (await page.locator(".ship-mode-switch .segmented-item").allInnerTexts()).map(norm);
}

// ---- Standard ship codex ----
await page.goto(`${base}/ships`, { waitUntil: "networkidle" });
await page.waitForSelector(".card-list .ship-card");
const normalTitle = norm(await page.locator(".page-title").innerText());
const normalIntro = norm(await page.locator(".intro-count").innerText());
const tabs = await tabLabels();
check("standard codex shows the non-Wikelo ship count", normalTitle === "飞船百科" && normalIntro.startsWith("250") && tabs[0].includes("250") && tabs[1].includes("76"), `${normalTitle} | ${normalIntro} | ${tabs.join(" / ")}`);
check("normal mode lists standard ships", (await page.locator(".card-list .ship-card").count()) >= 18);

await page.locator(".search-box input").fill("Wikelo");
await page.waitForTimeout(250);
check("Wikelo ships are absent from the normal ship search", (await page.locator(".empty-state").count()) > 0 && (await page.locator(".card-list .ship-card").count()) === 0, norm(await page.locator(".page").innerText()).slice(0, 120));
await page.locator(".clear-btn").click();
await page.waitForTimeout(200);

// ---- Wikelo tab ----
await page.locator(".ship-mode-switch .segmented-item").nth(1).click();
await page.waitForURL((url) => url.searchParams.get("view") === "wikelo");
await page.waitForSelector(".wikelo-card");
const wikeloTitle = norm(await page.locator(".page-title").innerText());
const wikeloIntro = norm(await page.locator(".intro-count").innerText());
check("Wikelo tab switches title, count and URL", wikeloTitle === "维克洛图鉴" && wikeloIntro.startsWith("76") && page.url().includes("view=wikelo"), `${wikeloTitle} | ${wikeloIntro} | ${page.url()}`);
const cards = await page.locator(".wikelo-card").count();
const links = await page.locator(".wikelo-ship-link").count();
const baseLinks = await page.locator(".wikelo-ship-link", { hasText: "基础载具详情" }).count();
check("all 76 active exchanges are listed", cards === 76 && wikeloData.meta.entryCount === 76, String(cards));
check("47 vehicle exchanges expose detail links including 8 base fallbacks", links === 47 && baseLinks === 8, `${links} links, ${baseLinks} base`);
const chips = (await page.locator(".wikelo-catalog .chip-scroll .chip").allInnerTexts()).map(norm);
check("type filters show 47 vehicles, 24 equipment and 5 favors", chips.join(" | ").includes("载具 47") && chips.join(" | ").includes("武器 11") && chips.join(" | ").includes("护甲 10") && chips.join(" | ").includes("装备 3") && chips.join(" | ").includes("恩惠 / 货币 5"), chips.join(" | "));
check("source credit is visible", norm(await page.locator(".wikelo-source").innerText()).includes("SeekND/Wikelo"));
await page.screenshot({ path: "docs/screenshots/wikelo-catalog-v061.png" });

// ---- Base fallback link: newer Wikelo Special -> base Pulse ----
await page.locator(".wikelo-catalog .search-box input").fill("Mirai Pulse");
await page.waitForTimeout(250);
const pulseCard = page.locator(".wikelo-card").filter({ hasText: L("Mirai Pulse Wikelo Special") }).first();
check("search finds a newer special without independent ship data", (await pulseCard.count()) === 1 && norm(await pulseCard.innerText()).includes("基础载具详情"), norm(await pulseCard.innerText()).slice(0, 100));
await pulseCard.locator(".wikelo-ship-link").click();
await page.waitForURL((url) => url.pathname.startsWith("/ships/"));
await page.waitForSelector(".ship-detail-page h1");
const pulseTitle = norm(await page.locator(".ship-detail-page h1").innerText());
check("base fallback link opens the base vehicle detail", pulseTitle === L("Pulse") && !page.url().includes("view=wikelo"), `${pulseTitle} | ${page.url()}`);

// ---- Standard special variant link ----
await openWikelo();
await page.locator(".wikelo-catalog .search-box input").fill("MISC Fortune");
await page.waitForTimeout(250);
const fortuneCard = page.locator(".wikelo-card").filter({ hasText: L("MISC Fortune Wikelo Special") }).first();
await fortuneCard.locator(".wikelo-ship-link").click();
await page.waitForURL((url) => url.pathname.startsWith("/ships/"));
await page.waitForSelector(".ship-detail-page h1");
const fortuneTitle = norm(await page.locator(".ship-detail-page h1").innerText());
check("special-link opens the dedicated Wikelo ship record", fortuneTitle === L("MISC Fortune Wikelo Special"), `${fortuneTitle} | ${page.url()}`);

// ---- Search, category filtering and empty state ----
await openWikelo();
await page.locator(".wikelo-catalog .search-box input").fill("Kopion");
await page.waitForTimeout(250);
const kopionCount = await page.locator(".wikelo-card").count();
check("search covers recipes/rewards (Kopion)", kopionCount > 0 && kopionCount < 76, String(kopionCount));
const firstCard = page.locator(".wikelo-card").first();
await firstCard.locator(".wikelo-recipe-link").click();
await page.waitForSelector(".sheet");
const sheetText = norm(await page.locator(".sheet").innerText());
check("exchange detail sheet shows rewards, materials and reputation", sheetText.includes("可兑换奖励") && sheetText.includes("所需材料") && sheetText.includes("声望"), sheetText.slice(0, 140));
await page.screenshot({ path: "docs/screenshots/wikelo-detail-v061.png" });
await page.locator(".sheet-close").click();
await page.waitForSelector(".sheet", { state: "detached" });
await page.locator(".wikelo-catalog .search-box .clear-btn").click();
await page.waitForTimeout(200);

const filterChip = (label) => page.locator(".wikelo-catalog .chip-scroll .chip").filter({ hasText: label }).first();
await filterChip("恩惠 / 货币").click();
await page.waitForTimeout(200);
const currencyCount = await page.locator(".wikelo-card").count();
const currencyText = norm(await page.locator(".wikelo-card").first().innerText());
check("currency filter lists the five favor exchanges", currencyCount === 5 && currencyText.includes(L("Wikelo Favor")), `${currencyCount} | ${currencyText.slice(0, 80)}`);
await filterChip("载具").click();
await page.waitForTimeout(200);
check("vehicle filter lists all 47 vehicle exchanges", (await page.locator(".wikelo-card").count()) === 47);
await filterChip("全部").click();
await page.waitForTimeout(200);
check("all filter returns to 76 exchanges", (await page.locator(".wikelo-card").count()) === 76);

await page.locator(".wikelo-catalog .search-box input").fill("no-such-exchange-xyz");
await page.waitForTimeout(250);
check("empty search state offers to clear filters", norm(await page.locator(".empty-state").innerText()).includes("没有找到匹配的兑换"));
await page.getByRole("button", { name: "清除全部筛选" }).click();
await page.waitForTimeout(250);
check("clearing filters restores all 76 exchanges", (await page.locator(".wikelo-card").count()) === 76 && (await page.locator(".wikelo-catalog .search-box input").inputValue()) === "");

// ---- English localization ----
const enContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await enContext.addInitScript(() => {
  try {
    localStorage.setItem("starport.language.v1", "en");
    localStorage.setItem("starport.data.auto.v1", "0");
  } catch {
    // ignore
  }
});
const enPage = await enContext.newPage();
await enPage.goto(`${base}/ships?view=wikelo`, { waitUntil: "networkidle" });
await enPage.waitForSelector(".wikelo-card");
const enAudit = await enPage.evaluate(() => {
  const text = document.body.innerText;
  const attrValues = [...document.querySelectorAll("[placeholder],[aria-label],[title],[alt]")].map(
    (element) =>
      `${element.getAttribute("placeholder") ?? ""} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""} ${element.getAttribute("alt") ?? ""}`,
  );
  return {
    textLeftovers: [...new Set(text.match(/[\u4e00-\u9fff][^\n]*/g) ?? [])].slice(0, 8),
    attrLeftovers: attrValues.filter((value) => /[\u4e00-\u9fff]/.test(value)).slice(0, 5),
  };
});
check("English Wikelo page has no untranslated UI text", enAudit.textLeftovers.length === 0, enAudit.textLeftovers.join(" | "));
check("English Wikelo page has no untranslated attributes", enAudit.attrLeftovers.length === 0, enAudit.attrLeftovers.join(" | "));
await enContext.close();

check("no JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 2).join(" | "));
console.log(`Wikelo QA: ${results.filter((item) => item.pass).length}/${results.length} passed; errors=${runtimeErrors.length}`);
fs.writeFileSync("docs/qa/wikelo-v061-results.json", JSON.stringify({ checks: results, errors: runtimeErrors }, null, 2));
await browser.close();
