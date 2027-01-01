import { useState, type FormEvent } from "react";
import { FolderOpen, HardDrive, RefreshCw } from "lucide-react";
import { classNames } from "../lib/format";
import { errorMessage, fmtBytes, type GameModeInfo } from "../lib/gameDesktop";

interface GameInstallPickerProps {
  installations: GameModeInfo[];
  value: string;
  loading?: boolean;
  busy?: boolean;
  onSelect: (root: string) => void;
  onManual: (root: string) => Promise<void>;
  onRefresh?: () => void | Promise<void>;
}

/** Shared game directory picker for the Windows-only game tool pages. */
export function GameInstallPicker({
  installations,
  value,
  loading = false,
  busy = false,
  onSelect,
  onManual,
  onRefresh,
}: GameInstallPickerProps) {
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submitManual = async (event: FormEvent) => {
    event.preventDefault();
    const input = manual.trim();
    if (!input) {
      setManualError("请输入游戏目录路径");
      return;
    }
    setChecking(true);
    setManualError(null);
    try {
      await onManual(input);
      setManual("");
    } catch (caught) {
      setManualError(errorMessage(caught));
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="glass gt-install" aria-label="游戏目录">
      <div className="gt-install-head">
        <span className="gt-install-title">
          <HardDrive size={16} aria-hidden="true" />
          游戏目录
        </span>
        <span className="gt-install-hint">
          {loading ? "正在检测本机安装…" : `自动检测到 ${installations.length} 个安装`}
        </span>
        {onRefresh && (
          <button
            type="button"
            className="text-btn"
            onClick={() => void onRefresh()}
            disabled={loading || busy}
          >
            <RefreshCw size={13} aria-hidden="true" />
            重新检测
          </button>
        )}
      </div>

      {installations.length > 0 && (
        <div className="gt-install-list" role="group" aria-label="检测到的游戏安装">
          {installations.map((item) => {
            const current = item.root === value;
            return (
              <button
                key={item.root}
                type="button"
                className={classNames("gt-install-chip", current && "is-active")}
                aria-pressed={current}
                title={item.root}
                disabled={busy}
                onClick={() => onSelect(item.root)}
              >
                <span className="gt-install-dot" aria-hidden="true" />
                <span className="gt-install-chip-text">
                  <b>
                    {item.mode}
                    <small>{item.drive}</small>
                  </b>
                  <span>
                    {item.gameLogExists ? `日志 ${fmtBytes(item.gameLogSize)}` : "尚无 Game.log"}
                    {" · "}
                    {item.localizationExists ? "已有语言文件" : "无汉化"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!loading && installations.length === 0 && (
        <p className="gt-install-empty">
          未在常见安装路径中发现《星际公民》。请粘贴 LIVE 或 PTU 目录，或选择 StarCitizen 主目录让星港自动定位。
        </p>
      )}

      <form className="gt-install-manual" onSubmit={submitManual}>
        <FolderOpen size={15} aria-hidden="true" />
        <input
          className="gt-input"
          value={manual}
          onChange={(event) => setManual(event.target.value)}
          placeholder="或粘贴游戏目录，例如 E:\Roberts Space Industries\StarCitizen\LIVE"
          aria-label="游戏目录路径"
          spellCheck={false}
          disabled={busy || checking}
        />
        <button type="submit" className="btn btn-ghost btn-compact" disabled={busy || checking}>
          {checking ? "检查中…" : "读取目录"}
        </button>
      </form>
      {manualError && (
        <div className="gt-inline-error" role="alert">
          {manualError}
        </div>
      )}
    </section>
  );
}
