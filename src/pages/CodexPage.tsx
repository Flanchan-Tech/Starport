import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Search, SearchX, Settings, X } from "lucide-react";
import { useData } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { TopBar } from "../components/TopBar";
import { EmptyState, PageIntro } from "../components/Ui";
import { SectionIcon } from "../components/SectionIcon";
import { classNames, fmtInt } from "../lib/format";
import type { UexItem } from "../types";

const SECTION_ORDER = [
  "Armor",
  "Vehicle Weapons",
  "Systems",
  "Personal Weapons",
  "Clothing",
  "Utility",
  "Consumables",
  "Consumable",
  "Miscellaneous",
  "Commodities",
  "Data",
  "Technology",
  "Avionics",
  "Propulsion",
  "Module",
  "Undersuits",
  "Liveries",
  "Vehicles",
  "Decorations",
  "Flair",
  "Other",
];

const PAGE_SIZE = 40;

function itemHaystack(item: UexItem): string {
  return `${item.name} ${item.company} ${item.category} ${item.categoryZh} ${item.sectionZh} ${item.size} ${gameZh(item.name)} ${gameZh(item.company)}`.toLowerCase();
}

export function CodexPage() {
  const data = useData();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [section, setSection] = useState("all");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);

  const categories = data.uexCategories;
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const activeCategory = categoryId ? categoryById.get(categoryId) ?? null : null;

  const sectionStats = useMemo(() => {
    const map = new Map<string, { section: string; zh: string; count: number; itemCount: number }>();
    for (const c of categories) {
      const cur = map.get(c.section) ?? { section: c.section, zh: c.sectionZh, count: 0, itemCount: 0 };
      cur.count += 1;
      cur.itemCount += c.count;
      map.set(c.section, cur);
    }
    return [...map.values()].sort((a, b) => {
      const ia = SECTION_ORDER.indexOf(a.section);
      const ib = SECTION_ORDER.indexOf(b.section);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [categories]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, categoryId, section]);

  const q = normalizeChineseQuery(deferredQuery.trim()).toLowerCase();
  const searching = q.length > 0;

  const searchResults = useMemo(() => {
    if (!searching) return [];
    return data.uexItems.filter((item) => itemHaystack(item).includes(q));
  }, [data.uexItems, q, searching]);

  const categoryItems = useMemo(() => {
    if (!activeCategory) return [];
    const qq = q;
    return data.uexItems.filter((item) => item.categoryId === activeCategory.id && (!qq || itemHaystack(item).includes(qq)));
  }, [data.uexItems, activeCategory, q]);

  const shownItems = searching ? searchResults : categoryItems;

  const sectionCategories = useMemo(
    () => (section === "all" ? categories : categories.filter((c) => c.section === section)),
    [categories, section],
  );

  const openCategory = (id: number) => {
    setCategoryId(id);
    setQuery("");
    window.scrollTo(0, 0);
  };

  return (
    <div className="page codex-page">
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
          eyebrow="05 / UEX ITEM CODEX"
          title="UEX 物品图鉴"
          description="护甲、枪械、舰船组件与日用品，按分类翻阅并查看社区参考价。"
          aside={<span className="intro-count">{fmtInt(data.uexItems.length)}<small>ITEMS</small></span>}
        />

        <div className="search-box" role="search">
          <Search size={18} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索全部物品、厂商或分类"
            aria-label="搜索 UEX 物品"
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="clear-btn" onClick={() => setQuery("")} aria-label="清空搜索">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {searching ? (
          <>
            <div className="list-toolbar">
              <span className="list-count"><b>{fmtInt(searchResults.length)}</b> 件匹配物品</span>
              <span className="list-source">UEX · {fmtInt(data.uexItems.length)} 件</span>
            </div>
            {searchResults.length === 0 ? (
              <EmptyState
                icon={<SearchX size={26} aria-hidden="true" />}
                title="没有找到匹配的物品"
                text="试试更短的名称、厂商名或分类名，例如「量子」「头盔」「Behring」。"
                action={<button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>清空搜索</button>}
              />
            ) : (
              <>
                <div className="card-list tight">
                  {shownItems.slice(0, visible).map((item) => (
                    <ItemRow key={item.id} item={item} />
                  ))}
                </div>
                {visible < shownItems.length && (
                  <div className="load-more-wrap">
                    <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                      加载更多 · 还有 {shownItems.length - visible} 件
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        ) : activeCategory ? (
          <>
            <div className="category-head">
              <button
                type="button"
                className="back-inline"
                onClick={() => {
                  setCategoryId(null);
                  window.scrollTo(0, 0);
                }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                全部分类
              </button>
              <div className="category-head-title">
                <span className="icon-tile"><SectionIcon section={activeCategory.section} size={20} /></span>
                <div>
                  <small>{activeCategory.sectionZh} / {activeCategory.section}</small>
                  <h2>{activeCategory.nameZh}</h2>
                </div>
              </div>
              <p className="category-head-count"><b>{fmtInt(categoryItems.length)}</b> 件物品 · {activeCategory.name}</p>
            </div>
            {categoryItems.length === 0 ? (
              <EmptyState icon={<SearchX size={26} aria-hidden="true" />} title="这个分类暂时没有物品" />
            ) : (
              <>
                <div className="card-list tight">
                  {categoryItems.slice(0, visible).map((item) => (
                    <ItemRow key={item.id} item={item} />
                  ))}
                </div>
                {visible < categoryItems.length && (
                  <div className="load-more-wrap">
                    <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                      加载更多 · 还有 {categoryItems.length - visible} 件
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <div className="chip-scroll codex-sections" role="tablist" aria-label="按大类筛选">
              <button
                type="button"
                role="tab"
                aria-selected={section === "all"}
                className={classNames("chip", section === "all" && "active")}
                onClick={() => setSection("all")}
              >
                全部 <span className="chip-count">{categories.length}</span>
              </button>
              {sectionStats.map((s) => (
                <button
                  key={s.section}
                  type="button"
                  role="tab"
                  aria-selected={section === s.section}
                  className={classNames("chip", section === s.section && "active")}
                  onClick={() => setSection(s.section)}
                >
                  {s.zh} <span className="chip-count">{s.count}</span>
                </button>
              ))}
            </div>

            <div className="category-grid">
              {sectionCategories.map((c) => (
                <button key={c.id} type="button" className="category-card glass" onClick={() => openCategory(c.id)}>
                  <span className="icon-tile"><SectionIcon section={c.section} size={19} /></span>
                  <span className="category-card-text">
                    <b>{c.nameZh}</b>
                    <small>{c.name}</small>
                    <em>{fmtInt(c.count)} 件</em>
                  </span>
                </button>
              ))}
            </div>
            <p className="codex-source">分类与物品清单来自 UEX Corp 公共 API；进入物品详情后可实时拉取各终端参考价。</p>
          </>
        )}
      </div>
    </div>
  );
}

export function ItemRow({ item }: { item: UexItem }) {
  return (
    <Link to={`/codex/item/${item.id}`} className="item-row glass">
      <span className="icon-tile item-row-icon"><SectionIcon section={item.section} size={19} /></span>
      <span className="item-row-main">
        <b>{item.name}</b>
        <small>{item.company || "未知厂商"} · {item.categoryZh}{item.size ? ` · ${item.size}` : ""}</small>
      </span>
      <span className="item-row-side">
        <small>{item.sectionZh}</small>
        <ChevronRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}
