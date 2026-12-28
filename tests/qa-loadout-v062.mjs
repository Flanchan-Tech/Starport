import fs from "node:fs";
import { chromium } from "playwright-core";

const base = "http://127.0.0.1:5173";
const AVENGER = "97648869-5fa5-42da-b804-4d9314289539";
const ASGARD = "8ffde65b-ee9b-4a50-b386-3111175736b2";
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

const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  try {
    localStorage.setItem("starport.language.v1", "zh-CN");
    localStorage.setItem("starport.data.auto.v1", "0");
    localStorage.removeItem("starport.loadouts.v1");
  } catch {
    // ignore
  }
});
const page = await context.newPage();
page.on("pageerror", (error) => runtimeErrors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") runtimeErrors.push(message.text());
});

async function openShip(id) {
  await page.goto(`${base}/calculator?ship=${id}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".power-panel");
  await page.waitForTimeout(550);
}
const panelText = async () => norm(await page.locator("#calc-state .power-panel").innerText());
const metricText = async () => norm(await page.locator(".calc-metrics").innerText());
const dpsText = async () => norm(await page.locator(".dps-panel").innerText());
const powerRow = (name) => page.locator(".power-row").filter({ hasText: name }).first();
const powerSwitch = (name) => page.getByRole("switch", { name: `${name} 系统开关` });

// ---- Power plants: 2 in parallel ×0.6 (Asgard 2×20 -> 24), one off -> 20 ----
await openShip(ASGARD);
let panel = await panelText();
check(
  "two power plants derate to 0.6 each (Asgard 24 segments)",
  panel.includes("2 台并联 ×0.6 · 合计 24 段") && panel.includes("24 / 24"),
  panel.slice(0, 260),
);
const plants = page.locator(".power-source-chips .power-item-chip");
check("each installed power plant has a switch chip", (await plants.count()) === 2, await plants.allInnerTexts());
await plants.first().click();
await page.waitForTimeout(400);
panel = await panelText();
check(
  "switching one plant off shows a single plant and 20 segments",
  panel.includes("单台动力 · 合计 20 段") && !panel.includes("2 台并联"),
  panel.slice(0, 240),
);
await plants.first().click();
await page.waitForTimeout(350);
check("power plant switch restores the pair", (await panelText()).includes("2 台并联 ×0.6 · 合计 24 段"));
await plants.nth(0).click();
await plants.nth(1).click();
await page.waitForTimeout(450);
check(
  "turning every plant off reports no power and 0 segments",
  (await panelText()).includes("全部关闭 · 0 段供电") && (await panelText()).includes("无供电：动力装置已全部关闭或空置。"),
  (await panelText()).slice(0, 220),
);
await plants.nth(0).click();
await plants.nth(1).click();
await page.waitForTimeout(450);

// ---- System switches, individual items and SCM/NAV ----
await openShip(AVENGER);
check("Avenger starts in SCM with stock DPS", (await dpsText()).includes("4,593"));
await powerSwitch("武器").click();
await page.waitForTimeout(350);
check(
  "weapon system switch off zeroes DPS and missiles",
  (await dpsText()).includes("0") && (await dpsText()).includes("0") && (await panelText()).includes("武器 已关闭"),
  (await dpsText()).slice(0, 140),
);
await powerSwitch("武器").click();
await page.waitForTimeout(300);
check("weapon system switch restores stock DPS", (await dpsText()).includes("4,593"));

await powerSwitch("护盾").click();
await page.waitForTimeout(350);
check(
  "shield system switch off removes shield HP and labels it offline",
  (await metricText()).includes("护盾离线") && !(await metricText()).includes("5,250") && (await panelText()).includes("护盾 已关闭"),
  (await metricText()).slice(0, 100),
);
await powerSwitch("护盾").click();
await page.waitForTimeout(300);

const shieldChips = powerRow("护盾").locator(".power-item-chip");
check("two shield generators expose individual switches", (await shieldChips.count()) === 2, await shieldChips.allInnerTexts());
await shieldChips.first().click();
await page.waitForTimeout(350);
check(
  "individual shield switch halves shield HP while master stays on",
  (await metricText()).includes("2,625") && (await metricText()).includes("回复 554 / 秒") && (await powerSwitch("护盾").getAttribute("aria-checked")) === "true",
  (await metricText()).slice(0, 90),
);
await powerSwitch("护盾").click();
await page.waitForTimeout(350);
check("master switch off shows both shield generators off", (await powerSwitch("护盾").getAttribute("aria-checked")) === "false");
await powerSwitch("护盾").click();
await page.waitForTimeout(350);
check("master switch on restores both shield generators", (await metricText()).includes("5,250") && (await metricText()).includes("回复 1,108 / 秒"));

await powerSwitch("冷却器").click();
await page.waitForTimeout(350);
check(
  "cooler system switch off shows zero cooling",
  (await panelText()).includes("冷却器 已关闭") && norm(await page.locator(".thermal-block").innerText()).includes("有效 0.0"),
  norm(await page.locator(".thermal-block").innerText()).slice(0, 100),
);
await powerSwitch("冷却器").click();
await page.waitForTimeout(300);
await powerSwitch("生命维持").click();
await page.waitForTimeout(350);
check("life support switch off marks the system off", (await powerRow("生命维持").innerText()).includes("已关闭"));
await powerSwitch("生命维持").click();
await page.waitForTimeout(300);

const navTab = page.locator(".power-mode-switch .segmented-item").nth(1);
await navTab.click();
await page.waitForTimeout(450);
panel = await panelText();
check(
  "NAV mode makes weapons and shields unavailable but powers the quantum drive",
  (await norm(await page.locator(".power-mode-switch .segmented-item.active").innerText())) === "NAV 模式" &&
    (await dpsText()).includes("0") &&
    (await metricText()).includes("护盾离线") &&
    panel.includes("量子引擎 在线"),
  panel.slice(0, 380),
);
check("NAV mode does not show a weapon under-power warning", !panel.includes("武器供电不足"));
await page.locator(".power-mode-switch .segmented-item").nth(0).click();
await page.waitForTimeout(450);
check(
  "SCM mode restores weapons and shields",
  (await dpsText()).includes("4,593") && (await metricText()).includes("5,250") && (await page.locator(".power-mode-switch .segmented-item.active").innerText()).includes("SCM"),
);

// ---- Empty component ----
await page.locator("#calc-shields .loadout-row").first().click();
await page.waitForSelector(".sheet .is-empty-option");
check("component sheet includes an empty option", (await page.locator(".sheet .is-empty-option").count()) === 1);
await page.locator(".sheet .is-empty-option").click();
await page.waitForSelector(".sheet", { state: "detached" });
await page.waitForTimeout(400);
const emptyRow = norm(await page.locator("#calc-shields .loadout-row").first().innerText());
check(
  "emptying one shield slot leaves the other shield running",
  emptyRow.includes("空置") && (await metricText()).includes("2,625") && (await page.locator(".power-row").filter({ hasText: "护盾" }).first().locator(".power-item-chip").count()) === 0,
  emptyRow.slice(0, 120),
);
await page.locator("#calc-shields .loadout-row").first().click();
await page.waitForSelector(".sheet .option-row:not(.is-empty-option)");
await page.locator(".sheet .option-row:not(.is-empty-option)").first().click();
await page.waitForSelector(".sheet", { state: "detached" });
await page.waitForTimeout(350);
check("a replacement shield can be installed into an empty slot", !norm(await page.locator("#calc-shields .loadout-row").first().innerText()).includes("空置"));

// ---- Save/share round-trip: NAV + cooler off + empty shield ----
await powerSwitch("冷却器").click();
await page.waitForTimeout(300);
await page.locator("#calc-shields .loadout-row").first().click();
await page.waitForSelector(".sheet .is-empty-option");
await page.locator(".sheet .is-empty-option").click();
await page.waitForSelector(".sheet", { state: "detached" });
await page.waitForTimeout(300);
await page.locator(".power-mode-switch .segmented-item").nth(1).click();
await page.waitForTimeout(400);
await page.locator("#loadout-name-input").fill("开关与空置测试");
await page.locator("#loadout-save-btn").click();
await page.waitForTimeout(500);
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("starport.loadouts.v1") || "[]"));
check(
  "saved loadout stores mode, item switches and empty slot",
  saved[0]?.shipMode === "NAV" &&
    saved[0]?.disabled &&
    Object.values(saved[0].disabled).some(Boolean) &&
    Object.values(saved[0].components ?? {}).includes(""),
  JSON.stringify({ mode: saved[0]?.shipMode, disabled: saved[0]?.disabled, hasEmpty: Object.values(saved[0]?.components ?? {}).includes("") }),
);
await page.locator("#open-share").click();
await page.waitForSelector(".sheet .share-code[readonly]");
const share = await page.locator(".sheet .share-code[readonly]").inputValue();
await page.locator(".sheet-close").click();
await page.waitForSelector(".sheet", { state: "detached" });
await page.locator("#reset-stock").click();
await page.waitForTimeout(400);
await page.locator("#open-share").click();
await page.waitForSelector(".sheet");
await page.locator(".share-code-input").fill(share);
await page.locator("#import-share-code").click();
await page.waitForTimeout(900);
const importedRow = norm(await page.locator("#calc-shields .loadout-row").first().innerText());
check(
  "share import restores NAV, switch states and the empty slot",
  (await norm(await page.locator(".power-mode-switch .segmented-item.active").innerText())) === "NAV 模式" &&
    (await powerSwitch("冷却器").getAttribute("aria-checked")) === "false" &&
    importedRow.includes("空置"),
  `${await norm(await page.locator(".power-mode-switch .segmented-item.active").innerText())} | cooler=${await powerSwitch("冷却器").getAttribute("aria-checked")} | ${importedRow.slice(0, 80)}`,
);
await page.screenshot({ path: "docs/screenshots/loadout-modules-v062.png" });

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
await enPage.goto(`${base}/calculator?ship=${AVENGER}`, { waitUntil: "domcontentloaded" });
await enPage.waitForSelector(".power-panel");
const enAudit = await enPage.evaluate(() => {
  const text = document.body.innerText;
  const attrs = [...document.querySelectorAll("[placeholder],[aria-label],[title],[alt]")].map(
    (element) =>
      `${element.getAttribute("placeholder") ?? ""} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""} ${element.getAttribute("alt") ?? ""}`,
  );
  return {
    text: [...new Set(text.match(/[\u4e00-\u9fff][^\n]*/g) ?? [])].slice(0, 8),
    attrs: attrs.filter((value) => /[\u4e00-\u9fff]/.test(value)).slice(0, 5),
  };
});
check("English power controls have no untranslated UI text", enAudit.text.length === 0, enAudit.text.join(" | "));
check("English power controls have no untranslated attributes", enAudit.attrs.length === 0, enAudit.attrs.join(" | "));
await enContext.close();

check("no JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 2).join(" | "));
console.log(`Loadout power QA: ${results.filter((item) => item.pass).length}/${results.length} passed; errors=${runtimeErrors.length}`);
fs.writeFileSync("docs/qa/loadout-v062-results.json", JSON.stringify({ checks: results, errors: runtimeErrors }, null, 2));
await browser.close();
