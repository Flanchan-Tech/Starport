import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpDown, Check, Rocket, Search, SearchX, Settings, SlidersHorizontal, Star, Store, X } from "lucide-react";
import { useData } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { useFavorites } from "../lib/store";
import { isWikeloShip } from "../lib/wikelo";
import { TopBar } from "../components/TopBar";
import { BottomSheet } from "../components/BottomSheet";
import { ShipCard } from "../components/ShipCard";
import { EmptyState, PageIntro } from "../components/Ui";
import { classNames, fmtInt } from "../lib/format";
import { WikeloCatalog } from "./WikeloCatalog";
import type { Ship } from "../types";

type SortKey = "name" | "priceAsc" | "priceDesc" | "cargo" | "shield";

const SORTS: { id: SortKey; label: string; hint: string }[] = [
  { id: "name", label: "名称 A–Z", hint: "按型号名称排序" },
  { id: "priceAsc", label: "价格从低到高", hint: "按官网标价（美元）" },
  { id: "priceDesc", label: "价格从高到低", hint: "按官网标价（美元）" },
  { id: "cargo", label: "货舱从大到小", hint: "按 SCU 容量" },
  { id: "shield", label: "护盾从大到小", hint: "按原厂护盾 HP" },
];

const PAGE_SIZE = 18;

function matches(ship: Ship, q: string): boolean {
  if (!q) return true;
  const hay = [
    ship.name,
    ship.gameName,
    ship.manufacturer,
    ship.manufacturerZh,
    ship.role,
    ship.roleZh,
    ship.career,
    ship.careerZh,
    ship.sizeLabel,
    gameZh(ship.name),
    gameZh(ship.gameName),
    gameZh(ship.manufacturer),
    gameZh(ship.role),
    gameZh(ship.career),
  ]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => hay.includes(part));
}

function sortShips(list: Ship[], sort: SortKey): Ship[] {
  const copy = [...list];
  switch (sort) {
    case "priceAsc":
      return copy.sort((a, b) => (a.msrp ?? 99999) - (b.msrp ?? 99999) || a.name.localeCompare(b.name));
    case "priceDesc":
      return copy.sort((a, b) => (b.msrp ?? -1) - (a.msrp ?? -1) || a.name.localeCompare(b.name));
    case "cargo":
      return copy.sort((a, b) => b.cargo - a.cargo || a.name.localeCompare(b.name));
    case "shield":
      return copy.sort((a, b) => b.shieldHp - a.shieldHp || a.name.localeCompare(b.name));
    default:
      return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
}

export function ShipsPage() {
  const data = useData();
  const { has, toggle, ids } = useFavorites();
  const [params, setParams] = useSearchParams();
  const mode = params.get("view") === "wikelo" ? "wikelo" : "ships";
  const [query, setQuery] = useState("");
  const [career, setCareer] = useState("all");
  const [manufacturer, setManufacturer] = useState("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [sheet, setSheet] = useState<"manufacturer" | "sort" | null>(null);
  const deferredQuery = useDeferredValue(query);
  const standardShips = useMemo(() => data.ships.filter((ship) => !isWikeloShip(ship)), [data.ships]);
  const wikeloCount = data.wikelo.entries.length;

  const setMode = (nextMode: "ships" | "wikelo") => {
    setSheet(null);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextMode === "wikelo") next.set("view", "wikelo");
        else next.delete("view");
        return next;
      },
      { replace: true },
    );
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const careers = useMemo(() => {
    const map = new Map<string, { id: string; zh: string; en: string; count: number }>();
    for (const s of standardShips) {
      if (!s.career) continue;
      const entry = map.get(s.career) ?? { id: s.career, zh: s.careerZh || s.career, en: s.career, count: 0 };
      entry.count += 1;
      map.set(s.career, entry);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [standardShips]);

  const manufacturers = useMemo(() => {
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const s of standardShips) {
      const entry = map.get(s.manufacturer) ?? { name: s.manufacturer, zh: s.manufacturerZh, count: 0 };
      entry.count += 1;
      map.set(s.manufacturer, entry);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [standardShips]);

  const result = useMemo(() => {
    let list = standardShips.filter((s) => matches(s, normalizeChineseQuery(deferredQuery.trim())));
    if (career !== "all") list = list.filter((s) => s.career === career);
    if (manufacturer !== "all") list = list.filter((s) => s.manufacturer === manufacturer);
    if (onlyFavorites) list = list.filter((s) => ids.includes(s.id));
    return sortShips(list, sort);
  }, [standardShips, deferredQuery, career, manufacturer, onlyFavorites, sort, ids]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, career, manufacturer, sort, onlyFavorites]);

  const resetFilters = () => {
    setQuery("");
    setCareer("all");
    setManufacturer("all");
    setSort("name");
    setOnlyFavorites(false);
  };

  const activeMfr = manufacturers.find((m) => m.name === manufacturer);
  const activeSort = SORTS.find((s) => s.id === sort) ?? SORTS[0];
  const hasActiveFilter = query.trim() !== "" || career !== "all" || manufacturer !== "all" || onlyFavorites || sort !== "name";

  return (
    <div className="page ships-page">
      <TopBar
        title="星港"
        right={
          <Link to="/settings" className="icon-btn" aria-label="设置">
            <Settings size={19} aria-hidden="true" />
          </Link>
        }
      />
      <div className="page-pad">
        <PageIntro
          eyebrow={mode === "wikelo" ? "02 / WIKELO EMPORIUM" : "02 / SHIP DATABASE"}
          title={mode === "wikelo" ? "维克洛图鉴" : "飞船百科"}
          description={
            mode === "wikelo"
              ? "用材料与恩惠在 Wikelo Emporium 兑换飞船、装备与恩惠；收录 76 项在售兑换，载具可直达详情。"
              : "从起源跃动到圣盾动力，查规格、硬点、价格与购买地点；维克洛特别版已移入上方「维克洛」图鉴。"
          }
          aside={
            <span className="intro-count">
              {mode === "wikelo" ? fmtInt(wikeloCount) : fmtInt(standardShips.length)}
              <small>{mode === "wikelo" ? "EXCHANGES" : "SHIPS"}</small>
            </span>
          }
        />

        <div className="segmented glass ship-mode-switch" role="tablist" aria-label="舰船图鉴模式">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ships"}
            className={classNames("segmented-item", mode === "ships" && "active")}
            onClick={() => setMode("ships")}
          >
            <Rocket size={16} aria-hidden="true" />
            全部舰船
            <span>{fmtInt(standardShips.length)}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "wikelo"}
            className={classNames("segmented-item", mode === "wikelo" && "active")}
            onClick={() => setMode("wikelo")}
          >
            <Store size={16} aria-hidden="true" />
            维克洛
            <span>{fmtInt(wikeloCount)}</span>
          </button>
        </div>

        {mode === "wikelo" ? (
          <WikeloCatalog />
        ) : (
          <>
            <div className="search-box" role="search">
              <Search size={18} aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索舰船、厂商或定位"
                aria-label="搜索舰船"
                enterKeyHint="search"
              />
              {query && (
                <button type="button" className="clear-btn" onClick={() => setQuery("")} aria-label="清空搜索">
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="chip-scroll" role="tablist" aria-label="按用途筛选">
              <button
                type="button"
                role="tab"
                aria-selected={career === "all"}
                className={classNames("chip", career === "all" && "active")}
                onClick={() => setCareer("all")}
              >
                全部 <span className="chip-count">{standardShips.length}</span>
              </button>
              {careers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={career === c.id}
                  className={classNames("chip", career === c.id && "active")}
                  onClick={() => setCareer(c.id)}
                >
                  {c.zh} <span className="chip-count">{c.count}</span>
                </button>
              ))}
            </div>

            <div className="list-toolbar">
              <span className="list-count">
                <b>{fmtInt(result.length)}</b> 艘舰船
              </span>
              <div className="toolbar-actions">
                <button
                  type="button"
                  className={classNames("tool-btn", onlyFavorites && "active")}
                  onClick={() => setOnlyFavorites((v) => !v)}
                  aria-pressed={onlyFavorites}
                >
                  <Star size={14} fill={onlyFavorites ? "currentColor" : "none"} aria-hidden="true" />
                  只看收藏
                </button>
                <button
                  type="button"
                  className={classNames("tool-btn", manufacturer !== "all" && "active")}
                  onClick={() => setSheet("manufacturer")}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  {activeMfr ? activeMfr.zh : "厂商"}
                </button>
                <button type="button" className={classNames("tool-btn", sort !== "name" && "active")} onClick={() => setSheet("sort")}>
                  <ArrowUpDown size={14} aria-hidden="true" />
                  {activeSort.label.split(" ")[0]}
                </button>
              </div>
            </div>

            {result.length === 0 ? (
              <EmptyState
                icon={<SearchX size={26} aria-hidden="true" />}
                title="没有找到匹配的舰船"
                text={onlyFavorites ? "当前筛选条件下没有收藏的舰船，换个筛选或先收藏几艘。" : "试试更短的型号名，或清除筛选条件重新查找。"}
                action={
                  hasActiveFilter ? (
                    <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                      清除全部筛选
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="card-list">
                  {result.slice(0, visible).map((ship) => (
                    <ShipCard key={ship.id} ship={ship} favorite={has(ship.id)} onToggleFavorite={toggle} />
                  ))}
                </div>
                {visible < result.length && (
                  <div className="load-more-wrap">
                    <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                      加载更多 · 还有 {result.length - visible} 艘
                    </button>
                  </div>
                )}
                {visible >= result.length && result.length > 6 && (
                  <p className="list-end">已显示全部 {result.length} 艘舰船</p>
                )}
              </>
            )}
          </>
        )}
      </div>

      <BottomSheet
        open={sheet === "manufacturer"}
        onClose={() => setSheet(null)}
        title="选择厂商"
        subtitle="按舰船制造商筛选"
      >
        <div className="option-list">
          <button
            type="button"
            className={classNames("option-row", manufacturer === "all" && "selected")}
            onClick={() => {
              setManufacturer("all");
              setSheet(null);
            }}
          >
            <span className="option-mark"><SlidersHorizontal size={17} aria-hidden="true" /></span>
            <span className="option-main"><b>全部厂商</b><small>不限制制造商</small></span>
            <span className="option-side">{standardShips.length}</span>
            {manufacturer === "all" && <Check size={18} className="option-check" aria-hidden="true" />}
          </button>
          {manufacturers.map((m) => (
            <button
              key={m.name}
              type="button"
              className={classNames("option-row", manufacturer === m.name && "selected")}
              onClick={() => {
                setManufacturer(m.name);
                setSheet(null);
              }}
            >
              <span className="option-mark option-letter">{m.zh.slice(0, 1)}</span>
              <span className="option-main"><b>{m.zh}</b><small>{m.name}</small></span>
              <span className="option-side">{m.count}</span>
              {manufacturer === m.name && <Check size={18} className="option-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === "sort"} onClose={() => setSheet(null)} title="排序方式" subtitle="选择列表的排列顺序">
        <div className="option-list">
          {SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={classNames("option-row", sort === s.id && "selected")}
              onClick={() => {
                setSort(s.id);
                setSheet(null);
              }}
            >
              <span className="option-mark"><ArrowUpDown size={17} aria-hidden="true" /></span>
              <span className="option-main"><b>{s.label}</b><small>{s.hint}</small></span>
              {sort === s.id && <Check size={18} className="option-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
