import fs from "node:fs";
import path from "node:path";

const CDP_PORT = process.env.CDP_PORT || "9223";
const QA_TAG = process.env.QA_TAG ?? "";
const DEVICE_LABEL = process.env.DEVICE_LABEL || "Android device";
const APK_VERSION = process.env.QA_APK_VERSION || "0.7.2";
const suffix = QA_TAG ? `-${QA_TAG}` : "";
const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
const target = list.find((t) => t.type === "page");
if (!target) throw new Error("No WebView page target");
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
const exceptions = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === "Runtime.exceptionThrown") {
    exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || "exception");
  }
};
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        resolve({ timeout: true, id });
      }
    }, 30000);
  });
const evalJS = async (expression) => {
  const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (response.timeout) return "__TIMEOUT__";
  if (response.result?.exceptionDetails) {
    return "ERR:" + (response.result.exceptionDetails.exception?.description || response.result.exceptionDetails.text || "").slice(0, 300);
  }
  return response.result?.result?.value;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (selector, timeout = 25000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(`!!document.querySelector(${JSON.stringify(selector)})`)) === true) return true;
    await sleep(300);
  }
  return false;
};
const waitExpr = async (expression, timeout = 30000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(expression)) === true) return true;
    await sleep(300);
  }
  return false;
};
const click = async (selector) =>
  evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const navigate = async (route) => {
  await evalJS(`(() => { location.href = ${JSON.stringify(route)}; return true; })()`);
  await sleep(1200);
};
const normalize = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const checks = [];
const check = (name, condition, detail = "") => {
  checks.push({ name, pass: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};

await send("Page.enable");
await send("Runtime.enable");

const backup = JSON.parse(await evalJS(`JSON.stringify(Object.entries(localStorage))`));
const out = { apk: APK_VERSION, device: DEVICE_LABEL, platform: await evalJS(`window.Capacitor?.getPlatform?.() || 'unknown'`), checks, exceptions };

try {
  // Start from a clean, deterministic language/profile state; restore the real
  // device storage at the end.
  await evalJS(`
    localStorage.setItem('starport.language.v1', 'zh-CN');
    localStorage.removeItem('starport.profile.v1');
    localStorage.setItem('starport.data.auto.v1', '0');
    localStorage.setItem('starport.data.lastCheck.v1', String(Date.now()));
    true
  `);
  await navigate("/settings");
  await waitFor(".language-option");
  await sleep(400);

  out.platform = await evalJS(`window.Capacitor?.getPlatform?.() || 'unknown'`);
  check("native platform is Android", out.platform === "android", String(out.platform));
  check("simplified Chinese starts selected", (await evalJS(`document.documentElement.lang`)) === "zh-CN");
  check(
    "four native-language choices are rendered",
    (await evalJS(`document.querySelectorAll('.language-option').length`)) === 4 &&
      (await evalJS(`[...document.querySelectorAll('.language-option')].map((x) => x.innerText).join(' | ')`)).includes("English") &&
      (await evalJS(`[...document.querySelectorAll('.language-option')].map((x) => x.innerText).join(' | ')`)).includes("日本語"),
  );
  const rowsZh = normalize(
    await evalJS(`[...document.querySelectorAll('.about-row')].map((x) => x.innerText).join(' | ')`),
  );
  check(
    "version and GitHub rows are visible",
    rowsZh.includes("软件版本") && rowsZh.includes("v0.7.2") && rowsZh.includes("GitHub 地址") && rowsZh.includes("github.com/Flanchan-Tech/Starport"),
    rowsZh,
  );
  const github = await evalJS(`document.querySelector('.about-row-link')?.getAttribute('href') || ''`);
  check("GitHub row links to the configured address", github === "https://github.com/Flanchan-Tech/Starport", github);

  // English
  await evalJS(`document.querySelectorAll('.language-option')[2].click(); true`);
  await waitExpr(
    `document.documentElement.lang === 'en' && [...document.querySelectorAll('.tab-item')].some((x) => x.textContent.trim() === 'Home')`,
    10000,
  );
  await sleep(400);
  const enTabs = normalize(await evalJS(`[...document.querySelectorAll('.tab-item')].map((x) => x.innerText).join(' / ')`));
  const enRows = normalize(await evalJS(`[...document.querySelectorAll('.about-row')].map((x) => x.innerText).join(' | ')`));
  check("English changes the bottom navigation", enTabs === "Home / Ships / Loadout / Codex / Me", enTabs);
  check(
    "English changes settings and the about rows",
    (await evalJS(`document.querySelector('.topbar-title')?.textContent.trim()`)) === "Appearance & Settings" &&
      enRows.includes("Software version") &&
      enRows.includes("GitHub address"),
    enRows,
  );
  check("English persists in localStorage", (await evalJS(`localStorage.getItem('starport.language.v1')`)) === "en");
  await evalJS(`location.reload(); true`);
  await sleep(1400);
  await waitFor(".language-option");
  check(
    "English survives a native reload",
    (await evalJS(`document.documentElement.lang`)) === "en" &&
      normalize(await evalJS(`[...document.querySelectorAll('.tab-item')].map((x) => x.innerText).join(' / ')`)) === "Home / Ships / Loadout / Codex / Me",
  );

  // Profile (in English)
  await navigate("/me");
  await waitFor(".pilot-card");
  await sleep(400);
  check("English default profile name follows the language", normalize(await evalJS(`document.querySelector('.pilot-text h2')?.textContent`)) === "Captain");
  await click(".pilot-edit-btn");
  await waitFor(".sheet");
  await sleep(300);
  check(
    "profile editor opens and is localized",
    normalize(await evalJS(`document.querySelector('.sheet-title')?.textContent`)) === "Edit captain profile" &&
      (await evalJS(`!!document.querySelector('#pilot-name-input')`)) === true,
  );
  await evalJS(`(() => {
    const el = document.querySelector('#pilot-name-input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, 'Captain Vega');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await click(".avatar-preset:nth-of-type(2)");
  await sleep(200);
  await click(".profile-editor-footer .btn-primary");
  await sleep(500);
  check(
    "name and preset avatar save to localStorage",
    normalize(await evalJS(`document.querySelector('.pilot-text h2')?.textContent`)) === "Captain Vega" &&
      (await evalJS(`!!document.querySelector('.pilot-avatar-btn .lucide-rocket')`)) === true &&
      (await evalJS(`JSON.parse(localStorage.getItem('starport.profile.v1') || '{}').name`)) === "Captain Vega" &&
      (await evalJS(`JSON.parse(localStorage.getItem('starport.profile.v1') || '{}').avatar`)) === "preset:rocket",
  );
  await evalJS(`location.reload(); true`);
  await sleep(1400);
  await waitFor(".pilot-card");
  await sleep(300);
  check(
    "captain name and avatar survive a native reload",
    normalize(await evalJS(`document.querySelector('.pilot-text h2')?.textContent`)) === "Captain Vega" &&
      (await evalJS(`!!document.querySelector('.pilot-avatar-btn .lucide-rocket')`)) === true,
  );

  // Japanese
  await navigate("/settings");
  await waitFor(".language-option");
  await sleep(300);
  await evalJS(`document.querySelectorAll('.language-option')[3].click(); true`);
  await waitExpr(
    `document.documentElement.lang === 'ja' && [...document.querySelectorAll('.tab-item')].some((x) => x.textContent.trim() === 'ホーム')`,
    10000,
  );
  await sleep(400);
  check(
    "Japanese changes the bottom navigation and settings",
    normalize(await evalJS(`[...document.querySelectorAll('.tab-item')].map((x) => x.innerText).join(' / ')`)) === "ホーム / 艦船 / ロードアウト / 図鑑 / マイ" &&
      (await evalJS(`document.querySelector('.topbar-title')?.textContent.trim()`)) === "外観と設定",
  );

  // Traditional Chinese
  await evalJS(`document.querySelectorAll('.language-option')[1].click(); true`);
  await waitExpr(
    `document.documentElement.lang === 'zh-TW' && [...document.querySelectorAll('.tab-item')].some((x) => x.textContent.trim() === '首頁')`,
    10000,
  );
  await sleep(400);
  check(
    "Traditional Chinese changes the bottom navigation and settings",
    normalize(await evalJS(`[...document.querySelectorAll('.tab-item')].map((x) => x.innerText).join(' / ')`)) === "首頁 / 艦船 / 配裝 / 圖鑑 / 我的" &&
      (await evalJS(`document.querySelector('.topbar-title')?.textContent.trim()`)) === "外觀與設定",
  );
  check(
    "Traditional Chinese about rows are converted",
    normalize(await evalJS(`[...document.querySelectorAll('.about-row')].map((x) => x.innerText).join(' | ')`)).includes("軟體版本"),
  );

  // Restore simplified and verify the user-chosen profile name was not altered.
  await evalJS(`document.querySelectorAll('.language-option')[0].click(); true`);
  await waitExpr(`document.documentElement.lang === 'zh-CN'`, 10000);
  await sleep(300);
  await navigate("/me");
  await waitFor(".pilot-card");
  check(
    "switch back restores Simplified Chinese and preserves the profile name",
    (await evalJS(`document.documentElement.lang`)) === "zh-CN" &&
      normalize(await evalJS(`document.querySelector('.pilot-text h2')?.textContent`)) === "Captain Vega",
  );

  out.passed = checks.filter((item) => item.pass).length;
  out.total = checks.length;
  check("no JavaScript exceptions", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
  out.passed = checks.filter((item) => item.pass).length;
  out.total = checks.length;
  fs.writeFileSync(path.join(process.cwd(), "docs", "qa", `native-profile-results${suffix}.json`), JSON.stringify(out, null, 2));
  console.log(`Native profile & language QA: ${out.passed}/${out.total} passed; exceptions=${exceptions.length}`);
} finally {
  // Restore the exact storage snapshot and return to a real app route.
  await evalJS(`
    (() => {
      localStorage.clear();
      for (const [key, value] of ${JSON.stringify(backup)}) localStorage.setItem(key, value);
      return true;
    })()
  `);
  await navigate("/");
  await sleep(600);
  ws.close();
}
