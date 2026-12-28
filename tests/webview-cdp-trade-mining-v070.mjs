import fs from "node:fs";

const gameZh = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const L = (text) => gameZh[text] ?? text;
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
const checks = [];
const out = {};
const check = (name, cond, detail = "") => {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};
const clickAria = async (label) => evalJS(`(() => { const el = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(label)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const clickText = async (selector, text) => evalJS(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => (e.textContent || '').trim() === ${JSON.stringify(text)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const gotoPath = async (path, selector) => {
  await evalJS(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  let ok = await waitFor(selector, 9000);
  if (!ok) {
    await evalJS(`location.href = ${JSON.stringify(path)}; true`);
    await sleep(1000);
    ok = await waitFor(selector, 30000);
  }
  await sleep(900);
  return ok;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await evalJS(`(() => { window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason))); window.__lsBackup = Object.entries(localStorage); return true; })()`);

// ---- Trade route ----
await gotoPath("/trade", ".trade-route");
out.tradeSummary = norm(await evalJS(`document.querySelector('.trade-summary')?.innerText || ''`));
out.tradeFirst = norm(await evalJS(`document.querySelector('.trade-route h3')?.innerText || ''`));
out.tradeCount = await evalJS(`document.querySelectorAll('.trade-route').length`);
check("native trade page finds routes", out.tradeCount === 24, `${out.tradeCount}`);
check("native trade default summary", out.tradeSummary.includes("全宇宙任意起点") && out.tradeSummary.includes("货舱 696 SCU") && out.tradeSummary.includes("仅安全区"), out.tradeSummary);
check("native default trade route", out.tradeFirst === [L("Rayari Cantwell"), L("Shubin SMCa-8"), L("Terra Gateway"), L("Rayari Cantwell")].join(" → "), out.tradeFirst);

await clickAria("仅安全区");
await sleep(700);
out.safeOff = norm(await evalJS(`document.querySelector('.trade-route h3')?.innerText || ''`));
check("native safe-zone toggle allows a Pyro route", out.safeOff.includes(L("Jackson's Swap")) && out.safeOff.includes(L("Seer's Canyon")), out.safeOff);
await clickAria("仅安全区");
await sleep(500);
await evalJS(`(() => { const el = document.querySelector('select[aria-label="最多站点"]'); if (!el) return false; el.value = '2'; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
await sleep(700);
out.max2 = norm(await evalJS(`[...document.querySelectorAll('.trade-route')].slice(0,3).map((c) => c.querySelectorAll('.trade-leg').length).join(',')`));
check("native max 2 stops returns 2-leg routes", out.max2 === "2,2,2", out.max2);

// ---- Mining ----
await gotoPath("/mining", ".mining-page");
out.miningVerdict = norm(await evalJS(`document.querySelector('.mining-verdict')?.innerText || ''`));
out.miningMetrics = norm(await evalJS(`document.querySelector('.mining-metrics')?.innerText || ''`));
check("native mining default verdict", out.miningVerdict.includes("可破岩") && out.miningVerdict.includes("3,497 / 3,000 W"), out.miningVerdict.slice(0, 150));
check("native mining reference cost and window", out.miningMetrics.includes("152,100 aUEC") && out.miningMetrics.includes("24.5%") && out.miningMetrics.includes("×0.83"), out.miningMetrics.slice(0, 200));

await clickText(".mining-presets button", "28k / 50%");
await sleep(1100);
out.verdict28 = norm(await evalJS(`document.querySelector('.mining-verdict h2')?.innerText || ''`));
out.solution28 = norm(await evalJS(`document.querySelector('.mining-solution')?.innerText || ''`));
check("native 28k target starts unbreakable", out.verdict28 === "无法破岩", out.verdict28);
check("native 28k solver recommends Impact II + Sabir", out.solution28.includes(L("Impact II Mining Laser")) && out.solution28.includes(L("Sabir")), out.solution28.slice(0, 180));
await evalJS(`document.querySelector('.mining-solution')?.click(); true`);
await sleep(600);
out.appliedVerdict = norm(await evalJS(`document.querySelector('.mining-verdict h2')?.innerText || ''`));
out.appliedLaser = await evalJS(`document.querySelector('select[aria-label="激光头"]')?.value || ''`);
check("native applying 28k recommendation is breakable", out.appliedVerdict === "可破岩" && out.appliedLaser === "113", `${out.appliedVerdict} / laser=${out.appliedLaser}`);

await clickAria("允许主动消耗模块");
await sleep(1100);
out.activeTop = norm(await evalJS(`document.querySelector('.mining-solution')?.innerText || ''`));
check("native active-module toggle recommends Surge", out.activeTop.includes(L("Surge Module")), out.activeTop.slice(0, 180));

// Switch back to the default Helix I head before the range check (Impact II has a longer range).
await evalJS(`(() => { const el = document.querySelector('select[aria-label="激光头"]'); if (!el) return false; el.value = '114'; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
await sleep(500);
await evalJS(`(() => { const el = document.querySelector('input[aria-label="距离 (m)"]'); if (!el) return false; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, '50'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
await sleep(500);
out.distanceVerdict = norm(await evalJS(`document.querySelector('.mining-verdict h2')?.innerText || ''`));
check("native 50m target reports out-of-range", out.distanceVerdict === "超出最大射程", out.distanceVerdict);

out.pageErrors = await evalJS(`JSON.stringify(window.__errs || [])`);
out.cdpExceptions = exceptions;
out.networkLogErrors = networkErrors;
await evalJS(`(() => { if (!window.__lsBackup) return false; localStorage.clear(); for (const [k, v] of window.__lsBackup) localStorage.setItem(k, v); history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
await sleep(500);
console.log(JSON.stringify(out, null, 2));
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync(
  `docs/qa/native-trade-mining-v070-results${suffix}.json`,
  JSON.stringify({ ranAt: new Date().toISOString(), apk: APK_VERSION, device: DEVICE_LABEL, checks, details: out, cdpExceptions: exceptions, networkLogErrors: networkErrors }, null, 2),
);
console.log(`Native trade/mining QA: ${checks.filter((c) => c.pass).length}/${checks.length} passed; jsExceptions=${exceptions.length}; networkLogErrors=${networkErrors.length}`);
if (checks.some((c) => !c.pass) || exceptions.length) process.exitCode = 1;
ws.close();
