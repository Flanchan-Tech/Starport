#!/usr/bin/env node
/**
 * Read-only source health audit for Starport.
 *
 * This checks the upstream data endpoints used by the app and compares the
 * versions/counts with the bundled snapshots. It never modifies app data and
 * never touches the game installation. Run it from the repository root.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

const ROOT = process.cwd();
const TIMEOUT_MS = 120_000;
const checks = [];

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function textOf(url, options = {}) {
  const response = await fetchWithTimeout(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return { response, text: await response.text() };
}

async function bytesOf(url, options = {}) {
  const response = await fetchWithTimeout(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  return { response, bytes, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
}

async function inflatedJson(url) {
  const response = await fetchWithTimeout(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(stream).text());
}

async function check(name, source, run) {
  const started = Date.now();
  try {
    const value = await run();
    checks.push({ name, source, ok: true, durationMs: Date.now() - started, ...value });
    console.log(`PASS ${name}${value.remoteSummary ? ` :: ${value.remoteSummary}` : ""}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    checks.push({ name, source, ok: false, durationMs: Date.now() - started, error: message });
    console.log(`FAIL ${name} :: ${message}`);
  }
}

const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "src/datasets/meta.json"), "utf8"));
const localSourceMetaPath = path.join(ROOT, "src/i18n/game-zh.source.json");
const localSourceMeta = fs.existsSync(localSourceMetaPath)
  ? JSON.parse(fs.readFileSync(localSourceMetaPath, "utf8"))
  : null;

await check("erkul catalog", "https://cdn.erkul.games/LIVE/catalog.bin", async () => {
  const manifest = await inflatedJson("https://cdn.erkul.games/LIVE/catalog.bin");
  const remote = manifest.dataVersion ?? manifest.version ?? null;
  return {
    remote,
    local: meta.dataVersion,
    match: remote === meta.dataVersion,
    remoteSummary: `remote=${remote} local=${meta.dataVersion}`,
  };
});

await check("UEX game versions", "https://uexcorp.space/api/2.0/game_versions", async () => {
  const { text } = await textOf("https://uexcorp.space/api/2.0/game_versions", { headers: { Accept: "application/json" } });
  const payload = JSON.parse(text);
  const data = payload.data ?? {};
  return {
    remote: { live: data.live ?? null, ptu: data.ptu ?? null },
    local: meta.gameVersionLive,
    match: String(data.live ?? "").startsWith(String(meta.gameVersionLive ?? "")),
    remoteSummary: `live=${data.live ?? "?"} ptu=${data.ptu ?? "?"}`,
  };
});

await check("UEX commodity count", "https://uexcorp.space/api/2.0/commodities", async () => {
  const { text } = await textOf("https://uexcorp.space/api/2.0/commodities", { headers: { Accept: "application/json" } });
  const rows = Array.isArray(JSON.parse(text).data) ? JSON.parse(text).data : [];
  const local = meta.counts.commodities;
  return {
    remote: rows.length,
    local,
    match: rows.length === local,
    remoteSummary: `remote=${rows.length} local=${local}`,
  };
});

await check("UEX item total", "https://uexcorp.space/items/home", async () => {
  const { text } = await textOf("https://uexcorp.space/items/home", {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/133 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
  });
  const match = /Listing[\s\S]{0,200}?([\d,]+)\s+items/i.exec(text);
  const remote = match ? Number.parseInt(match[1].replace(/,/g, ""), 10) : null;
  return {
    remote,
    local: meta.counts.uexItems,
    match: remote === meta.counts.uexItems,
    remoteSummary: `remote=${remote ?? "?"} local=${meta.counts.uexItems} (local is bundled snapshot)`,
  };
});

await check("Wiki blueprint total", "https://api.star-citizen.wiki/api/blueprints?limit=1", async () => {
  const { text } = await textOf("https://api.star-citizen.wiki/api/blueprints?limit=1", { headers: { Accept: "application/json" } });
  const total = JSON.parse(text)?.meta?.total ?? null;
  return {
    remote: total,
    local: meta.counts.blueprints,
    match: total === meta.counts.blueprints,
    remoteSummary: `remote=${total ?? "?"} local=${meta.counts.blueprints}`,
  };
});

await check("Wiki mission total", "https://api.star-citizen.wiki/api/missions?limit=1", async () => {
  const { text } = await textOf("https://api.star-citizen.wiki/api/missions?limit=1", { headers: { Accept: "application/json" } });
  const total = JSON.parse(text)?.meta?.total ?? null;
  return {
    remote: total,
    local: meta.counts.missions,
    match: total === meta.counts.missions,
    remoteSummary: `remote=${total ?? "?"} local=${meta.counts.missions} (local excludes placeholders)`,
  };
});

await check("Wiki crowdfunding stats", "https://api.star-citizen.wiki/api/stats?limit=2", async () => {
  const { text } = await textOf("https://api.star-citizen.wiki/api/stats?limit=2", { headers: { Accept: "application/json" } });
  const rows = JSON.parse(text)?.data ?? [];
  const latest = rows[0] ?? null;
  return {
    remote: latest ? { funds: latest.funds, fans: latest.fans, timestamp: latest.timestamp } : null,
    remoteSummary: latest ? `latest=${latest.timestamp} funds=${latest.funds}` : "empty",
  };
});

await check("RSI Release View roadmap", "https://robertsspaceindustries.com/api/roadmap/v1/boards/1", async () => {
  const { text } = await textOf("https://robertsspaceindustries.com/api/roadmap/v1/boards/1", {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  const board = JSON.parse(text)?.data ?? {};
  const live = /Live Version:\s*([^\s(]+)/i.exec(board.description ?? "")?.[1] ?? null;
  return {
    remote: { live, lastUpdated: board.last_updated ?? null, releases: Array.isArray(board.releases) ? board.releases.length : 0 },
    remoteSummary: `live=${live} lastUpdated=${board.last_updated} releases=${board.releases?.length ?? 0}`,
  };
});

await check("RSI status", "https://status.robertsspaceindustries.com/index.json", async () => {
  const { text } = await textOf("https://status.robertsspaceindustries.com/index.json", { headers: { Accept: "application/json" } });
  const status = JSON.parse(text);
  return {
    remote: { summaryStatus: status.summaryStatus, systems: status.systems?.length ?? 0 },
    remoteSummary: `summary=${status.summaryStatus} systems=${status.systems?.length ?? 0}`,
  };
});

await check("42Kit bilingual localization source", "https://ini.42kit.com/both/global.ini", async () => {
  const { response, bytes, sha256 } = await bytesOf("https://ini.42kit.com/both/global.ini", {
    headers: { "User-Agent": "StarportSourceAudit/1.0" },
  });
  return {
    remote: { bytes: bytes.length, sha256, lastModified: response.headers.get("last-modified"), etag: response.headers.get("etag") },
    local: localSourceMeta?.bothSha256 ?? null,
    match: localSourceMeta ? sha256 === localSourceMeta.bothSha256 : false,
    remoteSummary: `bytes=${bytes.length} sha=${sha256.slice(0, 12)} localMatch=${localSourceMeta ? sha256 === localSourceMeta.bothSha256 : "no-source-meta"}`,
  };
});

await check("42Kit original English source", "https://ini.42kit.com/orginal/global.ini", async () => {
  const { response, bytes, sha256 } = await bytesOf("https://ini.42kit.com/orginal/global.ini", {
    headers: { "User-Agent": "StarportSourceAudit/1.0" },
  });
  return {
    remote: { bytes: bytes.length, sha256, lastModified: response.headers.get("last-modified"), etag: response.headers.get("etag") },
    local: localSourceMeta?.originalSha256 ?? null,
    match: localSourceMeta ? sha256 === localSourceMeta.originalSha256 : false,
    remoteSummary: `bytes=${bytes.length} sha=${sha256.slice(0, 12)} localMatch=${localSourceMeta ? sha256 === localSourceMeta.originalSha256 : "no-source-meta"}`,
  };
});

const report = {
  checkedAt: new Date().toISOString(),
  app: { version: JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version, name: "starport-companion" },
  bundled: {
    dataVersion: meta.dataVersion,
    wikiVersion: meta.wikiVersion,
    gameVersionLive: meta.gameVersionLive,
    counts: meta.counts,
    generatedAt: meta.generatedAt,
    localization: localSourceMeta,
  },
  checks,
  summary: {
    passed: checks.filter((item) => item.ok).length,
    total: checks.length,
    failed: checks.filter((item) => !item.ok).map((item) => item.name),
    mismatches: checks.filter((item) => item.ok && item.match === false).map((item) => item.name),
  },
};
fs.mkdirSync(path.join(ROOT, "docs/audits"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "docs/audits/data-sources.json"), JSON.stringify(report, null, 2));
console.log(`\nSource audit: ${report.summary.passed}/${report.summary.total} reachable; mismatches=${report.summary.mismatches.join(", ") || "none"}`);
process.exitCode = report.summary.passed === report.summary.total ? 0 : 1;
