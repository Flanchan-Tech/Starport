/**
 * Star Citizen crowdfunding totals from the community-maintained Star Citizen
 * Wiki API. Unlike RSI's roadmap endpoint this API allows browser CORS, so it
 * can be fetched directly in dev, static web and Android WebView.
 */
import { appFetch } from "./platform";

export const RSI_FUNDING_URL = "https://robertsspaceindustries.com/funding-goals";
const STATS_API_URL = "https://api.star-citizen.wiki/api/stats?limit=2";
const CACHE_KEY = "starport.campaign.v1";
export const CAMPAIGN_TTL_MS = 6 * 60 * 60 * 1000;

export interface CampaignSnapshot {
  funds: number;
  supporters: number;
  timestamp: number;
}

export interface CampaignSummary extends CampaignSnapshot {
  previous: CampaignSnapshot | null;
  fundsDelta: number | null;
  supportersDelta: number | null;
  fetchedAt: number;
}

export interface CampaignLoadResult {
  data: CampaignSummary | null;
  error: string | null;
  fromCache: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function numberField(raw: Record<string, unknown>, key: string): number | null {
  const value = raw[key];
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSnapshot(value: unknown): CampaignSnapshot | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const funds = numberField(raw, "funds");
  const supporters = numberField(raw, "fans") ?? numberField(raw, "fleet");
  const timestamp = typeof raw.timestamp === "string" ? Date.parse(raw.timestamp) : Number.NaN;
  if (funds === null || supporters === null || !Number.isFinite(timestamp)) return null;
  return { funds, supporters, timestamp };
}

/** Parse the Wiki stats payload into the compact shape rendered on Home. */
export function parseCampaignStats(payload: unknown): CampaignSummary {
  const raw = asRecord(payload);
  const rows = Array.isArray(raw?.data) ? raw.data : Array.isArray(payload) ? payload : [];
  const snapshots = rows.map(parseSnapshot).filter((row): row is CampaignSnapshot => Boolean(row));
  if (snapshots.length === 0) throw new Error("众筹统计数据格式异常");
  const latest = snapshots[0];
  const previous = snapshots.slice(1).find((row) => row.timestamp !== latest.timestamp) ?? null;
  return {
    ...latest,
    previous,
    fundsDelta: previous ? latest.funds - previous.funds : null,
    supportersDelta: previous ? latest.supporters - previous.supporters : null,
    fetchedAt: Date.now(),
  };
}

function isCampaignSummary(value: unknown): value is CampaignSummary {
  const raw = asRecord(value);
  return Boolean(
    raw &&
      typeof raw.funds === "number" &&
      Number.isFinite(raw.funds) &&
      typeof raw.supporters === "number" &&
      Number.isFinite(raw.supporters) &&
      typeof raw.fetchedAt === "number" &&
      raw.fetchedAt > 0,
  );
}

export function readCampaignCache(): CampaignSummary | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isCampaignSummary(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCampaignCache(summary: CampaignSummary): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(summary));
  } catch {
    // Storage can be unavailable in private browsing; live data still works.
  }
}

export function isCampaignCacheFresh(summary: CampaignSummary): boolean {
  return Date.now() - summary.fetchedAt < CAMPAIGN_TTL_MS;
}

export async function loadCampaign(force = false): Promise<CampaignLoadResult> {
  const cached = readCampaignCache();
  if (!force && cached && isCampaignCacheFresh(cached)) {
    return { data: cached, error: null, fromCache: true };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const res = await appFetch(STATS_API_URL, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Star Citizen Wiki HTTP ${res.status}`);
    const payload: unknown = await res.json();
    const parsed = parseCampaignStats(payload);
    parsed.fetchedAt = Date.now();
    writeCampaignCache(parsed);
    return { data: parsed, error: null, fromCache: false };
  } catch (cause) {
    const error =
      cause instanceof DOMException && cause.name === "AbortError"
        ? "众筹统计请求超时"
        : cause instanceof Error
          ? cause.message
          : "众筹统计加载失败";
    return { data: cached, error, fromCache: Boolean(cached) };
  } finally {
    window.clearTimeout(timer);
  }
}
