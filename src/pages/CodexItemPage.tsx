import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ExternalLink, Info, PackageSearch, RefreshCw } from "lucide-react";
import { useData } from "../data";
import { fetchUexItemPrices, uexItemUrl } from "../lib/api";
import { TopBar } from "../components/TopBar";
import { EmptyState, ErrorNote, LoadingRows, Tag } from "../components/Ui";
import { SectionIcon } from "../components/SectionIcon";
import { ItemRow } from "./CodexPage";
import { fmtCredits, fmtDate, fmtInt } from "../lib/format";
import type { UexPriceRow } from "../types";

const PAGE_SIZE = 25;

interface PriceState {
  loading: boolean;
  error: string | null;
  rows: UexPriceRow[];
}

export function CodexItemPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const data = useData();
  const item = useMemo(() => data.uexItems.find((x) => x.id === Number(id)), [data.uexItems, id]);
  const [state, setState] = useState<PriceState>({ loading: true, error: null, rows: [] });
  const [nonce, setNonce] = useState(0);
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    if (!item) return;
    let alive = true;
    setVisible(PAGE_SIZE);
    setState({ loading: true, error: null, rows: [] });
    fetchUexItemPrices(item.id)
      .then((rows) => {
        if (alive) setState({ loading: false, error: null, rows });
      })
      .catch((e: unknown) => {
        if (alive) setState({ loading: false, error: e instanceof Error ? e.message : "价格数据加载失败", rows: [] });
      });
    return () => {
      alive = false;
    };
  }, [item, nonce]);

  const related = useMemo(() => {
    if (!item) return [];
    return data.uexItems.filter((x) => x.categoryId === item.categoryId && x.id !== item.id).slice(0, 5);
  }, [data.uexItems, item]);

  if (!item) {
    return (
      <div className="page">
        <header className="topbar">
          <button type="button" className="icon-btn" onClick={() => navigate("/uex")} aria-label="返回物品图鉴">
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <div className="topbar-title">物品详情</div>
          <div className="topbar-right" />
        </header>
        <div className="page-pad">
          <EmptyState
            icon={<PackageSearch size={26} aria-hidden="true" />}
            title="找不到这件物品"
            text="它可能已从当前 UEX 数据中移除，或链接有误。"
            action={<Link to="/uex" className="btn btn-primary">返回物品图鉴</Link>}
          />
        </div>
      </div>
    );
  }

  const rows = state.rows;
  const buyRows = rows.filter((r) => (r.price_buy ?? 0) > 0);
  const sellRows = rows.filter((r) => (r.price_sell ?? 0) > 0);
  const lowestBuy = buyRows.length > 0 ? Math.min(...buyRows.map((r) => r.price_buy ?? 0)) : null;
  const highestSell = sellRows.length > 0 ? Math.max(...sellRows.map((r) => r.price_sell ?? 0)) : null;
  const latest = rows.reduce((max, r) => Math.max(max, r.date_modified ?? 0), 0);
  const sortedRows = [...rows].sort((a, b) => {
    const ab = a.price_buy && a.price_buy > 0 ? a.price_buy : Number.MAX_SAFE_INTEGER;
    const bb = b.price_buy && b.price_buy > 0 ? b.price_buy : Number.MAX_SAFE_INTEGER;
    return ab - bb || (b.price_sell ?? 0) - (a.price_sell ?? 0);
  });

  const locationLine = (row: UexPriceRow) =>
    Array.from(new Set([row.city_name, row.outpost_name, row.planet_name, row.star_system_name].filter(Boolean))).join(" · ") || "未知地点";

  return (
    <div className="page codex-item-page">
      <TopBar
        back
        title="物品详情"
        right={
          item.slug ? (
            <a href={uexItemUrl(item.slug)} target="_blank" rel="noreferrer noopener" className="icon-btn" aria-label="在 UEX 查看">
              <ExternalLink size={19} aria-hidden="true" />
            </a>
          ) : undefined
        }
      />
      <div className="page-pad">
        <section className="item-head glass">
          <div className="item-head-top">
            <span className="icon-tile item-head-icon"><SectionIcon section={item.section} size={28} /></span>
            <div className="item-head-titles">
              <span className="eyebrow">{item.sectionZh} / {item.categoryZh}</span>
              <h1>{item.name}</h1>
              <p>{item.company || "未知厂商"}</p>
            </div>
          </div>
          <div className="item-head-tags">
            <Tag tone="accent">{item.categoryZh}</Tag>
            <Tag tone="neutral">{item.category}</Tag>
            {item.size && <Tag tone="neutral">尺寸 {item.size}</Tag>}
            {item.gameVersion && <Tag tone="neutral">v{item.gameVersion}</Tag>}
            {item.section === "Armor" && <Tag tone="neutral">护甲</Tag>}
          </div>
        </section>

        <section className="detail-section">
          <div className="section-head compact">
            <div className="section-head-text">
              <div className="eyebrow"><span className="eyebrow-index">01</span><span>LIVE PRICES</span></div>
              <h2 className="section-title">终端参考价</h2>
            </div>
            <button
              type="button"
              className="text-btn"
              onClick={() => setNonce((n) => n + 1)}
              disabled={state.loading}
              aria-label="刷新价格"
            >
              <RefreshCw size={14} className={state.loading ? "spinning" : undefined} aria-hidden="true" />
              刷新
            </button>
          </div>

          {state.loading ? (
            <LoadingRows count={4} />
          ) : state.error ? (
            <>
              <ErrorNote message={`未能拉取 UEX 实时价格：${state.error}`} onRetry={() => setNonce((n) => n + 1)} />
              <div className="price-fallback glass">
                <Info size={16} aria-hidden="true" />
                <p>可以稍后重试，或前往 UEX 网页查看这件物品的最新价格与库存。</p>
                {item.slug && (
                  <a href={uexItemUrl(item.slug)} target="_blank" rel="noreferrer noopener" className="btn btn-secondary btn-compact">
                    在 UEX 查看 <ExternalLink size={14} aria-hidden="true" />
                  </a>
                )}
              </div>
            </>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<PackageSearch size={26} aria-hidden="true" />}
              title="暂无终端价格记录"
              text="UEX 社区还没有收录这件物品的售卖或收购数据。"
              action={
                item.slug ? (
                  <a href={uexItemUrl(item.slug)} target="_blank" rel="noreferrer noopener" className="btn btn-secondary">
                    在 UEX 查看 <ExternalLink size={15} aria-hidden="true" />
                  </a>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="price-summary">
                <div className="price-summary-cell glass">
                  <small>最低买入价</small>
                  <b>{lowestBuy !== null ? fmtCredits(lowestBuy) : "—"}</b>
                  <span>{buyRows.length} 个终端在售</span>
                </div>
                <div className="price-summary-cell glass">
                  <small>最高卖出价</small>
                  <b>{highestSell !== null ? fmtCredits(highestSell) : "—"}</b>
                  <span>{sellRows.length} 个终端收购</span>
                </div>
              </div>

              <div className="price-table glass">
                <div className="price-table-head">
                  <span>终端 / 地点</span>
                  <span>买入</span>
                  <span>卖出</span>
                </div>
                {sortedRows.slice(0, visible).map((row, index) => (
                  <div className="price-table-row" key={`${row.terminal_name}-${index}`}>
                    <div className="price-table-place">
                      <b>{row.terminal_name || "未知终端"}</b>
                      <small>{locationLine(row)}</small>
                    </div>
                    <span className="price-table-num buy">{row.price_buy && row.price_buy > 0 ? fmtInt(row.price_buy) : "—"}</span>
                    <span className="price-table-num sell">{row.price_sell && row.price_sell > 0 ? fmtInt(row.price_sell) : "—"}</span>
                  </div>
                ))}
                {visible < sortedRows.length && (
                  <button type="button" className="price-more" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    显示全部 {sortedRows.length} 个终端
                  </button>
                )}
              </div>
              <p className="price-meta">
                <Info size={13} aria-hidden="true" />
                共 {fmtInt(rows.length)} 个终端 · 单位 aUEC / 件{latest ? ` · 最近更新 ${fmtDate(new Date(latest * 1000).toISOString())}` : ""} · 实时数据来自 UEX，价格以游戏内为准
              </p>
            </>
          )}
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">02</span><span>SPECIFICATIONS</span></div>
          <h2 className="detail-title">物品信息</h2>
          <div className="glass spec-card">
            <div className="spec-row"><span>名称</span><b>{item.name}</b></div>
            <div className="spec-row"><span>分类</span><b>{item.sectionZh} / {item.categoryZh}</b></div>
            <div className="spec-row"><span>厂商</span><b>{item.company || "—"}</b></div>
            <div className="spec-row"><span>尺寸 / 规格</span><b>{item.size || "—"}</b></div>
            <div className="spec-row"><span>数据版本</span><b>{item.gameVersion || "—"}</b></div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="detail-section">
            <div className="eyebrow"><span className="eyebrow-index">03</span><span>MORE IN CATEGORY</span></div>
            <h2 className="detail-title">同类物品</h2>
            <div className="card-list tight">
              {related.map((r) => (
                <ItemRow key={r.id} item={r} />
              ))}
            </div>
          </section>
        )}

        <div className="calc-note glass">
          <Info size={16} aria-hidden="true" />
          <p>
            价格列表按买入价从低到高排列，空白表示该终端没有对应方向的报价。UEX 是社区维护的数据库，数据可能滞后于游戏热更新。
            {item.slug && (
              <>
                {" "}
                <a href={uexItemUrl(item.slug)} target="_blank" rel="noreferrer noopener" className="inline-link">
                  在 UEX 打开原始页面 <ExternalLink size={11} aria-hidden="true" />
                </a>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
