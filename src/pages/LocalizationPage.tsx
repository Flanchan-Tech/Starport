import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  Languages,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { EmptyState, ErrorNote, PageIntro, SectionHead, Spinner, Tag } from "../components/Ui";
import { GameInstallPicker } from "../components/GameInstallPicker";
import { useGameInstallations } from "../hooks/useGameInstallations";
import { classNames } from "../lib/format";
import { isTauriDesktop } from "../lib/platform";
import {
  errorMessage,
  fmtBytes,
  fmtDateTime,
  getLocalizationState,
  installLocalization,
  onLocalizationProgress,
  restoreLocalizationBackup,
  shortHash,
  withTimeout,
  type LocalizationProgress,
  type LocalizationResult,
  type LocalizationState,
} from "../lib/gameDesktop";

const PHASE_LABEL: Record<string, string> = {
  checking: "检查",
  download: "下载",
  verify: "校验",
  backup: "备份",
  write: "写入",
  config: "配置",
  done: "完成",
  error: "失败",
};

function matchLabel(match: string): string {
  switch (match) {
    case "record":
      return "由星港注入记录匹配";
    case "cache":
      return "与本地下载缓存一致";
    case "hash":
      return "SHA-256 匹配已知 42Kit 版本";
    case "size":
      return "按文件大小推测，可能为更新版本";
    case "missing":
      return "文件不存在";
    default:
      return "无法匹配已知版本，可能是自定义或其他汉化";
  }
}

export function LocalizationPage() {
  const desktop = isTauriDesktop();
  const {
    installations,
    root,
    setRoot,
    loading: installLoading,
    error: installError,
    refresh: refreshInstallations,
    selectManual,
  } = useGameInstallations();
  const [state, setState] = useState<LocalizationState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState("both");
  const [installing, setInstalling] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [progress, setProgress] = useState<LocalizationProgress | null>(null);
  const [result, setResult] = useState<LocalizationResult | null>(null);
  const requestRef = useRef(0);
  const selectedTouched = useRef(false);
  const busy = installing || restoring !== null;

  const loadState = useCallback(async (target: string) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await withTimeout(
        getLocalizationState(target),
        20_000,
        "读取汉化状态超时（20 秒）。请点击「刷新状态」或稍后重试。",
      );
      if (requestId !== requestRef.current) return;
      setState(next);
      if (!selectedTouched.current) {
        const current = next.variants.find((variant) => variant.isInstalled && variant.id !== "original");
        setSelected(current?.id ?? next.variants.find((variant) => variant.recommended)?.id ?? next.variants[0]?.id ?? "both");
      }
    } catch (caught) {
      if (requestId === requestRef.current) {
        setState(null);
        setError(errorMessage(caught));
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!desktop) return;
    selectedTouched.current = false;
    setResult(null);
    setProgress(null);
    setState(null);
    if (root) void loadState(root);
  }, [desktop, root, loadState]);

  useEffect(() => {
    if (!desktop) return;
    let alive = true;
    let unlisten: (() => void) | undefined;
    void onLocalizationProgress((payload) => {
      if (alive) setProgress(payload);
    })
      .then((fn) => {
        if (alive) unlisten = fn;
        else fn();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      unlisten?.();
    };
  }, [desktop]);

  const pickVariant = (id: string) => {
    selectedTouched.current = true;
    setSelected(id);
  };

  const handleInstall = async () => {
    if (!root || !selected || busy || !state) return;
    if (state.gameRunning) {
      setError("检测到 Star Citizen 正在运行，请先完全关闭游戏后再注入汉化。");
      return;
    }
    setInstalling(true);
    setError(null);
    setResult(null);
    setProgress({
      variant: selected,
      phase: "checking",
      downloaded: 0,
      total: null,
      percent: null,
      message: "准备注入，检查源与缓存…",
    });
    try {
      const response = await installLocalization(root, selected);
      selectedTouched.current = true;
      setState(response.state);
      setResult(response);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setInstalling(false);
    }
  };

  const handleRestore = async (backupId?: string) => {
    if (!root || busy) return;
    setRestoring(backupId ?? "__latest__");
    setError(null);
    setResult(null);
    try {
      const response = await restoreLocalizationBackup(root, backupId);
      selectedTouched.current = true;
      setState(response.state);
      setResult(response);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setRestoring(null);
    }
  };

  if (!desktop) {
    return (
      <div className="page game-tools-page localization-page">
        <div className="page-pad">
          <PageIntro
            eyebrow="WINDOWS 特色 · 游戏汉化"
            title="游戏汉化"
            description="选择汉化程度，自动下载 42Kit 社区汉化并注入游戏目录，同时配置 user.cfg。覆盖前自动备份。"
          />
          <EmptyState
            icon={<Languages size={28} aria-hidden="true" />}
            title="仅 Windows 桌面版支持"
            text="游戏汉化注入需要写入本机《星际公民》安装目录（global.ini 与 user.cfg），只在 Windows 桌面版中提供。"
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

  const variants = state?.variants ?? [];
  const chineseVariants = variants.filter((variant) => variant.id !== "original");
  const originalVariant = variants.find((variant) => variant.id === "original");
  const selectedVariant = variants.find((variant) => variant.id === selected);
  const latestBackup = state?.backups[0];
  const installDisabled = busy || loading || !state || !selectedVariant || state.gameRunning;
  const phaseLabel = progress ? PHASE_LABEL[progress.phase] ?? progress.phase : "";
  const percentLabel =
    progress && progress.percent != null ? `${Math.round(progress.percent)}%` : installing ? "…" : "";

  return (
    <div className="page game-tools-page localization-page">
      <div className="page-pad">
        <PageIntro
          eyebrow="WINDOWS 特色 · 游戏汉化"
          title="游戏汉化"
          description="选择汉化程度，星港自动从 42Kit 下载社区汉化、校验后注入当前游戏目录，并写入 user.cfg 的 g_language。覆盖前会自动备份。"
          aside={
            <button
              type="button"
              className="btn btn-ghost btn-compact"
              onClick={() => root && void loadState(root)}
              disabled={loading || busy || !root}
            >
              <RefreshCw size={14} aria-hidden="true" />
              刷新状态
            </button>
          }
        />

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
        {error && <ErrorNote message={error} onRetry={() => root && void loadState(root)} />}
        {loading && !state && (
          <div className="gt-loading">
            <Spinner label="正在读取汉化状态…" />
          </div>
        )}

        {state && (
          <>
            <div className="gt-status-grid">
              <section className="glass gt-panel gt-loc-status" aria-label="当前汉化状态">
                <div className="gt-panel-head">
                  <span className="eyebrow">当前状态</span>
                  <span className="gt-mode-badge">{state.mode}</span>
                </div>
                <div className="gt-loc-current">
                  <div className="gt-loc-current-main">
                    <span className="gt-loc-current-label">已安装语言文件</span>
                    <div className="gt-loc-current-name">
                      {state.localizationExists ? state.installedVariantName : "未找到 global.ini"}
                    </div>
                    <div className="gt-loc-current-match">
                      {state.localizationExists ? matchLabel(state.installedVariantMatch) : "目标路径下还没有语言文件"}
                    </div>
                  </div>
                  <div className="gt-loc-badges">
                    {state.userCfgConfigured ? (
                      <Tag tone="good">user.cfg 已启用中文</Tag>
                    ) : (
                      <Tag tone="warn">user.cfg 未启用</Tag>
                    )}
                    {state.gameRunning ? <Tag tone="bad">游戏运行中</Tag> : <Tag tone="neutral">游戏未运行</Tag>}
                  </div>
                </div>
                <dl className="gt-dl">
                  <div>
                    <dt>文件大小</dt>
                    <dd>{state.localizationExists ? fmtBytes(state.localizationSize) : "—"}</dd>
                  </div>
                  <div>
                    <dt>键值数量</dt>
                    <dd>{state.localizationKeys ? state.localizationKeys.toLocaleString() : "—"}</dd>
                  </div>
                  <div>
                    <dt>SHA-256</dt>
                    <dd title={state.localizationSha256 ?? undefined}>{shortHash(state.localizationSha256, 16)}</dd>
                  </div>
                  <div>
                    <dt>修改时间</dt>
                    <dd>{fmtDateTime(state.localizationModifiedMs)}</dd>
                  </div>
                </dl>
                {state.gameRunning && (
                  <div className="gt-warn">
                    检测到 Star Citizen 正在运行，注入与恢复已暂时禁用。请先完全关闭游戏（包括后台进程）。
                  </div>
                )}
                {state.runningWarning && <div className="gt-warn is-neutral">{state.runningWarning}</div>}
              </section>

              <section className="glass gt-panel gt-loc-config" aria-label="配置与路径">
                <div className="gt-panel-head">
                  <span className="eyebrow">配置与路径</span>
                  <Tag tone="neutral">自动维护</Tag>
                </div>
                <div className="gt-config-row">
                  <span>g_language</span>
                  <code className={state.userCfgConfigured ? "is-ok" : "is-warn"}>
                    {state.userCfgLanguage ?? "未设置"}
                  </code>
                </div>
                <div className="gt-config-row">
                  <span>g_languageAudio</span>
                  <code>{state.userCfgAudioLanguage ?? "未设置"}</code>
                </div>
                <div className="gt-config-row is-stack">
                  <span>global.ini</span>
                  <code className="gt-break">{state.localizationPath}</code>
                </div>
                <div className="gt-config-row is-stack">
                  <span>user.cfg</span>
                  <code className="gt-break">{state.userCfgPath}</code>
                </div>
                <div className="gt-config-row is-stack">
                  <span>备份目录</span>
                  <code className="gt-break">{state.backupDir}</code>
                </div>
              </section>
            </div>

            <section className="gt-section">
              <SectionHead index="01" label="注入版本" title="选择汉化程度" />
              <div className="gt-variant-picker" role="radiogroup" aria-label="汉化版本">
                <div className="gt-variant-grid">
                  {chineseVariants.map((variant) => {
                    const active = selected === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={classNames("gt-variant", `tone-${variant.tone}`, active && "is-selected")}
                        onClick={() => pickVariant(variant.id)}
                        disabled={busy}
                      >
                        <span className="gt-variant-top">
                          <span className="gt-radio" aria-hidden="true" />
                          <span className="gt-variant-name">{variant.name}</span>
                          <span className="gt-variant-tags">
                            {variant.recommended && <Tag tone="accent">推荐</Tag>}
                            {variant.isInstalled && (
                              <Tag tone="good">已安装{variant.isCurrent ? " · 已启用" : ""}</Tag>
                            )}
                          </span>
                        </span>
                        <span className="gt-variant-tagline">{variant.tagline}</span>
                        <span className="gt-variant-desc">{variant.description}</span>
                        <span className="gt-variant-foot">
                          <span>约 {fmtBytes(variant.approxSize)}</span>
                          <span>{variant.cached ? "已缓存 · 立即注入" : "42Kit · 星际公民汉化组"}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {originalVariant && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected === originalVariant.id}
                    className={classNames("glass gt-original", selected === originalVariant.id && "is-selected")}
                    onClick={() => pickVariant(originalVariant.id)}
                    disabled={busy}
                  >
                    <span className="gt-radio" aria-hidden="true" />
                    <span className="gt-original-text">
                      <b>
                        {originalVariant.name}
                        {originalVariant.isInstalled && (
                          <Tag tone="good">已安装{originalVariant.isCurrent ? " · 已启用" : ""}</Tag>
                        )}
                      </b>
                      <span>{originalVariant.description}</span>
                    </span>
                    <span className="gt-original-meta">约 {fmtBytes(originalVariant.approxSize)}</span>
                  </button>
                )}
              </div>

              <div className="glass gt-action-bar">
                <div className="gt-action-text">
                  <b>{selectedVariant ? `准备注入「${selectedVariant.name}」` : "请选择汉化版本"}</b>
                  <span>
                    将写入 data\Localization\chinese_(simplified)\global.ini，并设置 g_language ={" "}
                    {state.languageValue}（不改动 g_languageAudio）。注入前自动备份现有文件。
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary gt-install-btn"
                  onClick={() => void handleInstall()}
                  disabled={installDisabled}
                >
                  {installing ? (
                    <Loader2 size={16} className="gt-spin" aria-hidden="true" />
                  ) : (
                    <Download size={16} aria-hidden="true" />
                  )}
                  {installing
                    ? "正在下载并注入…"
                    : selectedVariant?.isCurrent
                      ? "重新下载并注入"
                      : "下载并注入所选汉化"}
                </button>
              </div>

              {installing && progress && (
                <div className="glass gt-progress-wrap" role="status" aria-live="polite">
                  <div className="gt-progress-head">
                    <span>
                      <b>{phaseLabel}</b> {progress.message}
                    </span>
                    <b className="gt-progress-percent">{percentLabel}</b>
                  </div>
                  <div
                    className={classNames(
                      "gt-progress-track",
                      progress.percent == null && installing && "is-indeterminate",
                    )}
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress.percent != null ? Math.round(progress.percent) : undefined}
                  >
                    <span style={{ width: `${progress.percent != null ? progress.percent : 38}%` }} />
                  </div>
                  <div className="gt-progress-foot">
                    <span>
                      {fmtBytes(progress.downloaded)}
                      {progress.total ? ` / ${fmtBytes(progress.total)}` : ""}
                    </span>
                    <span>{progress.variant}</span>
                  </div>
                </div>
              )}

              {result && (
                <div className="glass gt-result-note" role="status">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <div>
                    <b>{result.message}</b>
                    <span>
                      {result.sourceNote ?? (result.action === "install" ? "已校验并写入" : "已从备份恢复")} · 耗时{" "}
                      {(result.elapsedMs / 1000).toFixed(1)} 秒 · 备份 {result.backupId}
                    </span>
                  </div>
                </div>
              )}
            </section>

            <section className="gt-section">
              <SectionHead index="02" label="备份与还原" title="备份记录" />
              <div className="glass gt-panel gt-backups">
                <div className="gt-backup-head">
                  <div>
                    <b>
                      最近备份：
                      {latestBackup ? `${fmtDateTime(latestBackup.createdAtMs)} · ${latestBackup.label}` : "尚无"}
                    </b>
                    <span>每次注入或恢复前都会自动保存现有 global.ini 与 user.cfg；恢复操作会先快照当前状态，可再次还原。</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => void handleRestore()}
                    disabled={busy || state.gameRunning || state.backups.length === 0}
                  >
                    {restoring === "__latest__" ? (
                      <Loader2 size={14} className="gt-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw size={14} aria-hidden="true" />
                    )}
                    恢复最近备份
                  </button>
                </div>
                {state.backups.length === 0 ? (
                  <p className="gt-muted">注入汉化后，这里会出现备份记录，可随时恢复或撤销。</p>
                ) : (
                  <ul className="gt-backup-list">
                    {state.backups.slice(0, 6).map((backup) => (
                      <li key={backup.id}>
                        <div className="gt-backup-main">
                          <b>{backup.label}</b>
                          <span>{fmtDateTime(backup.createdAtMs)}</span>
                          <div className="gt-backup-content">
                            <span>
                              global.ini：
                              {backup.globalExisted
                                ? `${backup.globalVariantName ?? "自定义 / 其他版本"} · ${fmtBytes(backup.globalSize)}`
                                : "注入前不存在"}
                            </span>
                            <span>
                              user.cfg：
                              {backup.userCfgExisted
                                ? backup.userCfgLanguage
                                  ? `g_language = ${backup.userCfgLanguage}`
                                  : "未设置 g_language"
                                : "注入前不存在"}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-compact"
                          onClick={() => void handleRestore(backup.id)}
                          disabled={busy || state.gameRunning}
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
              <SectionHead index="03" label="说明" title="来源与注意事项" />
              <div className="glass gt-panel gt-notes gt-notes-wide">
                <ul>
                  {state.notes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
                <div className="gt-source">
                  汉化文件来源：
                  <a href="https://ini.42kit.com/both/global.ini" target="_blank" rel="noreferrer noopener">
                    42Kit · 星际公民汉化组
                  </a>
                  （社区作品，版权归原作者所有；星港只提供下载、校验、备份与注入工具）。
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
