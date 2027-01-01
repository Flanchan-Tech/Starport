import { chromium } from "playwright-core";
import fs from "node:fs";

/**
 * Browser-side regression for the Windows game-tool routes.
 *
 * The real Game.log / localization injection tests run inside the Windows
 * desktop shell (WebView2 + Rust). This browser pass makes sure:
 *  - both routes exist in the shared router,
 *  - web/mobile previews never pretend to touch local files (clear fallback),
 *  - the Windows-only sidebar group is not injected into the web layout,
 *  - fallback pages keep the mobile layout and have no horizontal overflow.
 */
const BASE = "http://127.0.0.1:5173";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const RESULTS = "docs/qa/windows-game-tools-results.json";
fs.mkdirSync("docs/qa", { recursive: true });

const checks = [];
const errors = [];
function check(name, pass, detail = "") {
  checks.push({ name, pass: Boolean(pass), detail: detail ?? null });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail === "" ? "" : " :: " + String(detail).slice(0, 240)}`);
  if (!pass) process.exitCode = 1;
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
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push("console: " + message.text().slice(0, 260));
  });
  return { context, page };
}

const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

try {
  // ---------- Desktop browser (web build, not Tauri) ----------
  const wide = await open({ width: 1440, height: 900 });
  const page = wide.page;
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".desktop-sidebar", { timeout: 20000 });
  const sidebarText = norm(await page.locator(".desktop-sidebar").innerText());
  check(
    "Windows game group stays hidden in the web sidebar",
    !sidebarText.includes("航行日志") && !sidebarText.includes("游戏汉化"),
    sidebarText.slice(0, 160),
  );
  check("Web sidebar still labels itself as web layout", sidebarText.includes("桌面布局"));

  for (const [route, title, emptyTitle, mentions] of [
    ["/logbook", "航行日志", "仅 Windows 桌面版支持", "Game.log"],
    ["/localization", "游戏汉化", "仅 Windows 桌面版支持", "global.ini"],
    ["/game-settings", "游戏设置", "仅 Windows 桌面版支持", "WebView2"],
  ]) {
    await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".page-title", { timeout: 20000 });
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => ({
      title: document.querySelector(".page-title")?.textContent?.trim(),
      empty: document.querySelector(".empty-state")?.innerText?.replace(/\s+/g, " ").trim() ?? "",
      installs: document.querySelectorAll(".gt-install").length,
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    check(`${route} route renders the game-tool page`, info.title === title, JSON.stringify(info.title));
    check(
      `${route} shows the Windows-only fallback`,
      info.empty.includes(emptyTitle) && info.empty.includes(mentions),
      info.empty.slice(0, 120),
    );
    check(`${route} does not render native-only controls in web`, info.installs === 0, `gt-install=${info.installs}`);
    check(`${route} has no horizontal overflow in a desktop browser`, info.sw <= info.cw + 1, `sw=${info.sw} cw=${info.cw}`);
  }

  // The overlay route must not expose a fake search palette on the web.
  await page.goto(BASE + "/overlay", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".ov-fallback", { timeout: 20000 });
  await page.waitForTimeout(400);
  const overlayFallback = await page.evaluate(() => ({
    text: document.querySelector(".ov-fallback")?.innerText?.replace(/\s+/g, " ").trim() ?? "",
    results: document.querySelectorAll(".ov-result").length,
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  check(
    "/overlay shows a Windows-only fallback instead of a fake search window",
    overlayFallback.text.includes("全局搜索悬浮窗仅在 Windows 桌面版提供") && overlayFallback.results === 0,
    overlayFallback.text.slice(0, 120),
  );
  check("/overlay fallback has no horizontal overflow", overlayFallback.sw <= overlayFallback.cw + 1, JSON.stringify(overlayFallback));
  await wide.context.close();

  // ---------- Mobile fallback ----------
  const mobile = await open({ width: 390, height: 844 });
  const mpage = mobile.page;
  await mpage.goto(BASE + "/logbook", { waitUntil: "domcontentloaded" });
  await mpage.waitForSelector(".empty-state", { timeout: 20000 });
  const mobileInfo = await mpage.evaluate(() => ({
    title: document.querySelector(".page-title")?.textContent?.trim(),
    empty: document.querySelector(".empty-state")?.innerText?.replace(/\s+/g, " ").trim() ?? "",
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    tabs: document.querySelectorAll(".tabbar .tab, .tabbar a, .tabbar button").length,
    sidebar: document.querySelectorAll(".desktop-sidebar").length,
  }));
  check("Mobile fallback for game tools keeps its heading", mobileInfo.title === "航行日志", JSON.stringify(mobileInfo.title));
  check("Mobile fallback explains the Windows-only requirement", mobileInfo.empty.includes("仅 Windows 桌面版支持"), mobileInfo.empty.slice(0, 100));
  check("Mobile fallback has no horizontal overflow", mobileInfo.sw <= mobileInfo.cw + 1, `sw=${mobileInfo.sw} cw=${mobileInfo.cw}`);
  check("Mobile fallback hides the desktop sidebar and keeps the bottom bar", mobileInfo.sidebar === 0 && mobileInfo.tabs >= 5, JSON.stringify({ sidebar: mobileInfo.sidebar, tabs: mobileInfo.tabs }));
  await mpage.goto(BASE + "/localization", { waitUntil: "domcontentloaded" });
  await mpage.waitForSelector(".empty-state", { timeout: 20000 });
  const mobileLoc = await mpage.evaluate(() => ({
    title: document.querySelector(".page-title")?.textContent?.trim(),
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  check("Mobile localization fallback loads without overflow", mobileLoc.title === "游戏汉化" && mobileLoc.sw <= mobileLoc.cw + 1, JSON.stringify(mobileLoc));
  await mpage.goto(BASE + "/game-settings", { waitUntil: "domcontentloaded" });
  await mpage.waitForSelector(".empty-state", { timeout: 20000 });
  const mobileSettings = await mpage.evaluate(() => ({
    title: document.querySelector(".page-title")?.textContent?.trim(),
    empty: document.querySelector(".empty-state")?.innerText?.replace(/\s+/g, " ").trim() ?? "",
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  check(
    "Mobile game-settings fallback loads without overflow",
    mobileSettings.title === "游戏设置" &&
      mobileSettings.empty.includes("仅 Windows 桌面版支持") &&
      mobileSettings.sw <= mobileSettings.cw + 1,
    JSON.stringify(mobileSettings),
  );
  await mobile.context.close();

  check("No JavaScript errors were logged", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
}

const passed = checks.filter((item) => item.pass).length;
fs.writeFileSync(
  RESULTS,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      base: BASE,
      checks,
      errors,
      summary: { total: checks.length, passed, failed: checks.length - passed },
    },
    null,
    2,
  ),
);
console.log(`\nWindows game tools browser QA: ${passed}/${checks.length} passed; errors=${errors.length}; wrote ${RESULTS}`);
