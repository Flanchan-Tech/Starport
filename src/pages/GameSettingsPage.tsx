import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Gamepad2,
  History,
  Keyboard,
  Monitor,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { EmptyState, ErrorNote, PageIntro, SectionHead, Spinner, Tag } from "../components/Ui";
import { GameInstallPicker } from "../components/GameInstallPicker";
import { useGameInstallations } from "../hooks/useGameInstallations";
import { classNames } from "../lib/format";
import { isTauriDesktop } from "../lib/platform";
import { errorMessage, fmtBytes, fmtDateTime, withTimeout } from "../lib/gameDesktop";
import {
  applyGameSettings,
  getGameSettings,
  getOverlayConfig,
  openEntertainment,
  previewGameSettings,
  restoreGameSettingsBackup,
  toggleSearchOverlay,
  updateOverlayConfig,
  type GameSettingsState,
  type HotkeyConfig,
  type HotkeyConfigView,
  type SettingItem,
  type SettingsActionResult,
  type SettingsPreview,
  type SettingUpdates,
} from "../lib/windowsTools";

type TabId = "cfg" | "overlay";
type HotkeyField = keyof HotkeyConfig;

const HOTKEY_FIELDS: { field: HotkeyField; label: string; description: string; icon: typeof Search }[] = [
  {
    field: "overlayHotkey",
    label: "全局搜索悬浮窗",
    description: "显示 / 隐藏磨玻璃搜索面板；Esc 或点击其他窗口自动隐藏。",
    icon: Search,
  },
  {
    field: "entertainmentHotkey",
    label: "舰载娱乐系统",
    description: "打开 / 聚焦独立置顶的迷你浏览器；处于鼠标穿透锁时会先解除锁定。",
    icon: Gamepad2,
  },
  {
    field: "lockHotkey",
    label: "鼠标穿透锁切换",
    description: "锁定后鼠标可穿透娱乐窗口操作游戏，再次按下解除；锁定时工具栏自动隐藏。",
    icon: Monitor,
  },
];

const GROUP_ORDER = ["显示与性能", "画面效果", "显示模式", "分辨率"];

function draftFromState(state: GameSettingsState): Record<string, string | null> {
  const result: Record<string, string | null> = {};
  for (const item of state.settings) result[item.key] = item.value ?? null;
  return result;
}

function comparableValue(item: SettingItem, value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (item.kind === "number") {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? String(parsed) : trimmed;
  }
  return trimmed;
}

function valueLabel(item: SettingItem, value: string | null | undefined): string {
  if (value == null || value.trim() === "") return "未设置（游戏默认）";
  if (item.kind === "toggle") return value === "1" ? "开启 (1)" : value === "0" ? "关闭 (0)" : value;
  if (item.kind === "select") {
    const option = item.options.find((entry) => entry.value === value);
    return option ? `${option.label} (${value})` : value;
  }
  return item.unit ? `${value} ${item.unit}` : value;
}

function keyCodeToAccelerator(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  if (code === "Space") return "Space";
  return null;
}

function HotkeyKeys({ value }: { value: string }) {
  const parts = value.split("+").map((part) => part.trim()).filter(Boolean);
  return (
    <span className="gs-keys">
      {parts.map((part, index) => (
        <kbd key={`${part}-${index}`}>{part}</kbd>
      ))}
    </span>
  );
}

export function GameSettingsPage() {
  const desktop = isTauriDesktop();
  const [params, setParams] = useSearchParams();
  const tab: TabId = params.get("tab") === "overlay" ? "overlay" : "cfg";
  const setTab = (next: TabId) => {
    setParams(next === "cfg" ? {} : { tab: next }, { replace: true });
  };

  const {
    installations,
    root,
    setRoot,
    loading: installLoading,
    error: installError,
    refresh: refreshInstallations,
    selectManual,
  } = useGameInstallations();

  // ---------- user.cfg settings ----------
  const [settingsState, setSettingsState] = useState<GameSettingsState | null>(null);
  const [draft, setDraft] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<SettingsPreview | null>(null);
  const [applying, setApplying] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [result, setResult] = useState<SettingsActionResult | null>(null);
  const requestRef = useRef(0);

  const loadSettings = useCallback(async (target: string) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await withTimeout(
        getGameSettings(target),
        20_000,
        "读取游戏设置超时（20 秒）。请点击「刷新配置」或稍后重试。",
      );
      if (requestId !== requestRef.current) return;
      setSettingsState(next);
      setDraft(draftFromState(next));
      setPreview(null);
    } catch (caught) {
      if (requestId === requestRef.current) {
        setSettingsState(null);
        setError(errorMessage(caught));
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!desktop) return;
    setResult(null);
    setPreview(null);
    setSettingsState(null);
    if (root) void loadSettings(root);
  }, [desktop, root, loadSettings]);

  const updates = useMemo<SettingUpdates>(() => {
    const next: SettingUpdates = {};
    if (!settingsState) return next;
    for (const item of settingsState.settings) {
      const original = comparableValue(item, item.value ?? null);
      const current = comparableValue(item, draft[item.key] ?? null);
      if (original !== current) next[item.key] = draft[item.key] ?? null;
    }
    return next;
  }, [settingsState, draft]);
  const changedCount = Object.keys(updates).length;
  const busy = applying || restoring !== null;

  const updateSetting = (key: string, value: string | null) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setPreview(null);
    setResult(null);
  };

  const resetDraft = () => {
    if (!settingsState) return;
    setDraft(draftFromState(settingsState));
    setPreview(null);
    setResult(null);
    setError(null);
  };

  const handlePreview = async () => {
    if (!root || !settingsState || changedCount === 0 || busy) return;
    setError(null);
    setResult(null);
    try {
      const next = await previewGameSettings(root, updates);
      setPreview(next);
    } catch (caught) {
      setPreview(null);
      setError(errorMessage(caught));
    }
  };

  const handleApply = async () => {
    if (!root || !settingsState || changedCount === 0 || !preview || busy) return;
    if (settingsState.gameRunning) {
      setError("检测到 Star Citizen 正在运行，请先完全关闭游戏后再修改设置。");
      return;
    }
    setApplying(true);
    setError(null);
    setResult(null);
    try {
      const response = await applyGameSettings(root, updates);
      setSettingsState(response.state);
      setDraft(draftFromState(response.state));
      setPreview(null);
      setResult(response);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setApplying(false);
    }
  };

  const handleRestore = async (backupId?: string) => {
    if (!root || busy) return;
    setRestoring(backupId ?? "__latest__");
    setError(null);
    setResult(null);
    try {
      const response = await restoreGameSettingsBackup(root, backupId);
      setSettingsState(response.state);
      setDraft(draftFromState(response.state));
      setPreview(null);
      setResult(response);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setRestoring(null);
    }
  };

  // ---------- hotkeys & floating windows ----------
  const [hotkeyView, setHotkeyView] = useState<HotkeyConfigView | null>(null);
  const [hotkeyDraft, setHotkeyDraft] = useState<HotkeyConfig | null>(null);
  const [hotkeyLoading, setHotkeyLoading] = useState(false);
  const [hotkeySaving, setHotkeySaving] = useState(false);
  const [hotkeyError, setHotkeyError] = useState<string | null>(null);
  const [hotkeyNotice, setHotkeyNotice] = useState<string | null>(null);
  const [recording, setRecording] = useState<HotkeyField | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const recordRef = useRef<HTMLButtonElement>(null);

  const loadHotkeys = useCallback(async () => {
    setHotkeyLoading(true);
    setHotkeyError(null);
    try {
      const view = await getOverlayConfig();
      setHotkeyView(view);
      setHotkeyDraft({
        overlayHotkey: view.overlayHotkey,
        entertainmentHotkey: view.entertainmentHotkey,
        lockHotkey: view.lockHotkey,
      });
    } catch (caught) {
      setHotkeyError(errorMessage(caught));
    } finally {
      setHotkeyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!desktop || tab !== "overlay") return;
    void loadHotkeys();
  }, [desktop, tab, loadHotkeys]);

  useEffect(() => {
    if (recording) recordRef.current?.focus();
  }, [recording]);

  const handleRecordKey = (event: KeyboardEvent<HTMLButtonElement>, field: HotkeyField) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") {
      setRecording(null);
      setHotkeyError(null);
      return;
    }
    if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
    const modifiers: string[] = [];
    if (event.ctrlKey) modifiers.push("Ctrl");
    if (event.altKey) modifiers.push("Alt");
    if (event.shiftKey) modifiers.push("Shift");
    if (event.metaKey) modifiers.push("Super");
    const main = keyCodeToAccelerator(event.code);
    if (!main) {
      setHotkeyError("仅支持字母、数字、F1–F12 与空格作为主键。");
      return;
    }
    if (modifiers.length === 0) {
      setHotkeyError("请至少按住一个修饰键（Ctrl / Alt / Shift / Win）再按主键。");
      return;
    }
    const combo = [...modifiers, main].join("+");
    setHotkeyDraft((previous) => (previous ? { ...previous, [field]: combo } : previous));
    setHotkeyError(null);
    setHotkeyNotice(null);
    setRecording(null);
  };

  const saveHotkeys = async () => {
    if (!hotkeyDraft || hotkeySaving) return;
    setHotkeySaving(true);
    setHotkeyError(null);
    setHotkeyNotice(null);
    try {
      const view = await updateOverlayConfig(hotkeyDraft);
      setHotkeyView(view);
      setHotkeyDraft({
        overlayHotkey: view.overlayHotkey,
        entertainmentHotkey: view.entertainmentHotkey,
        lockHotkey: view.lockHotkey,
      });
      setHotkeyNotice("快捷键已保存并立即生效（全局生效）。");
    } catch (caught) {
      setHotkeyError(errorMessage(caught));
    } finally {
      setHotkeySaving(false);
    }
  };

  const resetHotkeys = () => {
    if (!hotkeyView) return;
    setHotkeyDraft({ ...hotkeyView.defaults });
    setHotkeyError(null);
    setHotkeyNotice("已填入默认快捷键，点击「保存并生效」后才会写入。");
  };

  const handleOpenSearch = async () => {
    setOpening("search");
    setHotkeyError(null);
    try {
      await toggleSearchOverlay();
      setHotkeyNotice("搜索悬浮窗已打开（若已聚焦则切换为隐藏）；按 Esc 或点击其他窗口会自动隐藏。");
      await loadHotkeys();
    } catch (caught) {
      setHotkeyError(errorMessage(caught));
    } finally {
      setOpening(null);
    }
  };

  const handleOpenEntertainment = async () => {
    setOpening("entertainment");
    setHotkeyError(null);
    try {
      await openEntertainment();
      setHotkeyNotice("舰载娱乐系统已打开或聚焦；窗口失焦时顶部工具栏会自动隐藏。");
      await loadHotkeys();
    } catch (caught) {
      setHotkeyError(errorMessage(caught));
    } finally {
      setOpening(null);
    }
  };

  if (!desktop) {
    return (
      <div className="page game-tools-page game-settings-page">
        <div className="page-pad">
          <PageIntro
            eyebrow="WINDOWS 特色 · 游戏设置"
            title="游戏设置"
            description="安全读取并修改部分《星际公民》user.cfg 设置，并配置全局搜索悬浮窗与舰载娱乐系统的快捷键。"
          />
          <EmptyState
            icon={<SlidersHorizontal size={28} aria-hidden="true" />}
            title="仅 Windows 桌面版支持"
            text="游戏设置修改、全局快捷键与悬浮窗都依赖 Windows 桌面版的本机文件 / 全局热键 / WebView2 能力，浏览器与 Android 不提供。"
            action={
              <Link to="/" className="btn btn-primary">
                回到首页
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const grouped = GROUP_ORDER.map((group) => ({
    group,
    items: (settingsState?.settings ?? []).filter((item) => item.group === group),
  })).filter((entry) => entry.items.length > 0);
  const latestBackup = settingsState?.backups[0];
  const hotkeyDirty =
    hotkeyDraft && hotkeyView
      ? hotkeyDraft.overlayHotkey !== hotkeyView.overlayHotkey ||
        hotkeyDraft.entertainmentHotkey !== hotkeyView.entertainmentHotkey ||
        hotkeyDraft.lockHotkey !== hotkeyView.lockHotkey
      : false;

  return (
    <div className="page game-tools-page game-settings-page">
      <div className="page-pad">
        <PageIntro
          eyebrow="WINDOWS 特色 · 游戏配置与悬浮窗"
          title="游戏设置"
          description="白名单式读取 / 修改 user.cfg（先预览、自动备份、可恢复、运行中拒绝写入），并配置搜索悬浮窗与舰载娱乐系统的全局快捷键。"
          aside={
            tab === "cfg" ? (
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                onClick={() => root && void loadSettings(root)}
                disabled={loading || busy || !root}
              >
                <RefreshCw size={14} aria-hidden="true" />
                刷新配置
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                onClick={() => void loadHotkeys()}
                disabled={hotkeyLoading || hotkeySaving}
              >
                <RefreshCw size={14} aria-hidden="true" />
                刷新状态
              </button>
            )
          }
        />

        <div className="gt-tabs" role="tablist" aria-label="游戏设置分类">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cfg"}
            className={classNames("gt-tab", tab === "cfg" && "is-active")}
            onClick={() => setTab("cfg")}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            游戏配置 <span>user.cfg</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "overlay"}
            className={classNames("gt-tab", tab === "overlay" && "is-active")}
            onClick={() => setTab("overlay")}
          >
            <Keyboard size={15} aria-hidden="true" />
            悬浮窗与快捷键 <span>全局热键</span>
          </button>
        </div>

        {tab === "cfg" ? (
          <>
            <GameInstallPicker
              installations={installations}
              value={root}
              loading={installLoading}
              busy={busy}
              onSelect={setRoot}
              onManual={selectManual}
              onRefresh={refreshInstallations}
            />
            {installError && <ErrorNote message={installError} onRetry={refreshInstallations} />}
            {error && <ErrorNote message={error} onRetry={() => root && void loadSettings(root)} />}
            {(installLoading || (loading && !settingsState)) && (
              <div className="gt-loading">
                <Spinner label="正在读取 user.cfg…" />
              </div>
            )}

            {settingsState && (
              <>
                <section className="glass gt-logfile" aria-label="user.cfg 文件">
                  <div className="gt-logfile-main">
                    <span className="gt-logfile-icon" aria-hidden="true">
                      <SlidersHorizontal size={20} />
                    </span>
                    <div className="gt-logfile-text">
                      <div className="gt-logfile-name">
                        <b>
                          {settingsState.mode}\user.cfg
                          {settingsState.userCfgExists ? "" : "（尚未创建）"}
                        </b>
                        <Tag tone="good">白名单编辑</Tag>
                      </div>
                      <div className="gt-logfile-path" title={settingsState.userCfgPath}>
                        {settingsState.userCfgPath}
                      </div>
                    </div>
                  </div>
                  <div className="gt-logfile-meta">
                    <span>
                      修改时间 <b>{fmtDateTime(settingsState.modifiedMs)}</b>
                    </span>
                    <span>
                      文件大小 <b>{fmtBytes(settingsState.fileSize)}</b>
                    </span>
                    <span>
                      非托管行 <b>{settingsState.unmanagedLineCount}</b>
                    </span>
                    <span>
                      设置备份 <b>{settingsState.backups.length}</b>
                    </span>
                  </div>
                </section>

                {settingsState.gameRunning && (
                  <div className="gt-warn">
                    检测到 Star Citizen 正在运行，修改设置已禁用。请先完全关闭游戏（包括后台进程）后再应用。
                  </div>
                )}
                {settingsState.runningWarning && (
                  <div className="gt-warn is-neutral">{settingsState.runningWarning}</div>
                )}

                {grouped.map(({ group, items }) => (
                  <section key={group} className="gs-group">
                    <div className="gs-group-head">
                      <h2>{group}</h2>
                      <span>{items.length} 项</span>
                    </div>
                    <div className="gs-list">
                      {items.map((item) => {
                        const draftValue = draft[item.key] ?? "";
                        const changed =
                          comparableValue(item, item.value ?? null) !==
                          comparableValue(item, draft[item.key] ?? null);
                        return (
                          <div
                            key={item.key}
                            className={classNames("glass gs-row", changed && "is-changed")}
                            data-setting-key={item.key}
                          >
                            <div className="gs-row-main">
                              <div className="gs-row-title">
                                <b>{item.label}</b>
                                <code>{item.key}</code>
                                {changed && <Tag tone="accent">待修改</Tag>}
                                {item.value == null && !changed && <Tag tone="neutral">游戏默认</Tag>}
                              </div>
                              <p className="gs-row-desc">{item.description}</p>
                              {item.hint && <p className="gs-row-hint">{item.hint}</p>}
                              <div className="gs-row-current">
                                当前：{valueLabel(item, item.value)}
                              </div>
                            </div>
                            <div className="gs-row-control">
                              {item.kind === "number" ? (
                                <div className="gs-number">
                                  <input
                                    className="gt-input gs-number-input"
                                    type="number"
                                    inputMode="decimal"
                                    min={item.min ?? undefined}
                                    max={item.max ?? undefined}
                                    step={item.step ?? undefined}
                                    value={draftValue}
                                    placeholder="不写入（默认）"
                                    aria-label={`${item.label} ${item.key}`}
                                    disabled={busy}
                                    onChange={(event) => updateSetting(item.key, event.target.value === "" ? null : event.target.value)}
                                  />
                                  {item.unit && <span className="gs-unit">{item.unit}</span>}
                                  {draft[item.key] != null && (
                                    <button
                                      type="button"
                                      className="text-btn"
                                      onClick={() => updateSetting(item.key, null)}
                                      disabled={busy}
                                    >
                                      清除
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <select
                                  className="gt-select"
                                  value={draftValue}
                                  aria-label={`${item.label} ${item.key}`}
                                  disabled={busy}
                                  onChange={(event) => updateSetting(item.key, event.target.value === "" ? null : event.target.value)}
                                >
                                  <option value="">不写入（游戏默认）</option>
                                  {item.kind === "toggle"
                                    ? [
                                        { value: "0", label: "关闭 (0)" },
                                        { value: "1", label: "开启 (1)" },
                                      ]
                                        .map((option) => (
                                          <option key={option.value} value={option.value}>
                                            {option.label}
                                          </option>
                                        ))
                                    : item.options.map((option) => (
                                        <option key={option.value} value={option.value}>
                                          {option.label} ({option.value})
                                        </option>
                                      ))}
                                  {draftValue !== "" &&
                                    item.kind !== "toggle" &&
                                    !item.options.some((option) => option.value === draftValue) && (
                                      <option value={draftValue}>当前值 ({draftValue})</option>
                                    )}
                                </select>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}

                <div className="glass gt-action-bar">
                  <div className="gt-action-text">
                    <b>{changedCount > 0 ? `待修改 ${changedCount} 项设置` : "尚未修改设置"}</b>
                    <span>
                      先预览差异，再确认写入；写入前自动备份 user.cfg，只替换白名单项，其余 {settingsState.unmanagedLineCount}{" "}
                      行保持不变。
                    </span>
                  </div>
                  <div className="gs-action-buttons">
                    <button
                      type="button"
                      className="btn btn-ghost btn-compact"
                      onClick={resetDraft}
                      disabled={changedCount === 0 || busy}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      重置草稿
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      onClick={() => void handlePreview()}
                      disabled={changedCount === 0 || busy || loading}
                    >
                      预览修改
                    </button>
                  </div>
                </div>

                {preview && (
                  <section className="glass gs-preview" aria-label="修改预览">
                    <div className="gt-panel-head">
                      <span className="eyebrow">修改预览</span>
                      <Tag tone={preview.changes.length > 0 ? "accent" : "neutral"}>
                        {preview.changes.length} 项
                      </Tag>
                    </div>
                    <p className="gs-preview-summary">{preview.summary}</p>
                    <ul className="gs-diff-list">
                      {preview.changes.map((change) => (
                        <li key={change.key}>
                          <div className="gs-diff-head">
                            <b>{change.label}</b>
                            <code>{change.key}</code>
                            <span>
                              {change.oldValue ?? "未设置"} → {change.newValue ?? "移除（使用游戏默认）"}
                            </span>
                          </div>
                          <div className="gs-diff-lines">
                            <span className="is-old">- {change.oldLine ?? "（文件中不存在）"}</span>
                            <span className="is-new">+ {change.newLine ?? "（移除该行）"}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {preview.warnings.length > 0 && (
                      <div className="gt-warn">
                        {preview.warnings.map((warning, index) => (
                          <div key={index}>{warning}</div>
                        ))}
                      </div>
                    )}
                    <div className="gs-preview-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={() => setPreview(null)}
                        disabled={busy}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-compact"
                        onClick={() => void handleApply()}
                        disabled={busy || preview.changes.length === 0 || settingsState.gameRunning}
                      >
                        <Save size={14} aria-hidden="true" />
                        {applying ? "正在写入…" : "确认应用并备份"}
                      </button>
                    </div>
                  </section>
                )}

                {result && (
                  <div className="glass gt-result-note" role="status">
                    <CheckCircle2 size={18} aria-hidden="true" />
                    <div>
                      <b>{result.message}</b>
                      <span>
                        耗时 {(result.elapsedMs / 1000).toFixed(1)} 秒 · 备份 {result.backupId}
                        {result.restoredFrom ? ` · 恢复自 ${result.restoredFrom}` : ""}
                      </span>
                    </div>
                  </div>
                )}

                <section className="gt-section">
                  <SectionHead index="01" label="备份与还原" title="设置备份" />
                  <div className="glass gt-panel gt-backups">
                    <div className="gt-backup-head">
                      <div>
                        <b>
                          最近设置备份：
                          {latestBackup ? `${fmtDateTime(latestBackup.createdAtMs)} · ${latestBackup.label}` : "尚无"}
                        </b>
                        <span>
                          每次应用或恢复设置前都会自动备份 user.cfg；恢复操作会先快照当前文件，可再次还原。备份位于应用数据目录。
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={() => void handleRestore()}
                        disabled={busy || settingsState.gameRunning || settingsState.backups.length === 0}
                      >
                        {restoring === "__latest__" ? (
                          <RefreshCw size={14} className="gt-spin" aria-hidden="true" />
                        ) : (
                          <History size={14} aria-hidden="true" />
                        )}
                        恢复最近备份
                      </button>
                    </div>
                    {settingsState.backups.length === 0 ? (
                      <p className="gt-muted">还没有设置备份。应用设置后会在这里出现记录。</p>
                    ) : (
                      <ul className="gt-backup-list">
                        {settingsState.backups.slice(0, 6).map((backup) => (
                          <li key={backup.id}>
                            <div className="gt-backup-main">
                              <b>{backup.label}</b>
                              <span>{fmtDateTime(backup.createdAtMs)}</span>
                              <div className="gt-backup-content">
                                <span>
                                  user.cfg：
                                  {backup.fileExisted
                                    ? `${fmtBytes(backup.size)}${backup.sha256 ? ` · SHA-256 ${backup.sha256.slice(0, 12)}…` : ""}`
                                    : "修改前不存在"}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost btn-compact"
                              onClick={() => void handleRestore(backup.id)}
                              disabled={busy || settingsState.gameRunning}
                            >
                              {restoring === backup.id ? "恢复中…" : "恢复此备份"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                <section className="gt-section">
                  <SectionHead index="02" label="说明" title="安全边界" />
                  <div className="glass gt-panel gt-notes gt-notes-wide">
                    <ul>
                      {settingsState.notes.map((note, index) => (
                        <li key={index}>{note}</li>
                      ))}
                    </ul>
                  </div>
                </section>
              </>
            )}
          </>
        ) : (
          <>
            <div className="gs-overlay-launch">
              <div className="glass gs-launch-card">
                <div className="gs-launch-icon" aria-hidden="true">
                  <Search size={20} />
                </div>
                <div className="gs-launch-text">
                  <b>全局搜索悬浮窗</b>
                  <span>
                    自定义快捷键呼出透明磨砂搜索面板，覆盖舰船、蓝图、UEX 物品、商品行情与任务；↑↓ 选择，Enter 在主窗口打开。
                  </span>
                </div>
                <div className="gs-launch-side">
                  <Tag tone={hotkeyView?.overlayVisible ? "good" : "neutral"}>
                    {hotkeyView?.overlayVisible ? "当前可见" : "当前隐藏"}
                  </Tag>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => void handleOpenSearch()}
                    disabled={opening !== null || hotkeySaving}
                  >
                    {opening === "search" ? "正在打开…" : "打开搜索悬浮窗"}
                  </button>
                </div>
              </div>
              <div className="glass gs-launch-card">
                <div className="gs-launch-icon" aria-hidden="true">
                  <Gamepad2 size={20} />
                </div>
                <div className="gs-launch-text">
                  <b>舰载娱乐系统</b>
                  <span>
                    独立无边框置顶迷你浏览器：自由缩放、网页随窗口缩放、失焦自动隐藏顶部控件、鼠标穿透锁、保留 Cookie 清理缓存；关闭窗口立即销毁 WebView2 释放资源。
                  </span>
                </div>
                <div className="gs-launch-side">
                  <Tag tone={hotkeyView?.entertainmentOpen ? "good" : "neutral"}>
                    {hotkeyView?.entertainmentOpen
                      ? hotkeyView.entertainmentLocked
                        ? "已打开 · 穿透锁"
                        : "已打开"
                      : "未打开"}
                  </Tag>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => void handleOpenEntertainment()}
                    disabled={opening !== null || hotkeySaving}
                  >
                    {opening === "entertainment" ? "正在打开…" : "打开舰载娱乐系统"}
                  </button>
                </div>
              </div>
            </div>

            {hotkeyError && <ErrorNote message={hotkeyError} />}
            {hotkeyNotice && (
              <div className="glass gt-result-note" role="status">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div>
                  <b>{hotkeyNotice}</b>
                </div>
              </div>
            )}
            {hotkeyView?.warnings && hotkeyView.warnings.length > 0 && (
              <div className="gt-warn">
                {hotkeyView.warnings.map((warning, index) => (
                  <div key={index}>{warning}</div>
                ))}
              </div>
            )}
            {(hotkeyLoading && !hotkeyView) || (hotkeyLoading && !hotkeyDraft) ? (
              <div className="gt-loading">
                <Spinner label="正在读取快捷键配置…" />
              </div>
            ) : null}

            {hotkeyDraft && (
              <>
                <section className="gt-section">
                  <SectionHead index="01" label="全局快捷键" title="自定义组合键" />
                  <div className="glass gs-hotkey-panel">
                    <div className="gs-hotkey-list">
                      {HOTKEY_FIELDS.map(({ field, label, description, icon: Icon }) => {
                        const isRecording = recording === field;
                        return (
                          <div key={field} className={classNames("gs-hotkey-row", isRecording && "is-recording")}>
                            <span className="gs-hotkey-icon" aria-hidden="true">
                              <Icon size={17} />
                            </span>
                            <div className="gs-hotkey-text">
                              <b>{label}</b>
                              <span>{description}</span>
                              <small>默认：{hotkeyView?.defaults[field]}</small>
                            </div>
                            <button
                              type="button"
                              ref={isRecording ? recordRef : undefined}
                              className={classNames("gs-hotkey-btn", isRecording && "is-recording")}
                              onClick={() => {
                                setRecording(isRecording ? null : field);
                                setHotkeyError(null);
                                setHotkeyNotice(null);
                              }}
                              onKeyDown={(event) => {
                                if (isRecording) handleRecordKey(event, field);
                              }}
                              onBlur={() => {
                                if (isRecording) setRecording(null);
                              }}
                              disabled={hotkeySaving}
                              aria-label={`录制${label}快捷键，当前 ${hotkeyDraft[field]}`}
                            >
                              {isRecording ? (
                                <span className="gs-recording-hint">请按下组合键…（Esc 取消）</span>
                              ) : (
                                <>
                                  <HotkeyKeys value={hotkeyDraft[field]} />
                                  <span className="gs-hotkey-edit">点击修改</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="gs-hotkey-actions">
                      <span className="gs-hotkey-note">
                        <AlertTriangle size={14} aria-hidden="true" />
                        全局快捷键在游戏全屏时同样生效；如组合键被系统或其他程序占用会提示失败并保留旧快捷键。
                      </span>
                      <div className="gs-action-buttons">
                        <button
                          type="button"
                          className="btn btn-ghost btn-compact"
                          onClick={resetHotkeys}
                          disabled={hotkeySaving}
                        >
                          恢复默认
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-compact"
                          onClick={() => void saveHotkeys()}
                          disabled={hotkeySaving || recording !== null || !hotkeyDirty}
                        >
                          <Save size={14} aria-hidden="true" />
                          {hotkeySaving ? "正在保存…" : "保存并生效"}
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="gt-section">
                  <SectionHead index="02" label="使用说明" title="悬浮窗与娱乐系统" />
                  <div className="glass gt-panel gt-notes gt-notes-wide">
                    <ul>
                      <li>
                        <b>搜索悬浮窗：</b>独立透明置顶小窗，760×640，磨砂半透明面板不会铺满屏幕；按
                        {hotkeyDraft.overlayHotkey ? ` ${hotkeyDraft.overlayHotkey} ` : "快捷键"}
                        显示 / 隐藏，Esc 或点击其他窗口（失焦）自动隐藏；输入即搜，↑↓ 选择，Enter 在星港主窗口打开结果。
                      </li>
                      <li>
                        <b>舰载娱乐系统：</b>独立无边框置顶窗口，拖动顶部工具栏可移动，拖动窗口边缘可自由缩放，网页内容随窗口自适应；窗口失焦时顶部控件自动隐藏，重新聚焦时恢复。关闭窗口（×）会销毁
                        WebView2 并立即释放资源。
                      </li>
                      <li>
                        <b>鼠标穿透锁：</b>点击工具栏的「穿透」或按
                        {hotkeyDraft.lockHotkey ? ` ${hotkeyDraft.lockHotkey} ` : "穿透快捷键"}
                        后，鼠标可穿透娱乐窗口直接操作游戏，同时顶部工具栏自动隐藏；再次按下该快捷键（或娱乐系统快捷键）即可解锁。锁定状态下无法用鼠标点击窗口。
                      </li>
                      <li>
                        <b>Cookie 与缓存：</b>工具栏的「清缓存」只清理磁盘缓存与 Cache Storage，<b>保留 Cookie / 登录状态 / localStorage</b>，不会让网站退出登录。
                      </li>
                      <li>
                        <b>快捷键录制：</b>点击某一项后按下「修饰键 + 主键」组合（至少一个 Ctrl / Alt / Shift / Win），支持字母、数字、F1–F12 与空格；Esc 取消录制。
                      </li>
                      <li>
                        <b>显示模式提示：</b>部分游戏的独占全屏会遮挡系统置顶窗口；若搜索悬浮窗或娱乐系统没有显示在游戏之上，请在游戏内改用「无边框窗口」或窗口化全屏。
                      </li>
                    </ul>
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
