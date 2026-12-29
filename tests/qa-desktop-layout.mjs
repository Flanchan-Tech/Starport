import { chromium } from "playwright-core";
import fs from "node:fs";

/**
 * Desktop / Windows shell layout regression.
 * Runs against the Vite dev server (npm run dev). The Tauri shell loads the
 * same shared React core, so the responsive shell, grid layouts, centered
 * dialogs and mobile fallback are all exercised here.
 */
const BASE = "http://127.0.0.1:5173";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const RESULTS = "docs/qa/desktop-layout-results.json";
fs.mkdirSync("docs/qa", { recursive: true });

const checks = [];
const runtimeErrors = [];
function check(name, pass, detail) {
  checks.push({ name, pass: Boolean(pass), detail: detail ?? null });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail === undefined ? "" : " :: " + String(detail).slice(0, 220)}`);
}

const browser = await chromium.launch({ executablePath: EDGE, headless: true });

async function open(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("starport.data.auto.v1", "0");
      localStorage.setItem("starport.language.v1", "zh-CN");
    } catch {
      // ignore
    }
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => runtimeErrors.push("pageerror: " + String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push("console: " + message.text().slice(0, 260));
  });
  return { context, page };
}

try {
  // ---------- 1440×900 desktop shell ----------
  const wide = await open({ width: 1440, height: 900 });
  const page = wide.page;
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector(".desktop-sidebar", { timeout: 20000 });
  await page.waitForTimeout(900);

  check("Wide home shows the persistent desktop sidebar", await page.locator(".desktop-sidebar").isVisible());
  check("Bottom tab bar is removed on desktop", (await page.locator(".tabbar").count()) === 0);

  const sidebarText = (await page.locator(".desktop-sidebar").innerText()).replace(/\s+/g, " ");
  check(
    "Sidebar exposes primary navigation",
    ["首页", "舰船", "配装", "资料库", "我的机库"].every((label) => sidebarText.includes(label)),
  );
  check(
    "Sidebar exposes tool shortcuts",
    ["蓝图制造台", "贸易行情", "贸易航线", "采矿求解", "UEX 物品图鉴"].every((label) => sidebarText.includes(label)),
  );
  check("Sidebar labels the current platform", sidebarText.includes("桌面布局"));

  const visualOrder = await page.evaluate(() =>
    ["home-ship", "home-news", "home-campaign", "home-events", "home-roadmap", "home-status"]
      .map((id) => {
        const node = document.getElementById(id);
        return node ? { id, top: Math.round(node.getBoundingClientRect().top + window.scrollY) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.top - b.top)
      .map((item) => item.id),
  );
  check(
    "Wide home reflows into balanced desktop rows",
    visualOrder.join(",") === "home-ship,home-news,home-campaign,home-events,home-roadmap,home-status",
    visualOrder.join(","),
  );

  const wideOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check("Wide home has no horizontal overflow", wideOverflow.sw <= wideOverflow.cw, JSON.stringify(wideOverflow));

  // Sidebar navigation + grid layout.
  await page.locator(".desktop-sidebar .desktop-nav-item", { hasText: "舰船" }).first().click();
  await page.waitForURL("**/ships", { timeout: 15000 });
  await page.waitForSelector(".card-list .ship-card", { timeout: 20000 });
  check("Sidebar navigation routes to /ships", new URL(page.url()).pathname === "/ships");
  check(
    "Sidebar marks the active section",
    (await page.locator(".desktop-sidebar .desktop-nav-item.active").innerText()).includes("舰船"),
  );

  const cardLayout = await page.evaluate(() => {
    const list = document.querySelector(".card-list");
    if (!list) return null;
    const cards = Array.from(list.querySelectorAll(".ship-card")).slice(0, 3);
    const rows = new Set(cards.map((card) => Math.round(card.getBoundingClientRect().top)));
    return { display: getComputedStyle(list).display, columns: getComputedStyle(list).gridTemplateColumns.split(" ").length, rows: rows.size };
  });
  check("Ship list becomes a multi-column card grid", cardLayout?.display === "grid" && cardLayout.columns >= 3 && cardLayout.rows === 1, JSON.stringify(cardLayout));

  const topbarDisplay = await page.evaluate(() => {
    const bar = document.querySelector(".topbar");
    return bar ? getComputedStyle(bar).display : "none";
  });
  check("Top-level pages drop the mobile utility bar on desktop", topbarDisplay === "none", topbarDisplay);

  const shipsControls = await page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), right: Math.round(box.right) };
    };
    return {
      mode: rect(".ships-page .ship-mode-switch"),
      search: rect(".ships-page .page-pad > .search-box"),
      cardList: rect(".ships-page .card-list"),
    };
  });
  check(
    "Ship filters share one aligned desktop toolbar",
    shipsControls?.mode &&
      shipsControls.search &&
      shipsControls.cardList &&
      Math.abs(shipsControls.mode.y - shipsControls.search.y) <= 4 &&
      Math.abs(shipsControls.mode.height - shipsControls.search.height) <= 4 &&
      Math.abs(shipsControls.mode.x - shipsControls.cardList.x) <= 2 &&
      Math.abs(shipsControls.search.right - shipsControls.cardList.right) <= 2 &&
      shipsControls.search.x > shipsControls.mode.x + shipsControls.mode.width,
    JSON.stringify(shipsControls),
  );

  const shipCardShape = await page.evaluate(() => {
    const card = document.querySelector(".ships-page .ship-card");
    const media = card?.querySelector(".ship-card-media");
    if (!card || !media) return null;
    const c = card.getBoundingClientRect();
    const m = media.getBoundingClientRect();
    return { cardWidth: Math.round(c.width), mediaWidth: Math.round(m.width), mediaHeight: Math.round(m.height), ratio: Number((m.width / c.width).toFixed(2)) };
  });
  check(
    "Ship cards become vertical desktop posters with a full-width image",
    shipCardShape && shipCardShape.ratio >= 0.9 && shipCardShape.mediaHeight >= 120,
    JSON.stringify(shipCardShape),
  );

  // BottomSheet → centered modal.
  await page.locator(".toolbar-actions .tool-btn", { hasText: "厂商" }).click();
  await page.waitForSelector(".sheet", { timeout: 10000 });
  const sheet = await page.locator(".sheet").boundingBox();
  const sheetCentered = sheet && Math.abs(sheet.x + sheet.width / 2 - 720) < 3 && sheet.y > 20 && 900 - (sheet.y + sheet.height) > 20 && sheet.width >= 700;
  check("Filter sheet becomes a centered desktop dialog", sheetCentered, JSON.stringify(sheet));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);

  // Market: search and sort chips share one desktop toolbar row.
  await page.goto(BASE + "/market", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".market-row", { timeout: 20000 });
  await page.waitForTimeout(400);
  const marketToolbar = await page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), right: Math.round(box.right) };
    };
    return { search: rect(".market-controls > .search-box"), chips: rect(".market-controls > .chip-scroll"), list: rect(".market-list") };
  });
  check(
    "Market search and sort chips share one aligned desktop toolbar",
    marketToolbar?.search &&
      marketToolbar.chips &&
      marketToolbar.list &&
      Math.abs(marketToolbar.search.y - marketToolbar.chips.y) <= 6 &&
      Math.abs(marketToolbar.search.x - marketToolbar.list.x) <= 2 &&
      Math.abs(marketToolbar.chips.right - marketToolbar.list.right) <= 2 &&
      marketToolbar.chips.x > marketToolbar.search.right,
    JSON.stringify(marketToolbar),
  );

  // Database: tabs and search share one desktop toolbar row.
  await page.goto(BASE + "/codex", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".db-row", { timeout: 20000 });
  await page.waitForTimeout(400);
  const databaseToolbar = await page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), right: Math.round(box.right) };
    };
    return { tabs: rect(".database-controls > .segmented"), search: rect(".database-controls > .search-box"), list: rect(".db-list") };
  });
  check(
    "Database tabs and search share one aligned desktop toolbar",
    databaseToolbar?.tabs &&
      databaseToolbar.search &&
      databaseToolbar.list &&
      Math.abs(databaseToolbar.tabs.y - databaseToolbar.search.y) <= 4 &&
      Math.abs(databaseToolbar.tabs.height - databaseToolbar.search.height) <= 4 &&
      Math.abs(databaseToolbar.tabs.x - databaseToolbar.list.x) <= 2 &&
      Math.abs(databaseToolbar.search.right - databaseToolbar.list.right) <= 2 &&
      databaseToolbar.search.x > databaseToolbar.tabs.x + databaseToolbar.tabs.width,
    JSON.stringify(databaseToolbar),
  );

  // Calculator uses its desktop side rail at 1440.
  await page.goto(BASE + "/calculator", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".calc-layout", { timeout: 20000 });
  await page.waitForTimeout(500);
  const calc = await page.evaluate(() => {
    const layout = document.querySelector(".calc-layout");
    const side = document.querySelector(".calc-side");
    const main = document.querySelector(".calc-main");
    if (!layout || !side || !main) return null;
    const l = layout.getBoundingClientRect();
    const s = side.getBoundingClientRect();
    const m = main.getBoundingClientRect();
    return { display: getComputedStyle(layout).display, sideWidth: Math.round(s.width), sideRight: Math.round(s.right), mainLeft: Math.round(m.left) };
  });
  check("Calculator splits into sticky side rail + main column", calc?.display === "grid" && calc.sideWidth >= 330 && calc.mainLeft > calc.sideRight, JSON.stringify(calc));

  // Settings and Me use a two-column desktop layout.
  await page.goto(BASE + "/settings", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".settings-page .detail-section", { timeout: 20000 });
  const settings = await page.evaluate(() => {
    const grid = document.querySelector(".settings-page .page-pad");
    const sections = Array.from(document.querySelectorAll(".settings-page .detail-section")).slice(0, 2);
    if (!grid || sections.length < 2) return null;
    return { display: getComputedStyle(grid).display, sameRow: Math.abs(sections[0].getBoundingClientRect().top - sections[1].getBoundingClientRect().top) < 4 };
  });
  check("Settings uses two desktop columns", settings?.display === "grid" && settings.sameRow, JSON.stringify(settings));

  await page.goto(BASE + "/me", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".me-page .pilot-card", { timeout: 20000 });
  const me = await page.evaluate(() => {
    const grid = document.querySelector(".me-page .page-pad");
    const headings = Array.from(document.querySelectorAll(".me-page .page-pad > section .section-title")).slice(0, 2);
    if (!grid || headings.length < 2) return null;
    return { display: getComputedStyle(grid).display, sameRow: Math.abs(headings[0].getBoundingClientRect().top - headings[1].getBoundingClientRect().top) < 4 };
  });
  check("Hangar favorites and loadouts sit side by side", me?.display === "grid" && me.sameRow, JSON.stringify(me));
  await wide.context.close();

  // ---------- 1100×720 minimum desktop window ----------
  const min = await open({ width: 1100, height: 720 });
  const routes = ["/", "/ships", "/calculator", "/codex", "/uex", "/market", "/craft", "/trade", "/mining", "/me", "/settings", "/search", "/ships?view=wikelo"];
  const overflow = [];
  for (const route of routes) {
    await min.page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 });
    await min.page.waitForTimeout(route === "/" ? 1400 : 500);
    const size = await min.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (size.sw > size.cw + 1) overflow.push(`${route}:${size.sw}/${size.cw}`);
  }
  check("Minimum desktop window has no horizontal overflow on any route", overflow.length === 0, overflow.join(", "));
  await min.page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await min.page.waitForTimeout(700);
  const rail = await min.page.evaluate(() => {
    const el = document.querySelector(".desktop-sidebar");
    return el ? { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight } : null;
  });
  check("Sidebar fits the minimum 1100×720 window without internal scrolling", rail && rail.scrollHeight <= rail.clientHeight + 1, JSON.stringify(rail));
  await min.context.close();

  // ---------- 390×844 mobile fallback ----------
  const mobile = await open({ width: 390, height: 844 });
  await mobile.page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await mobile.page.waitForSelector(".tabbar", { timeout: 20000 });
  const mobileInfo = await mobile.page.evaluate(() => ({
    sidebar: document.querySelectorAll(".desktop-sidebar").length,
    tabs: document.querySelectorAll(".tabbar .tab-item").length,
    tabbarVisible: Boolean(document.querySelector(".tabbar")),
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  check("Mobile layout hides the desktop sidebar", mobileInfo.sidebar === 0, JSON.stringify(mobileInfo));
  check("Mobile layout keeps the 5-tab bottom bar", mobileInfo.tabbarVisible && mobileInfo.tabs === 5, JSON.stringify(mobileInfo));
  check("Mobile home has no horizontal overflow after desktop work", mobileInfo.sw <= mobileInfo.cw, JSON.stringify(mobileInfo));
  await mobile.context.close();

  check("No JavaScript errors were logged", runtimeErrors.length === 0, runtimeErrors.slice(0, 3).join(" | "));
} catch (error) {
  check("Desktop layout QA completed without an exception", false, String(error));
} finally {
  await browser.close();
}

const passed = checks.filter((item) => item.pass).length;
const report = {
  generatedAt: new Date().toISOString(),
  viewports: ["1440x900", "1100x720", "390x844"],
  passed,
  total: checks.length,
  checks,
  errors: runtimeErrors,
};
fs.writeFileSync(RESULTS, JSON.stringify(report, null, 2) + "\n");
console.log(`\nDesktop layout QA: ${passed}/${checks.length} passed; errors=${runtimeErrors.length}; wrote ${RESULTS}`);
if (passed !== checks.length) process.exitCode = 1;
