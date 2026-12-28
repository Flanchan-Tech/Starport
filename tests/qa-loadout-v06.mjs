import fs from "node:fs";
import { chromium } from "playwright-core";

const base = "http://127.0.0.1:5173";
const shots = "docs/screenshots";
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

async function makeContext(language = "zh-CN") {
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
  return context;
}

const ships = JSON.parse(fs.readFileSync("src/datasets/ships.json", "utf8"));
const avenger = ships.find((ship) => ship.name === "Avenger Titan");
const gladius = ships.find((ship) => ship.name === "Gladius");
const context = await makeContext("zh-CN");
const page = await context.newPage();
page.on("pageerror", (error) => runtimeErrors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") runtimeErrors.push(message.text());
});

const norm = (value) => value.replace(/\s+/g, " ").trim();
async function closeSheet() {
  if (await page.locator(".sheet-close").count()) {
    await page.locator(".sheet-close").click();
    await page.waitForSelector(".sheet", { state: "detached" });
  }
}
async function openSheet(button) {
  await page.locator(button).click();
  await page.waitForSelector(".sheet");
}

await page.goto(base, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.removeItem("starport.loadouts.v1"));

await page.goto(`${base}/calculator?ship=${avenger.id}`, { waitUntil: "networkidle" });
await page.waitForSelector(".calc-metrics");
const toolbar = await page.locator(".loadout-toolbar").innerText();
check("loadout toolbar has name, save and all actions", toolbar.includes("我的方案") && toolbar.includes("分享 / 导入") && toolbar.includes("购物清单") && toolbar.includes("舰船百科"), norm(toolbar));
check("loadout name field is present", (await page.locator("#loadout-name-input").getAttribute("placeholder"))?.includes("方案名称"));

const stockShield = norm(await page.locator("#calc-shields .loadout-row").first().innerText());
await page.locator("#calc-shields .loadout-row").first().click();
await page.waitForSelector(".sheet .option-row");
await page.locator(".sheet .option-row:not(.is-empty-option)").nth(1).click();
await page.waitForSelector(".sheet", { state: "detached" });
const changedShield = norm(await page.locator("#calc-shields .loadout-row").first().innerText());
check("selecting a different shield changes the loadout", changedShield !== stockShield, changedShield);
const shoppingBadge = norm(await page.locator("#open-shopping").innerText());
check("shopping list badge counts the new part", /1/.test(shoppingBadge), shoppingBadge);

await openSheet("#open-shopping");
const shoppingText = norm(await page.locator(".sheet").innerText());
check("shopping list shows a diff against stock", shoppingText.includes("护盾发生器") && shoppingText.includes("×1") && shoppingText.includes("复制清单"), shoppingText.slice(0, 120));
await page.screenshot({ path: `${shots}/loadout-shopping-v06.png` });
await closeSheet();

await page.locator("#loadout-name-input").fill("满配 PVP 测试");
await page.locator("#loadout-save-btn").click();
await page.waitForTimeout(350);
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("starport.loadouts.v1") || "[]"));
check("custom loadout name is saved", saved.length === 1 && saved[0]?.name === "满配 PVP 测试", JSON.stringify(saved.map((item) => item.name)));
await page.screenshot({ path: `${shots}/loadout-toolbar-v06.png` });

const changedMetrics = norm(await page.locator(".calc-metrics").innerText());
await openSheet("#open-loadouts");
const loadoutsText = norm(await page.locator(".sheet").innerText());
check("my loadouts lists the saved scheme with ship and DPS", loadoutsText.includes("满配 PVP 测试") && loadoutsText.includes(L("Avenger Titan")) && /DPS/.test(loadoutsText), loadoutsText.slice(0, 120));
await page.locator(".saved-loadout-open").first().click();
await page.waitForSelector(".sheet", { state: "detached" });
check("loading a scheme restores its name and metrics", (await page.locator("#loadout-name-input").inputValue()) === "满配 PVP 测试" && norm(await page.locator(".calc-metrics").innerText()) === changedMetrics);
await page.screenshot({ path: `${shots}/loadout-manager-v06.png` });

await page.locator("#reset-stock").click();
await page.waitForTimeout(250);
check("restore stock clears the edit and disabled the restore button", await page.locator("#reset-stock").isDisabled() && norm(await page.locator("#calc-shields .loadout-row").first().innerText()) === stockShield);
await openSheet("#open-loadouts");
await page.locator(".saved-loadout-open").first().click();
await page.waitForSelector(".sheet", { state: "detached" });
check("loading after reset re-applies the saved shield", norm(await page.locator("#calc-shields .loadout-row").first().innerText()) === changedShield);

await openSheet("#open-share");
const code = await page.locator(".share-code[readonly]").inputValue();
check("share code is generated with the SP1 prefix", code.startsWith("SP1:") && code.length > 80, `${code.slice(0, 28)} (${code.length} chars)`);
check("share code field has an accessible label", (await page.locator(".share-code[readonly]").getAttribute("aria-label")) === "当前方案的分享码");
await closeSheet();

await openSheet("#open-share");
await page.locator(".share-code-input").fill("not-a-share-code");
await page.locator("#import-share-code").click();
await page.waitForTimeout(250);
check("invalid share code reports an error without closing the sheet", (await page.locator(".toast").innerText()).includes("分享码无效或已损坏") && (await page.locator(".sheet").count()) === 1);
await closeSheet();

await page.goto(`${base}/calculator?ship=${gladius.id}`, { waitUntil: "networkidle" });
await page.waitForSelector(".calc-metrics");
await openSheet("#open-share");
await page.locator(".share-code-input").fill(code);
await page.locator("#import-share-code").click();
await page.waitForURL((url) => url.searchParams.get("ship") === avenger.id, { timeout: 5000 });
await page.waitForTimeout(500);
check("importing a share code switches ship and applies the loadout", norm(await page.locator(".ship-select").innerText()).includes(L("Avenger Titan")) && (await page.locator("#loadout-name-input").inputValue()) === "满配 PVP 测试" && norm(await page.locator("#calc-shields .loadout-row").first().innerText()) === changedShield, norm(await page.locator(".ship-select").innerText()).slice(0, 80));

await openSheet("#open-loadouts");
await page.locator(".saved-loadout-delete").first().click();
await page.waitForTimeout(300);
const afterDelete = await page.evaluate(() => JSON.parse(localStorage.getItem("starport.loadouts.v1") || "[]"));
check("deleting a saved scheme removes it from storage", afterDelete.length === 0, JSON.stringify(afterDelete));
await closeSheet();

// Attribute translation on textareas used by the share sheet.
const enContext = await makeContext("en");
const enPage = await enContext.newPage();
await enPage.goto(`${base}/calculator?ship=${avenger.id}`, { waitUntil: "domcontentloaded" });
await enPage.waitForSelector(".loadout-toolbar");
await enPage.locator("#open-share").click();
await enPage.waitForSelector(".sheet");
const enAttrs = await enPage.evaluate(() =>
  [...document.querySelectorAll(".sheet textarea")].map((element) => ({
    label: element.getAttribute("aria-label"),
    placeholder: element.getAttribute("placeholder"),
  })),
);
check("English share textarea labels and placeholders are translated", enAttrs.every((item) => !/[\u4e00-\u9fff]/.test(`${item.label ?? ""} ${item.placeholder ?? ""}`)), JSON.stringify(enAttrs));
await enContext.close();

check("no JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 2).join(" | "));
console.log(`Loadout manager QA: ${results.filter((item) => item.pass).length}/${results.length} passed; errors=${runtimeErrors.length}`);
fs.writeFileSync("docs/qa/loadout-v06-results.json", JSON.stringify({ checks: results, errors: runtimeErrors }, null, 2));
await browser.close();
