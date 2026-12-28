import fs from "node:fs";
import { chromium } from "playwright-core";

const base = "http://127.0.0.1:5173";
const shots = "docs/screenshots";
const gameZh = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const L = (text) => gameZh[text] ?? text;
const results = [];
const runtimeErrors = [];
const blueprints = JSON.parse(fs.readFileSync("src/datasets/blueprints.json", "utf8"));
const byName = (name) => blueprints.find((item) => item.name === name);
const p4 = byName("P4-AR Rifle");
const corbel = byName("Corbel Core Crush");
const clearcut = byName("Clearcut Module");
const aztalan = byName("Aztalan Legs");
const greatsword = byName("10-Series Greatsword Cannon");
const bolide = byName("Bolide");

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

async function go(blueprint) {
  await page.goto(`${base}/craft?blueprint=${blueprint.id}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".craft-card");
  await page.waitForTimeout(180);
}
const overall = async () => norm(await page.locator(".craft-overall b").innerText());
const stat = async (label) => norm(await page.locator(".craft-stat").filter({ hasText: label }).innerText());
const sliders = async () =>
  page.locator("input[type=range]").evaluateAll((elements) => elements.map((element) => ({ label: element.getAttribute("aria-label"), value: element.value, min: element.min })));

async function setRange(label, value) {
  const input = page.locator(`input[type=range][aria-label="${label} 品质"]`);
  await input.evaluate((element, next) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(element, String(next));
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
  await page.waitForTimeout(180);
}

await page.goto(`${base}/craft?blueprint=${p4.id}`, { waitUntil: "networkidle" });
await page.waitForSelector(".craft-card");
check("P4-AR fabricator page opens from the blueprint query", norm(await page.locator(".craft-title").innerText()) === L("P4-AR Rifle"));
check("default quality is Q500 and derived DPS is 162.0", (await overall()) === "Q500" && (await stat("衍生 DPS")).includes("162.0 DPS"));
check("armor-less base values are shown for weapon damage, rate and DPS", (await stat("武器伤害")).includes("12.0") && (await stat("射速")).includes("810 RPM"));

await page.getByRole("button", { name: "1000", exact: true }).click();
await page.waitForTimeout(220);
const allMax = await sliders();
check("preset 1000 moves every slot to Q1000", allMax.every((item) => item.value === "1000"));
check("perfect materials reproduce the reference values", (await overall()) === "Q1000" && (await stat("武器伤害")).includes("12.9") && (await stat("射速")).includes("907 RPM") && (await stat("衍生 DPS")).includes("195.0 DPS"), await stat("衍生 DPS"));
check("recoil factors multiply across the two slots", (await stat("后坐力平滑度")).includes("64.0%"), await stat("后坐力平滑度"));
await page.screenshot({ path: `${shots}/craft-p4ar-v06.png` });

await page.getByRole("button", { name: "500", exact: true }).click();
await setRange("Iron", 1000);
const mixed = await sliders();
const mixedDps = await stat("衍生 DPS");
const mixedRecoil = await stat("后坐力平滑度");
check("single-slot quality changes only its own stats", mixed.find((item) => item.label.startsWith("Iron"))?.value === "1000" && mixedDps.includes("195.0 DPS") && mixedRecoil.includes("100.0%") && !mixedRecoil.includes("64.0%"), `${JSON.stringify(mixed.map((item) => item.value))} | ${mixedDps}`);
check("overall quality is weighted by material amount (Q625)", (await overall()) === "Q625", await overall());

await page.getByRole("button", { name: "增加批量" }).click();
await page.getByRole("button", { name: "增加批量" }).click();
const batchValue = norm(await page.locator(".craft-batch-row b").innerText());
const materialText = norm(await page.locator(".craft-slot").filter({ hasText: L("Aluminum") }).innerText());
check("batch quantity scales material totals without changing quality", batchValue === "3" && materialText.includes("0.04 SCU × 3 = 0.12 SCU") && (await overall()) === "Q625", materialText);

// Corbel: API curves include slightly asymmetric ramps, normalised to Q500 neutral.
await go(corbel);
const mitigation = await stat("伤害减免");
const maxTemp = await stat("最高温度");
check("asymmetric ramps are normalised to 0% at Q500", mitigation.includes("0.0%") && !mitigation.includes("-2.5%"), mitigation);
check("armor temperature base values come from item data", maxTemp.includes("°C") && !maxTemp.includes("基准未映射"), maxTemp);

// Quality floors.
await go(clearcut);
await page.getByRole("button", { name: "500", exact: true }).click();
await page.waitForTimeout(200);
const floors = await sliders();
check("presets cannot go below the recipe's minimum quality", floors.every((item) => item.value === "800" && item.min === "800") && (await overall()) === "Q800", JSON.stringify(floors));
check("blueprints without stat ramps say so", norm(await page.locator(".craft-card").filter({ hasText: "属性预览" }).innerText()).includes("这张蓝图没有受原材料品质影响的属性"));

// Ship weapon base stats.
await go(greatsword);
const shipGunStats = norm(await page.locator(".craft-card").filter({ hasText: "属性预览" }).innerText());
check("ship-gun base stats are shown", shipGunStats.includes("157.7") && shipGunStats.includes("656.9 DPS"), shipGunStats.slice(0, 220));

// Additive power-pip ramps are flagged explicitly because the source has no amounts.
await go(bolide);
const additive = norm(await page.locator(".craft-stat-additive").innerText());
check("additive power-pip ramps are flagged as unmodelled", additive.includes("电力输出段数") && additive.includes("未计入模拟"), additive);

// Complex grouped-slot recipe.
await go(aztalan);
check("grouped-slot blueprint explains the quality simulation gap", norm(await page.locator(".page").innerText()).includes("组合槽位暂不支持品质模拟"));

// Blueprint picker.
await page.goto(`${base}/craft`, { waitUntil: "networkidle" });
await page.waitForSelector(".sheet .craft-pick-row");
const initialRows = await page.locator(".sheet .craft-pick-row").count();
check("picker opens automatically with the first 60 blueprints", initialRows === 60, String(initialRows));
await page.locator(".sheet .sheet-search input").fill("P4-AR");
await page.waitForTimeout(200);
const filteredRows = await page.locator(".sheet .craft-pick-row").allInnerTexts();
check("picker search finds P4-AR blueprints", filteredRows.some((text) => text.includes(L("P4-AR Rifle"))), `${filteredRows.length} rows`);
await page.locator(".sheet .craft-pick-row b").filter({ hasText: new RegExp(`^${L("P4-AR Rifle").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first().click();
await page.waitForURL((url) => url.searchParams.get("blueprint") === p4.id);
await page.waitForSelector(".craft-title");
check("choosing a blueprint updates the page", norm(await page.locator(".craft-title").innerText()) === L("P4-AR Rifle"));

// English localization in a fresh context.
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
await enPage.goto(`${base}/craft?blueprint=${p4.id}`, { waitUntil: "networkidle" });
await enPage.waitForSelector(".craft-card");
const enHan = await enPage.evaluate(() => document.body.innerText.match(/[\u4e00-\u9fff][^\n]*/g) || []);
check("English crafting page has no untranslated Chinese", enHan.length === 0, enHan.slice(0, 3).join(" | "));
await enContext.close();

check("no JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 2).join(" | "));
console.log(`Crafting QA: ${results.filter((item) => item.pass).length}/${results.length} passed; errors=${runtimeErrors.length}`);
fs.writeFileSync("docs/qa/craft-v06-results.json", JSON.stringify({ checks: results, errors: runtimeErrors }, null, 2));
await browser.close();
