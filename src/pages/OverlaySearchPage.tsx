import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  FileText,
  Hammer,
  Package,
  Search,
  SearchX,
  Ship,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { useData } from "../data";
import { classNames, fmtCredits, fmtInt } from "../lib/format";
import { isTauriDesktop } from "../lib/platform";
import { searchStarport } from "../lib/starportSearch";
import { hideSearchOverlay, overlayPickResult } from "../lib/windowsTools";

type ResultKind = "ship" | "blueprint" | "item" | "commodity" | "mission";

interface OverlayResult {
  id: string;
  kind: ResultKind;
  title: string;
  subtitle: string;
  path: string;
}

const KIND_META: Record<ResultKind, { label: string; icon: typeof Ship }> = {
  ship: { label: "舰船", icon: Ship },
  blueprint: { label: "蓝图", icon: Hammer },
  item: { label: "UEX 物品", icon: Package },
  commodity: { label: "商品行情", icon: TrendingUp },
  mission: { label: "任务", icon: FileText },
};

const SUGGESTIONS = ["Gladius", "量子", "头盔", "Agricium", "Omnisky", "货运"];

/**
 * Search palette rendered inside the transparent `search-overlay` window.
 * It uses the shared data context + search index so it covers every library
 * (ships, blueprints, UEX items, commodities, missions) with the same results
 * as the in-app global search.
 */
export function OverlaySearchPage() {
  const desktop = isTauriDesktop();
  const data = useData();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!desktop) return;
    document.documentElement.classList.add("overlay-window");
    const focusInput = () => {
      setPicking(false);
      inputRef.current?.focus();
    };
    focusInput();
    window.addEventListener("focus", focusInput);
    return () => {
      document.documentElement.classList.remove("overlay-window");
      window.removeEventListener("focus", focusInput);
    };
  }, [desktop]);

  useEffect(() => {
    if (!desktop) return;
    const onBlur = () => {
      // Clicking another window (for example the game) hides the palette.
      setQuery("");
      setActive(0);
      setPicking(false);
      void hideSearchOverlay().catch(() => undefined);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [desktop]);

  const all = useMemo(() => searchStarport(data, query), [data, query]);

  const results = useMemo<OverlayResult[]>(() => {
    if (!all) return [];
    const list: OverlayResult[] = [];
    for (const s of all.ships.slice(0, 6)) {
      list.push({
        id: `ship-${s.id}`,
        kind: "ship",
        title: s.name,
        subtitle: `${s.manufacturerZh} · ${s.sizeLabel} · ${s.roleZh}`,
        path: `/ships/${s.id}`,
      });
    }
    for (const b of all.blueprints.slice(0, 6)) {
      list.push({
        id: `blueprint-${b.id}`,
        kind: "blueprint",
        title: b.name,
        subtitle: `${b.typeLabel || b.type || "蓝图"} · ${b.ingredientCount} 种材料`,
        path: `/database?tab=blueprints&q=${encodeURIComponent(b.name)}`,
      });
    }
    for (const it of all.items.slice(0, 8)) {
      list.push({
        id: `item-${it.id}`,
        kind: "item",
        title: it.name,
        subtitle: `${it.categoryZh} · ${it.company}`,
        path: `/uex?q=${encodeURIComponent(it.name)}`,
      });
    }
    for (const c of all.commodities.slice(0, 5)) {
      list.push({
        id: `commodity-${c.id}`,
        kind: "commodity",
        title: `${c.name} (${c.code})`,
        subtitle: `商品行情 · 买入 ${fmtCredits(c.priceBuy)}`,
        path: `/market?q=${encodeURIComponent(c.name)}`,
      });
    }
    for (const m of all.missions.slice(0, 6)) {
      list.push({
        id: `mission-${m.id}`,
        kind: "mission",
        title: m.title,
        subtitle: `任务 · ${m.giver || m.faction || "未知发布者"}`,
        path: `/database?tab=missions&q=${encodeURIComponent(m.title)}`,
      });
    }
    return list;
  }, [all]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    itemRefs.current[active]?.scrollIntoView({ block: "nearest" });
  }, [active, results.length]);

  const pick = useCallback(
    async (result: OverlayResult) => {
      if (picking) return;
      setPicking(true);
      try {
        await overlayPickResult(result.path);
      } catch {
        setPicking(false);
      } finally {
        setPicking(false);
        setQuery("");
        setActive(0);
      }
    },
    [picking],
  );

  const close = useCallback(() => {
    setQuery("");
    setActive(0);
    setPicking(false);
    void hideSearchOverlay().catch(() => undefined);
  }, []);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (results.length === 0 ? 0 : (index + 1) % results.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) =>
        results.length === 0 ? 0 : (index - 1 + results.length) % results.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = results[active];
      if (item) void pick(item);
    }
  };

  if (!desktop) {
    return (
      <div className="ov-overlay ov-fallback">
        <div className="ov-panel">
          <div className="ov-empty">
            <SearchX size={26} aria-hidden="true" />
            <b>全局搜索悬浮窗仅在 Windows 桌面版提供</b>
            <p>请在 Windows 桌面版的「游戏设置 → 悬浮窗与快捷键」中打开。</p>
            <Link to="/" className="btn btn-primary btn-compact">
              回到首页
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ov-overlay">
      <div className="ov-panel" role="dialog" aria-label="星港全局搜索">
        <div className="ov-blob ov-blob-a" aria-hidden="true" />
        <div className="ov-blob ov-blob-b" aria-hidden="true" />

        <div className="ov-head">
          <span className="ov-brand" aria-hidden="true">
            <Sparkles size={16} />
          </span>
          <span className="ov-title">星港 · 全局搜索</span>
          <span className="ov-hint">
            <kbd>↑</kbd>
            <kbd>↓</kbd> 选择 <kbd>Enter</kbd> 在主窗口打开 <kbd>Esc</kbd> 隐藏
          </span>
          <button type="button" className="ov-close" aria-label="隐藏搜索悬浮窗" onClick={close}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="ov-search">
          <Search size={20} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="搜索舰船、蓝图、UEX 物品、商品行情、任务…"
            aria-label="全局搜索"
            autoFocus
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            disabled={picking}
          />
          {query && (
            <button
              type="button"
              className="ov-clear"
              aria-label="清空搜索"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {!query.trim() ? (
          <div className="ov-start">
            <div className="ov-start-title">
              <Sparkles size={14} aria-hidden="true" />
              试试这些关键词
            </div>
            <div className="ov-chips">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="ov-chip"
                  onClick={() => {
                    setQuery(suggestion);
                    inputRef.current?.focus();
                  }}
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <p className="ov-start-note">
              覆盖舰船、蓝图、UEX 物品、贸易商品与任务五个资料库；输入中文名称或英文型号都可以。所有搜索只在本机完成。
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="ov-empty">
            <SearchX size={28} aria-hidden="true" />
            <b>没有找到相关内容</b>
            <p>换个更短的关键词，或试试英文型号 / 商品代码。</p>
          </div>
        ) : (
          <>
            <div className="ov-count">
              找到 <b>{fmtInt(all?.total ?? 0)}</b> 条相关内容，显示前 {results.length} 条
            </div>
            <div className="ov-results" role="listbox" aria-label="搜索结果">
              {results.map((result, index) => {
                const meta = KIND_META[result.kind];
                const Icon = meta.icon;
                return (
                  <button
                    key={result.id}
                    ref={(node) => {
                      itemRefs.current[index] = node;
                    }}
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    className={classNames("ov-result", `is-${result.kind}`, index === active && "is-active")}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => void pick(result)}
                    disabled={picking}
                  >
                    <span className="ov-result-icon" aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <span className="ov-result-text">
                      <span className="ov-result-title">{result.title}</span>
                      <span className="ov-result-sub">{result.subtitle}</span>
                    </span>
                    <span className="ov-result-kind">{meta.label}</span>
                    <CornerDownLeft size={14} aria-hidden="true" className="ov-result-enter" />
                  </button>
                );
              })}
            </div>
            <div className="ov-foot">
              <span>
                <ArrowUp size={12} aria-hidden="true" />
                <ArrowDown size={12} aria-hidden="true" />
                键盘选择
              </span>
              <span>点击其他窗口或按 Esc 自动隐藏 · 结果会在星港主窗口打开</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
