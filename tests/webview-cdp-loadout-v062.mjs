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
const waitGone = async (selector, timeout = 10000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(`!document.querySelector(${JSON.stringify(selector)})`)) === true) return true;
    await sleep(250);
  }
  return false;
};
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const out = {};
const checks = [];
const check = (name, cond, detail = "") => {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};
const click = async (selector) => evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const clickAria = async (label) => evalJS(`(() => { const el = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(label)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const metrics = async () => norm(await evalJS(`document.querySelector('.calc-metrics')?.innerText || ''`));
const stateText = async () => norm(await evalJS(`document.querySelector('#calc-state .power-panel')?.innerText || ''`));
const dps = async () => norm(await evalJS(`document.querySelector('.dps-panel')?.innerText || ''`));
const waitForShip = async (name, timeout = 15000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(`document.querySelector('.ship-select-text b')?.textContent?.trim() || ''`)) === name) return true;
    await sleep(300);
  }
  return false;
};
const gotoCalc = async (ship, shipName) => {
  const path = `/calculator?ship=${ship}`;
  await evalJS(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  const direct = (await waitFor(".calc-metrics", 8000)) && (await waitForShip(shipName, 10000));
  if (!direct) {
    await evalJS(`location.href = ${JSON.stringify(path)}; true`);
    await sleep(1200);
    await waitFor(".calc-metrics", 30000);
    await waitForShip(shipName, 20000);
  }
  await waitFor(".power-panel");
  await sleep(650);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await evalJS(`(() => { window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason))); window.__lsBackup = Object.entries(localStorage); return true; })()`);

const ASGARD = "8ffde65b-ee9b-4a50-b386-3111175736b2";
const AVENGER = "97648869-5fa5-42da-b804-4d9314289539";

await gotoCalc(ASGARD, "Asgard");
out.asgardPanel = await stateText();
check(
  "native Asgard shows 2 parallel plants ×0.6 = 24 segments",
  out.asgardPanel.includes("2 台并联 ×0.6 · 合计 24 段"),
  out.asgardPanel.slice(0, 220),
);
await evalJS(`document.querySelectorAll('.power-source-chips .power-item-chip')[0]?.click(); true`);
await sleep(550);
out.aplantOff = await stateText();
check(
  "native plant switch off shows 20 segments",
  out.aplantOff.includes("单台动力 · 合计 20 段"),
  out.aplantOff.slice(0, 200),
);
await evalJS(`document.querySelectorAll('.power-source-chips .power-item-chip')[0]?.click(); true`);
await sleep(550);
check("native plant switch back restores 24 segments", (await stateText()).includes("2 台并联 ×0.6 · 合计 24 段"));

await gotoCalc(AVENGER, "Avenger Stalker");
out.avengerPanel = await stateText();
check("native Avenger default SCM panel", out.avengerPanel.includes("已用 14 / 14 段"), out.avengerPanel.slice(0, 180));
await clickAria("武器 系统开关");
await sleep(450);
check(
  "native weapon switch off zeroes DPS",
  (await dps()).includes("0") && (await stateText()).includes("武器 已关闭"),
  (await dps()).slice(0, 100),
);
await clickAria("武器 系统开关");
await sleep(450);
check("native weapon switch on restores 4,593 DPS", (await dps()).includes("4,593"));

await clickAria("护盾 系统开关");
await sleep(450);
check(
  "native shield switch off shows shields offline",
  (await metrics()).includes("护盾离线") && !(await metrics()).includes("5,250"),
  (await metrics()).slice(0, 90),
);
await clickAria("护盾 系统开关");
await sleep(450);
check("native shield switch on restores 5,250 HP", (await metrics()).includes("5,250") && (await metrics()).includes("回复 1,108 / 秒"));

await evalJS(`document.querySelector('#calc-shields .loadout-row')?.click(); true`);
await waitFor(".sheet .is-empty-option");
const emptyCount = await evalJS(`document.querySelectorAll('.sheet .is-empty-option').length`);
await click(".sheet .is-empty-option");
await waitGone(".sheet");
await sleep(450);
out.emptyShieldRow = norm(await evalJS(`document.querySelector('#calc-shields .loadout-row')?.innerText || ''`));
check(
  "native component empty option works",
  emptyCount === 1 && out.emptyShieldRow.includes("空置") && (await metrics()).includes("2,625"),
  `${out.emptyShieldRow.slice(0, 80)} | ${(await metrics()).slice(0, 70)}`,
);
await click("#reset-stock");
await sleep(500);
check("native reset restores the shield", (await metrics()).includes("5,250"));

await evalJS(`document.querySelectorAll('.power-mode-switch .segmented-item')[1]?.click(); true`);
await sleep(550);
out.navPanel = await stateText();
check(
  "native NAV mode disables weapons and shields but powers quantum",
  (await norm(await evalJS(`document.querySelector('.power-mode-switch .segmented-item.active')?.innerText || ''`))) === "NAV 模式" &&
    (await dps()).includes("0") &&
    (await metrics()).includes("护盾离线") &&
    out.navPanel.includes("量子引擎 在线"),
  out.navPanel.slice(0, 240),
);
check("native NAV mode has no weapon under-power warning", !out.navPanel.includes("武器供电不足"));

out.pageErrors = await evalJS(`JSON.stringify(window.__errs || [])`);
out.cdpExceptions = exceptions;
out.networkLogErrors = networkErrors;
await evalJS(`(() => { if (!window.__lsBackup) return false; localStorage.clear(); for (const [k, v] of window.__lsBackup) localStorage.setItem(k, v); history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
await sleep(500);
console.log(JSON.stringify(out, null, 2));
fs.mkdirSync("docs/qa", { recursive: true });
const resultsFile = `native-loadout-v062-results${suffix}.json`;
fs.writeFileSync(
  `docs/qa/${resultsFile}`,
  JSON.stringify({ ranAt: new Date().toISOString(), apk: APK_VERSION, device: DEVICE_LABEL, checks, details: out, cdpExceptions: exceptions, networkLogErrors: networkErrors }, null, 2),
);
console.log(`Native loadout power QA: ${checks.filter((c) => c.pass).length}/${checks.length} passed; jsExceptions=${exceptions.length}; networkLogErrors=${networkErrors.length}`);
if (checks.some((c) => !c.pass) || exceptions.length) process.exitCode = 1;
ws.close();
