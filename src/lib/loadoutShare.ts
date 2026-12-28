import type { LoadoutState } from "./calc";
import type { LoadoutPower, SavedLoadout } from "../types";

const SHARE_PREFIX = "SP1:";
const MAX_SHARE_CODE_LENGTH = 12_000;

/** Compact, URL-safe payload for sharing a ship loadout. */
export interface LoadoutSharePayload {
  v: 1;
  s: string;
  n?: string;
  g: Record<string, string>;
  r: Record<string, { r: string; m: string[] }>;
  c: Record<string, string>;
  /** Only present when the loadout uses a manual power allocation. */
  p?: LoadoutPower;
  /** Master mode, omitted when SCM. */
  m?: "SCM" | "NAV";
  /** Powered-off family keys or component slot ids. */
  o?: string[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function sameRack(a: LoadoutState["racks"][string] | undefined, b: LoadoutState["racks"][string] | undefined): boolean {
  if (!a || !b) return false;
  return a.rackId === b.rackId && a.missiles.length === b.missiles.length && a.missiles.every((id, index) => id === b.missiles[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringRecord(value: unknown): Record<string, string> | null {
  if (!isRecord(value)) return null;
  const result: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string") return null;
    result[key] = item;
  }
  return result;
}

function isPower(value: unknown): value is LoadoutPower {
  if (!isRecord(value)) return false;
  const keys = ["weapon", "shield", "cooler", "radar", "engine", "lifeSupport", "quantum"] as const;
  return keys.every((key) => typeof value[key] === "number" && Number.isFinite(value[key]));
}

/**
 * Encode only the differences from the stock loadout, so shared codes stay short.
 * The ship id is always included; import validates compatibility against the ship.
 */
export function encodeLoadoutShare(shipId: string, name: string, current: LoadoutState, stock: LoadoutState): string {
  const guns: Record<string, string> = {};
  for (const [hardpointId, gunId] of Object.entries(current.guns)) {
    if (gunId && stock.guns[hardpointId] !== gunId) guns[hardpointId] = gunId;
  }
  const components: Record<string, string> = {};
  const componentSlots = new Set([...Object.keys(current.components), ...Object.keys(stock.components)]);
  for (const slotId of componentSlots) {
    const itemId = current.components[slotId] ?? "";
    if (stock.components[slotId] !== itemId) components[slotId] = itemId;
  }
  const racks: LoadoutSharePayload["r"] = {};
  for (const [shipRackId, entry] of Object.entries(current.racks)) {
    if (!sameRack(entry, stock.racks[shipRackId])) {
      racks[shipRackId] = { r: entry.rackId, m: [...entry.missiles] };
    }
  }
  const off = Object.entries(current.disabled ?? {})
    .filter(([, value]) => value)
    .map(([key]) => key)
    .sort();
  const payload: LoadoutSharePayload = {
    v: 1,
    s: shipId,
    ...(name.trim() ? { n: name.trim().slice(0, 60) } : {}),
    g: guns,
    r: racks,
    c: components,
    ...(current.powerAuto ? {} : { p: { ...current.power } }),
    ...(current.shipMode && current.shipMode !== "SCM" ? { m: current.shipMode } : {}),
    ...(off.length > 0 ? { o: off } : {}),
  };
  return SHARE_PREFIX + bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

/** Parse and validate a share code. Returns null for unknown or malformed payloads. */
export function decodeLoadoutShare(input: string): LoadoutSharePayload | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_SHARE_CODE_LENGTH) return null;
  const raw = trimmed.toUpperCase().startsWith(SHARE_PREFIX) ? trimmed.slice(SHARE_PREFIX.length) : trimmed;
  if (!raw || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(raw)));
    if (!isRecord(parsed) || parsed.v !== 1 || typeof parsed.s !== "string") return null;
    const guns = parsed.g === undefined ? {} : stringRecord(parsed.g);
    const components = parsed.c === undefined ? {} : stringRecord(parsed.c);
    if (!guns || !components) return null;
    if (parsed.n !== undefined && typeof parsed.n !== "string") return null;
    if (parsed.p !== undefined && !isPower(parsed.p)) return null;
    if (parsed.m !== undefined && parsed.m !== "SCM" && parsed.m !== "NAV") return null;
    if (parsed.o !== undefined && (!Array.isArray(parsed.o) || !parsed.o.every((key): key is string => typeof key === "string"))) {
      return null;
    }
    const racks: LoadoutSharePayload["r"] = {};
    if (parsed.r !== undefined) {
      if (!isRecord(parsed.r)) return null;
      for (const [shipRackId, entry] of Object.entries(parsed.r)) {
        if (!isRecord(entry) || typeof entry.r !== "string" || !Array.isArray(entry.m)) return null;
        if (!entry.m.every((item): item is string => typeof item === "string")) return null;
        racks[shipRackId] = { r: entry.r, m: [...entry.m] };
      }
    }
    return {
      v: 1,
      s: parsed.s,
      ...(typeof parsed.n === "string" ? { n: parsed.n } : {}),
      g: guns,
      r: racks,
      c: components,
      ...(parsed.p ? { p: parsed.p } : {}),
      ...(parsed.m ? { m: parsed.m } : {}),
      ...(parsed.o ? { o: [...parsed.o] } : {}),
    };
  } catch {
    return null;
  }
}

/** Convert a share payload into the SavedLoadout shape used by applySavedLoadout. */
export function sharePayloadToSaved(payload: LoadoutSharePayload, shipName: string): SavedLoadout {
  const racks = Object.fromEntries(
    Object.entries(payload.r).map(([shipRackId, entry]) => [shipRackId, { rackId: entry.r, missiles: [...entry.m] }]),
  );
  const powerAuto = !payload.p;
  return {
    id: `share-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: payload.n?.trim() || `${shipName} 分享方案`,
    shipId: payload.s,
    shipName,
    guns: { ...payload.g },
    racks,
    components: { ...payload.c },
    ...(payload.p ? { power: { ...payload.p } } : {}),
    powerAuto,
    shipMode: payload.m ?? "SCM",
    ...(payload.o && payload.o.length > 0 ? { disabled: Object.fromEntries(payload.o.map((key) => [key, true])) } : {}),
    createdAt: Date.now(),
    dps: 0,
    sustained: 0,
  };
}
