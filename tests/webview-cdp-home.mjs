import fs from "node:fs";

const CDP_PORT = process.env.CDP_PORT || "9223";
const QA_TAG = process.env.QA_TAG ?? "";
const DEVICE_LABEL = process.env.DEVICE_LABEL || "Android device";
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
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++seq;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => {
      if (pending.has(i)) {
        pending.delete(i);
        res({ timeout: true, id: i });
      }
    }, 30000);
  });
const evalJS = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.timeout) return "__TIMEOUT__";
  if (r.result?.exceptionDetails)
    return "ERR:" + (r.result.exceptionDetails.text || "") + ":" + (r.result.exceptionDetails.exception?.description || "").slice(0, 300);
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
const waitExpr = async (expression, timeout = 30000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await evalJS(expression)) === true) return true;
    await sleep(400);
  }
  return false;
};
const shot = async (name) => {
  const s = await send("Page.captureScreenshot", { format: "png" });
  if (s.result?.data) fs.writeFileSync(`docs/screenshots/${name}${suffix}.png`, Buffer.from(s.result.data, "base64"));
};
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const click = async (selector) => evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'NOT_FOUND'; el.click(); return 'clicked'; })()`);
const goto = async (path) => {
  await evalJS(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
  await sleep(900);
};
const scrollTo = async (selector) => {
  await evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'NOT_FOUND'; el.scrollIntoView({ block: 'start' }); return 'scrolled'; })()`);
  await sleep(500);
};

const out = {};
const checks = [];
const check = (name, cond, detail = "") => {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " :: " + detail : ""}`);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");

// Preserve the real device state; this QA temporarily clears the RSI caches to prove a live native fetch.
const backupRaw = await evalJS(`JSON.stringify(Object.entries(localStorage))`);
const backup = JSON.parse(backupRaw);

try {
  await goto("/");
  await waitFor(".hero-feed-main", 20000);
  await evalJS(`localStorage.removeItem('starport.rsi.hero.v2'); localStorage.removeItem('starport.rsi.status.v2'); localStorage.removeItem('starport.liveCounts.v1'); localStorage.removeItem('starport.rsi.roadmap.v1'); localStorage.removeItem('starport.campaign.v1'); true`);
  await evalJS(`location.href = '/'; true`);
  await sleep(3500);
  await waitFor(".hero-feed-main", 25000);
  // wait for the live RSI / UEX / Wiki data to settle on the device
  await waitExpr(`!!localStorage.getItem('starport.rsi.hero.v2')`, 30000);
  await waitExpr(`document.querySelectorAll('.status-row').length === 3`, 30000);
  await waitExpr(`!!localStorage.getItem('starport.liveCounts.v1')`, 40000);
  await waitExpr(`!!document.querySelector('.roadmap-next-name')`, 45000);
  await waitExpr(`document.querySelectorAll('.campaign-stats b').length === 3`, 30000);
  await sleep(600);

  out.platform = await evalJS(`window.Capacitor?.getPlatform?.() || 'unknown'`);
  check("native platform is Android", out.platform === "android", String(out.platform));

  // Prove the native bridge itself can read the official status endpoint.
  const probeRaw = await evalJS(`(async () => {
    try {
      const plugin = window.Capacitor?.Plugins?.CapacitorHttp;
      if (!plugin) return JSON.stringify({ error: 'no CapacitorHttp plugin' });
      const res = await plugin.get({
        url: 'https://status.robertsspaceindustries.com/index.json',
        responseType: 'text',
        headers: { Accept: 'application/json' },
        connectTimeout: 15000,
        readTimeout: 15000
      });
      const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      return JSON.stringify({ status: res.status, hasPU: text.includes('Persistent Universe'), len: text.length });
    } catch (error) {
      return JSON.stringify({ error: String(error) });
    }
  })()`);
  let probe = {};
  try {
    probe = JSON.parse(probeRaw);
  } catch {
    probe = { error: String(probeRaw) };
  }
  check("native HTTP bridge reads official RSI status", probe.status === 200 && probe.hasPU, JSON.stringify(probe));

  const hero = await evalJS(`JSON.stringify({
    feed: document.querySelector('.hero-feed-main')?.textContent?.trim() || '',
    video: document.querySelector('.home-hero-video')?.getAttribute('src') || '',
    cache: JSON.parse(localStorage.getItem('starport.rsi.hero.v2') || 'null')
  })`);
  out.hero = JSON.parse(hero);
  check("hero was fetched live on device", out.hero.feed.startsWith("RSI 官网头图 · ") && out.hero.video.startsWith("https://media.robertsspaceindustries.com/"), `${out.hero.feed} | ${out.hero.video}`);
  check("hero cache exists after the native fetch", Boolean(out.hero.cache?.contentUrl), out.hero.cache?.contentUrl || "missing");

  const sectionOrder = await evalJS(`JSON.stringify([...document.querySelectorAll('.home-body > section')].map((node) => node.querySelector('.section-title')?.textContent?.trim() || ''))`);
  out.sectionOrder = JSON.parse(sectionOrder);
  check(
    "section order: news → ship → events → status → roadmap → crowdfunding",
    JSON.stringify(out.sectionOrder) === JSON.stringify(["最新情报", "今日舰船", "活动日程", "服务器状态", "开发路线图", "众筹里程碑"]),
    out.sectionOrder.join(" / "),
  );
  const roadmap = JSON.parse(await evalJS(`JSON.stringify({
    live: document.querySelector('#home-roadmap .roadmap-live')?.textContent?.trim() || '',
    next: document.querySelector('#home-roadmap .roadmap-next-name')?.textContent?.trim() || '',
    nextMeta: document.querySelector('#home-roadmap .roadmap-next-meta')?.textContent?.trim() || '',
    later: document.querySelector('#home-roadmap .roadmap-later-main b')?.textContent?.trim() || '',
    roundup: document.querySelector('#home-roadmap .roadmap-foot a')?.textContent?.trim() || '',
    cache: !!localStorage.getItem('starport.rsi.roadmap.v1')
  })`));
  out.roadmap = roadmap;
  check(
    "native official roadmap renders live + next release from RSI API",
    roadmap.live.includes("LIVE") && roadmap.next.length > 0 && roadmap.nextMeta.includes("项计划特性") && roadmap.cache,
    JSON.stringify(roadmap),
  );
  const campaign = JSON.parse(await evalJS(`JSON.stringify({
    total: document.querySelector('#home-campaign .campaign-total strong')?.textContent?.trim() || '',
    milestone: document.querySelector('#home-campaign .campaign-meter-head b')?.textContent?.trim() || '',
    remaining: document.querySelector('#home-campaign .campaign-meter-foot')?.textContent?.trim() || '',
    supporters: document.querySelector('#home-campaign .campaign-stats b')?.textContent?.trim() || '',
    bars: document.querySelectorAll('#home-campaign .campaign-stats b').length,
    cache: !!localStorage.getItem('starport.campaign.v1')
  })`));
  out.campaign = campaign;
  check(
    "native crowdfunding renders total, milestone and supporters from Wiki API",
    /^\$[\d,]+$/.test(campaign.total) && campaign.milestone.startsWith("$") && campaign.bars === 3 && campaign.supporters.length > 0 && campaign.cache,
    JSON.stringify(campaign),
  );
  const navGone = await evalJS(`document.querySelectorAll('.feature-grid, .feature-tile').length === 0 && !document.body.innerText.includes('航行终端')`);
  check("navigation terminal removed", navGone === true);

  const strip = JSON.parse(await evalJS(`JSON.stringify((() => {
    const hero = document.querySelector('.home-hero')?.getBoundingClientRect();
    const stats = document.querySelector('.home-stats')?.getBoundingClientRect();
    const news = document.querySelector('#home-news')?.getBoundingClientRect();
    return {
      direct: [...(document.querySelector('.home-page')?.children || [])].slice(0, 3).map((node) => node.className || node.tagName),
      labels: [...document.querySelectorAll('.home-stat-label')].map((node) => node.textContent?.trim()),
      values: [...document.querySelectorAll('.home-stat-value')].map((node) => node.textContent?.trim()),
      cache: JSON.parse(localStorage.getItem('starport.liveCounts.v1') || 'null'),
      heroBottom: hero?.bottom ?? null,
      statsTop: stats?.top ?? null,
      statsBottom: stats?.bottom ?? null,
      newsTop: news?.top ?? null
    };
  })())`));
  out.stats = strip;
  check(
    "stats strip is back under the hero, bridging the news transition",
    JSON.stringify(strip.direct) === JSON.stringify(["home-hero", "home-stats glass", "page-pad home-body"]) &&
      strip.statsTop !== null &&
      strip.heroBottom !== null &&
      strip.newsTop !== null &&
      strip.statsTop < strip.heroBottom &&
      strip.newsTop > strip.statsBottom,
    `${strip.direct.join(" → ")}; heroBottom=${strip.heroBottom}, statsTop=${strip.statsTop}, newsTop=${strip.newsTop}`,
  );
  check(
    "stats strip shows four auto-refreshed counts",
    JSON.stringify(strip.labels) === JSON.stringify(["收录舰船", "UEX 物品", "制造蓝图", "交易商品"]) &&
      strip.cache?.uexItems > 0 &&
      strip.cache?.blueprints > 0 &&
      strip.cache?.commodities > 0 &&
      strip.cache?.fetchedAt > 0,
    JSON.stringify({
      labels: strip.labels,
      values: strip.values,
      cache: strip.cache,
    }),
  );

  const featuredBefore = norm(await evalJS(`document.querySelector('.featured-title-wrap h3')?.textContent || ''`));
  const featuredActions = await evalJS(`JSON.stringify([...document.querySelectorAll('.featured-actions .btn, .featured-actions button')].map((el) => el.textContent.trim()))`);
  out.featuredBefore = featuredBefore;
  out.featuredActions = JSON.parse(featuredActions);
  check(
    "today's ship has DPS / specs / shuffle actions",
    out.featuredActions.some((x) => x.includes("DPS 配装")) && out.featuredActions.some((x) => x.includes("完整规格")) && out.featuredActions.some((x) => x.includes("换一艘")),
    out.featuredActions.join(" · "),
  );
  await click(".featured-shuffle");
  await sleep(300);
  const featuredAfter = norm(await evalJS(`document.querySelector('.featured-title-wrap h3')?.textContent || ''`));
  out.featuredAfter = featuredAfter;
  check("shuffle changes today's ship", featuredBefore !== featuredAfter, `${featuredBefore} → ${featuredAfter}`);
  await click(".featured-fav");
  await sleep(200);
  const fav = await evalJS(`JSON.stringify({ pressed: document.querySelector('.featured-fav')?.getAttribute('aria-pressed'), saved: JSON.parse(localStorage.getItem('starport.favorites.v1') || '[]').length })`);
  out.favorite = JSON.parse(fav);
  check("favorite button saves a ship on device", out.favorite.pressed === "true" && out.favorite.saved > 0, JSON.stringify(out.favorite));
  await click(".featured-fav");
  await sleep(150);

  const events = JSON.parse(await evalJS(`JSON.stringify([...document.querySelectorAll('.event-card')].map((node) => ({
    text: node.innerText.replace(/\\s+/g, ' '),
    active: node.classList.contains('active'),
    imageLoaded: [...node.querySelectorAll('img')].every((img) => img.complete && img.naturalWidth > 0)
  })))`));
  out.events = events;
  check("four festival cards are rendered", events.length === 4, events.map((e) => e.text.split(" ")[1] || e.text.slice(0, 10)).join("、"));
  check("festival cards include Luminalia / Red Festival / Invictus / Foundation", ["光灯节", "火红节", "舰队周", "奠基节"].every((name) => events.some((e) => e.text.includes(name))));
  check("festival icons loaded on device", events.every((e) => e.imageLoaded), JSON.stringify(events.map((e) => e.imageLoaded)));
  check(
    "ongoing festivals show remaining days; upcoming festivals show days from now",
    events.every((e) =>
      e.active
        ? e.text.includes("进行中") && /今天结束|还剩 \d+ 天/.test(e.text)
        : /距今 \d+ 天/.test(e.text) && !/还剩/.test(e.text),
    ),
    JSON.stringify(events.map((e) => ({ active: e.active, text: e.text.slice(0, 70) }))),
  );
  check("active festival is marked", events.some((e) => e.active && e.text.includes("进行中") && /还剩 \d+ 天/.test(e.text)));
  const eventColumns = await evalJS(`getComputedStyle(document.querySelector('.event-grid')).gridTemplateColumns.split(' ').filter(Boolean).length`);
  check("festival cards use a 2-column grid", eventColumns === 2, String(eventColumns));

  const statusRows = JSON.parse(await evalJS(`JSON.stringify([...document.querySelectorAll('.status-row')].map((r) => r.innerText.replace(/\\s+/g, ' ')))`));
  const statusSummary = norm(await evalJS(`document.querySelector('.status-summary h3')?.textContent || ''`));
  out.statusRows = statusRows;
  out.statusSummary = statusSummary;
  check("server status shows three systems", statusRows.length === 3, statusRows.join(" | "));
  check("server status labels PU / website / Arena Commander", ["持续性宇宙", "官网", "战斗竞技场"].every((name) => statusRows.some((row) => row.includes(name))));
  check("server status has a live summary", /全部系统运行正常|部分服务受影响|部分服务中断|部分系统维护中|状态未知/.test(statusSummary), statusSummary);
  check("server status fetched live on device", Boolean(await evalJS(`!!localStorage.getItem('starport.rsi.status.v2')`)));

  await shot("android-home-v04-top");
  await scrollTo("#home-ship");
  await shot("android-home-v04-ship");
  await scrollTo("#home-events");
  await shot("android-home-v04-events");
  await scrollTo("#home-status");
  await shot("android-home-v04-status");
  await scrollTo("#home-news");

  // UEX codex entry through the 图鉴 tab.
  await evalJS(`window.scrollTo(0, 0); true`);
  await click('.tabbar a[href="/codex"]');
  await waitFor(".database-uex-entry", 15000);
  const dbTitle = norm(await evalJS(`document.querySelector('.page-title')?.textContent || ''`));
  const dbTabs = JSON.parse(await evalJS(`JSON.stringify([...document.querySelectorAll('.segmented-item')].map((e) => e.innerText.replace(/\\s+/g, ' ')))`));
  out.database = { title: dbTitle, tabs: dbTabs };
  check("图鉴 opens the real database page", dbTitle === "资料库" && dbTabs.some((t) => t.includes("蓝图")) && dbTabs.some((t) => t.includes("任务")), `${dbTitle}: ${dbTabs.join(" / ")}`);
  const entryText = norm(await evalJS(`document.querySelector('.database-uex-entry')?.innerText || ''`));
  out.uexEntry = entryText;
  check("database exposes the UEX item codex entry", entryText.includes("今日 UEX 物品图鉴"), entryText);
  await shot("android-database-v04");
  await click(".database-uex-entry");
  await waitFor(".category-card", 15000);
  const uexTitle = norm(await evalJS(`document.querySelector('.page-title')?.textContent || ''`));
  const uexCats = await evalJS(`document.querySelectorAll('.category-card').length`);
  out.uex = { title: uexTitle, categories: uexCats };
  check("UEX entry opens the codex", uexTitle === "UEX 物品图鉴" && uexCats > 0, `${uexTitle}, ${uexCats}`);
  check("图鉴 tab stays active on UEX", norm(await evalJS(`document.querySelector('.tabbar .tab-item.active')?.innerText || ''`)) === "图鉴");
  await shot("android-uex-v04");

  out.exceptions = exceptions.slice();
  out.networkLogErrors = networkErrors.slice();
  check("no JavaScript exceptions", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
  check("no network error logs", networkErrors.length === 0, networkErrors.slice(0, 3).join(" | "));
} catch (error) {
  out.error = String(error);
  console.error("Native home QA crashed:", error);
} finally {
  // Restore the real device's localStorage and go back to the home route.
  await evalJS(`(() => {
    const backup = ${JSON.stringify(backup)};
    localStorage.clear();
    for (const [key, value] of backup) localStorage.setItem(key, value);
    history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo(0, 0);
    return true;
  })()`);
  await sleep(800);
  const passed = checks.filter((c) => c.pass).length;
  const result = {
    ranAt: new Date().toISOString(),
    apk: "0.7.2",
    device: DEVICE_LABEL,
    checks,
    passed,
    total: checks.length,
    details: out,
    cdpExceptions: exceptions,
    networkLogErrors: networkErrors,
  };
  fs.writeFileSync(`docs/qa/native-home-results${suffix}.json`, JSON.stringify(result, null, 2));
  console.log(`Native home QA: ${passed}/${checks.length} passed; exceptions=${exceptions.length}; networkLogErrors=${networkErrors.length}`);
  if (passed !== checks.length || exceptions.length) process.exitCode = 1;
  ws.close();
}
