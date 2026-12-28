import type { Datasets, MetaInfo } from "../types";
import type { ErkulUpdate } from "./erkul";

/** The part of the datasets that the erkul updater owns. */
export type RuntimeOverride = Pick<Datasets, "ships" | "guns" | "missiles" | "racks" | "components"> & {
  meta: MetaInfo;
};

const DB_NAME = "starport-data";
const STORE_NAME = "runtime";
const OVERRIDE_KEY = "erkul";
const AUTO_KEY = "starport.data.auto.v1";
const LAST_CHECK_KEY = "starport.data.lastCheck.v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地数据存储"));
    request.onblocked = () => reject(new Error("本地数据存储被占用"));
  });
}

export async function readRuntimeOverride(): Promise<RuntimeOverride | null> {
  try {
    const db = await openDb();
    try {
      const value = await new Promise<RuntimeOverride | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).get(OVERRIDE_KEY);
        request.onsuccess = () => resolve((request.result as RuntimeOverride | undefined) ?? null);
        request.onerror = () => reject(request.error ?? new Error("读取本地更新失败"));
      });
      if (!value || !Array.isArray(value.ships) || !Array.isArray(value.components) || !value.meta) return null;
      return value;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function writeRuntimeOverride(update: ErkulUpdate): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("保存本地更新失败"));
      tx.onabort = () => reject(tx.error ?? new Error("保存本地更新被中止"));
      tx.objectStore(STORE_NAME).put(
        {
          ships: update.ships,
          guns: update.guns,
          missiles: update.missiles,
          racks: update.racks,
          components: update.components,
          meta: update.meta,
        } satisfies RuntimeOverride,
        OVERRIDE_KEY,
      );
    });
  } finally {
    db.close();
  }
}

export async function clearRuntimeOverride(): Promise<void> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("清除本地更新失败"));
        tx.onabort = () => reject(tx.error ?? new Error("清除本地更新被中止"));
        tx.objectStore(STORE_NAME).delete(OVERRIDE_KEY);
      });
    } finally {
      db.close();
    }
  } catch {
    // Clearing is best-effort; the bundled data is still used if the store is unavailable.
  }
}

export function readAutoUpdateSetting(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) !== "0";
  } catch {
    return true;
  }
}

export function writeAutoUpdateSetting(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_KEY, enabled ? "1" : "0");
  } catch {
    // The setting is a convenience; failing to persist it should not break the updater.
  }
}

export function readLastDataCheck(): number {
  try {
    const value = Number(localStorage.getItem(LAST_CHECK_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function writeLastDataCheck(timestamp = Date.now()): void {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(timestamp));
  } catch {
    // Ignore storage failures.
  }
}
