import type { CommodityPriceRow, UexPriceRow } from "../types";
import { appFetch } from "./platform";

const UEX_BASE = "https://uexcorp.space/api/2.0";

async function fetchJson<T>(url: string, timeoutMs = 16000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await appFetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`请求失败（HTTP ${res.status}）`);
    return (await res.json()) as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("请求超时，请检查网络后重试");
    }
    throw error instanceof Error ? error : new Error("请求失败");
  } finally {
    window.clearTimeout(timer);
  }
}

interface UexEnvelope<T> {
  status?: string;
  data?: T;
  message?: string;
}

export async function fetchUexItemPrices(itemId: number): Promise<UexPriceRow[]> {
  const res = await fetchJson<UexEnvelope<UexPriceRow[]>>(`${UEX_BASE}/items_prices?id_item=${itemId}`);
  const rows = Array.isArray(res.data) ? res.data : [];
  const seen = new Set<string>();
  const cleaned = rows.filter((row) => {
    const key = `${row.terminal_name ?? ""}|${row.star_system_name ?? ""}|${row.price_buy ?? 0}|${row.price_sell ?? 0}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return (row.price_buy ?? 0) > 0 || (row.price_sell ?? 0) > 0;
  });
  return cleaned.sort((a, b) => (b.price_buy ?? 0) - (a.price_buy ?? 0));
}

export async function fetchCommodityPrices(commodityId: number): Promise<CommodityPriceRow[]> {
  const res = await fetchJson<UexEnvelope<CommodityPriceRow[]>>(`${UEX_BASE}/commodities_prices?id_commodity=${commodityId}`);
  const rows = Array.isArray(res.data) ? res.data : [];
  const seen = new Set<string>();
  return rows
    .filter((row) => {
      const key = `${row.terminal_name ?? ""}|${row.city_name ?? ""}|${row.price_buy ?? 0}|${row.price_sell ?? 0}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return (row.price_buy ?? 0) > 0 || (row.price_sell ?? 0) > 0;
    })
    .sort((a, b) => (b.price_sell ?? 0) - (a.price_sell ?? 0));
}

export interface GameVersions {
  live?: string | null;
  ptu?: string | null;
}

export async function fetchGameVersions(): Promise<GameVersions | null> {
  try {
    const res = await fetchJson<UexEnvelope<GameVersions>>(`${UEX_BASE}/game_versions`, 9000);
    return res.data ?? null;
  } catch {
    return null;
  }
}

export function uexItemUrl(slug: string): string {
  return `https://uexcorp.space/items/info/name/${encodeURIComponent(slug)}/`;
}

export function uexCommodityUrl(slug: string): string {
  return `https://uexcorp.space/commodities/info/name/${encodeURIComponent(slug)}/`;
}
