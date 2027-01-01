import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { isTauriDesktop } from "./platform";

/**
 * Typed bridge to the Windows-native game tools implemented in
 * `platforms/windows/src-tauri/src/{game,localization}.rs`.
 *
 * Everything here is local-only: Game.log parsing is read-only and
 * localization injection writes only to the selected game directory (after
 * backing up to the app data directory).
 */

export interface GameModeInfo {
  root: string;
  mode: string;
  gameDir: string;
  drive: string;
  dataP4k: boolean;
  dataP4kSize: number;
  gameLogPath: string;
  gameLogExists: boolean;
  gameLogSize: number;
  gameLogModifiedMs?: number | null;
  userCfgPath: string;
  userCfgExists: boolean;
  userCfgLanguage?: string | null;
  userCfgAudioLanguage?: string | null;
  localizationPath: string;
  localizationExists: boolean;
  localizationSize: number;
  localizationModifiedMs?: number | null;
}

export interface DetectedInstallations {
  gameRunning: boolean;
  runningWarning?: string | null;
  installations: GameModeInfo[];
  scannedRoots: string[];
}

export interface GameLogMeta {
  build?: string | null;
  gameVersion?: string | null;
  hostCpu?: string | null;
  playerName?: string | null;
  playerGeid?: string | null;
  startedAtMs?: number | null;
  lastTimestampMs?: number | null;
}

export interface GameLogStats {
  totalLines: number;
  parsedLines: number;
  puSessions: number;
  puDurationMs: number;
  firstTimestampMs?: number | null;
  lastTimestampMs?: number | null;
  vehicleCount: number;
  timelineEvents: number;
  areaChanges: number;
  channelChanges: number;
  transportRides: number;
  vehicleSpawns: number;
  loadoutChanges: number;
  claims: number;
}

export interface PuSession {
  index: number;
  label: string;
  startedAtMs: number;
  endedAtMs: number;
  durationMs: number;
  ended: boolean;
  endReason?: string | null;
  startLocationId?: string | null;
  area?: string | null;
  vehicles: string[];
  eventCount: number;
}

export interface LoadoutChange {
  port: string;
  removed?: string | null;
  added?: string | null;
}

export type LogEventKind =
  | "session-start"
  | "session-end"
  | "area-enter"
  | "area-exit"
  | "transport"
  | "vehicle-board"
  | "vehicle-leave"
  | "control-release"
  | "vehicle-spawn"
  | "vehicle-stow"
  | "loadout"
  | "claim"
  | string;

export interface TimelineEvent {
  id: number;
  atMs: number;
  timestamp: string;
  kind: LogEventKind;
  title: string;
  detail: string;
  session?: number | null;
  vehicle?: string | null;
  entityId?: string | null;
  zone?: string | null;
  subKind?: string | null;
  manager?: string | null;
  changes: LoadoutChange[];
  requestId?: string | null;
  status?: string | null;
}

export interface VehicleSummary {
  name: string;
  className?: string | null;
  entityIds: string[];
  channelNames: string[];
  boardCount: number;
  leaveCount: number;
  controlReleaseCount: number;
  spawnCount: number;
  firstSeenMs: number;
  lastSeenMs: number;
  boardedDurationMs: number;
  inChannel: boolean;
  sessionIndexes: number[];
}

export interface GameLogReport {
  path: string;
  fileSize: number;
  modifiedMs?: number | null;
  sha256: string;
  generatedAtMs: number;
  meta: GameLogMeta;
  stats: GameLogStats;
  sessions: PuSession[];
  timeline: TimelineEvent[];
  vehicles: VehicleSummary[];
  notes: string[];
}

export interface VariantView {
  id: string;
  name: string;
  tagline: string;
  description: string;
  url: string;
  approxSize: number;
  tone: string;
  recommended: boolean;
  isInstalled: boolean;
  isCurrent: boolean;
  cached: boolean;
}

export interface BackupInfo {
  id: string;
  createdAtMs: number;
  reason: string;
  label: string;
  installedVariant?: string | null;
  installedVariantName?: string | null;
  globalExisted: boolean;
  globalVariantId?: string | null;
  globalVariantName?: string | null;
  globalSize: number;
  userCfgExisted: boolean;
  userCfgLanguage?: string | null;
}

export interface LastInstallRecord {
  variantId: string;
  variantName: string;
  sha256: string;
  size: number;
  installedAtMs: number;
  root: string;
}

export interface LocalizationState {
  root: string;
  mode: string;
  gameRunning: boolean;
  runningWarning?: string | null;
  userCfgPath: string;
  userCfgExists: boolean;
  userCfgLanguage?: string | null;
  userCfgAudioLanguage?: string | null;
  userCfgConfigured: boolean;
  localizationPath: string;
  localizationDir: string;
  localizationExists: boolean;
  localizationSize: number;
  localizationModifiedMs?: number | null;
  localizationSha256?: string | null;
  localizationKeys?: number | null;
  installedVariant?: string | null;
  installedVariantName: string;
  installedVariantMatch: string;
  variants: VariantView[];
  backups: BackupInfo[];
  backupDir: string;
  cacheDir: string;
  languageKey: string;
  languageValue: string;
  lastInstall?: LastInstallRecord | null;
  notes: string[];
}

export interface LocalizationResult {
  state: LocalizationState;
  action: string;
  variantId?: string | null;
  variantName?: string | null;
  usedCache: boolean;
  sourceNote?: string | null;
  sha256?: string | null;
  size: number;
  backupId: string;
  restoredFrom?: string | null;
  elapsedMs: number;
  message: string;
}

export interface LocalizationProgress {
  variant: string;
  phase: string;
  downloaded: number;
  total?: number | null;
  percent?: number | null;
  message: string;
}

function requireDesktop(): void {
  if (!isTauriDesktop()) throw new Error("仅 Windows 桌面版支持此功能");
}

export async function detectGameInstallations(): Promise<DetectedInstallations> {
  requireDesktop();
  return invoke<DetectedInstallations>("detect_game_installations");
}

export async function inspectGameInstallation(root: string): Promise<GameModeInfo> {
  requireDesktop();
  return invoke<GameModeInfo>("inspect_game_installation", { root });
}

export async function analyzeGameLog(root: string): Promise<GameLogReport> {
  requireDesktop();
  return invoke<GameLogReport>("analyze_game_log", { root });
}

export async function getLocalizationState(root: string): Promise<LocalizationState> {
  requireDesktop();
  return invoke<LocalizationState>("get_localization_state", { root });
}

export async function installLocalization(root: string, variant: string): Promise<LocalizationResult> {
  requireDesktop();
  return invoke<LocalizationResult>("install_localization", { root, variant });
}

export async function restoreLocalizationBackup(root: string, backupId?: string): Promise<LocalizationResult> {
  requireDesktop();
  return invoke<LocalizationResult>("restore_localization_backup", { root, backupId: backupId ?? null });
}

export function onLocalizationProgress(handler: (payload: LocalizationProgress) => void): Promise<UnlistenFn> {
  if (!isTauriDesktop()) return Promise.resolve(() => undefined);
  return listen<LocalizationProgress>("localization-progress", (event) => handler(event.payload));
}

// ---------------------------------------------------------------------------
// Formatting helpers shared by both Windows game-tool pages
// ---------------------------------------------------------------------------

export function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours} 小时 ${String(minutes).padStart(2, "0")} 分`;
  if (minutes > 0) return `${minutes} 分 ${String(seconds).padStart(2, "0")} 秒`;
  return `${seconds} 秒`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function fmtTime(ms?: number | null): string {
  if (!ms) return "--:--:--";
  const date = new Date(ms);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function fmtDateTime(ms?: number | null): string {
  if (!ms) return "—";
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function fmtShortDate(ms?: number | null): string {
  if (!ms) return "—";
  const date = new Date(ms);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function shortHash(value?: string | null, length = 12): string {
  if (!value) return "—";
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

export function areaLabel(area?: string | null): string {
  if (!area) return "区域未识别";
  switch (area) {
    case "Area18":
      return "Area18 · 弧光星";
    case "Orison":
      return "Orison · 十字军";
    case "Lorville":
      return "Lorville · 赫斯顿";
    case "New Babbage":
      return "New Babbage · 微科星";
    case "GrimHEX":
      return "GrimHEX";
    default:
      return area;
  }
}

export function portLabel(port: string): string {
  const key = port.trim();
  const map: Record<string, string> = {
    hardpoint_cooler: "冷却器",
    hardpoint_shield_generator_left: "左侧护盾发生器",
    hardpoint_shield_generator_right: "右侧护盾发生器",
    hardpoint_power_plant: "发电设备",
    hardpoint_quantum_drive: "量子引擎",
    hardpoint_jump_drive: "跃迁引擎",
    hardpoint_radar: "雷达",
    hardpoint_engine: "引擎",
    hardpoint_fuel_intake: "燃料进气口",
    hardpoint_fuel_tank: "燃料箱",
  };
  if (map[key]) return map[key];
  return key.replace(/^hardpoint_/, "").replace(/_/g, " ") || "接口";
}

export function componentLabel(className?: string | null): string {
  if (!className) return "—";
  return className.replace(/_SCItem$/i, "").replace(/_/g, " ");
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/**
 * Bound a native call so a stalled backend can never leave a game-tool page
 * spinning forever. The underlying Tauri invocation is not cancelled (the
 * backend finishes on its own), but its late result is ignored by the caller.
 */
export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
