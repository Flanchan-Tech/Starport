import { invoke } from "@tauri-apps/api/core";
import { isTauriDesktop } from "./platform";

/**
 * Typed bridge for the Windows-native game settings editor, global hotkeys,
 * translucent search overlay and the 舰载娱乐系统 mini browser.
 * All functions are only callable inside the Tauri desktop shell.
 */

function requireDesktop(): void {
  if (!isTauriDesktop()) throw new Error("仅 Windows 桌面版支持此功能");
}

// ---------------------------------------------------------------------------
// Game settings (user.cfg whitelist)
// ---------------------------------------------------------------------------

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingItem {
  key: string;
  label: string;
  description: string;
  group: string;
  kind: "select" | "toggle" | "number" | string;
  options: SettingOption[];
  min?: number | null;
  max?: number | null;
  step?: number | null;
  unit?: string | null;
  hint?: string | null;
  value?: string | null;
}

export interface SettingsBackupInfo {
  id: string;
  createdAtMs: number;
  reason: string;
  label: string;
  fileExisted: boolean;
  size: number;
  sha256?: string | null;
}

export interface GameSettingsState {
  root: string;
  mode: string;
  gameRunning: boolean;
  runningWarning?: string | null;
  userCfgPath: string;
  userCfgExists: boolean;
  fileSize: number;
  modifiedMs?: number | null;
  settings: SettingItem[];
  backups: SettingsBackupInfo[];
  backupDir: string;
  unmanagedLineCount: number;
  notes: string[];
}

export interface SettingChange {
  key: string;
  label: string;
  oldValue?: string | null;
  newValue?: string | null;
  oldLine?: string | null;
  newLine?: string | null;
}

export interface SettingsPreview {
  changes: SettingChange[];
  warnings: string[];
  fileExisted: boolean;
  summary: string;
  unmanagedLineCount: number;
}

export interface SettingsActionResult {
  state: GameSettingsState;
  backupId: string;
  changes: SettingChange[];
  restoredFrom?: string | null;
  message: string;
  elapsedMs: number;
}

export type SettingUpdates = Record<string, string | null>;

export async function getGameSettings(root: string): Promise<GameSettingsState> {
  requireDesktop();
  return invoke<GameSettingsState>("get_game_settings", { root });
}

export async function previewGameSettings(root: string, updates: SettingUpdates): Promise<SettingsPreview> {
  requireDesktop();
  return invoke<SettingsPreview>("preview_game_settings", { root, updates });
}

export async function applyGameSettings(root: string, updates: SettingUpdates): Promise<SettingsActionResult> {
  requireDesktop();
  return invoke<SettingsActionResult>("apply_game_settings", { root, updates });
}

export async function restoreGameSettingsBackup(root: string, backupId?: string): Promise<SettingsActionResult> {
  requireDesktop();
  return invoke<SettingsActionResult>("restore_game_settings_backup", { root, backupId: backupId ?? null });
}

// ---------------------------------------------------------------------------
// Hotkeys + search overlay
// ---------------------------------------------------------------------------

export interface HotkeyConfig {
  overlayHotkey: string;
  entertainmentHotkey: string;
  lockHotkey: string;
}

export interface HotkeyConfigView extends HotkeyConfig {
  defaults: HotkeyConfig;
  warnings: string[];
  entertainmentOpen: boolean;
  entertainmentLocked: boolean;
  overlayVisible: boolean;
}

export async function getOverlayConfig(): Promise<HotkeyConfigView> {
  requireDesktop();
  return invoke<HotkeyConfigView>("get_overlay_config");
}

export async function updateOverlayConfig(config: HotkeyConfig): Promise<HotkeyConfigView> {
  requireDesktop();
  return invoke<HotkeyConfigView>("update_overlay_config", { config });
}

export async function toggleSearchOverlay(): Promise<void> {
  requireDesktop();
  await invoke("toggle_search_overlay_command");
}

export async function hideSearchOverlay(): Promise<void> {
  requireDesktop();
  await invoke("hide_search_overlay_command");
}

export async function overlayPickResult(path: string): Promise<void> {
  requireDesktop();
  await invoke("overlay_pick_result", { path });
}

// ---------------------------------------------------------------------------
// 舰载娱乐系统 mini browser
// ---------------------------------------------------------------------------

export interface EntStatePayload {
  url: string;
  loading: boolean;
  locked: boolean;
  toolbarVisible: boolean;
}

export async function openEntertainment(): Promise<void> {
  requireDesktop();
  await invoke("open_entertainment");
}

export async function entertainmentToolbarReady(): Promise<EntStatePayload> {
  requireDesktop();
  return invoke<EntStatePayload>("entertainment_toolbar_ready");
}

export async function entertainmentGetState(): Promise<EntStatePayload> {
  requireDesktop();
  return invoke<EntStatePayload>("entertainment_get_state");
}

export async function entertainmentNavigate(url: string): Promise<void> {
  requireDesktop();
  await invoke("entertainment_navigate", { url });
}

export async function entertainmentBack(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_back");
}

export async function entertainmentForward(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_forward");
}

export async function entertainmentReload(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_reload");
}

export async function entertainmentHome(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_home");
}

export async function entertainmentClearCache(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_clear_cache");
}

export async function entertainmentToggleLock(): Promise<EntStatePayload> {
  requireDesktop();
  return invoke<EntStatePayload>("entertainment_toggle_lock");
}

export async function entertainmentStartDrag(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_start_drag");
}

export async function entertainmentMinimize(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_minimize");
}

export async function entertainmentClose(): Promise<void> {
  requireDesktop();
  await invoke("entertainment_close");
}
