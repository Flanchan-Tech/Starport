import { useEffect, useRef, useState, type FormEvent } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  ArrowLeft,
  ArrowRight,
  Eraser,
  GripVertical,
  House,
  Loader2,
  Lock,
  Minus,
  RotateCw,
  X,
} from "lucide-react";
import { errorMessage } from "../lib/gameDesktop";
import {
  entertainmentBack,
  entertainmentClearCache,
  entertainmentClose,
  entertainmentForward,
  entertainmentHome,
  entertainmentMinimize,
  entertainmentNavigate,
  entertainmentReload,
  entertainmentStartDrag,
  entertainmentToggleLock,
  entertainmentToolbarReady,
  type EntStatePayload,
} from "../lib/windowsTools";
import { classNames } from "../lib/format";

/**
 * Top toolbar of the 舰载娱乐系统 mini browser. Runs in a tiny local WebView
 * above the external page; hides automatically when the native window loses
 * focus (handled in Rust).
 */
export function EntertainmentBar() {
  const [url, setUrl] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<number | null>(null);

  const flash = (message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3200);
  };

  const applyState = (state: EntStatePayload) => {
    setLoading(state.loading);
    if (state.url) {
      setUrl(state.url);
      if (document.activeElement !== inputRef.current) setInput(state.url);
    }
  };

  useEffect(() => {
    let alive = true;
    let unlisten: UnlistenFn | undefined;
    void entertainmentToolbarReady()
      .then((state) => {
        if (alive) applyState(state);
      })
      .catch(() => undefined);
    void listen<EntStatePayload>("entertainment-state", (event) => {
      if (alive) applyState(event.payload);
    })
      .then((fn) => {
        if (alive) unlisten = fn;
        else fn();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      unlisten?.();
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  const run = async (task: () => Promise<unknown>, failureLabel?: string) => {
    if (picking) return;
    try {
      await task();
    } catch (caught) {
      flash(failureLabel ? `${failureLabel}：${errorMessage(caught)}` : errorMessage(caught));
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const target = input.trim();
    if (!target) return;
    setPicking(true);
    void entertainmentNavigate(target)
      .catch((caught) => flash(`无法打开网址：${errorMessage(caught)}`))
      .finally(() => {
        setPicking(false);
        inputRef.current?.blur();
      });
  };

  const clearCache = async () => {
    flash("正在清理缓存（保留 Cookie）…");
    try {
      await entertainmentClearCache();
      flash("缓存已清理，Cookie 与登录状态已保留");
    } catch (caught) {
      flash(`清理缓存失败：${errorMessage(caught)}`);
    }
  };

  const lockMouse = async () => {
    try {
      await entertainmentToggleLock();
      flash("已锁定鼠标穿透；用全局快捷键可解除");
    } catch (caught) {
      flash(`无法切换鼠标穿透：${errorMessage(caught)}`);
    }
  };

  const closeWindow = () => {
    void entertainmentClose().catch(() => undefined);
  };

  return (
    <header
      className="ent-bar"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const target = event.target as HTMLElement;
        if (target.closest("button, input, form")) return;
        void entertainmentStartDrag().catch(() => undefined);
      }}
    >
      <span className="ent-drag" title="拖动窗口" aria-hidden="true">
        <GripVertical size={15} />
      </span>
      <button
        type="button"
        className="ent-btn"
        title="后退"
        aria-label="后退"
        onClick={() => void run(entertainmentBack, "后退失败")}
      >
        <ArrowLeft size={16} />
      </button>
      <button
        type="button"
        className="ent-btn"
        title="前进"
        aria-label="前进"
        onClick={() => void run(entertainmentForward, "前进失败")}
      >
        <ArrowRight size={16} />
      </button>
      <button
        type="button"
        className="ent-btn"
        title={loading ? "停止 / 重新加载" : "刷新"}
        aria-label="刷新"
        onClick={() => void run(entertainmentReload, "刷新失败")}
      >
        {loading ? <Loader2 size={16} className="ent-spin" /> : <RotateCw size={15} />}
      </button>
      <button
        type="button"
        className="ent-btn"
        title="起始页"
        aria-label="起始页"
        onClick={() => void run(entertainmentHome, "无法返回起始页")}
      >
        <House size={16} />
      </button>

      <form className="ent-url-form" onSubmit={submit}>
        <input
          ref={inputRef}
          className="ent-url"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => {
            if (url) setInput(url);
          }}
          placeholder="输入网址后按 Enter，例如 bilibili.com"
          aria-label="网址"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          disabled={picking}
        />
      </form>

      <button
        type="button"
        className="ent-btn"
        title="清理缓存（保留 Cookie）"
        aria-label="清理缓存（保留 Cookie）"
        onClick={() => void clearCache()}
      >
        <Eraser size={15} />
      </button>
      <button
        type="button"
        className="ent-btn ent-btn-text"
        title="鼠标穿透锁：锁定后鼠标可穿透窗口操作游戏，用全局快捷键或娱乐系统快捷键解除"
        aria-label="切换鼠标穿透锁"
        onClick={() => void lockMouse()}
      >
        <Lock size={14} />
        <span>穿透</span>
      </button>
      <button
        type="button"
        className="ent-btn"
        title="最小化"
        aria-label="最小化"
        onClick={() => void run(entertainmentMinimize, "最小化失败")}
      >
        <Minus size={16} />
      </button>
      <button
        type="button"
        className="ent-btn is-danger"
        title="关闭并释放资源"
        aria-label="关闭"
        onClick={closeWindow}
      >
        <X size={16} />
      </button>

      {notice && (
        <div className={classNames("ent-notice")} role="status">
          {notice}
        </div>
      )}
    </header>
  );
}
