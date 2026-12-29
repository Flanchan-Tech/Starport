import { Capacitor, CapacitorHttp } from "@capacitor/core";
import type { RsiStatus } from "../types";
import { appFetch, isTauriDesktop } from "./platform";

/**
 * RSI's public pages and status endpoint do not send CORS headers, so the web
 * build goes through either Vite's same-origin dev proxy, a public CORS relay,
 * or (on Android) Capacitor's native HTTP bridge. The data itself always comes
 * from the official RSI endpoint or the official homepage content URL.
 */
const RSI_HOME_URL = "https://robertsspaceindustries.com/en/";
const STATUS_URL = "https://status.robertsspaceindustries.com/index.json";
export const RSI_STATUS_URL = "https://status.robertsspaceindustries.com/";
const HERO_CACHE_KEY = "starport.rsi.hero.v2";
const STATUS_CACHE_KEY = "starport.rsi.status.v2";

export interface RsiHero {
  title: string;
  description: string;
  videoUrl: string;
  posterUrl: string;
  link: string;
  fetchedAt: number;
}

export interface RsiHeroCache {
  hero: RsiHero;
  contentUrl: string;
  checkedAt: number;
}

export interface RsiStatusResult {
  status: RsiStatus;
  fetchedAt: number;
  cached: boolean;
}

export const RSI_HERO_FALLBACK: RsiHero = {
  title: "Origin M60",
  description: "Still Fighting",
  videoUrl: "https://media.robertsspaceindustries.com/ru4dv2toy97au/mp4_1280.mp4",
  posterUrl: "/wallpapers/m60.jpg",
  link: "https://robertsspaceindustries.com/en/comm-link/transmission/21468-Origin-M60",
  fetchedAt: 0,
};

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private browsing; live data still works.
  }
}

export function readRsiHeroCache(): RsiHeroCache | null {
  const cached = readJson<RsiHeroCache>(HERO_CACHE_KEY);
  if (!cached || !cached.hero || typeof cached.hero.videoUrl !== "string" || !cached.hero.videoUrl) return null;
  return cached;
}

function writeRsiHeroCache(cache: RsiHeroCache): void {
  writeJson(HERO_CACHE_KEY, cache);
}

function readRsiStatusCache(): { status: RsiStatus; fetchedAt: number } | null {
  const cached = readJson<{ status: RsiStatus; fetchedAt: number }>(STATUS_CACHE_KEY);
  if (!cached?.status || !Array.isArray(cached.status.systems)) return null;
  return cached;
}

function writeRsiStatusCache(status: RsiStatus, fetchedAt: number): void {
  writeJson(STATUS_CACHE_KEY, { status, fetchedAt });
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

/** Map an official URL to Vite's same-origin development proxy. */
function devProxyUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.origin === "https://robertsspaceindustries.com") {
      return `/rsi-proxy${parsed.pathname}${parsed.search}`;
    }
    if (parsed.origin === "https://status.robertsspaceindustries.com") {
      return `/rsi-status-proxy${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // fall through
  }
  return null;
}

async function readNative(url: string, timeoutMs: number): Promise<string> {
  const result = await CapacitorHttp.get({
    url,
    headers: { Accept: "text/html, application/json;q=0.9, */*;q=0.8" },
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
    responseType: "text",
  });
  if (result.status < 200 || result.status >= 300) throw new Error(`RSI HTTP ${result.status}`);
  return typeof result.data === "string" ? result.data : JSON.stringify(result.data);
}

async function readViaProxy(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "text/html, application/json;q=0.9, */*;q=0.8" },
    });
    if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
    return await res.text();
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchRsiText(url: string, timeoutMs = 25000): Promise<string> {
  if (isTauriDesktop()) {
    return withTimeout(
      appFetch(url, {
        cache: "no-store",
        headers: { Accept: "text/html, application/json;q=0.9, */*;q=0.8" },
      }).then((res) => {
        if (!res.ok) throw new Error(`RSI HTTP ${res.status}`);
        return res.text();
      }),
      timeoutMs,
      "RSI 官网请求超时",
    );
  }
  const attempts: Array<() => Promise<string>> = [];

  if (Capacitor.isNativePlatform()) {
    attempts.push(() => readNative(url, timeoutMs));
  } else if (import.meta.env.DEV) {
    const proxied = devProxyUrl(url);
    if (proxied) {
      attempts.push(() =>
        withTimeout(
          fetch(proxied, { cache: "no-store", headers: { Accept: "text/html, application/json;q=0.9, */*;q=0.8" } }).then((res) => {
            if (!res.ok) throw new Error(`RSI proxy HTTP ${res.status}`);
            return res.text();
          }),
          timeoutMs,
          "RSI 官网请求超时",
        ),
      );
    }
  }

  // Public relay fallback for the static web build and for native retries.
  attempts.push(() => withTimeout(readViaProxy(url, timeoutMs), timeoutMs + 1000, "RSI 官网请求超时"));

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("无法连接 RSI 官网");
}

function parsePlatformProps(html: string): Record<string, unknown> | null {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const node = doc.querySelector("[data-platform-client-props]");
  const raw = node?.getAttribute("data-platform-client-props");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Read the hashed content URL from the official homepage shell. */
export function parseRsiHomeContentUrl(html: string): string {
  const props = parsePlatformProps(html);
  const router = props?.routerParams as { props?: { content?: { htmlUrl?: unknown } } } | undefined;
  const url = router?.props?.content?.htmlUrl;
  if (typeof url !== "string" || !url.startsWith("https://")) throw new Error("官方首页未返回头图内容地址");
  return url;
}

/** Parse the first slide of the official homepage Slideshow component. */
export function parseRsiHero(fragmentHtml: string): RsiHero {
  const doc = new DOMParser().parseFromString(fragmentHtml, "text/html");
  for (const node of Array.from(doc.querySelectorAll("g-platform-client-component"))) {
    const raw = node.getAttribute(":properties");
    if (!raw || !raw.includes("Slideshow")) continue;
    let props: {
      componentId?: string;
      componentProps?: {
        content?: {
          slides?: Array<{
            heading?: string;
            description?: string;
            image?: { heapImage?: { source?: string } };
            thumbnail?: { heapImage?: { source?: string } };
            video?: {
              desktop?: { mp4?: string };
              tablet?: { mp4?: string };
              source?: string;
            };
            actions?: Array<{ action?: { href?: string } }>;
          }>;
        };
      };
    };
    try {
      props = JSON.parse(raw) as typeof props;
    } catch {
      continue;
    }
    if (props.componentId !== "Slideshow") continue;
    const slides = props.componentProps?.content?.slides ?? [];
    for (const slide of slides) {
      const videoUrl = slide.video?.tablet?.mp4 || slide.video?.desktop?.mp4 || slide.video?.source;
      if (!videoUrl) continue;
      const action = slide.actions?.find((item) => item.action?.href)?.action;
      return {
        title: slide.heading?.trim() || slide.description?.trim() || RSI_HERO_FALLBACK.title,
        description: slide.description?.trim() || "",
        videoUrl,
        posterUrl: slide.image?.heapImage?.source || slide.thumbnail?.heapImage?.source || RSI_HERO_FALLBACK.posterUrl,
        link: action?.href?.trim() || RSI_HERO_FALLBACK.link,
        fetchedAt: Date.now(),
      };
    }
  }
  throw new Error("官方首页未找到可播放的头图视频");
}

/**
 * Check the official homepage. The small shell is checked first; the large
 * Slideshow content is only downloaded when its content URL has changed.
 */
export async function refreshRsiHero(): Promise<RsiHeroCache> {
  const shell = await fetchRsiText(RSI_HOME_URL, 30000);
  const contentUrl = parseRsiHomeContentUrl(shell);
  const cached = readRsiHeroCache();
  if (cached && cached.contentUrl === contentUrl) {
    const fresh = { ...cached, checkedAt: Date.now() };
    writeRsiHeroCache(fresh);
    return fresh;
  }
  const content = await fetchRsiText(contentUrl, 40000);
  const hero = parseRsiHero(content);
  const next = { hero, contentUrl, checkedAt: Date.now() };
  writeRsiHeroCache(next);
  return next;
}

/** Fetch the official status page payload; return the last successful snapshot on failure. */
export async function fetchRsiStatusLive(): Promise<RsiStatusResult> {
  const cached = readRsiStatusCache();
  try {
    const text = await fetchRsiText(STATUS_URL, 18000);
    const status = JSON.parse(text) as RsiStatus;
    if (!status || !Array.isArray(status.systems)) throw new Error("官方状态数据格式异常");
    const fetchedAt = Date.now();
    writeRsiStatusCache(status, fetchedAt);
    return { status, fetchedAt, cached: false };
  } catch (error) {
    if (cached) return { status: cached.status, fetchedAt: cached.fetchedAt, cached: true };
    throw error;
  }
}
