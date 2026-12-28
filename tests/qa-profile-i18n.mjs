import { chromium } from "playwright-core";
import fs from "node:fs";

const base = "http://127.0.0.1:5173";
const errors = [];
const results = [];

const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  try {
    // Keep this feature test from depending on live network sources.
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
page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));
page.on("console", (message) => {
  if (message.type() === "error") errors.push("console: " + message.text().slice(0, 300));
});

const norm = (text) => text.replace(/\s+/g, " ").trim();
const bodyText = async () => norm(await page.locator("body").innerText());
const tabs = async () => (await page.locator(".tab-item").allInnerTexts()).map(norm);
const rowTexts = async () => (await page.locator(".about-row").allInnerTexts()).map(norm);

function check(name, condition, detail = "") {
  results.push({ name, pass: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
  if (!condition) process.exitCode = 1;
}

async function setLanguage(label, code, expectedTab) {
  await page.goto(`${base}/settings`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".language-option");
  await page.locator(".language-option").filter({ hasText: label }).first().click();
  await page.waitForFunction(
    ({ code, expectedTab }) =>
      document.documentElement.lang === code &&
      [...document.querySelectorAll(".tab-item")].some((item) => item.textContent?.trim() === expectedTab),
    { code, expectedTab },
    { timeout: 10000 },
  );
  await page.waitForTimeout(250);
}

try {
  // ---------- Settings: language selector, version, GitHub ----------
  await page.goto(`${base}/settings`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".language-option");
  await page.waitForTimeout(300);
  const languageLabels = await page.locator(".language-option").allInnerTexts();
  check(
    "settings has four language options",
    languageLabels.length === 4 &&
      languageLabels.every((label, index) => label.includes(["简体中文", "繁體中文", "English", "日本語"][index])),
    languageLabels.map(norm).join(" | "),
  );
  check("simplified Chinese is the default language", (await page.evaluate(() => document.documentElement.lang)) === "zh-CN");
  const zhRows = await rowTexts();
  check(
    "settings shows software version and GitHub entries",
    zhRows.some((text) => text.includes("软件版本") && text.includes("v0.7.2")) &&
      zhRows.some((text) => text.includes("GitHub 地址") && text.includes("github.com/Flanchan-Tech/Starport")),
    zhRows.join(" | "),
  );
  const github = page.locator(".about-row-link");
  check(
    "GitHub entry links to the configured GitHub address",
    (await github.getAttribute("href")) === "https://github.com/Flanchan-Tech/Starport" &&
      (await github.getAttribute("target")) === "_blank",
    await github.getAttribute("href"),
  );
  // ---------- English ----------
  await setLanguage("English", "en", "Home");
  const enTabs = await tabs();
  const enRows = await rowTexts();
  check("English switch updates the bottom navigation", enTabs.join(" / ") === "Home / Ships / Loadout / Codex / Me", enTabs.join(" / "));
  check(
    "English settings show version and GitHub rows",
    enRows.some((text) => text.includes("Software version") && text.includes("v0.7.2")) &&
      enRows.some((text) => text.includes("GitHub address") && text.includes("github.com/Flanchan-Tech/Starport")),
    enRows.join(" | "),
  );
  check(
    "English language options keep their native names",
    (await page.locator(".language-option").allInnerTexts()).every((text) => /简体中文|繁體中文|English|日本語/.test(text)),
  );
  check(
    "English document title and language attribute follow the selection",
    (await page.title()) === "Starport · Star Citizen Companion" &&
      (await page.evaluate(() => document.documentElement.lang)) === "en",
    await page.title(),
  );
  check(
    "English switch is persisted",
    (await page.evaluate(() => localStorage.getItem("starport.language.v1"))) === "en",
  );
  const englishAttributeHan = await page.evaluate(() => {
    const names = ["placeholder", "aria-label", "title", "alt"];
    const leftovers = [];
    for (const element of document.querySelectorAll("*")) {
      for (const name of names) {
        const value = element.getAttribute(name);
        if (value && /[\u4e00-\u9fff]/.test(value)) leftovers.push(`${name}: ${value}`);
      }
    }
    return leftovers;
  });
  check(
    "English settings attributes have no untranslated Chinese",
    englishAttributeHan.length === 0,
    englishAttributeHan.slice(0, 3).join(" | "),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".language-option");
  await page.waitForTimeout(300);
  check(
    "English survives a reload",
    (await page.title()) === "Starport · Star Citizen Companion" && (await tabs()).join(" / ") === "Home / Ships / Loadout / Codex / Me",
  );

  // A real-content pass: after switching, no Chinese UI text should remain on
  // these pages. Language names on Settings are intentionally native and skipped.
  for (const route of ["/ships", "/calculator?ship=6135a874-4cb1-4f49-9f29-5781e5991f2b", "/me"]) {
    await page.goto(base + route, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(900);
    const text = await bodyText();
    check(`English page has no untranslated Chinese: ${route}`, !/[\u4e00-\u9fff]/.test(text), text.match(/[\u4e00-\u9fff][^\n]{0,50}/)?.[0] ?? "");
    const attributeHan = await page.evaluate(() => {
      const names = ["placeholder", "aria-label", "title", "alt"];
      const leftovers = [];
      for (const element of document.querySelectorAll("*")) {
        for (const name of names) {
          const value = element.getAttribute(name);
          if (value && /[\u4e00-\u9fff]/.test(value)) leftovers.push(`${name}: ${value}`);
        }
      }
      return leftovers;
    });
    check(
      `English attributes have no untranslated Chinese: ${route}`,
      attributeHan.length === 0,
      attributeHan.slice(0, 3).join(" | "),
    );
  }

  await page.goto(`${base}/settings`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".language-option");

  // ---------- Traditional Chinese (OpenCC) ----------
  await setLanguage("繁體中文", "zh-TW", "首頁");
  check("Traditional Chinese switch uses the zh-TW language attribute", (await page.evaluate(() => document.documentElement.lang)) === "zh-TW");
  check(
    "Traditional Chinese changes navigation and settings labels",
    (await tabs()).join(" / ") === "首頁 / 艦船 / 配裝 / 圖鑑 / 我的" &&
      (await page.locator(".topbar-title").innerText()) === "外觀與設定",
    `${(await tabs()).join(" / ")} / ${await page.locator(".topbar-title").innerText()}`,
  );

  // ---------- Japanese ----------
  await setLanguage("日本語", "ja", "ホーム");
  const jaTabs = await tabs();
  const jaRows = await rowTexts();
  check("Japanese switch updates the bottom navigation", jaTabs.join(" / ") === "ホーム / 艦船 / ロードアウト / 図鑑 / マイ", jaTabs.join(" / "));
  check(
    "Japanese settings show version and GitHub rows",
    jaRows.some((text) => text.includes("ソフトウェアバージョン") && text.includes("v0.7.2")) &&
      jaRows.some((text) => text.includes("GitHub アドレス") && text.includes("github.com/Flanchan-Tech/Starport")),
    jaRows.join(" | "),
  );
  check(
    "Japanese document title and language attribute follow the selection",
    (await page.title()) === "Starport · Star Citizen コンパニオン" && (await page.evaluate(() => document.documentElement.lang)) === "ja",
    await page.title(),
  );

  // ---------- Back to Simplified Chinese ----------
  await setLanguage("简体中文", "zh-CN", "首页");
  check(
    "switching back restores Simplified Chinese",
    (await tabs()).join(" / ") === "首页 / 舰船 / 配装 / 图鉴 / 我的" &&
      (await page.locator(".language-option.active").innerText()).includes("简体中文"),
  );

  // ---------- Local captain profile ----------
  await page.goto(`${base}/me`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pilot-card");
  check("default local captain profile is shown", (await page.locator(".pilot-text h2").innerText()) === "舰长");
  await page.locator(".pilot-edit-btn").click();
  await page.waitForSelector(".sheet");
  check("profile editor opens with name and avatar controls", (await page.locator(".sheet-title").innerText()) === "编辑舰长档案" && (await page.locator("#pilot-name-input").count()) === 1);
  await page.locator("#pilot-name-input").fill("星港测试舰长");
  await page.locator('.avatar-preset[aria-label="火箭"]').click();
  await page.locator(".profile-editor-footer .btn-primary").click();
  await page.waitForSelector(".sheet", { state: "detached" });
  check(
    "captain name and preset avatar are saved locally",
    (await page.locator(".pilot-text h2").innerText()) === "星港测试舰长" &&
      (await page.locator(".pilot-avatar-btn .lucide-rocket").count()) === 1 &&
      (await page.evaluate(() => JSON.parse(localStorage.getItem("starport.profile.v1"))))?.name === "星港测试舰长" &&
      (await page.evaluate(() => JSON.parse(localStorage.getItem("starport.profile.v1"))))?.avatar === "preset:rocket",
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pilot-card");
  check(
    "captain name and avatar survive a reload",
    (await page.locator(".pilot-text h2").innerText()) === "星港测试舰长" &&
      (await page.locator(".pilot-avatar-btn .lucide-rocket").count()) === 1,
  );
  await page.locator(".pilot-edit-btn").click();
  await page.waitForSelector(".sheet");
  await page.locator(".profile-editor input[type=file]").setInputFiles("public/wallpapers/600i.jpg");
  await page.waitForSelector(".profile-preview-avatar img");
  check("avatar upload previews the cropped image", (await page.locator(".profile-preview-avatar img").count()) === 1);
  await page.locator(".profile-editor-footer .btn-primary").click();
  await page.waitForSelector(".sheet", { state: "detached" });
  const savedAvatar = await page.evaluate(() => JSON.parse(localStorage.getItem("starport.profile.v1"))?.avatar ?? "");
  check(
    "uploaded avatar is stored as a compressed square image",
    savedAvatar.startsWith("data:image/jpeg;base64") && (await page.locator(".pilot-avatar-btn img").count()) === 1,
    `avatar bytes: ${savedAvatar.length}`,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pilot-card");
  check(
    "uploaded avatar survives a reload",
    (await page.locator(".pilot-avatar-btn img").count()) === 1 &&
      (await page.locator(".pilot-text h2").innerText()) === "星港测试舰长",
  );

  // User-chosen names are not UI copy and must not be translated.
  await setLanguage("English", "en", "Home");
  await page.goto(`${base}/me`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pilot-card");
  check(
    "custom captain names are not machine-translated when switching language",
    (await page.locator(".pilot-text h2").innerText()) === "星港测试舰长" &&
      (await page.locator(".pilot-edit-btn").innerText()).includes("Edit profile"),
    await page.locator(".pilot-text h2").innerText(),
  );

  // ---------- Profile editor in English ----------
  await page.locator(".pilot-edit-btn").click();
  await page.waitForSelector(".sheet");
  check(
    "English profile editor translates its controls",
    (await page.locator(".sheet-title").innerText()) === "Edit captain profile" &&
      (await page.locator(".sheet").innerText()).includes("Captain name") &&
      (await page.locator(".sheet").innerText()).includes("Upload local image"),
  );
  await page.locator(".sheet-close").click();

  check("no JavaScript errors were logged", errors.length === 0, errors.slice(0, 3).join(" | "));

  fs.writeFileSync(
    "docs/qa/profile-i18n-results.json",
    JSON.stringify({ passed: results.filter((r) => r.pass).length, total: results.length, checks: results, errors }, null, 2),
  );
  console.log(
    `Profile & i18n QA: ${results.filter((r) => r.pass).length}/${results.length} passed; jsErrors=${errors.length}`,
  );
} catch (error) {
  fs.writeFileSync(
    "docs/qa/profile-i18n-results.json",
    JSON.stringify(
      {
        passed: results.filter((r) => r.pass).length,
        total: results.length,
        checks: results,
        errors,
        error: String(error),
      },
      null,
      2,
    ),
  );
  console.error("QA crashed:", error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
