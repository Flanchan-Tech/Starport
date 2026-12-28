import fs from "node:fs";

const gameZh = JSON.parse(fs.readFileSync("src/i18n/game-zh.json", "utf8")).strings;
const L = (text) => gameZh[text] ?? text;
const CDP_PORT = process.env.CDP_PORT || "9222";
const QA_TAG = process.env.QA_TAG ?? "";
const DEVICE_LABEL = process.env.DEVICE_LABEL || "Android device";
const APK_VERSION = process.env.QA_APK_VERSION || "0.7.2";
const suffix = QA_TAG ? `-${QA_TAG}` : "";
const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
const target = list.find((item) => item.type === "page");
if (!target) throw new Error("No WebView page target");
const ws = new WebSocket(target.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
const exceptions = [];
const networkErrors = [];
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  } else if (message.method === "Runtime.exceptionThrown") {
    exceptions.push(
      message.params.exceptionDetails?.exception?.description || message.params.exceptionDetails?.text || "exception",
    );
  } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
    networkErrors.push(
    message.params.entry.url ? `${message.params.entry.text} (${message.params.entry.url})` : message.params.entry.text,
  );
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
const waitExpr = async (expression, timeout = 25000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(expression)) === true) return true;
    await sleep(300);
  }
  return false;
};
const click = async (selector) =>
  evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const clickChip = async (text) =>
  evalJS(`(() => { const el = [...document.querySelectorAll('.craft-preset-chip')].find((node) => (node.textContent || '').trim() === ${JSON.stringify(text)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const navigate = async (route) => {
  await evalJS(`(() => { location.href = ${JSON.stringify(route)}; return true; })()`);
  await sleep(1400);
};
const normalize = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const checks = [];
const check = (name, condition, detail = "") => {
  checks.push({ name, pass: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
const backup = JSON.parse(await evalJS(`JSON.stringify(Object.entries(localStorage))`));
const blueprints = JSON.parse(fs.readFileSync("src/datasets/blueprints.json", "utf8"));
const p4 = blueprints.find((blueprint) => blueprint.name === "P4-AR Rifle");
const out = {
  apk: APK_VERSION,
  device: DEVICE_LABEL,
  platform: await evalJS(`window.Capacitor?.getPlatform?.() || 'unknown'`),
  checks,
  exceptions,
  networkLogErrors: networkErrors,
};

const setInput = async (selector, value) =>
  evalJS(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return 'NOT_FOUND';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return 'set';
  })()`);
const statText = async (label) =>
  normalize(
    await evalJS(`(() => {
      const el = [...document.querySelectorAll('.craft-stat')].find((node) => (node.textContent || '').includes(${JSON.stringify(label)}));
      return el ? el.textContent : '';
    })()`),
  );

try {
  await evalJS(`
    localStorage.setItem('starport.language.v1', 'zh-CN');
    localStorage.setItem('starport.data.auto.v1', '0');
    localStorage.setItem('starport.data.lastCheck.v1', String(Date.now()));
    localStorage.removeItem('starport.loadouts.v1');
    true
  `);

  // ---- Loadout manager on a real WebView ----
  await navigate("/calculator");
  await waitFor(".loadout-toolbar");
  await waitFor("#calc-shields .loadout-row");
  check("native loadout toolbar is present", (await waitFor("#loadout-name-input")) === true);
  const shieldBefore = normalize(await evalJS(`document.querySelector('#calc-shields .loadout-row')?.innerText || ''`));
  await click("#calc-shields .loadout-row");
  await waitFor(".sheet .option-row");
  await evalJS(`document.querySelectorAll('.sheet .option-row')[1]?.click()`);
  await waitExpr(`!document.querySelector('.sheet')`);
  await sleep(250);
  const shieldAfter = normalize(await evalJS(`document.querySelector('#calc-shields .loadout-row')?.innerText || ''`));
  check("native shield swap changes the loadout", shieldAfter !== shieldBefore && shieldAfter.length > 0, shieldAfter.slice(0, 80));
  await click("#open-shopping");
  await waitFor(".shopping-row");
  const shopping = normalize(await evalJS(`document.querySelector('.sheet')?.innerText || ''`));
  check("native shopping list shows the changed part", shopping.includes("护盾发生器") && shopping.includes("×1"), shopping.slice(0, 110));
  await click(".sheet-close");
  await waitExpr(`!document.querySelector('.sheet')`);
  await setInput("#loadout-name-input", "原生方案测试");
  await click("#loadout-save-btn");
  await waitExpr(`JSON.parse(localStorage.getItem('starport.loadouts.v1') || '[]').some((item) => item.name === '原生方案测试')`);
  const savedRaw = await evalJS(`JSON.stringify(JSON.parse(localStorage.getItem('starport.loadouts.v1') || '[]'))`);
  const saved = JSON.parse(savedRaw || "[]");
  check("native loadout name is saved", saved[0]?.name === "原生方案测试", saved.map((item) => item.name).join(","));
  await click("#open-share");
  await waitFor(".share-code[readonly]");
  const shareCode = await evalJS(`document.querySelector('.share-code[readonly]')?.value || ''`);
  await click(".sheet-close");
  await waitExpr(`!document.querySelector('.sheet')`);
  check("native share code starts with SP1", String(shareCode).startsWith("SP1:") && shareCode.length > 80, `${String(shareCode).slice(0, 26)} (${shareCode.length})`);
  await click("#reset-stock");
  await waitExpr(`!document.querySelector('#reset-stock') || document.querySelector('#reset-stock').disabled === true`);
  await click("#open-share");
  await waitFor(".share-code-input");
  await evalJS(`(() => {
    const el = document.querySelector('.share-code-input');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(shareCode)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await click("#import-share-code");
  await waitExpr(`document.querySelector('#loadout-name-input')?.value === '原生方案测试'`);
  check("native importing the code restores name and shield", (await evalJS(`document.querySelector('#loadout-name-input')?.value`)) === "原生方案测试" && normalize(await evalJS(`document.querySelector('#calc-shields .loadout-row')?.innerText || ''`)) === shieldAfter);
  await click("#open-loadouts");
  await waitFor(".saved-loadout-open");
  const loadoutText = normalize(await evalJS(`document.querySelector('.sheet')?.innerText || ''`));
  check("native my-loadouts sheet lists the saved scheme", loadoutText.includes("原生方案测试") && loadoutText.includes("DPS"), loadoutText.slice(0, 100));
  await click(".sheet-close");
  await waitExpr(`!document.querySelector('.sheet')`);

  // ---- Blueprint fabricator ----
  await navigate(`/craft?blueprint=${p4.id}`);
  await waitFor(".craft-card");
  await sleep(400);
  const defaultOverall = normalize(await evalJS(`document.querySelector('.craft-overall b')?.textContent || ''`));
  const defaultDps = await statText("衍生 DPS");
  check("native fabricator defaults to Q500 and 162.0 DPS", defaultOverall === "Q500" && defaultDps.includes("162.0 DPS"), `${defaultOverall} | ${defaultDps}`);
  await clickChip("1000");
  await sleep(300);
  const maxOverall = normalize(await evalJS(`document.querySelector('.craft-overall b')?.textContent || ''`));
  const maxDps = await statText("衍生 DPS");
  const maxRecoil = await statText("后坐力平滑度");
  check("native Q1000 produces 195.0 DPS and 64% recoil", maxOverall === "Q1000" && maxDps.includes("195.0 DPS") && maxRecoil.includes("64.0%"), `${maxOverall} | ${maxDps} | ${maxRecoil}`);
  await clickChip("500");
  await evalJS(`(() => {
    const el = document.querySelector('input[type=range][aria-label="Iron 品质"]');
    if (!el) return 'NOT_FOUND';
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, '1000');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
  const mixedOverall = normalize(await evalJS(`document.querySelector('.craft-overall b')?.textContent || ''`));
  check("native single-slot quality yields weighted Q625", mixedOverall === "Q625", mixedOverall);
  await evalJS(`location.href = '/craft'; true`);
  await waitFor(".sheet .craft-pick-row");
  check("native blueprint picker opens", (await evalJS(`document.querySelectorAll('.sheet .craft-pick-row').length`)) === 60);

  // ---- Wikelo Emporium codex (v0.6.1) ----
  await navigate("/ships");
  await waitFor(".ship-mode-switch");
  const shipTabs = normalize(await evalJS(`[...document.querySelectorAll('.ship-mode-switch .segmented-item')].map((el) => el.textContent).join(' | ')`));
  check("native standard ship codex shows 250 ships and 76 Wikelo offers", shipTabs.includes("250") && shipTabs.includes("76"), shipTabs);
  await setInput(".search-box input", "Wikelo");
  await sleep(350);
  check("native normal ship search hides Wikelo specials", (await evalJS(`!!document.querySelector('.empty-state') && !document.querySelector('.card-list .ship-card')`)) === true);
  await evalJS(`[...document.querySelectorAll('.ship-mode-switch .segmented-item')][1]?.click(); true`);
  await waitFor(".wikelo-card");
  await sleep(300);
  check("native Wikelo tab lists 76 exchanges", (await evalJS(`document.querySelectorAll('.wikelo-card').length`)) === 76);
  check("native Wikelo tab exposes 47 vehicle links", (await evalJS(`document.querySelectorAll('.wikelo-ship-link').length`)) === 47);
  await setInput(".wikelo-catalog .search-box input", "Mirai Pulse");
  await sleep(400);
  const baseCard = normalize(await evalJS(`document.querySelector('.wikelo-card')?.innerText || ''`));
  check("native Wikelo search finds the base fallback", baseCard.includes(L("Mirai Pulse")) && baseCard.includes("基础载具详情"), baseCard.slice(0, 100));
  await click(".wikelo-card .wikelo-recipe-link");
  await waitFor(".sheet .wikelo-detail-list");
  const wikeloSheet = normalize(await evalJS(`document.querySelector('.sheet')?.innerText || ''`));
  check("native Wikelo detail sheet lists rewards and materials", wikeloSheet.includes("可兑换奖励") && wikeloSheet.includes("所需材料"), wikeloSheet.slice(0, 100));
  await click(".sheet-close");
  await waitExpr(`!document.querySelector('.sheet')`);
  await click(".wikelo-ship-link");
  await waitExpr(`location.pathname.startsWith('/ships/') && !!document.querySelector('.ship-detail-page h1')`);
  check("native base Wikelo link opens the base vehicle", (await evalJS(`document.querySelector('.ship-detail-page h1')?.textContent`)) === L("Pulse"));
} catch (error) {
  out.fatal = String(error);
  console.log("FATAL", String(error));
} finally {
  await evalJS(`(() => {
    localStorage.clear();
    const backup = ${JSON.stringify(backup)};
    for (const [key, value] of backup) localStorage.setItem(key, value);
    return true;
  })()`);
  await navigate("/");
}

check("no JavaScript exceptions", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
console.log(`Native v0.6 QA: ${checks.filter((item) => item.pass).length}/${checks.length} passed; exceptions=${exceptions.length}; networkLogErrors=${networkErrors.length}`);
fs.writeFileSync(`docs/qa/native-v06-results${suffix}.json`, JSON.stringify(out, null, 2));
await send("Runtime.disable");
ws.close();
