import fs from "node:fs";

const CDP_PORT = process.env.CDP_PORT || "9222";
const QA_TAG = process.env.QA_TAG || "";
const DEVICE_LABEL = process.env.DEVICE_LABEL || "Android 16 emulator (540x1100, density 210)";
const APK_VERSION = process.env.QA_APK_VERSION || "0.7.2";
const suffix = QA_TAG ? `-${QA_TAG}` : "";
const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
const target = list.find((t) => t.type === "page");
if (!target) throw new Error("No WebView page target");
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
const exceptions = [];
const networkErrors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === "Runtime.exceptionThrown") {
    exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || "exception");
  } else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
    networkErrors.push(m.params.entry.url ? `${m.params.entry.text} (${m.params.entry.url})` : m.params.entry.text);
  }
};
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = (method, params = {}) => new Promise((res) => {
  const i = ++seq;
  pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
  setTimeout(() => { if (pending.has(i)) { pending.delete(i); res({ timeout: true, id: i }); } }, 30000);
});
const evalJS = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.timeout) return "__TIMEOUT__";
  if (r.result?.exceptionDetails) return "ERR:" + (r.result.exceptionDetails.text || "") + ":" + (r.result.exceptionDetails.exception?.description || "").slice(0, 300);
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (selector, timeout = 25000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(`!!document.querySelector(${JSON.stringify(selector)})`)) === true) return true;
    await sleep(300);
  }
  return false;
};
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const bodyText = async () => norm(await evalJS(`document.body.innerText`));
const out = {};
const checks = [];
const check = (name, cond, detail = "") => {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};
const spaGo = async (path, selector, wait = 950) => {
  await evalJS(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  if (selector) await waitFor(selector, 12000);
  await sleep(wait);
};
const clickLanguage = async (label) => {
  await evalJS(`(() => { const el = [...document.querySelectorAll('.language-option')].find((e) => (e.textContent || '').includes(${JSON.stringify(label)})); if (!el) return false; el.click(); return true; })()`);
  await sleep(600);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await evalJS(`(() => { window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason))); window.__lsBackup = Object.entries(localStorage); return true; })()`);

// Switch to Simplified Chinese through the app's own language selector.
await spaGo("/settings", ".language-option");
await clickLanguage("简体中文");
await spaGo("/codex?tab=blueprints", ".database-page");
let text = await bodyText();
check("native blueprints use Chinese names and category", text.includes("10系 大剑 实弹加农炮") && text.includes("舰载枪炮"), text.slice(480, 800));
check("native placeholder blueprint is localized", text.includes("未命名条目") && !text.includes("PLACEHOLDER"), text.slice(520, 800));

// Switch the tab in-place (query-only history changes do not remount the page),
// then use the search input like a user would.
await evalJS(`(() => { const el = [...document.querySelectorAll('.database-page .segmented-item')].find((e) => (e.textContent || '').includes('任务')); if (!el) return false; el.click(); return true; })()`);
await sleep(500);
await evalJS(`(() => { const el = document.querySelector('.database-page .search-box input'); if (!el) return false; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, '闯入并窃取'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
await sleep(800);
text = await bodyText();
check("native mission title/description localized", text.includes("闯入并窃取") && text.includes("九尾给自己惹了个小麻烦") && text.includes("斯坦顿"), text.slice(480, 1100));

await spaGo("/trade", ".trade-route", 1200);
out.tradePath = norm(await evalJS(`document.querySelector('.trade-route h3')?.innerText || ''`));
check("native trade path uses Chinese places", out.tradePath.includes("拉亚利-坎特韦尔研究站") && out.tradePath.includes("舒宾采矿设施 SMCa-8") && out.tradePath.includes("泰拉星门"), out.tradePath);

await spaGo("/ships/6135a874-4cb1-4f49-9f29-5781e5991f2b", ".ship-hero");
text = await bodyText();
check("native ship purchase locations localized", text.includes("罗威尔 · 斯坦顿") && text.includes("18区 · 斯坦顿"), text.slice(0, 500));

await spaGo("/search?q=" + encodeURIComponent("艾格瑞"), ".search-page");
text = await bodyText();
check("native Chinese ore search finds names", text.includes("艾格瑞金属") && text.includes("商品行情"), text.slice(0, 500));

// Dynamic switch to English and back without leaving the SPA.
await spaGo("/settings", ".language-option");
await clickLanguage("English");
await spaGo("/codex?tab=blueprints", ".database-page");
text = await bodyText();
check("native English switch restores English game names", text.includes("10-Series Greatsword Cannon") && !text.includes("大剑"), text.slice(480, 800));
await spaGo("/settings", ".language-option");
await clickLanguage("简体中文");
await spaGo("/codex?tab=blueprints", ".database-page");

out.pageErrors = await evalJS(`JSON.stringify(window.__errs || [])`);
out.cdpExceptions = exceptions;
out.networkLogErrors = networkErrors;
await evalJS(`(() => { if (!window.__lsBackup) return false; localStorage.clear(); for (const [k, v] of window.__lsBackup) localStorage.setItem(k, v); history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
await sleep(500);
console.log(JSON.stringify(out, null, 2));
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync(
  `docs/qa/native-game-zh-v071-results${suffix}.json`,
  JSON.stringify({ ranAt: new Date().toISOString(), apk: APK_VERSION, device: DEVICE_LABEL, checks, details: out, cdpExceptions: exceptions, networkLogErrors: networkErrors }, null, 2),
);
console.log(`Native game-data localization QA: ${checks.filter((c) => c.pass).length}/${checks.length} passed; jsExceptions=${exceptions.length}; networkLogErrors=${networkErrors.length}`);
if (checks.some((c) => !c.pass) || exceptions.length) process.exitCode = 1;
ws.close();
