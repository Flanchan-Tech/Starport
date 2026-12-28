import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Datasets } from "./types";
import {
  fetchAndBuildErkulUpdate,
  fetchErkulManifest,
  isErkulVersionNewer,
} from "./lib/erkul";
import {
  clearRuntimeOverride,
  readAutoUpdateSetting,
  readLastDataCheck,
  readRuntimeOverride,
  writeAutoUpdateSetting,
  writeLastDataCheck,
  writeRuntimeOverride,
  type RuntimeOverride,
} from "./lib/dataRuntime";

import shipsRaw from "./datasets/ships.json?raw";
import gunsRaw from "./datasets/guns.json?raw";
import missilesRaw from "./datasets/missiles.json?raw";
import racksRaw from "./datasets/racks.json?raw";
import componentsRaw from "./datasets/components.json?raw";
import blueprintsRaw from "./datasets/blueprints.json?raw";
import blueprintCraftingRaw from "./datasets/blueprintCrafting.json?raw";
import wikeloRaw from "./datasets/wikelo.json?raw";
import missionsRaw from "./datasets/missions.json?raw";
import uexCategoriesRaw from "./datasets/uex-categories.json?raw";
import uexItemsRaw from "./datasets/uex-items.json?raw";
import commoditiesRaw from "./datasets/commodities.json?raw";
import newsRaw from "./datasets/news.json?raw";
import tradeRaw from "./datasets/trade.json?raw";
import miningRaw from "./datasets/mining.json?raw";
import metaRaw from "./datasets/meta.json?raw";

const RAW: { key: keyof Datasets; raw: string }[] = [
  { key: "ships", raw: shipsRaw },
  { key: "guns", raw: gunsRaw },
  { key: "missiles", raw: missilesRaw },
  { key: "racks", raw: racksRaw },
  { key: "components", raw: componentsRaw },
  { key: "blueprints", raw: blueprintsRaw },
  { key: "blueprintCrafting", raw: blueprintCraftingRaw },
  { key: "wikelo", raw: wikeloRaw },
  { key: "missions", raw: missionsRaw },
  { key: "uexCategories", raw: uexCategoriesRaw },
  { key: "uexItems", raw: uexItemsRaw },
  { key: "commodities", raw: commoditiesRaw },
  { key: "news", raw: newsRaw },
  { key: "trade", raw: tradeRaw },
  { key: "mining", raw: miningRaw },
  { key: "meta", raw: metaRaw },
];

let datasetCache: Datasets | null = null;

/**
 * The bundled datasets are parsed once, synchronously. Runtime erkul updates are merged
 * on top by DataProvider, so the first paint is always available offline.
 */
export function getSyncDatasets(): Datasets {
  if (datasetCache) return datasetCache;
  const partial: Record<string, unknown> = {};
  for (const { key, raw } of RAW) {
    partial[key] = JSON.parse(raw);
  }
  datasetCache = partial as unknown as Datasets;
  return datasetCache;
}

export type DataUpdatePhase = "idle" | "checking" | "downloading" | "building" | "saving" | "done" | "error";

export interface DataUpdateStatus {
  phase: DataUpdatePhase;
  busy: boolean;
  message: string;
  error: string | null;
  auto: boolean;
  source: "bundled" | "runtime";
  currentVersion: string;
  remoteVersion: string | null;
  lastCheckedAt: number;
  runtimeUpdatedAt: string | null;
}

export interface DataRuntimeValue {
  status: DataUpdateStatus;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  resetRuntimeData: () => Promise<void>;
  setAutoUpdate: (enabled: boolean) => void;
}

const DataContext = createContext<Datasets | null>(null);
const DataRuntimeContext = createContext<DataRuntimeValue | null>(null);

/** Automatic checks are cheap (manifest only) but no more frequent than this. */
const AUTO_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

function versionOf(meta: Datasets["meta"]): string {
  return meta.dataVersion ?? meta.erkulVersion ?? meta.wikiVersion;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const bundled = useMemo(() => getSyncDatasets(), []);
  const [data, setData] = useState<Datasets>(bundled);
  const dataRef = useRef<Datasets>(bundled);
  const [auto, setAuto] = useState<boolean>(() => readAutoUpdateSetting());
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const [bootReady, setBootReady] = useState(false);
  const busyRef = useRef(false);
  const [status, setStatus] = useState<DataUpdateStatus>(() => ({
    phase: "idle",
    busy: false,
    message: "",
    error: null,
    auto,
    source: "bundled",
    currentVersion: versionOf(bundled.meta),
    remoteVersion: null,
    lastCheckedAt: readLastDataCheck(),
    runtimeUpdatedAt: null,
  }));

  const applyOverride = useCallback(
    (override: RuntimeOverride) => {
      const merged: Datasets = { ...bundled, ...override, meta: override.meta };
      dataRef.current = merged;
      setData(merged);
      setStatus((prev) => ({
        ...prev,
        source: "runtime",
        currentVersion: versionOf(merged.meta),
        runtimeUpdatedAt: merged.meta.runtimeUpdatedAt ?? override.meta.runtimeUpdatedAt ?? null,
      }));
    },
    [bundled],
  );

  // Restore a previously downloaded runtime update before the automatic check decides
  // whether a newer version exists.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const override = await readRuntimeOverride();
      if (cancelled) return;
      if (override && isErkulVersionNewer(override.meta.dataVersion, bundled.meta.dataVersion)) {
        applyOverride(override);
      }
      setBootReady(true);
    })().catch(() => {
      if (!cancelled) setBootReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [applyOverride, bundled.meta.dataVersion]);

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const baseline = dataRef.current;
      const currentVersion = versionOf(baseline.meta);
      setStatus((prev) => ({
        ...prev,
        busy: true,
        phase: "checking",
        message: "检查 erkul 数据版本…",
        error: null,
        remoteVersion: null,
        currentVersion,
      }));
      try {
        const manifest = await fetchErkulManifest();
        const remoteVersion: string | null = manifest?.dataVersion ?? null;
        if (!remoteVersion) throw new Error("erkul 清单缺少 dataVersion");
        setStatus((prev) => ({ ...prev, remoteVersion }));
        if (!isErkulVersionNewer(remoteVersion, currentVersion)) {
          const checkedAt = Date.now();
          writeLastDataCheck(checkedAt);
          setStatus((prev) => ({
            ...prev,
            busy: false,
            phase: "done",
            message: `当前已是最新数据（erkul ${currentVersion}）`,
            remoteVersion,
            lastCheckedAt: checkedAt,
          }));
          return;
        }

        const update = await fetchAndBuildErkulUpdate(
          baseline,
          (progress) => {
            const phase: DataUpdatePhase =
              progress.phase === "build" ? "building" : progress.phase === "save" ? "saving" : "downloading";
            setStatus((prev) => ({
              ...prev,
              phase,
              message: progress.message,
              remoteVersion,
            }));
          },
          manifest,
        );
        setStatus((prev) => ({ ...prev, phase: "saving", message: "保存本地数据…" }));

        let saveError: unknown = null;
        try {
          await writeRuntimeOverride(update);
        } catch (error) {
          saveError = error;
        }
        const merged: Datasets = { ...bundled, ...update, meta: update.meta };
        dataRef.current = merged;
        setData(merged);
        const checkedAt = Date.now();
        writeLastDataCheck(checkedAt);
        setStatus((prev) => ({
          ...prev,
          busy: false,
          phase: "done",
          message: saveError
            ? `已更新到 erkul ${remoteVersion}（本次会话生效，本地保存失败）`
            : `已更新到 erkul ${remoteVersion}`,
          error: saveError ? (saveError instanceof Error ? saveError.message : String(saveError)) : null,
          source: "runtime",
          currentVersion: remoteVersion,
          remoteVersion,
          lastCheckedAt: checkedAt,
          runtimeUpdatedAt: update.meta.runtimeUpdatedAt ?? null,
        }));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // Do not advance the last-check timestamp on failure, so the next launch retries
        // automatically after a temporary network outage.
        setStatus((prev) => ({
          ...prev,
          busy: false,
          phase: "error",
          message: "数据更新失败",
          error: message,
          lastCheckedAt: readLastDataCheck(),
        }));
      } finally {
        busyRef.current = false;
      }
      // `manual` only affects caller intent; both manual and automatic checks use the
      // same manifest-first flow and produce a visible status for the settings card.
      void manual;
    },
    [bundled],
  );

  const setAutoUpdate = useCallback((enabled: boolean) => {
    writeAutoUpdateSetting(enabled);
    autoRef.current = enabled;
    setAuto(enabled);
    setStatus((prev) => ({ ...prev, auto: enabled }));
  }, []);

  const resetRuntimeData = useCallback(async () => {
    await clearRuntimeOverride();
    dataRef.current = bundled;
    setData(bundled);
    setStatus((prev) => ({
      ...prev,
      source: "bundled",
      currentVersion: versionOf(bundled.meta),
      runtimeUpdatedAt: null,
      phase: "idle",
      message: "已恢复内置数据快照",
      error: null,
      remoteVersion: null,
    }));
  }, [bundled]);

  // Automatic check once the saved override has been restored. The delay keeps the
  // first screen responsive; errors are visible in Settings and never block the app.
  useEffect(() => {
    if (!bootReady || !auto) return;
    const last = readLastDataCheck();
    if (last > 0 && Date.now() - last < AUTO_CHECK_INTERVAL_MS) return;
    const timer = window.setTimeout(() => {
      void checkForUpdates(false);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [bootReady, auto, checkForUpdates]);

  const runtimeValue = useMemo<DataRuntimeValue>(
    () => ({ status, checkForUpdates, resetRuntimeData, setAutoUpdate }),
    [status, checkForUpdates, resetRuntimeData, setAutoUpdate],
  );

  return (
    <DataRuntimeContext.Provider value={runtimeValue}>
      <DataContext.Provider value={data}>{children}</DataContext.Provider>
    </DataRuntimeContext.Provider>
  );
}

export function useData(): Datasets {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData 必须在 DataProvider 内使用");
  return ctx;
}

export function useDataRuntime(): DataRuntimeValue {
  const ctx = useContext(DataRuntimeContext);
  if (!ctx) throw new Error("useDataRuntime 必须在 DataProvider 内使用");
  return ctx;
}

export function useDataIndex() {
  const data = useData();
  return useMemo(
    () => ({
      shipById: new Map(data.ships.map((s) => [s.id, s])),
      gunById: new Map(data.guns.map((g) => [g.id, g])),
      missileById: new Map(data.missiles.map((m) => [m.id, m])),
      rackById: new Map(data.racks.map((r) => [r.id, r])),
      componentById: new Map(data.components.map((c) => [c.id, c])),
      categoryById: new Map(data.uexCategories.map((c) => [c.id, c])),
    }),
    [data],
  );
}
