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
const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const waitText = (page, text, timeout = 5000) =>
  page.waitForFunction((needle) => document.body.innerText.includes(needle), text, { timeout }).catch(() => {});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  permissions: ["clipboard-read", "clipboard-write"],
});
await context.addInitScript(() => {
  try {
    localStorage.setItem("starport.language.v1", "zh-CN");
    localStorage.setItem("starport.data.auto.v1", "0");
  } catch {
    // ignore
  }
});
const page = await context.newPage();
page.on("pageerror", (error) => runtimeErrors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") runtimeErrors.push(message.text());
});

// ---------------- Trade routes ----------------
await page.goto(`${base}/trade`, { waitUntil: "domcontentloaded" });
await page.waitForSelector(".trade-route", { timeout: 30000 });
await page.waitForTimeout(650);
const routeCount = await page.locator(".trade-route").count();
check("trade page renders candidate routes", routeCount === 24, `${routeCount}`);
const firstPath = norm(await page.locator(".trade-route h3").first().innerText());
check(
  "default trade route is a safe 3-stop loop through Rayari / Shubin / Terra",
  firstPath === [L("Rayari Cantwell"), L("Shubin SMCa-8"), L("Terra Gateway"), L("Rayari Cantwell")].join(" → "),
  firstPath,
);
const firstRoute = page.locator(".trade-route").first();
check(
  "trade route shows 3 legs, round-trip and top-profit tags",
  (await firstRoute.locator(".trade-leg").count()) === 3 &&
    (await firstRoute.locator(".trade-badges").innerText()).includes("3 站") &&
    (await firstRoute.locator(".trade-badges").innerText()).includes("回环") &&
    (await firstRoute.locator(".trade-badges").innerText()).includes("利润最高"),
  norm(await firstRoute.locator(".trade-badges").innerText()),
);
const summary = norm(await page.locator(".trade-summary").innerText());
check(
  "trade summary reflects all-system, 696 SCU, unlimited budget, round-trip and safe-zone defaults",
  summary.includes("全宇宙任意起点") && summary.includes("货舱 696 SCU") && summary.includes("预算 不限") && summary.includes("回环") && summary.includes("仅安全区"),
  summary,
);
const firstNumbers = norm(await firstRoute.locator(".trade-leg-numbers").first().innerText());
check("trade leg shows load, buy, sell and profit", firstNumbers.includes("装载") && firstNumbers.includes("买入") && firstNumbers.includes("卖出") && firstNumbers.includes("利润"), firstNumbers);

await page.getByRole("switch", { name: "仅安全区" }).click();
await page.waitForTimeout(600);
const safeOffPath = norm(await page.locator(".trade-route h3").first().innerText());
check("disabling safe zones allows a Pyro route", safeOffPath.includes(L("Jackson's Swap")) && safeOffPath.includes(L("Seer's Canyon")), safeOffPath);
await page.getByRole("switch", { name: "仅安全区" }).click();
await page.waitForTimeout(500);
check("re-enabling safe zones returns the default route", (await page.locator(".trade-route h3").first().innerText()).includes(L("Rayari Cantwell")));

await page.locator('select[aria-label="起点星系"]').selectOption("Pyro");
await page.waitForTimeout(450);
check(
  "Pyro start with safe-zone-only has no route",
  (await page.locator(".trade-route").count()) === 0 && (await page.locator(".empty-state").innerText()).includes("没有符合条件的航线"),
  norm(await page.locator(".empty-state").innerText()).slice(0, 80),
);
await page.locator('select[aria-label="起点星系"]').selectOption("Stanton");
await page.waitForTimeout(450);
check("Stanton start restores routes", (await page.locator(".trade-route").count()) > 0);

await page.getByRole("switch", { name: "回环路线（返回起点循环）" }).click();
await page.waitForTimeout(600);
const oneWayBadges = norm(await page.locator(".trade-route .trade-badges").allInnerTexts().then((items) => items.join(" ")));
check("turning off round-trip removes the round-trip badge", !oneWayBadges.includes("回环") && (await page.locator(".trade-route").count()) > 0, oneWayBadges.slice(0, 120));
await page.locator('select[aria-label="最多站点"]').selectOption("2");
await page.waitForTimeout(600);
const legCounts = await page.locator(".trade-route").evaluateAll((cards) => cards.map((card) => card.querySelectorAll(".trade-leg").length));
check("max 2 stops only returns 2-leg routes", legCounts.length > 0 && legCounts.every((count) => count === 2), legCounts.join(","));

await page.locator('select[aria-label="起点星系"]').selectOption("ALL");
await page.locator('select[aria-label="最多站点"]').selectOption("3");
await page.getByRole("switch", { name: "回环路线（返回起点循环）" }).click();
await page.waitForTimeout(600);
await page.locator('input[aria-label="货舱容量 SCU"]').fill("696");
await page.waitForTimeout(400);
await page.getByRole("button", { name: "复制这条航线" }).first().click();
await waitText(page, "航线已复制");
check("copy route shows a confirmation toast", (await page.locator(".toast").innerText()).includes("航线已复制"), norm(await page.locator(".toast").innerText()));

// ---------------- Mining solver ----------------
await page.goto(`${base}/mining`, { waitUntil: "domcontentloaded" });
await page.waitForSelector(".mining-page", { timeout: 30000 });
await page.waitForTimeout(750);
check("mining page reports 17 lasers / 29 modules / 6 gadgets", (await page.locator("body").innerText()).includes("17 款激光、29 款模块和 6 款装置"));
check(
  "mining default target is breakable by the default Helix I fit",
  (await page.locator(".mining-verdict h2").innerText()) === "可破岩",
  norm(await page.locator(".mining-verdict").innerText()).slice(0, 110),
);
const metricsText = norm(await page.locator(".mining-metrics").innerText());
check(
  "mining default fit reports the reference 152,100 aUEC cost, 24.5% resistance and 0.83 window",
  metricsText.includes("152,100 aUEC") && metricsText.includes("24.5%") && metricsText.includes("×0.83") && metricsText.includes("17,483 kg"),
  metricsText.slice(0, 220),
);
check(
  "mining chart renders current + recommended lines and target marker",
  (await page.locator("svg.mining-chart").count()) === 1 && (await page.locator(".mining-chart-line").count()) === 2 && (await page.locator(".mining-chart-target-dot").count()) === 1,
);
check("mining solver lists recommendations", (await page.locator(".mining-solution").count()) >= 8, `${await page.locator(".mining-solution").count()}`);
const topSolution = norm(await page.locator(".mining-solution").first().innerText());
check("mining solver default recommendation includes a gadget", [L("Waveshift"), L("Sabir"), L("OptiMax")].some((name) => topSolution.includes(name)), topSolution.slice(0, 150));

await page.getByRole("button", { name: "28k / 50%" }).click();
await page.waitForTimeout(1000);
check("28k / 50% target is initially unbreakable", (await page.locator(".mining-verdict h2").innerText()) === "无法破岩");
const solution28 = norm(await page.locator(".mining-solution").first().innerText());
await page.locator(".mining-solution").first().click();
await page.waitForTimeout(550);
check(
  "applying the solver's 28k recommendation makes the rock breakable and selects its laser",
  (await page.locator(".mining-verdict h2").innerText()) === "可破岩" &&
    (await page.locator('select[aria-label="激光头"]').inputValue()) === "113",
  `${solution28.slice(0, 130)} | laser=${await page.locator('select[aria-label="激光头"]').inputValue()}`,
);

await page.getByRole("switch", { name: "允许主动消耗模块" }).click();
await page.waitForTimeout(1000);
const activeTop = norm(await page.locator(".mining-solution").first().innerText());
check("allowing active modules changes the recommendation to a Surge build", activeTop.includes(L("Surge Module")), activeTop.slice(0, 160));
await page.locator('select[aria-label="求解排序"]').selectOption("max");
await page.waitForTimeout(900);
const maxTop = norm(await page.locator(".mining-solution").first().innerText());
check("max-mass sorting picks the Helix II + triple Surge build", maxTop.includes(L("Helix II Mining Laser")) && maxTop.includes(L("Surge Module")), maxTop.slice(0, 160));
await page.getByRole("switch", { name: "允许采矿装置" }).click();
await page.waitForTimeout(900);
const noGadgetTop = norm(await page.locator(".mining-solution").first().innerText());
check("disabling gadgets removes gadget names from the optimal row", ![L("Sabir"), L("Waveshift"), L("OptiMax"), L("BoreMax"), L("Okunis"), L("Stalwart")].some((name) => noGadgetTop.includes(name)), noGadgetTop.slice(0, 150));

const heli2Value = await page.locator('select[aria-label="激光头"] option').filter({ hasText: L("Helix II Mining Laser") }).getAttribute("value");
await page.locator('select[aria-label="激光头"]').selectOption(heli2Value);
await page.waitForTimeout(450);
check("Helix II exposes three module slots", (await page.locator('select[aria-label^="模块槽"]').count()) === 3, `${await page.locator('select[aria-label^="模块槽"]').count()}`);

await page.goto(`${base}/mining`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('input[aria-label="距离 (m)"]', { timeout: 30000 });
await page.locator('input[aria-label="距离 (m)"]').fill("50");
await page.waitForTimeout(500);
check("a 50 m target exceeds Helix I's 45 m range", (await page.locator(".mining-verdict h2").innerText()) === "超出最大射程", norm(await page.locator(".mining-verdict").innerText()).slice(0, 140));

// ---------------- English localization + layout ----------------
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
const enErrors = [];
enPage.on("pageerror", (error) => enErrors.push(String(error)));
for (const route of ["/trade", "/mining"]) {
  await enPage.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
  await enPage.waitForTimeout(900);
  const audit = await enPage.evaluate(() => {
    const text = [...new Set((document.body.innerText.match(/[\u4e00-\u9fff][^\n]*/g) ?? []))].slice(0, 5);
    const attrs = [...document.querySelectorAll("[placeholder],[aria-label],[title],[alt]")]
      .map((element) => [element.getAttribute("placeholder"), element.getAttribute("aria-label"), element.getAttribute("title"), element.getAttribute("alt")].filter(Boolean).join(" "))
      .filter((value) => /[\u4e00-\u9fff]/.test(value))
      .slice(0, 5);
    return { text, attrs };
  });
  check(`English ${route} has no untranslated UI text`, audit.text.length === 0, audit.text.join(" | "));
  check(`English ${route} has no untranslated attributes`, audit.attrs.length === 0, audit.attrs.join(" | "));
}
check("no errors on English new pages", enErrors.length === 0, enErrors.slice(0, 2).join(" | "));
await enContext.close();

for (const width of [375, 430]) {
  const sized = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
  await sized.addInitScript(() => {
    try {
      localStorage.setItem("starport.language.v1", "zh-CN");
      localStorage.setItem("starport.data.auto.v1", "0");
    } catch {
      // ignore
    }
  });
  const sizedPage = await sized.newPage();
  for (const route of ["/trade", "/mining"]) {
    await sizedPage.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
    await sizedPage.waitForTimeout(750);
    const widthInfo = await sizedPage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check(`no horizontal overflow at ${width}px on ${route}`, widthInfo.sw <= widthInfo.cw + 1, JSON.stringify(widthInfo));
  }
  await sized.close();
}
check("no JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 2).join(" | "));
console.log(`Trade & mining QA: ${results.filter((item) => item.pass).length}/${results.length} passed; errors=${runtimeErrors.length}`);
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync("docs/qa/trade-mining-v070-results.json", JSON.stringify({ checks: results, errors: runtimeErrors }, null, 2));
await browser.close();
