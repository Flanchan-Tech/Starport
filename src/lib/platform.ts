import { invoke } from "@tauri-apps/api/core";

/**
 * Small platform bridge for the shared web core.
 *
 * Android keeps using Capacitor's native HTTP plugin. The Windows desktop
 * shell (Tauri 2) routes HTTP through a Rust command so upstream sources that
 * do not send CORS headers work exactly like they do on Android. Plain web
 * builds keep using browser fetch / Vite dev proxies / public relays.
 */
interface DesktopHttpResponse {
  status: number;
  headers?: Record<string, string>;
  body: string;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

export function isDesktopRuntime(): boolean {
  return isTauriDesktop();
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const DEFAULT_BRIDGE_TIMEOUT_MS = 90000;

/**
 * Drop-in fetch replacement: uses the Tauri native bridge on Windows and the
 * browser's fetch everywhere else (web, Android WebView).
 */
export async function appFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isTauriDesktop()) return fetch(input, init);

  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!/^https:\/\//i.test(url)) throw new Error("桌面端只允许请求 HTTPS 数据源");
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET") throw new Error("桌面端数据请求暂只支持 GET");

  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, key) => {
    headers[key] = value;
  });

  let result: DesktopHttpResponse | null = null;
  let lastError: unknown;
  // Mobile networks / the community UEX endpoint occasionally drop a body
  // mid-stream. GET is idempotent, so a single short retry keeps the desktop
  // experience as resilient as the Android WebView bridge.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      result = await invoke<DesktopHttpResponse>("http_request", {
        url,
        headers,
        timeoutMs: DEFAULT_BRIDGE_TIMEOUT_MS,
      });
      break;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((resolve) => window.setTimeout(resolve, 350));
    }
  }
  if (!result) {
    throw lastError instanceof Error ? lastError : new Error(String(lastError ?? "桌面端请求失败"));
  }

  if (result.status === 204 || result.status === 205 || result.status === 304) {
    return new Response(null, { status: result.status, headers: result.headers ?? {} });
  }
  return new Response(decodeBase64(result.body), {
    status: result.status,
    headers: result.headers ?? {},
  });
}

/** Open an external URL in the system browser (desktop) or a new tab (web). */
export async function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  if (isTauriDesktop()) {
    await invoke("open_external", { url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
