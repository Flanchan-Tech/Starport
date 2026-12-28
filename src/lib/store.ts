import { useCallback, useState, type SetStateAction } from "react";
import type { SavedLoadout } from "../types";

const FAVORITES_KEY = "starport.favorites.v1";
const LOADOUTS_KEY = "starport.loadouts.v1";
const PROFILE_KEY = "starport.profile.v1";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Local-first state backed by localStorage. Each page mounts its own instance and
 * re-reads the stored value on mount, so navigating between tabs keeps state in sync.
 * We deliberately avoid a custom-event loop inside the state updater: dispatching
 * while React is reducing can feed an older value back and wipe the new one.
 */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => readJson(key, initial));

  const set = useCallback(
    (next: SetStateAction<T>) => {
      setValue((prev) => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // Storage full or unavailable: keep the state in memory.
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, set] as const;
}

export interface LocalPilotProfile {
  name: string;
  /** null = default brand avatar; "preset:*" = built-in icon; data:* = uploaded image. */
  avatar: string | null;
}

export function useProfile() {
  const [profile, setProfile] = usePersistentState<LocalPilotProfile>(PROFILE_KEY, {
    name: "",
    avatar: null,
  });
  return { profile, setProfile };
}

export function useFavorites() {
  const [ids, setIds] = usePersistentState<string[]>(FAVORITES_KEY, []);
  const has = useCallback((id: string) => ids.includes(id), [ids]);
  const toggle = useCallback(
    (id: string) => setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    [setIds],
  );
  const clear = useCallback(() => setIds([]), [setIds]);
  return { ids, has, toggle, clear };
}

export function useLoadouts() {
  const [loadouts, setLoadouts] = usePersistentState<SavedLoadout[]>(LOADOUTS_KEY, []);
  const save = useCallback(
    (loadout: SavedLoadout) =>
      setLoadouts((prev) => {
        const duplicate = prev.find((x) => {
          const xAuto = x.powerAuto ?? true;
          const nextAuto = loadout.powerAuto ?? true;
          return (
            x.shipId === loadout.shipId &&
            JSON.stringify(x.guns) === JSON.stringify(loadout.guns) &&
            JSON.stringify(x.racks ?? {}) === JSON.stringify(loadout.racks ?? {}) &&
            JSON.stringify(x.components ?? {}) === JSON.stringify(loadout.components ?? {}) &&
            xAuto === nextAuto &&
            (xAuto || JSON.stringify(x.power ?? null) === JSON.stringify(loadout.power ?? null)) &&
            (x.shipMode ?? "SCM") === (loadout.shipMode ?? "SCM") &&
            JSON.stringify(x.disabled ?? {}) === JSON.stringify(loadout.disabled ?? {})
          );
        });
        if (duplicate) {
          return prev.map((x) => (x.id === duplicate.id ? { ...loadout, id: duplicate.id, createdAt: Date.now() } : x));
        }
        return [loadout, ...prev].slice(0, 30);
      }),
    [setLoadouts],
  );
  const remove = useCallback((id: string) => setLoadouts((prev) => prev.filter((x) => x.id !== id)), [setLoadouts]);
  return { loadouts, save, remove };
}

export { readJson };
