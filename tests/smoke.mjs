import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = "http://127.0.0.1:5173";
const OUT = "_qa";
fs.mkdirSync(OUT, { recursive: true });

const logs = [];
const errors = [];
function note(name, data) {
  const entry = { step: name, ...data };
  logs.push(entry);
  console.log(JSON.stringify(entry));
}

const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
// Keep the smoke flow deterministic when source pages are slow: the live counts
// refresh itself is covered by tests/qa-home-v04.mjs with mocked sources.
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
const page = await context.newPage();
page.on("pageerror", (e) => errors.push("pageerror: " + String(e)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});

const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });

try {
  // 1. Home
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 60000 });
  await page.waitForSelector(".home-hero-copy, .hero-title", { timeout: 20000 });
  await page.waitForTimeout(700);
  note("home", {
    title: await page.title(),
    h1: (await page.locator(".hero-title").innerText()).replace(/\n/g, " "),
    height: await page.evaluate(() => document.documentElement.scrollHeight),
    videoReady: await page.locator(".home-hero-video").count(),
    cards: await page.locator(".feature-tile").count(),
  });
  await shot("01-home");

  // 2. Search from home
  await page.locator(".hero-search input").fill("Gladius");
  await page.locator(".hero-search-btn").click();
  await page.waitForURL("**/search?q=Gladius");
  await page.waitForSelector(".search-results");
  note("search", {
    count: await page.locator(".search-count").innerText(),
    groups: await page.locator(".search-group-head h2").allInnerTexts(),
  });
  await shot("02-search");

  // 3. Ships + filter + favorite
  await page.goto(BASE + "/ships", { waitUntil: "load" });
  await page.waitForSelector(".ship-card");
  const totalBefore = await page.locator(".card-list .ship-card").count();
  await page.locator(".search-box input").fill("Gladius");
  await page.waitForTimeout(400);
  const filteredCards = await page.locator(".card-list .ship-card").count();
  await page.locator(".ship-fav").first().click();
  const favAfter = await page.evaluate(() => localStorage.getItem("starport.favorites.v1"));
  note("ships", { totalBefore, filteredCards, favAfter });
  await shot("03-ships-filtered");

  // 4. Ship detail
  await page.locator(".ship-card-main").first().click();
  await page.waitForURL("**/ships/**");
  await page.waitForSelector(".ship-hero-copy h1");
  note("ship-detail", {
    name: await page.locator(".ship-hero-copy h1").innerText(),
    keyStats: await page.locator(".ship-key-stat").count(),
    title: await page.locator(".ship-hero-tags").innerText(),
  });
  await page.waitForTimeout(300);
  await shot("04-ship-detail");

  // 5. Calculator via CTA
  await page.locator(".detail-cta").click();
  await page.waitForURL("**/calculator**");
  await page.waitForSelector(".dps-big");
  await page.waitForTimeout(400);
  const dpsBefore = await page.locator(".dps-big").innerText();
  const gunRowsBefore = await page.locator("#calc-weapons .loadout-row").count();
  const componentRowsBefore = await page
    .locator("#calc-shields .loadout-row, #calc-power .loadout-row, #calc-coolers .loadout-row, #calc-quantum .loadout-row, #calc-radar .loadout-row, #calc-flight .loadout-list .loadout-row")
    .count();
  note("calculator-initial", {
    url: page.url(),
    ship: await page.locator(".ship-select-text b").innerText(),
    dpsBefore,
    gunRowsBefore,
    componentRowsBefore,
  });
  await shot("05-calculator");

  // 6. Change first gun
  await page.locator(".loadout-row").first().click();
  await page.waitForSelector(".sheet");
  const gunOptions = await page.locator(".sheet .gun-option").count();
  await page.waitForTimeout(300);
  await shot("06-gun-sheet");
  const optionName = await page.locator(".sheet .gun-option .option-main b").nth(1).innerText();
  await page.locator(".sheet .gun-option").nth(1).click();
  await page.waitForSelector(".sheet", { state: "detached" });
  await page.waitForTimeout(300);
  const dpsAfter = await page.locator(".dps-big").innerText();
  note("calculator-change-gun", {
    gunOptions,
    optionName,
    dpsAfter,
    selectedText: await page.locator(".loadout-row").first().locator(".loadout-row-main b").innerText(),
    compare: await page.locator(".dps-compare").innerText(),
  });

  // 7. Save loadout
  await page.locator("#loadout-save-btn").click();
  await page.waitForSelector(".toast");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("starport.loadouts.v1") || "[]"));
  note("calculator-save", { toast: await page.locator(".toast").innerText(), savedCount: saved.length, savedDps: saved[0]?.dps });
  await shot("07-calculator-saved");

  // 8. Me page includes favorite + loadout, load saved loadout
  await page.goto(BASE + "/me", { waitUntil: "load" });
  await page.waitForSelector(".pilot-card");
  await page.waitForTimeout(400);
  const meCards = await page.locator(".ship-card").count();
  const meLoadouts = await page.locator(".saved-loadout").count();
  await shot("08-me");
  await page.locator(".saved-loadout .saved-loadout-actions a").first().click();
  await page.waitForURL("**/calculator**");
  await page.waitForSelector(".loadout-row");
  await page.waitForTimeout(500);
  note("me", {
    meCards,
    meLoadouts,
    loadedSelectedGun: await page.locator(".loadout-row").first().locator(".loadout-row-main b").innerText(),
    loadedDps: await page.locator(".dps-big").innerText(),
  });

  // 9. Ship picker sheet
  await page.locator(".ship-select").click();
  await page.waitForSelector(".sheet .ship-option");
  await page.locator(".sheet-search input").fill("Cutlass");
  await page.waitForTimeout(300);
  const pickerOptions = await page.locator(".sheet .ship-option").count();
  await shot("09-ship-picker");
  await page.locator(".sheet .ship-option").first().click();
  await page.waitForSelector(".sheet", { state: "detached" });
  await page.waitForTimeout(400);
  note("ship-picker", {
    pickerOptions,
    newShip: await page.locator(".ship-select-text b").innerText(),
    gunRows: await page.locator("#calc-weapons .loadout-row").count(),
    componentRows: await page
      .locator("#calc-shields .loadout-row, #calc-power .loadout-row, #calc-coolers .loadout-row, #calc-quantum .loadout-row, #calc-radar .loadout-row, #calc-flight .loadout-list .loadout-row")
      .count(),
    dps: await page.locator(".dps-big").innerText(),
  });
  await shot("10-calculator-cutlass");

  // 10. Codex browse + item live price
  await page.goto(BASE + "/uex", { waitUntil: "load" });
  await page.waitForSelector(".category-card");
  const cats = await page.locator(".category-card").count();
  await page.locator(".search-box input").fill("头盔");
  await page.waitForTimeout(500);
  const codexResults = await page.locator(".item-row").count();
  note("codex", { categoryCount: cats, searchResults: codexResults, first: codexResults ? await page.locator(".item-row .item-row-main b").first().innerText() : null });
  await shot("11-codex-search");
  if (codexResults > 0) {
    await page.locator(".item-row").first().click();
    await page.waitForURL("**/codex/item/**");
    await page.waitForTimeout(4000);
    const priceRows = await page.locator(".price-table-row").count();
    note("codex-item", {
      title: await page.locator(".item-head-titles h1").innerText(),
      priceRows,
      summary: await page.locator(".price-summary").count() ? (await page.locator(".price-summary").innerText()).replace(/\n/g, " ") : "none",
      error: await page.locator(".error-note").count() ? await page.locator(".error-note").innerText() : null,
    });
    await shot("12-codex-item");
  }

  // 11. Database missions + detail sheet
  await page.goto(BASE + "/database?tab=missions", { waitUntil: "load" });
  await page.waitForSelector(".mission-card");
  const missions = await page.locator(".mission-card").count();
  const firstMission = await page.locator(".mission-card h3").first().innerText();
  await page.locator(".mission-card").first().click();
  await page.waitForSelector(".sheet");
  await page.waitForTimeout(300);
  note("missions", { missions, firstMission, sheetTitle: await page.locator(".sheet-title").innerText() });
  await shot("13-mission-sheet");
  await page.locator(".sheet-close").click();
  await page.waitForSelector(".sheet", { state: "detached" });

  // Blueprints tab
  await page.locator(".segmented-item").first().click();
  await page.waitForTimeout(500);
  const bpCount = await page.locator(".db-row").count();
  await page.locator(".db-row").first().click();
  await page.waitForSelector(".sheet");
  await page.waitForTimeout(300);
  note("blueprints", { bpCount, sheetTitle: await page.locator(".sheet-title").innerText(), ingredients: await page.locator(".ingredient-row").count() });
  await shot("14-blueprint-sheet");
  await page.locator(".sheet-close").click();

  // 12. Market + live commodity sheet
  await page.goto(BASE + "/market", { waitUntil: "load" });
  await page.waitForSelector(".market-row");
  await page.waitForTimeout(300);
  const marketRows = await page.locator(".market-row").count();
  const marketTop = await page.locator(".market-highlight-main b").innerText();
  await shot("15-market");
  await page.locator(".market-row").first().click();
  await page.waitForSelector(".sheet");
  await page.waitForTimeout(5000);
  const terminalRows = await page.locator(".terminal-row").count();
  note("market", {
    marketRows,
    marketTop,
    sheetTitle: await page.locator(".sheet-title").innerText(),
    terminalRows,
    error: await page.locator(".sheet .error-note").count() ? await page.locator(".sheet .error-note").innerText() : null,
  });
  await shot("16-market-sheet");
  await page.locator(".sheet-close").click();

  // 13. Settings: accent, glass, dark, persistence
  await page.goto(BASE + "/settings", { waitUntil: "load" });
  await page.waitForSelector(".swatch");
  await page.locator(".swatch").nth(2).click();
  await page.locator(".range").evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, "30");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator(".segmented-item").nth(1).click();
  await page.waitForTimeout(500);
  const themeNow = await page.evaluate(() => ({
    accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
    blur: getComputedStyle(document.documentElement).getPropertyValue("--glass-blur").trim(),
    mode: document.documentElement.dataset.theme,
    stored: JSON.parse(localStorage.getItem("starport.theme.v1") || "{}"),
  }));
  await shot("17-settings-dark");
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(".swatch");
  const themeAfterReload = await page.evaluate(() => ({
    accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
    blur: getComputedStyle(document.documentElement).getPropertyValue("--glass-blur").trim(),
    mode: document.documentElement.dataset.theme,
  }));
  note("settings", { themeNow, themeAfterReload });
  await page.locator(".btn-block").last().click();
  await page.waitForTimeout(400);
  note("settings-reset", await page.evaluate(() => ({ mode: document.documentElement.dataset.theme, accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(), blur: getComputedStyle(document.documentElement).getPropertyValue("--glass-blur").trim() })));

  // 13b. Custom hex color + custom wallpaper upload
  await page.locator(".hex-input").fill("#22cdb9");
  await page.locator(".hex-field .btn").click();
  await page.waitForTimeout(300);
  const hexApplied = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  await page.locator(".visually-hidden-file").setInputFiles("public/wallpapers/600i.jpg");
  await page.waitForTimeout(1800);
  const bgState = await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem("starport.theme.v1") || "{}");
    return { wallpaper: t.wallpaper, hasCustom: typeof t.customWallpaper === "string" && t.customWallpaper.startsWith("data:image/jpeg"), len: t.customWallpaper?.length || 0, toast: document.querySelector(".toast")?.textContent || "" };
  });
  note("settings-custom", { hexApplied, bgState });
  await shot("18-settings-custom");
  await page.locator(".btn-block").last().click();
  await page.waitForTimeout(500);
  await page.locator(".swatch").nth(0).click();
  await shot("18-settings-light");

  // 15. Direct 600i detail (visual after hero fix)
  await page.goto(BASE + "/ships/f8ac4c26-8f4d-4cb3-9be2-7d867a95a877", { waitUntil: "load" });
  await page.waitForSelector(".ship-hero-copy h1");
  await page.waitForTimeout(400);
  await shot("19-ship-600i");

  // 16. 404
  await page.goto(BASE + "/nope", { waitUntil: "load" });
  await page.waitForTimeout(300);
  note("not-found", { body: (await page.locator("body").innerText()).slice(0, 120) });
} catch (error) {
  errors.push("TEST FAILURE: " + (error && error.stack ? error.stack : String(error)));
  try { await shot("99-failure"); } catch {}
}

note("errors", { count: errors.length, errors: errors.slice(0, 12) });
fs.writeFileSync(`${OUT}/smoke-results.json`, JSON.stringify({ logs, errors }, null, 2));
fs.mkdirSync("docs/qa", { recursive: true });
fs.copyFileSync(`${OUT}/smoke-results.json`, "docs/qa/smoke-results.json");
await browser.close();
