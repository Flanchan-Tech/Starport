import fs from "node:fs";

const gameZh = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const L = (text) => gameZh[text] ?? text;
const CDP_PORT = process.env.CDP_PORT || "9222";
const QA_TAG = process.env.QA_TAG || "";
const DEVICE_LABEL = process.env.DEVICE_LABEL || "Android 16 emulator (540x1200, density 210)";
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
    networkErrors.push(`log: ${m.params.entry.text}`);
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
    await sleep(350);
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
const shot = async (name) => {
  const s = await send("Page.captureScreenshot", { format: "png" });
  if (s.result?.data) fs.writeFileSync(`docs/screenshots/${name}${suffix}.png`, Buffer.from(s.result.data, "base64"));
};
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const out = {};
const checks = [];
const check = (name, cond, detail = "") => {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};
const metrics = async () => norm(await evalJS(`document.querySelector('.calc-metrics')?.innerText || ''`));
const waitForShip = async (name, timeout = 15000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const current = await evalJS(`document.querySelector('.ship-select-text b')?.textContent?.trim() || ''`);
    if (current === name || current === L(name)) return true;
    await sleep(300);
  }
  return false;
};
const gotoCalc = async (ship, shipName) => {
  const path = `/calculator?ship=${ship}`;
  await evalJS(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  const navigated =
    (await waitFor(".calc-metrics", 8000)) && (await waitForShip(shipName, 10000));
  if (!navigated) {
    await evalJS(`location.href = ${JSON.stringify(path)}; true`);
    await sleep(1200);
    await waitFor(".calc-metrics", 30000);
    await waitForShip(shipName, 20000);
  }
  await sleep(500);
};
const click = async (selector) => evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const clickText = async (selector, text) => evalJS(`(() => { const els = [...document.querySelectorAll(${JSON.stringify(selector)})]; const el = els.find((e) => (e.textContent || '').trim() === ${JSON.stringify(text)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const chooseOption = async (text) => evalJS(`(() => { const rows = [...document.querySelectorAll('.sheet .option-row')]; const row = rows.find((r) => (r.querySelector('.option-main b')?.textContent || '').includes(${JSON.stringify(L(text))})); if (!row) return 'NOT_FOUND'; row.click(); return 'clicked'; })()`);
const clickAria = async (label) => evalJS(`(() => { const el = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(label)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const stateText = async () => norm(await evalJS(`document.querySelector('#calc-state .power-panel')?.innerText || ''`));

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
// A previous suite may have left the Power panel in NAV mode in React state.
// Start from a fresh document so the persisted stock/ship mode is used.
await send("Page.reload");
await sleep(2200);
await evalJS(`(() => { window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason))); return true; })()`);
if (QA_TAG) {
  // Never leave test loadouts behind on a real device: snapshot and restore the whole WebView localStorage.
  await evalJS(`(() => { window.__lsBackup = Object.entries(localStorage); return true; })()`);
}

const AVENGER = "97648869-5fa5-42da-b804-4d9314289539";
const HERALD = "36726a9f-7e14-4942-bc4f-1a398b5bef6a";
const HORNET = "6759360c-8b2f-4a89-b7c6-82e94b873c1b";

// ---- Avenger: stock / components / rack / flight / save / load / reset ----
await gotoCalc(AVENGER, "Avenger Stalker");
out.avengerStock = await metrics();
check(
  "native Avenger stock metrics",
  out.avengerStock.includes("5,250") &&
    out.avengerStock.includes("1,108") &&
    out.avengerStock.includes("61.2 Gm") &&
    out.avengerStock.includes("14 / 14") &&
    out.avengerStock.includes("27.2 / 19.1") &&
    out.avengerStock.includes("1,001 m") &&
    out.avengerStock.includes("262 / 1,425"),
  out.avengerStock,
);
out.avengerState = await stateText();
check(
  "native ship-state panel",
  out.avengerState.includes("已用 14 / 14 段") &&
    out.avengerState.includes("2 电 949 m") &&
    out.avengerState.includes("3 电 1,001 m") &&
    out.avengerState.includes("5 电 1,105 m") &&
    out.avengerState.includes("探测灵敏度 IR 80%") &&
    out.avengerState.includes("信号特征") &&
    out.avengerState.includes("EM 10,468") &&
    out.avengerState.includes("CS 截面 6,515 × 2,231 × 8,925"),
  out.avengerState.slice(0, 380),
);
await evalJS(`document.querySelector('#calc-state')?.scrollIntoView({block:'start'}); true`);
await sleep(500);
await shot("android-calculator-v3-power");
await evalJS(`window.scrollTo(0, 0); true`);
await sleep(250);
await shot("android-calculator-v3-top");

// Manual pip controls: radar power changes the effective aim distance; auto restores.
await clickAria("雷达 减少一段供电");
await sleep(450);
const radarDown = await metrics();
check("native radar power changes aim", radarDown.includes("949 m") && radarDown.includes("2/5 电"), radarDown);
await clickAria("雷达 增加一段供电");
await sleep(450);
check("native radar power can be restored", (await metrics()).includes("1,001 m"));
await click(".power-auto-btn");
await sleep(450);
check("native auto power restores radar", (await metrics()).includes("1,001 m"));

await click("#calc-shields .loadout-row");
await waitFor(".sheet .option-row");
await chooseOption("FR-66");
await waitGone(".sheet");
let rowText = norm(await evalJS(`document.querySelector('#calc-shields .loadout-row')?.innerText || ''`));
check("native shield swap", rowText.includes("FR-66"), rowText);
const afterShield = await metrics();
check("native shield metric", afterShield.includes("6,332") && afterShield.includes("1,067") && afterShield !== out.avengerStock, afterShield);

await click("#calc-power .loadout-row");
await waitFor(".sheet .option-row");
await chooseOption("Helios IP-10");
await waitGone(".sheet");
await click("#calc-coolers .loadout-row");
await waitFor(".sheet .option-row");
await chooseOption("Glacier");
await waitGone(".sheet");
await click("#calc-quantum .loadout-row");
await waitFor(".sheet .option-row");
await chooseOption("Atlas");
await waitGone(".sheet");
await click("#calc-radar .loadout-row");
await waitFor(".sheet .option-row");
await chooseOption("V801-11");
await waitGone(".sheet");
await click("#calc-flight .loadout-list .loadout-row");
await waitFor(".sheet .option-row");
out.flightOptions = await evalJS(`JSON.stringify([...document.querySelectorAll('.sheet .option-row .option-main > b')].map((b) => b.textContent))`);
await chooseOption("HND");
await waitGone(".sheet");
out.avengerCustom = await metrics();
check(
  "native components + flight recalculated",
  out.avengerCustom.includes("79.5 Gm") &&
    out.avengerCustom.includes("17 / 17") &&
    out.avengerCustom.includes("29.5 / 25.1") &&
    out.avengerCustom.includes("254 / 1,400") &&
    out.avengerCustom.includes("1,230 m"),
  out.avengerCustom,
);

// Scroll to components for a screenshot
await evalJS(`document.querySelector('#calc-shields')?.scrollIntoView({block:'start'}); true`);
await sleep(500);
await shot("android-calculator-components");
await evalJS(`window.scrollTo(0, 0); true`);

// Rack swap on Avenger: MSD-322 2xS2 -> MSD-313 1xS3, then change its missile
await click("#calc-missiles .rack-head");
await waitFor(".sheet .option-row");
out.avengerRackSheet = norm(await evalJS(`document.querySelector('.sheet-subtitle')?.innerText || ''`));
await chooseOption("MSD-313");
await waitGone(".sheet");
out.avengerRack = norm(await evalJS(`document.querySelector('.rack-card')?.innerText || ''`));
const avSlotCount = await evalJS(`document.querySelector('.rack-card')?.querySelectorAll('.rack-slot').length ?? -1`);
check("native Avenger rack swap", out.avengerRack.includes("MSD-313") && out.avengerRack.includes("1 × S3") && avSlotCount === 1, `${out.avengerRack} | slots=${avSlotCount}`);
await click(".rack-card .rack-slot");
await waitFor(".sheet .option-row");
await click(".sheet .option-row");
await waitGone(".sheet");
out.avengerMissile = norm(await evalJS(`document.querySelector('.rack-card')?.innerText || ''`));

// Save and reload
await click("#loadout-save-btn");
await sleep(500);
const savedRaw = await evalJS(`localStorage.getItem('starport.loadouts.v1')`);
const saved = JSON.parse(savedRaw || "[]")[0];
check("native save new shape", !!(saved && saved.racks && saved.components), saved ? Object.keys(saved).join(",") : "none");
check("native save power state", !!(saved && saved.power && typeof saved.powerAuto === "boolean"), saved ? JSON.stringify(saved.power) : "none");
const savedMetrics = await metrics();
await evalJS(`(() => { history.pushState({}, '', ${JSON.stringify(`/calculator?ship=${AVENGER}&loadout=${saved.id}`)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
await sleep(1200);
out.reloaded = await metrics();
check("native saved loadout restored", out.reloaded === savedMetrics, out.reloaded);
await click("#reset-stock");
await sleep(700);
check("native reset to stock", (await metrics()) === out.avengerStock, await metrics());

// ---- Herald: S1-S2 weapon selection ----
await gotoCalc(HERALD, "Herald");
await evalJS(`document.querySelectorAll('#calc-weapons .loadout-row')[1]?.click(); true`);
await waitFor(".sheet .option-row");
out.heraldGunSheet = norm(await evalJS(`document.querySelector('.sheet-subtitle')?.innerText || ''`));
const heraldChips = await evalJS(`JSON.stringify([...document.querySelectorAll('.sheet .chip-scroll')][0].querySelectorAll('.chip').length)`);
await clickText(".sheet .chip", "S1");
await sleep(300);
out.heraldOptionCount = await evalJS(`document.querySelectorAll('.sheet .option-row').length`);
await chooseOption("Dominance-1 Scattergun");
await waitGone(".sheet");
out.heraldRow = norm(await evalJS(`document.querySelectorAll('#calc-weapons .loadout-row')[1]?.innerText || ''`));
check("native Herald S1 gun", out.heraldRow.includes(L("Dominance-1 Scattergun")), `${out.heraldGunSheet} | ${out.heraldRow} | sizeChips=${heraldChips}`);

// ---- Hornet: S3-S4 rack selection ----
await gotoCalc(HORNET, "F7A Hornet Mk II");
await click("#calc-missiles .rack-head");
await waitFor(".sheet .option-row");
out.hornetRackSheet = norm(await evalJS(`document.querySelector('.sheet-subtitle')?.innerText || ''`));
await clickText(".sheet .chip", "S4");
await sleep(350);
await shot("android-rack-sizes");
await chooseOption("MSD-414 Missile Rack");
await waitGone(".sheet");
out.hornetRack = norm(await evalJS(`document.querySelector('.rack-card')?.innerText || ''`));
const hornetSlots = await evalJS(`document.querySelector('.rack-card')?.querySelectorAll('.rack-slot').length ?? -1`);
check("native Hornet S4 rack", out.hornetRack.includes("MSD-414") && out.hornetRack.includes("1 × S4") && hornetSlots === 1, `${out.hornetRackSheet} | ${out.hornetRack} | slots=${hornetSlots}`);

// ---- Edge ships ----
for (const [label, id, shipName] of [
  ["Hull B", "0d690d1a-9f57-4976-bff1-ec46bf039e75", "MISC Hull B"],
  ["Idris-M", "f0caa993-4c6b-4402-8ef1-d91879060f3b", "Idris-M"],
]) {
  await gotoCalc(id, shipName);
  const m = await metrics();
  out[label] = m;
  check(`native ${label} edge page`, m.includes("护盾 HP"), m);
  if (label === "Hull B") {
    const pageText = norm(await evalJS(`document.body.innerText`));
    check("native Hull B shield power cap", pageText.includes("最多 2 个供电") && !pageText.includes("电力超载"), pageText.slice(0, 180));
  }
}

out.pageErrors = await evalJS(`JSON.stringify(window.__errs || [])`);
out.cdpExceptions = exceptions;
out.networkLogErrors = networkErrors;
if (QA_TAG) {
  await evalJS(`(() => { if (!window.__lsBackup) return false; localStorage.clear(); for (const [k, v] of window.__lsBackup) localStorage.setItem(k, v); history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  await sleep(500);
}
console.log(JSON.stringify(out, null, 2));
fs.mkdirSync("docs/qa", { recursive: true });
const resultsFile = QA_TAG ? `native-calculator-results-${QA_TAG}.json` : "native-calculator-results.json";
fs.writeFileSync(
  `docs/qa/${resultsFile}`,
  JSON.stringify({ ranAt: new Date().toISOString(), apk: "0.7.2", device: DEVICE_LABEL, checks, details: out, cdpExceptions: exceptions, networkLogErrors: networkErrors }, null, 2),
);
console.log(`Native QA: ${checks.filter((c) => c.pass).length}/${checks.length} passed; jsExceptions=${exceptions.length}; networkLogErrors=${networkErrors.length}`);
if (checks.some((c) => !c.pass) || exceptions.length) process.exitCode = 1;
ws.close();
