import fs from "node:fs";
const list = await (await fetch("http://127.0.0.1:9222/json/list")).json();
const target = list.find(t => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = (method, params={}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.has(i)) { pending.delete(i); res({ timeout: true, id: i }); } }, 30000); });
const evalJS = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.timeout) return "__TIMEOUT__"; if (r.result?.exceptionDetails) return "ERR:" + (r.result.exceptionDetails.text || "") + ":" + (r.result.exceptionDetails.exception?.description || "").slice(0,200); return r.result?.result?.value; };
const waitFor = async (selector, timeout=25000) => { const start=Date.now(); while (Date.now()-start < timeout) { const ok = await evalJS(`!!document.querySelector(${JSON.stringify(selector)})`); if (ok === true) return true; await new Promise(r=>setTimeout(r,400)); } return false; };
const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); if (s.result?.data) fs.writeFileSync(`_qa/${name}.png`, Buffer.from(s.result.data, "base64")); };
await send("Page.enable");
const out = {};
out.start = await evalJS("(() => JSON.stringify({url:location.pathname, title:document.title, w:innerWidth, sw:document.documentElement.scrollWidth, pageH:document.documentElement.scrollHeight, video:document.querySelector('.home-hero-video')?.readyState ?? -1}))()");
// UEX API reachability from the native WebView origin
out.uexFetch = await evalJS("fetch('https://uexcorp.space/api/2.0/items_prices?id_item=171').then(r=>r.json()).then(j=>JSON.stringify({status:j.status, rows:(j.data||[]).length})).catch(e=>'ERR:'+e.message)");
out.uexCommodity = await evalJS("fetch('https://uexcorp.space/api/2.0/commodities_prices?id_commodity=1').then(r=>r.json()).then(j=>JSON.stringify({status:j.status, rows:(j.data||[]).length})).catch(e=>'ERR:'+e.message)");
// Home -> ships
await evalJS("document.querySelector('.hero-primary').click()");
out.shipsLoaded = await waitFor(".ship-card");
out.ships = await evalJS("(() => JSON.stringify({url:location.pathname, cards:document.querySelectorAll('.ship-card').length, h:document.documentElement.scrollHeight, sw:document.documentElement.scrollWidth}))()");
await shot("android-ships");
// Search filter
await evalJS("(() => { const i=document.querySelector('.search-box input'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,'Gladius'); i.dispatchEvent(new Event('input',{bubbles:true})); })()");
await new Promise(r=>setTimeout(r,1200));
out.filtered = await evalJS("document.querySelectorAll('.ship-card').length");
// Open detail
await evalJS("document.querySelector('.ship-card-main').click()");
out.detailLoaded = await waitFor(".ship-hero-copy h1");
out.detail = await evalJS("(() => JSON.stringify({url:location.pathname, name:document.querySelector('.ship-hero-copy h1')?.textContent, stats:document.querySelectorAll('.ship-key-stat').length, sects:document.querySelectorAll('.detail-section').length}))()");
await shot("android-ship-detail");
// Open calculator
await evalJS("document.querySelector('.detail-cta').click()");
out.calcLoaded = await waitFor(".dps-big");
out.calc = await evalJS("(() => JSON.stringify({url:location.pathname+location.search, ship:document.querySelector('.ship-select-text b')?.textContent, dps:document.querySelector('.dps-big')?.textContent, rows:document.querySelectorAll('.loadout-row').length}))()");
await shot("android-calculator");
// Open gun sheet and choose second option
await evalJS("document.querySelector('.loadout-row').click()");
out.sheetLoaded = await waitFor(".sheet .gun-option");
out.gunSheet = await evalJS("document.querySelectorAll('.sheet .gun-option').length");
await shot("android-gun-sheet");
await evalJS("document.querySelectorAll('.sheet .gun-option')[1].click()");
await new Promise(r=>setTimeout(r,800));
out.calcAfter = await evalJS("(() => JSON.stringify({dps:document.querySelector('.dps-big')?.textContent, selected:document.querySelector('.loadout-row .loadout-row-main b')?.textContent, sheet:!!document.querySelector('.sheet')}))()");
// Tab to database (图鉴) via tabbar, then open the UEX item codex entry
await evalJS("document.querySelector('.tabbar a[href=\"/codex\"]').click()");
out.databaseLoaded = await waitFor(".database-uex-entry");
out.database = await evalJS("(() => JSON.stringify({url:location.pathname, title:document.querySelector('.page-title')?.textContent, entry:document.querySelector('.database-uex-entry')?.innerText.replace(/\\s+/g,' '), h:document.documentElement.scrollHeight}))()");
await evalJS("document.querySelector('.database-uex-entry').click()");
out.codexLoaded = await waitFor(".category-card");
out.codex = await evalJS("(() => JSON.stringify({url:location.pathname, title:document.querySelector('.page-title')?.textContent, cats:document.querySelectorAll('.category-card').length, h:document.documentElement.scrollHeight}))()");
out.errors = await evalJS("window.__errs ? JSON.stringify(window.__errs) : 'n/a'");
console.log(JSON.stringify(out, null, 2));
ws.close();
