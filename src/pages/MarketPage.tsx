import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronRight,
  ExternalLink,
  Info,
  RefreshCw,
  Search,
  SearchX,
  Settings,
  TrendingUp,
  X,
} from "lucide-react";
import { useData } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { fetchCommodityPrices, uexCommodityUrl } from "../lib/api";
import { TopBar } from "../components/TopBar";
import { BottomSheet } from "../components/BottomSheet";
import { EmptyState, ErrorNote, LoadingRows, PageIntro, Tag } from "../components/Ui";
import { classNames, fmtCompact, fmtCredits, fmtInt } from "../lib/format";
import type { Commodity, CommodityPriceRow } from "../types";

type SortKey = "spread" | "sell" | "buy" | "name";

const SORTS: { id: SortKey; label: string }[] = [
  { id: "spread", label: "价差最高" },
  { id: "sell", label: "卖出价高" },
  { id: "buy", label: "买入价低" },
  { id: "name", label: "名称 A–Z" },
];

const KIND_ZH: Record<string, string> = {
  Metal: "金属",
  Mineral: "矿物",
  Gas: "气体",
  Agricultural: "农产品",
  Medical: "医疗",
  Waste: "废料",
  Fuel: "燃料",
  Processed: "加工品",
  Organic: "有机物",
  Halogen: "卤素",
  "Non-Metal": "非金属",
  Rare: "稀有",
  Salvage: "打捞物",
  Anomaly: "异常物",
  Food: "食品",
  Consumable: "消耗品",
  "Vice": "违禁品",
};

interface PriceState {
  loading: boolean;
  error: string | null;
  rows: CommodityPriceRow[];
}

const PAGE_SIZE = 26;

/** Only a commodity with both a buy and a sell price has a meaningful spread. */
function spread(c: Commodity): number | null {
  return c.priceBuy > 0 && c.priceSell > 0 ? c.priceSell - c.priceBuy : null;
}

function sortCommodities(list: Commodity[], sort: SortKey): Commodity[] {
  const copy = [...list];
  switch (sort) {
    case "spread":
      return copy.sort((a, b) => {
        const sa = spread(a);
        const sb = spread(b);
        // Commodities without both prices have no real spread; keep them after priced ones.
        if (sa === null && sb === null) return b.priceSell - a.priceSell;
        if (sa === null) return 1;
        if (sb === null) return -1;
        return sb - sa || b.priceSell - a.priceSell;
      });
    case "sell":
      return copy.sort((a, b) => b.priceSell - a.priceSell);
    case "buy":
      return copy.sort((a, b) => (a.priceBuy || Number.MAX_SAFE_INTEGER) - (b.priceBuy || Number.MAX_SAFE_INTEGER));
    default:
      return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
}

export function MarketPage() {
  const data = useData();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [sort, setSort] = useState<SortKey>("spread");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Commodity | null>(null);
  const [priceState, setPriceState] = useState<PriceState>({ loading: false, error: null, rows: [] });
  const [nonce, setNonce] = useState(0);
  const deferredQuery = useDeferredValue(query);
  const sheetBodyRef = useRef<HTMLDivElement>(null);

  const q = normalizeChineseQuery(deferredQuery.trim()).toLowerCase();

  const filtered = useMemo(() => {
    const list = data.commodities.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.code} ${c.kind} ${KIND_ZH[c.kind] ?? ""} ${gameZh(c.name)}`.toLowerCase().includes(q);
    });
    return sortCommodities(list, sort);
  }, [data.commodities, q, sort]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, sort]);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    setPriceState({ loading: true, error: null, rows: [] });
    fetchCommodityPrices(selected.id)
      .then((rows) => {
        if (alive) setPriceState({ loading: false, error: null, rows });
      })
      .catch((e: unknown) => {
        if (alive) setPriceState({ loading: false, error: e instanceof Error ? e.message : "行情加载失败", rows: [] });
      });
    return () => {
      alive = false;
    };
  }, [selected, nonce]);

  const topSpread = useMemo(
    () => data.commodities.filter((c) => c.priceBuy > 0 && c.priceSell > 0).sort((a, b) => (spread(b) ?? 0) - (spread(a) ?? 0))[0],
    [data.commodities],
  );

  const openCommodity = (c: Commodity) => {
    setNonce(0);
    setSelected(c);
    setPriceState({ loading: true, error: null, rows: [] });
  };

  const rows = priceState.rows;
  const sellRows = rows.filter((r) => (r.price_sell ?? 0) > 0).sort((a, b) => (b.price_sell ?? 0) - (a.price_sell ?? 0));
  const buyRows = rows.filter((r) => (r.price_buy ?? 0) > 0).sort((a, b) => (a.price_buy ?? 0) - (b.price_buy ?? 0));
  const highestSell = sellRows[0]?.price_sell ?? 0;
  const lowestBuy = buyRows[0]?.price_buy ?? 0;

  const placeOf = (row: CommodityPriceRow) =>
    Array.from(new Set([row.city_name, row.outpost_name, row.planet_name, row.star_system_name].filter(Boolean))).join(" · ") || "未知地点";

  return (
    <div className="page market-page">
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
          eyebrow="07 / TRADE MARKET"
          title="贸易行情"
          description="看一眼买卖参考价与价差，点开商品查看 UEX 终端报价。"
          aside={<span className="intro-count">{fmtInt(data.commodities.length)}<small>COMMODITIES</small></span>}
        />

        {topSpread && (
          <button type="button" className="market-highlight glass" onClick={() => openCommodity(topSpread)} aria-label={`查看 ${topSpread.name} 行情`}>
            <span className="market-highlight-icon"><TrendingUp size={20} aria-hidden="true" /></span>
            <span className="market-highlight-main">
              <small>今日价差榜首 · {KIND_ZH[topSpread.kind] ?? topSpread.kind}</small>
              <b>{topSpread.name} <em>{topSpread.code}</em></b>
              <span>买入 {fmtCredits(topSpread.priceBuy)} → 卖出 {fmtCredits(topSpread.priceSell)}</span>
            </span>
            <span className="market-highlight-side">
              <small>价差 / SCU</small>
              <b>+{fmtCompact(spread(topSpread) ?? 0)}</b>
              <ChevronRight size={16} aria-hidden="true" />
            </span>
          </button>
        )}

        <div className="market-controls">
        <div className="search-box" role="search">
          <Search size={18} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索商品名称、代码或类别"
            aria-label="搜索商品"
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="clear-btn" onClick={() => setQuery("")} aria-label="清空搜索">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="chip-scroll" role="tablist" aria-label="行情排序">
          {SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={sort === s.id}
              className={classNames("chip", sort === s.id && "active")}
              onClick={() => setSort(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        </div>

        <div className="list-toolbar">
          <span className="list-count"><b>{fmtInt(filtered.length)}</b> 种商品</span>
          <span className="list-source">UEX 参考均价 · 单位 aUEC / SCU</span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<SearchX size={26} aria-hidden="true" />}
            title="没有找到匹配的商品"
            text="试试商品代码（如 AGRI、QUAN）或更短的关键词。"
            action={<button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>清空搜索</button>}
          />
        ) : (
          <>
            <div className="market-list">
              {filtered.slice(0, visible).map((c) => {
                const sp = spread(c);
                return (
                  <button key={c.id} type="button" className="market-row glass" onClick={() => openCommodity(c)}>
                    <span className="market-row-main">
                      <span className="market-row-title">
                        <b>{c.name}</b>
                        <em>{c.code}</em>
                        {c.isIllegal && <Tag tone="bad">非法</Tag>}
                      </span>
                      <small>
                        {KIND_ZH[c.kind] ?? c.kind}{c.isRefined ? " · 精炼" : c.isRaw ? " · 原矿" : ""}
                        {c.weightScu > 0 ? ` · 单件 ${c.weightScu} SCU` : ""}
                      </small>
                      <span className="market-row-prices">
                        <span><small>买入</small><b>{c.priceBuy > 0 ? fmtInt(c.priceBuy) : "—"}</b></span>
                        <span><small>卖出</small><b>{c.priceSell > 0 ? fmtInt(c.priceSell) : "—"}</b></span>
                      </span>
                    </span>
                    <span className="market-row-side">
                      <small>价差</small>
                      {sp !== null ? (
                        <b className={sp > 0 ? "up" : sp < 0 ? "down" : undefined}>{sp > 0 ? "+" : ""}{fmtCompact(sp)}</b>
                      ) : (
                        <b className="na">—</b>
                      )}
                      <ChevronRight size={16} aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
            {visible < filtered.length && (
              <div className="load-more-wrap">
                <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  加载更多 · 还有 {filtered.length - visible} 种
                </button>
              </div>
            )}
          </>
        )}
        <p className="codex-source">
          列表中的价格是 UEX 社区参考均价（aUEC / SCU），实时终端报价与库存在详情中拉取。价格会随服务器状态与版本波动，交易前请再次核对。
        </p>
      </div>

      <BottomSheet
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name ?? "商品行情"}
        subtitle={selected ? `${selected.code} · ${KIND_ZH[selected.kind] ?? selected.kind} · 单位 aUEC / SCU` : undefined}
      >
        {selected && (
          <div className="market-sheet" ref={sheetBodyRef}>
            <div className="market-sheet-chips">
              {selected.isIllegal && <Tag tone="bad">非法商品</Tag>}
              {selected.isRefined && <Tag tone="neutral">精炼</Tag>}
              {selected.isRaw && <Tag tone="neutral">原矿</Tag>}
              {selected.weightScu > 0 && <Tag tone="neutral">{selected.weightScu} SCU / 件</Tag>}
              {selected.slug && (
                <a href={uexCommodityUrl(selected.slug)} target="_blank" rel="noreferrer noopener" className="inline-link">
                  UEX 原始页 <ExternalLink size={11} aria-hidden="true" />
                </a>
              )}
            </div>

            {priceState.loading ? (
              <LoadingRows count={4} />
            ) : priceState.error ? (
              <>
                <ErrorNote message={`未能拉取终端行情：${priceState.error}`} onRetry={() => setNonce((n) => n + 1)} />
                {selected.slug && (
                  <a href={uexCommodityUrl(selected.slug)} target="_blank" rel="noreferrer noopener" className="btn btn-secondary btn-block sheet-link-btn">
                    在 UEX 查看 {selected.name} <ExternalLink size={15} aria-hidden="true" />
                  </a>
                )}
              </>
            ) : rows.length === 0 ? (
              <EmptyState icon={<SearchX size={24} aria-hidden="true" />} title="暂无终端行情" text="UEX 社区还没有这件商品的终端报价记录。" />
            ) : (
              <>
                <div className="price-summary">
                  <div className="price-summary-cell glass">
                    <small>最高卖出价</small>
                    <b>{highestSell ? fmtCredits(highestSell) : "—"}</b>
                    <span>{sellRows.length} 个终端收购</span>
                  </div>
                  <div className="price-summary-cell glass">
                    <small>最低买入价</small>
                    <b>{lowestBuy ? fmtCredits(lowestBuy) : "—"}</b>
                    <span>{buyRows.length} 个终端出售</span>
                  </div>
                </div>

                <h3 className="sheet-section-title"><span className="dot-buy" aria-hidden="true" /> 玩家卖出 · 收购终端</h3>
                {sellRows.length === 0 ? (
                  <p className="sheet-empty">暂无终端收购这件商品。</p>
                ) : (
                  <div className="terminal-list">
                    {sellRows.slice(0, 12).map((r, i) => (
                      <div className="terminal-row" key={`sell-${r.terminal_name}-${i}`}>
                        <div className="terminal-main">
                          <b>{r.terminal_name || "未知终端"}</b>
                          <small>{placeOf(r)}</small>
                        </div>
                        <div className="terminal-side">
                          <b>{fmtInt(r.price_sell ?? 0)}</b>
                          <small>{r.scu_sell ? `需求 ${fmtInt(r.scu_sell)} SCU` : "aUEC / SCU"}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h3 className="sheet-section-title"><span className="dot-sell" aria-hidden="true" /> 玩家买入 · 出售终端</h3>
                {buyRows.length === 0 ? (
                  <p className="sheet-empty">暂无终端出售这件商品。</p>
                ) : (
                  <div className="terminal-list">
                    {buyRows.slice(0, 12).map((r, i) => (
                      <div className="terminal-row" key={`buy-${r.terminal_name}-${i}`}>
                        <div className="terminal-main">
                          <b>{r.terminal_name || "未知终端"}</b>
                          <small>{placeOf(r)}</small>
                        </div>
                        <div className="terminal-side">
                          <b>{fmtInt(r.price_buy ?? 0)}</b>
                          <small>{r.scu_buy ? `库存 ${fmtInt(r.scu_buy)} SCU` : "aUEC / SCU"}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <p className="price-meta">
                  <Info size={13} aria-hidden="true" />
                  共 {fmtInt(rows.length)} 条终端记录，显示前 12 条。行情实时拉取自 UEX，库存与价格会随游戏内状态变化。
                </p>
                <button type="button" className="text-btn sheet-refresh" onClick={() => setNonce((n) => n + 1)}>
                  <RefreshCw size={14} aria-hidden="true" />
                  刷新行情
                </button>
              </>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
