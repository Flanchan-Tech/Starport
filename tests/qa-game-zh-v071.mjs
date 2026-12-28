import fs from "node:fs";
import { chromium } from "playwright-core";

const base = "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
});
const results = [];
const runtimeErrors = [];
const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const report = JSON.parse(fs.readFileSync("_research/game-zh-report.json", "utf8"));
const map = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const check = (name, pass, detail = "") => {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` :: ${detail}` : ""}`);
  if (!pass) process.exitCode = 1;
};

const makeContext = async (language, width = 390, height = 844) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await context.addInitScript((lang) => {
    try {
      localStorage.setItem("starport.language.v1", lang);
      localStorage.setItem("starport.data.auto.v1", "0");
    } catch {
      // ignore
    }
  }, language);
  const page = await context.newPage();
  page.on("pageerror", (error) => runtimeErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });
  return { context, page };
};
const bodyText = async (page) => norm(await page.locator("body").innerText());
const visit = async (page, path, wait = 900) => {
  await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(wait);
};

check("map has broad name coverage", report.mapCount >= 8500 && report.coverage.missions.title >= 430 && report.coverage.missions.description >= 120 && report.coverage.blueprints.name >= 1600 && report.coverage.commodities.name >= 185 && report.coverage.uexItems.name >= 6700 && report.coverage.tradeTerminals.label === 112, JSON.stringify({ mapCount: report.mapCount, coverage: report.coverage }));
check("key names map correctly", map["Stanton"] === "斯坦顿" && map["Agricium"] === "艾格瑞金属" && map["10-Series Greatsword Cannon"] === "10系 大剑 实弹加农炮" && map["Miles Eckhart"] === "迈尔斯·埃克哈特", JSON.stringify({ stanton: map["Stanton"], agricium: map["Agricium"], weapon: map["10-Series Greatsword Cannon"] }));

const zh = await makeContext("zh-CN");
const page = zh.page;
await visit(page, "/trade", 1300);
let text = await bodyText(page);
check("trade route path uses Chinese place names", text.includes("拉亚利-坎特韦尔研究站 → 舒宾采矿设施 SMCa-8 → 泰拉星门 → 拉亚利-坎特韦尔研究站"), (await page.locator(".trade-route h3").first().innerText()));
check("start-system selector uses Chinese", (await page.locator('select[aria-label="起点星系"] option').allInnerTexts()).includes("斯坦顿"), (await page.locator('select[aria-label="起点星系"] option').allInnerTexts()).join(" / "));

await visit(page, "/codex?tab=blueprints");
text = await bodyText(page);
check("blueprints use Chinese names and category labels", text.includes("10系 大剑 实弹加农炮") && text.includes("舰载枪炮") && text.includes("5CA“阿库拉”"), text.slice(520, 900));
check("placeholder blueprint is shown as unnamed instead of raw placeholder", text.includes("未命名条目") && !text.includes("PLACEHOLDER"), text.slice(0, 120));
await visit(page, "/codex?tab=blueprints&q=" + encodeURIComponent("大剑"));
check("blueprint search works with Chinese", (await bodyText(page)).includes("1 条结果") && (await bodyText(page)).includes("10系 大剑 实弹加农炮"));

await visit(page, "/codex?tab=missions&q=" + encodeURIComponent("闯入并窃取"));
text = await bodyText(page);
check("mission title, description and system are translated", text.includes("闯入并窃取") && text.includes("嘿。 九尾给自己惹了个小麻烦") && text.includes("斯坦顿"), text.slice(500, 1000));
await visit(page, "/codex?tab=missions&q=" + encodeURIComponent("迈尔斯"));
check("mission giver/titles use Chinese", (await bodyText(page)).includes("迈尔斯·埃克哈特") && (await bodyText(page)).includes("致命组合"));

await visit(page, "/search?q=" + encodeURIComponent("艾格瑞"));
text = await bodyText(page);
check("Chinese ore search finds UEX item and commodity", text.includes("艾格瑞金属") && text.includes("商品行情"), text.slice(0, 650));
await visit(page, "/search?q=" + encodeURIComponent("复仇者"));
check("Chinese ship search finds translated ship name", (await bodyText(page)).includes("复仇者 追猎") && (await bodyText(page)).includes("复仇者 泰坦"));

await visit(page, "/market");
check("market names use Chinese ore names", (await bodyText(page)).includes("奥索安皮革") && !(await bodyText(page)).includes("Osoian Hides"));
await visit(page, "/ships/6135a874-4cb1-4f49-9f29-5781e5991f2b");
text = await bodyText(page);
check("ship purchase locations are localized", text.includes("罗威尔 · 斯坦顿") && text.includes("18区 · 斯坦顿") && text.includes("起源跃动"), text.slice(0, 650));
await zh.context.close();

const tw = await makeContext("zh-TW");
await visit(tw.page, "/codex?tab=blueprints&q=" + encodeURIComponent("大劍"));
text = await bodyText(tw.page);
check("Traditional Chinese search (大劍) finds the localized blueprint", text.includes("10系 大劍 實彈加農炮") && text.includes("1 條結果"), text.slice(500, 900));
await visit(tw.page, "/trade", 1200);
check("Traditional Chinese trade locations are converted", (await tw.page.locator(".trade-route h3").first().innerText()).includes("研究站"), norm(await tw.page.locator(".trade-route h3").first().innerText()));
await tw.context.close();

const en = await makeContext("en");
await visit(en.page, "/codex?tab=blueprints&q=Greatsword");
text = await bodyText(en.page);
check("English UI keeps English blueprint names", text.includes("10-Series Greatsword Cannon") && !text.includes("大剑"), text.slice(500, 850));
await visit(en.page, "/trade", 1200);
check("English UI keeps English place names", (await en.page.locator(".trade-route h3").first().innerText()).includes("Rayari Cantwell"), norm(await en.page.locator(".trade-route h3").first().innerText()));
await en.context.close();

const ja = await makeContext("ja");
await visit(ja.page, "/codex?tab=blueprints&q=Greatsword");
check("Japanese UI keeps English game names with Japanese chrome", (await bodyText(ja.page)).includes("10-Series Greatsword Cannon") && (await bodyText(ja.page)).includes("設計図"), (await bodyText(ja.page)).slice(0, 500));
await ja.context.close();

// Language switching without reload should swap game names both ways. Use
// SPA navigation here: this test context's init script would otherwise restore
// zh-CN when a full page navigation reloads the document.
const switcher = await makeContext("zh-CN");
await visit(switcher.page, "/settings");
await switcher.page.locator(".language-option").filter({ hasText: "English" }).click();
await switcher.page.waitForTimeout(350);
const spaGo = async (target, wait = 900) => {
  await switcher.page.evaluate((path) => {
    history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, target);
  await switcher.page.waitForTimeout(wait);
};
await spaGo("/codex?tab=blueprints");
check("switching zh-CN -> English restores English game names", (await bodyText(switcher.page)).includes("10-Series Greatsword Cannon") && !(await bodyText(switcher.page)).includes("大剑"));
await spaGo("/settings");
await switcher.page.locator(".language-option").filter({ hasText: "简体中文" }).click();
await switcher.page.waitForTimeout(350);
await spaGo("/codex?tab=blueprints");
check("switching English -> zh-CN restores Chinese game names", (await bodyText(switcher.page)).includes("10系 大剑 实弹加农炮"));
await switcher.context.close();

for (const width of [375, 430]) {
  const sized = await makeContext("zh-CN", width, 844);
  for (const route of ["/codex?tab=blueprints", "/codex?tab=missions", "/ships", "/trade"]) {
    await visit(sized.page, route, 800);
    const info = await sized.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check(`no horizontal overflow at ${width}px on ${route}`, info.sw <= info.cw + 1, JSON.stringify(info));
  }
  await sized.context.close();
}
check("no JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 2).join(" | "));

console.log(`Game-data localization QA: ${results.filter((item) => item.pass).length}/${results.length} passed; errors=${runtimeErrors.length}`);
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync("docs/qa/game-zh-v071-results.json", JSON.stringify({ checks: results, errors: runtimeErrors }, null, 2));
await browser.close();
