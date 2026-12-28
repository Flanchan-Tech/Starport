import { fetchRsiText } from "./rsi";

/**
 * RSI's public Release View roadmap. The endpoint is official but does not send
 * CORS headers, so it goes through the same RSI transport/proxy used by the
 * homepage hero and status panel. The raw board is ~866 KB; we cache a compact
 * summary locally so home does not download it on every visit.
 */
export const RSI_ROADMAP_URL = "https://robertsspaceindustries.com/roadmap/release-view";
const ROADMAP_API_URL = "https://robertsspaceindustries.com/api/roadmap/v1/boards/1";
const CACHE_KEY = "starport.rsi.roadmap.v1";
export const ROADMAP_TTL_MS = 6 * 60 * 60 * 1000;

export interface RoadmapFeature {
  name: string;
  status: string;
}

export interface RoadmapRelease {
  name: string;
  timing: string;
  status: string;
  featureCount: number;
  features: RoadmapFeature[];
}

export interface RoadmapRoundup {
  date: string;
  url: string;
}

export interface RoadmapSummary {
  boardName: string;
  liveVersion: string;
  ptuVersion: string | null;
  latestRoundup: RoadmapRoundup | null;
  updatedAt: number;
  fetchedAt: number;
  upcoming: RoadmapRelease[];
}

export interface RoadmapLoadResult {
  data: RoadmapSummary | null;
  error: string | null;
  fromCache: boolean;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function toRelease(value: unknown): RoadmapRelease | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const name = text(raw.name);
  if (!name) return null;
  const cards = Array.isArray(raw.cards) ? raw.cards : [];
  const features: RoadmapFeature[] = [];
  for (const card of cards) {
    const row = asRecord(card);
    const featureName = text(row?.name);
    if (!featureName) continue;
    features.push({ name: featureName, status: text(row?.status) });
    if (features.length >= 3) break;
  }
  return {
    name,
    timing: text(raw.description),
    status: text(raw.status),
    featureCount: cards.filter((card) => Boolean(text(asRecord(card)?.name))).length,
    features,
  };
}

/** Parse the RSI board payload into the compact shape rendered on Home. */
export function parseRoadmapBoard(raw: unknown): RoadmapSummary {
  const board = asRecord(raw);
  if (!board) throw new Error("官方路线图数据格式异常");
  const description = text(board.description);
  const releases = (Array.isArray(board.releases) ? board.releases : [])
    .map((release) => toRelease(release))
    .filter((release): release is RoadmapRelease => Boolean(release));
  if (releases.length === 0) throw new Error("官方路线图没有版本数据");

  const liveVersion = /Live Version:\s*([^\s(]+)/i.exec(description)?.[1]?.trim() || "";
  const rawPtu = /PTU Version:\s*([^\s(]+)/i.exec(description)?.[1]?.trim() || "";
  const ptuVersion = rawPtu && rawPtu !== "ø" && rawPtu.toLowerCase() !== "n/a" ? rawPtu : null;

  const roundupMatch = /Latest Roadmap Roundup:\s*([^(\n]+?)\s*\(\[more info\]\(([^)]+)\)\)/i.exec(description);
  const latestRoundup = roundupMatch
    ? { date: roundupMatch[1].trim(), url: roundupMatch[2].trim() }
    : null;

  const liveIndex = liveVersion ? releases.findIndex((release) => release.name === liveVersion) : -1;
  const candidates =
    liveIndex >= 0
      ? releases.slice(liveIndex + 1)
      : releases.filter((release) => release.status.toLowerCase() !== "released");
  const upcoming = candidates.filter((release) => release.featureCount > 0).slice(0, 2);

  const lastUpdated = typeof board.last_updated === "number" ? board.last_updated : Number(board.last_updated);
  const updatedAt =
    Number.isFinite(lastUpdated) && lastUpdated > 0
      ? lastUpdated > 1_000_000_000_000
        ? lastUpdated
        : lastUpdated * 1000
      : 0;

  return {
    boardName: text(board.name) || "Release View",
    liveVersion,
    ptuVersion,
    latestRoundup,
    updatedAt,
    fetchedAt: Date.now(),
    upcoming,
  };
}

function isRoadmapSummary(value: unknown): value is RoadmapSummary {
  const raw = asRecord(value);
  return Boolean(
    raw &&
      Array.isArray(raw.upcoming) &&
      typeof raw.fetchedAt === "number" &&
      raw.fetchedAt > 0 &&
      (typeof raw.boardName === "string" || raw.boardName === undefined),
  );
}

export function readRoadmapCache(): RoadmapSummary | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isRoadmapSummary(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeRoadmapCache(summary: RoadmapSummary): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(summary));
  } catch {
    // Storage can be unavailable in private browsing; the section still refreshes.
  }
}

export function isRoadmapCacheFresh(summary: RoadmapSummary): boolean {
  return Date.now() - summary.fetchedAt < ROADMAP_TTL_MS;
}

/**
 * Load the official roadmap. Fresh cache wins unless force is true; failures
 * return the last cached summary and an error rather than clearing the section.
 */
export async function loadRoadmap(force = false): Promise<RoadmapLoadResult> {
  const cached = readRoadmapCache();
  if (!force && cached && isRoadmapCacheFresh(cached)) {
    return { data: cached, error: null, fromCache: true };
  }
  try {
    const raw = await fetchRsiText(ROADMAP_API_URL, 40000);
    const payload: unknown = JSON.parse(raw);
    const board = asRecord(payload);
    if (!board) throw new Error("官方路线图数据格式异常");
    const parsed = parseRoadmapBoard(board.data ?? board);
    parsed.fetchedAt = Date.now();
    writeRoadmapCache(parsed);
    return { data: parsed, error: null, fromCache: false };
  } catch (cause) {
    return {
      data: cached,
      error: cause instanceof Error ? cause.message : "官方路线图加载失败",
      fromCache: Boolean(cached),
    };
  }
}
