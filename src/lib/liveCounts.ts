import { useEffect, useState } from "react";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { appFetch, isTauriDesktop } from "./platform";

/**
 * Lightweight "catalog totals" for the home stat strip. These are intentionally
 * separate from the full in-app reference snapshots: they come from the source
 * pages/APIs, refresh in the background, and never block first paint.
 */
const UEX_ITEMS_PAGE_URL = "https://uexcorp.space/items/home";
const UEX_COMMODITIES_URL = "https://uexcorp.space/api/2.0/commodities";
const WIKI_BLUEPRINTS_URL = "https://api.star-citizen.wiki/api/blueprints?limit=1";
const CACHE_KEY = "starport.liveCounts.v1";
export const LIVE_COUNTS_TTL_MS = 4 * 60 * 60 * 1000;

export interface LiveCounts {
  uexItems: number | null;
  blueprints: number | null;
  commodities: number | null;
  fetchedAt: number;
}

function readStored(): Partial<LiveCounts> | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? (parsed as Partial<LiveCounts>) : null;
  } catch {
    return null;
  }
}

function toCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

export function readLiveCountsCache(): LiveCounts | null {
  const stored = readStored();
  if (!stored) return null;
  const next: LiveCounts = {
    uexItems: toCount(stored.uexItems),
    blueprints: toCount(stored.blueprints),
    commodities: toCount(stored.commodities),
    fetchedAt: toCount(stored.fetchedAt) ?? 0,
  };
  return next.uexItems === null && next.blueprints === null && next.commodities === null ? null : next;
}

function writeLiveCountsCache(counts: LiveCounts): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(counts));
  } catch {
    // Private browsing can reject storage; counts still update in memory.
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** UEX's HTML page only allows its own origin, so use native HTTP / Vite proxy / public relay. */
async function fetchUexItemsPage(): Promise<string> {
  if (isTauriDesktop()) {
    return withTimeout(
      appFetch(UEX_ITEMS_PAGE_URL, { cache: "no-store", headers: { Accept: "text/html, */*;q=0.8" } }).then((response) => {
        if (!response.ok) throw new Error(`UEX HTTP ${response.status}`);
        return response.text();
      }),
      22000,
      "UEX 网站请求超时",
    );
  }
  if (isNativeApp()) {
    return withTimeout(
      CapacitorHttp.get({
        url: UEX_ITEMS_PAGE_URL,
        headers: { Accept: "text/html, */*;q=0.8" },
        connectTimeout: 15000,
        readTimeout: 20000,
        responseType: "text",
      }).then((result) => {
        if (result.status < 200 || result.status >= 300) throw new Error(`UEX HTTP ${result.status}`);
        return typeof result.data === "string" ? result.data : String(result.data ?? "");
      }),
      22000,
      "UEX 网站请求超时",
    );
  }
  if (import.meta.env.DEV) {
    return withTimeout(
      fetch("/uex-proxy/items/home", { cache: "no-store", headers: { Accept: "text/html" } }).then((response) => {
        if (!response.ok) throw new Error(`UEX proxy HTTP ${response.status}`);
        return response.text();
      }),
      22000,
      "UEX 网站请求超时",
    );
  }
  const relayed = `https://api.allorigins.win/raw?url=${encodeURIComponent(UEX_ITEMS_PAGE_URL)}`;
  return withTimeout(
    fetch(relayed, { cache: "no-store" }).then((response) => {
      if (!response.ok) throw new Error(`UEX relay HTTP ${response.status}`);
      return response.text();
    }),
    22000,
    "UEX 网站请求超时",
  );
}

async function fetchJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await appFetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export function parseUexItemTotal(html: string): number | null {
  const match = /Listing[\s\S]{0,200}?([\d,]+)\s+items/i.exec(html);
  if (!match) return null;
  const parsed = Number.parseInt(match[1].replace(/,/g, ""), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function fetchUexItemTotal(): Promise<number | null> {
  const html = await fetchUexItemsPage();
  return parseUexItemTotal(html);
}

async function fetchBlueprintTotal(): Promise<number | null> {
  const payload = await fetchJson<{ meta?: { total?: unknown } }>(WIKI_BLUEPRINTS_URL);
  return toCount(payload?.meta?.total);
}

async function fetchCommodityTotal(): Promise<number | null> {
  const payload = await fetchJson<{ data?: unknown }>(UEX_COMMODITIES_URL);
  return Array.isArray(payload?.data) ? payload.data.length : null;
}

/**
 * Fetch all three source totals in parallel. A failing source keeps its cached
 * value so a partial network failure never blanks the strip. Returns null when
 * there was no previous data and every source failed.
 */
export async function fetchLiveCounts(): Promise<LiveCounts | null> {
  const cached = readLiveCountsCache();
  const next: LiveCounts = {
    uexItems: cached?.uexItems ?? null,
    blueprints: cached?.blueprints ?? null,
    commodities: cached?.commodities ?? null,
    fetchedAt: cached?.fetchedAt ?? 0,
  };

  const results = await Promise.allSettled([fetchUexItemTotal(), fetchBlueprintTotal(), fetchCommodityTotal()]);
  const keys: Array<keyof Pick<LiveCounts, "uexItems" | "blueprints" | "commodities">> = [
    "uexItems",
    "blueprints",
    "commodities",
  ];
  let succeeded = false;
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    if (result.status === "fulfilled" && result.value !== null) {
      next[keys[index]] = result.value;
      succeeded = true;
    }
  }
  if (!succeeded) return cached;
  next.fetchedAt = Date.now();
  writeLiveCountsCache(next);
  return next;
}

function hasEveryCount(counts: LiveCounts | null): counts is LiveCounts {
  return Boolean(counts && counts.uexItems !== null && counts.blueprints !== null && counts.commodities !== null);
}

/**
 * Home-strip counts: render the last cached totals immediately, refresh in the
 * background when stale (4h), and keep refreshing if the app stays open.
 */
export function useLiveCounts(): LiveCounts | null {
  const [counts, setCounts] = useState<LiveCounts | null>(() => readLiveCountsCache());

  useEffect(() => {
    let alive = true;
    const refresh = async (force: boolean) => {
      const current = readLiveCountsCache();
      if (
        !force &&
        hasEveryCount(current) &&
        current.fetchedAt > 0 &&
        Date.now() - current.fetchedAt < LIVE_COUNTS_TTL_MS
      ) {
        return;
      }
      const next = await fetchLiveCounts().catch(() => null);
      if (alive && next) setCounts(next);
    };
    void refresh(false);
    const timer = window.setInterval(() => void refresh(true), LIVE_COUNTS_TTL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return counts;
}
