import { chromium } from "playwright-core";
import fs from "node:fs";

const base = "http://127.0.0.1:5173";
const gameZh = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const L = (text) => gameZh[text] ?? text;
const AVENGER = "97648869-5fa5-42da-b804-4d9314289539";
const HERALD = "36726a9f-7e14-4942-bc4f-1a398b5bef6a";
const HORNET = "6759360c-8b2f-4a89-b7c6-82e94b873c1b";
const HULLB = "0d690d1a-9f57-4976-bff1-ec46bf039e75";
const JAVELIN = "05a4f566-36a4-495c-99a4-dbedc5105cb6";
const IDRIS = "f0caa993-4c6b-4402-8ef1-d91879060f3b";
const shots = "docs/screenshots";
const errors = [];
const results = [];
const log = (...args) => console.log(...args);

const browser = await chromium.launch({ executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
// Keep the QA run deterministic: no background GitHub/erkul requests and no stale
// runtime override left over from a previous session. The Settings test below still
// exercises the manual update check.
await context.addInitScript(() => {
  try {
    localStorage.setItem("starport.data.auto.v1", "0");
    localStorage.setItem("starport.data.lastCheck.v1", String(Date.now()));
    // This regression is about the calculator; keep the home stat strip from
    // issuing unrelated live-count requests so external outages do not add noise.
    localStorage.setItem(
      "starport.liveCounts.v1",
      JSON.stringify({ uexItems: 7938, blueprints: 1634, commodities: 209, fetchedAt: Date.now() }),
    );
  } catch {
    // ignore
  }
});
const page = await context.newPage();
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

const norm = (s) => s.replace(/\s+/g, " ").trim();
const metrics = async () => norm(await page.locator(".calc-metrics").innerText());
async function gotoCalc(ship) {
  await page.goto(`${base}/calculator?ship=${ship}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".calc-metrics");
  await page.waitForTimeout(250);
}
async function chooseFromSheet(text) {
  await page.locator(".sheet .option-row").filter({ hasText: L(text) }).first().click();
  await page.waitForSelector(".sheet", { state: "detached" });
}
function check(name, cond, detail = "") {
  results.push({ name, pass: !!cond, detail });
  log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
  if (!cond) process.exitCode = 1;
}

await page.goto(base, { waitUntil: "networkidle" });
await page.evaluate(() => {
  localStorage.removeItem("starport.loadouts.v1");
  localStorage.removeItem("starport.favorites.v1");
});

// ---------- Avenger Stalker: full component / rack / gun flow ----------
await gotoCalc(AVENGER);
const stock = await metrics();
log("AVENGER stock metrics:", stock);
const stockDps = norm(await page.locator(".dps-panel").innerText());
check("stock shield hp", stock.includes("5,250"));
check("stock shield regen", stock.includes("1,108"));
check("stock quantum range", stock.includes("61.2 Gm"));
check("stock power", stock.includes("14 / 14"));
check("stock cooling", stock.includes("27.2 / 19.1"));
check("stock radar aim", stock.includes("1,001 m") && stock.includes("3/5 电"));
check("stock flight", stock.includes("262 / 1,425"));
check("stock burst dps", stockDps.includes("4,593"));
check("stock sustained & alpha", stockDps.includes("2,750") && stockDps.includes("1,167"));
check("stock missile damage", stockDps.includes("15,386"));
await page.screenshot({ path: `${shots}/calculator.png` });

// New in v0.3: power allocation, cooling and the radar pip-to-meters ladder.
const stockState = norm(await page.locator("#calc-state .power-panel").innerText());
check("power panel renders budget and rows", stockState.includes("已用 14 / 14 段") && stockState.includes("武器") && stockState.includes("雷达"));
check(
  "radar ladder lists every pip step",
  ["2 电 949 m", "3 电 1,001 m", "4 电 1,053 m", "5 电 1,105 m"].every((entry) => stockState.includes(entry)),
  stockState.slice(0, 260),
);
check("cooling margin is shown", stockState.includes("27.2 / 19.1") && stockState.includes("余量 +8.1"));
check(
  "signature panel shows EM/IR/CS",
  stockState.includes("信号特征") &&
    stockState.includes("EM 10,468") &&
    stockState.includes("IR 6,389") &&
    stockState.includes("CS 截面 6,515 × 2,231 × 8,925"),
  stockState.slice(-320),
);
check(
  "radar detection sensitivities are shown",
  stockState.includes("探测灵敏度 IR 80% EM 80% CS 80%"),
  stockState.slice(-220),
);
await page.locator("#calc-state").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${shots}/calculator-power.png` });
await page.locator(".signature-block").screenshot({ path: `${shots}/calculator-signatures.png` });

await page.getByRole("button", { name: "雷达 减少一段供电" }).click();
await page.waitForTimeout(160);
const radarDown = await metrics();
check("radar power affects effective aim", radarDown.includes("949 m") && radarDown.includes("2/5 电"), radarDown);
await page.getByRole("button", { name: "雷达 增加一段供电" }).click();
await page.waitForTimeout(160);
check("radar power can be restored", (await metrics()).includes("1,001 m"));
await page.locator("#calc-state .power-auto-btn").click();
await page.waitForTimeout(160);
check("auto power restores the stock radar allocation", (await metrics()).includes("1,001 m"));

await page.getByRole("button", { name: "武器 减少一段供电" }).click();
await page.waitForTimeout(160);
const weaponDownDps = norm(await page.locator(".dps-panel").innerText());
const weaponDownState = norm(await page.locator("#calc-state .power-panel").innerText());
check(
  "weapon under-power scales DPS and warns",
  weaponDownDps.includes("3,445") && weaponDownState.includes("武器供电不足"),
  weaponDownState.slice(-180),
);
await page.locator("#calc-state .power-auto-btn").click();
await page.waitForTimeout(160);
check("auto power restores full DPS", norm(await page.locator(".dps-panel").innerText()).includes("4,593"));

// Shield
await page.locator("#calc-shields .loadout-row").first().click();
await page.waitForSelector(".sheet");
log("shield sheet:", norm(await page.locator(".sheet-subtitle").innerText()));
check("shield pool rendered", (await page.locator(".sheet .option-row").count()) > 5);
await chooseFromSheet("FR-66");
const shieldRow = norm(await page.locator("#calc-shields .loadout-row").first().innerText());
check("shield swapped", shieldRow.includes("FR-66"), shieldRow);
const afterShield = await metrics();
check("shield metric changed", afterShield !== stock, afterShield);

// Power plant
await page.locator("#calc-power .loadout-row").first().click();
await page.waitForSelector(".sheet");
await chooseFromSheet("Helios IP-10");
const powerRow = norm(await page.locator("#calc-power .loadout-row").first().innerText());
check("power swapped", powerRow.includes(L("Helios IP-10")), powerRow);

// Cooler
await page.locator("#calc-coolers .loadout-row").first().click();
await page.waitForSelector(".sheet");
await chooseFromSheet("Glacier");
const coolerRow = norm(await page.locator("#calc-coolers .loadout-row").first().innerText());
check("cooler swapped", coolerRow.includes(L("Glacier")), coolerRow);

// Quantum drive
await page.locator("#calc-quantum .loadout-row").first().click();
await page.waitForSelector(".sheet");
await chooseFromSheet("Atlas");
const quantumRow = norm(await page.locator("#calc-quantum .loadout-row").first().innerText());
check("quantum swapped", quantumRow.includes(L("Atlas")), quantumRow);

// Radar
await page.locator("#calc-radar .loadout-row").first().click();
await page.waitForSelector(".sheet");
await chooseFromSheet("V801-11");
const radarRow = norm(await page.locator("#calc-radar .loadout-row").first().innerText());
check("radar swapped", radarRow.includes("V801-11"), radarRow);

// Flight controller / engine
await page.locator("#calc-flight .loadout-list .loadout-row").first().click();
await page.waitForSelector(".sheet");
const flightSubtitle = norm(await page.locator(".sheet-subtitle").innerText());
const flightOptionCount = await page.locator(".sheet .option-row").count();
const flightOptions = await page.locator(".sheet .option-row .option-main > b").allInnerTexts();
log("flight options:", flightOptions.join(" | "), "|", flightSubtitle);
check(
  "flight has 3 modes plus an empty slot",
  flightOptionCount === 4 &&
    ["空置", "SPD", "STD", "HND"].every((mode) => flightOptions.some((option) => option.includes(mode))),
  flightOptions.join(","),
);
await page.locator(".sheet .option-row").filter({ hasText: "HND" }).first().click();
await page.waitForSelector(".sheet", { state: "detached" });
const flightRow = norm(await page.locator("#calc-flight .loadout-list .loadout-row").first().innerText());
check("flight swapped", flightRow.includes("HND"), flightRow);
const afterAll = await metrics();
log("AVENGER customized metrics:", afterAll);
check("quantum metric changed", afterAll.includes("Gm") && !afterAll.includes("61.2 Gm"), afterAll);

// Save, then reload from the saved loadout link
await page.getByRole("button", { name: /保存方案/ }).click();
await page.waitForTimeout(250);
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("starport.loadouts.v1") || "[]"));
const saved = stored[0];
log("saved loadout:", saved && { id: saved.id, name: saved.name, guns: Object.keys(saved.guns || {}).length, racks: Object.keys(saved.racks || {}).length, components: Object.keys(saved.components || {}).length });
check("loadout saved with new shape", !!(saved && saved.racks && saved.components), saved ? JSON.stringify(Object.keys(saved)) : "none");
check("loadout saved with power state", !!(saved && saved.power && typeof saved.powerAuto === "boolean"), saved ? JSON.stringify(saved.power) : "none");
await page.goto(`${base}/calculator?ship=${AVENGER}&loadout=${encodeURIComponent(saved.id)}`, { waitUntil: "networkidle" });
await page.waitForSelector(".calc-metrics");
await page.waitForTimeout(300);
const afterLoad = await metrics();
check("saved loadout restored", afterLoad === afterAll, afterLoad);
check("saved shield restored", norm(await page.locator("#calc-shields .loadout-row").first().innerText()).includes("FR-66"));
check("saved flight restored", norm(await page.locator("#calc-flight .loadout-list .loadout-row").first().innerText()).includes("HND"));

// Reset back to stock
await page.getByRole("button", { name: /还原原厂/ }).click();
await page.waitForTimeout(350);
check("reset restores stock", (await metrics()) === stock, await metrics());
check("reset button disabled", await page.getByRole("button", { name: /还原原厂/ }).isDisabled());
await page.screenshot({ path: `${shots}/calculator-parts.png`, fullPage: true });

// ---------- Herald: S1-S2 variable weapon size ----------
await gotoCalc(HERALD);
check("herald page", norm(await page.locator(".page-title").innerText()).includes("DPS"));
await page.locator("#calc-weapons .loadout-row").nth(1).click();
await page.waitForSelector(".sheet");
const heraldSub = norm(await page.locator(".sheet-subtitle").innerText());
const heraldChips = await page.locator(".sheet .chip-scroll").first().locator(".chip").allInnerTexts();
log("HERALD gun subtitle:", heraldSub, "| chips:", heraldChips.join(" / "));
check("herald weapon sheet shows size range", heraldSub.includes("S1–S2") && heraldChips.includes("S1") && heraldChips.includes("S2"), heraldSub);
await page.screenshot({ path: `${shots}/calculator-gun-sizes.png` });
await page.locator(".sheet .chip").getByText("S1", { exact: true }).click();
await page.waitForTimeout(150);
const s1Gun = page.locator(".sheet .option-row").filter({ hasText: L("Dominance-1 Scattergun") }).first();
check("herald S1 gun available", (await s1Gun.count()) > 0);
await s1Gun.click();
await page.waitForSelector(".sheet", { state: "detached" });
const heraldRow = norm(await page.locator("#calc-weapons .loadout-row").nth(1).innerText());
check("herald configured S1 gun", heraldRow.includes(L("Dominance-1 Scattergun")), heraldRow);

// ---------- F7A Hornet Mk II: S3-S4 rack size swap ----------
await gotoCalc(HORNET);
await page.locator("#calc-missiles .rack-head").first().click();
await page.waitForSelector(".sheet");
const hornetSub = norm(await page.locator(".sheet-subtitle").innerText());
const hornetChips = await page.locator(".sheet .chip-scroll").first().locator(".chip").allInnerTexts();
log("HORNET rack subtitle:", hornetSub, "| chips:", hornetChips.join(" / "));
check("hornet rack sheet shows S3-S4", hornetSub.includes("S3–S4") && hornetChips.includes("S3") && hornetChips.includes("S4"), hornetSub);
await page.screenshot({ path: `${shots}/calculator-rack-sizes.png` });
await page.locator(".sheet .chip").getByText("S4", { exact: true }).click();
await page.waitForTimeout(150);
const s4Option = page.locator(".sheet .option-row").filter({ hasText: L("MSD-414 Missile Rack") }).first();
check("hornet S4 rack available", (await s4Option.count()) > 0);
await s4Option.click();
await page.waitForSelector(".sheet", { state: "detached" });
const hornetCard = norm(await page.locator(".rack-card").first().innerText());
const hornetSlotCount = await page.locator(".rack-card").first().locator(".rack-slot").count();
log("hornet rack after S4:", hornetCard);
check("hornet rack swapped to S4", hornetCard.includes("MSD-414") && hornetSlotCount === 1);
await page.locator(".rack-card").first().locator(".rack-slot").first().click();
await page.waitForSelector(".sheet");
const missileOptions = await page.locator(".sheet .option-row b").allInnerTexts();
check("S4 missile picker has options", missileOptions.length > 0, missileOptions.slice(0, 4).join(" | "));
await page.locator(".sheet .option-row").first().click();
await page.waitForSelector(".sheet", { state: "detached" });
const hornetCard2 = norm(await page.locator(".rack-card").first().innerText());
log("hornet rack after missile:", hornetCard2);

// ---------- Edge ships: shield cap, large ship data and stale fallback ----------
for (const [label, id] of [["Hull B", HULLB], ["Idris-M", IDRIS]]) {
  await gotoCalc(id);
  const pageText = norm(await page.locator("body").innerText());
  log(`${label}: metrics=${await metrics()}`);
  check(`${label} renders without crash`, pageText.includes("DPS 配装台") && pageText.includes("飞控与引擎"));
}
await gotoCalc(HULLB);
const hullText = norm(await page.locator("body").innerText());
check("Hull B respects the shield power cap", hullText.includes("最多 2 个供电"), hullText.slice(0, 180));
check("Hull B stock allocation is not overloaded", !hullText.includes("电力超载") && !hullText.includes("散热不足"));

// A ship that exists only in the old Wiki snapshot should fall back with a visible note.
await gotoCalc(JAVELIN);
const staleNote = norm(await page.locator(".stale-note").innerText());
check("stale ship falls back with an explanation", staleNote.includes("只有旧版 Wiki 数据") && staleNote.includes("已切换到"));

// ---------- Data update settings card (manual version check) ----------
await page.goto(`${base}/settings`, { waitUntil: "networkidle" });
await page.waitForTimeout(300);
const settingsBefore = norm(await page.locator("body").innerText());
check(
  "settings shows current data version and update action",
  settingsBefore.includes("数据更新") && settingsBefore.includes("立即检查更新") && settingsBefore.includes("5.0.0-LIVE.13468618"),
);
await page.getByRole("button", { name: "立即检查更新" }).click();
await page.waitForFunction(
  () => {
    const status = document.querySelector(".data-update-status");
    return !!status && status.textContent?.includes("当前已是最新数据");
  },
  null,
  { timeout: 60000 },
);
check("manual erkul data check reports up to date", norm(await page.locator(".data-update-status").innerText()).includes("当前已是最新数据"));
await page
  .locator(".detail-section")
  .filter({ hasText: "数据更新" })
  .scrollIntoViewIfNeeded();
await page.waitForTimeout(250);
await page.screenshot({ path: `${shots}/settings-data-update.png`, fullPage: false });

await browser.close();
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync(
  "docs/qa/calculator-results.json",
  JSON.stringify(
    {
      ranAt: new Date().toISOString(),
      viewport: "390x844",
      script: "tests/qa-calculator.mjs",
      results,
      consoleErrors: errors,
      screenshots: [
        "docs/screenshots/calculator.png",
        "docs/screenshots/calculator-power.png",
        "docs/screenshots/calculator-signatures.png",
        "docs/screenshots/calculator-parts.png",
        "docs/screenshots/calculator-gun-sizes.png",
        "docs/screenshots/calculator-rack-sizes.png",
        "docs/screenshots/settings-data-update.png",
      ],
    },
    null,
    2,
  ),
);
if (errors.length) {
  log("CONSOLE ERRORS:", JSON.stringify(errors.slice(0, 10), null, 1));
} else {
  log("No console errors.");
}
log(`QA results: ${results.filter((r) => r.pass).length}/${results.length} passed; wrote docs/qa/calculator-results.json`);
