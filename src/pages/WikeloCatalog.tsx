import { useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Backpack,
  ChevronRight,
  Coins,
  Crosshair,
  Search,
  SearchX,
  Shield,
  Ship,
  Store,
  X,
} from "lucide-react";
import { useData, useDataIndex } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { BottomSheet } from "../components/BottomSheet";
import { EmptyState } from "../components/Ui";
import { WIKELO_KIND_LABELS } from "../lib/wikelo";
import { classNames, fmtInt } from "../lib/format";
import type { WikeloEntry, WikeloKind } from "../types";

type WikeloCategory = "all" | "vehicles" | "weapon" | "armor" | "gear" | "currency";

const CATEGORIES: { id: WikeloCategory; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "vehicles", label: "载具" },
  { id: "weapon", label: "武器" },
  { id: "armor", label: "护甲" },
  { id: "gear", label: "装备" },
  { id: "currency", label: "恩惠 / 货币" },
];

function KindIcon({ kind }: { kind: WikeloKind }) {
  switch (kind) {
    case "weapon":
      return <Crosshair size={22} aria-hidden="true" />;
    case "armor":
      return <Shield size={22} aria-hidden="true" />;
    case "gear":
      return <Backpack size={22} aria-hidden="true" />;
    case "currency":
      return <Coins size={22} aria-hidden="true" />;
    default:
      return <Ship size={22} aria-hidden="true" />;
  }
}

function DetailList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="sheet-empty">{empty}</p>;
  return (
    <div className="wikelo-detail-list">
      {items.map((item, index) => (
        <div className="wikelo-detail-item" key={`${item}-${index}`}>
          <i aria-hidden="true" />
          <span>{item}</span>
        </div>
      ))}
    </div>
  );
}

export function WikeloCatalog() {
  const data = useData();
  const { shipById } = useDataIndex();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<WikeloCategory>("all");
  const [detail, setDetail] = useState<WikeloEntry | null>(null);
  const deferredQuery = useDeferredValue(query);
  const entries = data.wikelo.entries;
  const meta = data.wikelo.meta;

  const counts = useMemo(() => {
    const result: Record<WikeloCategory, number> = {
      all: entries.length,
      vehicles: 0,
      weapon: 0,
      armor: 0,
      gear: 0,
      currency: 0,
    };
    for (const entry of entries) {
      if (entry.kind === "ship" || entry.kind === "vehicle") result.vehicles += 1;
      else result[entry.kind] += 1;
    }
    return result;
  }, [entries]);

  const result = useMemo(() => {
    const q = normalizeChineseQuery(deferredQuery.trim()).toLowerCase();
    return entries.filter((entry) => {
      if (category === "vehicles") {
        if (entry.kind !== "ship" && entry.kind !== "vehicle") return false;
      } else if (category !== "all" && entry.kind !== category) {
        return false;
      }
      if (!q) return true;
      const hay = [
        entry.displayName,
        entry.reward,
        entry.missionName,
        entry.recipe,
        entry.shipName ?? "",
        gameZh(entry.displayName),
        gameZh(entry.reward),
        gameZh(entry.missionName),
        gameZh(entry.recipe),
        gameZh(entry.shipName ?? ""),
        WIKELO_KIND_LABELS[entry.kind],
      ]
        .join(" ")
        .toLowerCase();
      return q
        .split(/\s+/)
        .filter(Boolean)
        .every((part) => hay.includes(part));
    });
  }, [entries, category, deferredQuery]);

  const detailShip = detail?.shipId ? shipById.get(detail.shipId) : undefined;
  const resetFilters = () => {
    setQuery("");
    setCategory("all");
  };

  return (
    <div className="wikelo-catalog">
      <div className="search-box" role="search">
        <Search size={18} aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索奖励、任务或交换材料"
          aria-label="搜索维克洛兑换"
          enterKeyHint="search"
        />
        {query && (
          <button type="button" className="clear-btn" onClick={() => setQuery("")} aria-label="清空搜索">
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="chip-scroll" role="tablist" aria-label="按兑换类型筛选">
        {CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={category === item.id}
            className={classNames("chip", category === item.id && "active")}
            onClick={() => setCategory(item.id)}
          >
            {item.label} <span className="chip-count">{counts[item.id]}</span>
          </button>
        ))}
      </div>

      <div className="list-toolbar">
        <span className="list-count">
          <b>{fmtInt(result.length)}</b> 项兑换
        </span>
        <span className="list-source">
          WIKELO · {meta.patch || "5.0"}
        </span>
      </div>

      {result.length === 0 ? (
        <EmptyState
          icon={<SearchX size={26} aria-hidden="true" />}
          title="没有找到匹配的兑换"
          text="试试奖励名、任务名或材料名，例如 Sabre、Kopion、Carinite。"
          action={
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>
              清除全部筛选
            </button>
          }
        />
      ) : (
        <div className="wikelo-list">
          {result.map((entry) => {
            const ship = entry.shipId ? shipById.get(entry.shipId) : undefined;
            const kindLabel = WIKELO_KIND_LABELS[entry.kind];
            return (
              <article className={classNames("wikelo-card glass", `wikelo-kind-${entry.kind}`)} key={entry.id}>
                <button
                  type="button"
                  className="wikelo-card-main"
                  onClick={() => setDetail(entry)}
                  aria-label={`查看 ${entry.displayName} 的兑换详情`}
                >
                  <span className="wikelo-card-media">
                    {entry.imageUrl ? (
                      <img src={entry.imageUrl} alt={entry.shipName ?? entry.displayName} loading="lazy" decoding="async" />
                    ) : (
                      <KindIcon kind={entry.kind} />
                    )}
                  </span>
                  <span className="wikelo-card-text">
                    <span className="wikelo-card-kicker">
                      <span className="wikelo-kind">{kindLabel}</span>
                      {entry.reputationReward > 0 && <span className="wikelo-rep">声望 +{entry.reputationReward}</span>}
                      {entry.rewardItems.length > 1 && <span className="wikelo-bundle-tag">多项奖励</span>}
                    </span>
                    <b>{entry.displayName}</b>
                    <small>{entry.missionName}</small>
                    <em className="wikelo-card-recipe">
                      {entry.recipeItems.length > 0 ? (
                        <>
                          <span>需要：</span>
                          {entry.recipeItems.slice(0, 3).join(" · ")}
                          {entry.recipeItems.length > 3 ? ` · +${entry.recipeItems.length - 3}` : ""}
                        </>
                      ) : (
                        "材料清单未列出"
                      )}
                    </em>
                  </span>
                  <ChevronRight size={18} className="wikelo-card-chevron" aria-hidden="true" />
                </button>
                <div className="wikelo-card-actions">
                  {ship && entry.shipId && (
                    <Link to={`/ships/${entry.shipId}`} className="wikelo-ship-link">
                      <Ship size={15} aria-hidden="true" />
                      {entry.detailMode === "base" ? "基础载具详情" : "载具详情"}
                    </Link>
                  )}
                  <button type="button" className="wikelo-recipe-link" onClick={() => setDetail(entry)}>
                    兑换详情
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="wikelo-source">
        数据来源：<a href={meta.sourceUrl} target="_blank" rel="noreferrer noopener">SeekND/Wikelo</a> ·{" "}
        {meta.dataUpdated} · 版本 {meta.patch}。只列出当前在售兑换，已退役或下架条目未列入；部分新版特别版暂无独立舰船资料，载具详情会指向基础型号。
      </p>

      <BottomSheet
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.displayName ?? "维克洛兑换详情"}
        subtitle={detail ? `${WIKELO_KIND_LABELS[detail.kind]} · ${detail.missionName}` : undefined}
      >
        {detail && (
          <>
            <div className="detail-tags">
              <span className="tag tag-accent">
                <Store size={12} aria-hidden="true" />
                {WIKELO_KIND_LABELS[detail.kind]}
              </span>
              {detail.reputationReward > 0 && <span className="tag tag-neutral">声望 +{detail.reputationReward}</span>}
              {detail.reputationRequired > 0 && <span className="tag tag-warn">需要声望</span>}
            </div>

            {detail.shipId && detailShip && (
              <>
                <Link to={`/ships/${detail.shipId}`} className="btn btn-primary btn-block wikelo-detail-btn">
                  <Ship size={16} aria-hidden="true" />
                  载具详情
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
                {detail.detailMode === "base" && (
                  <p className="sheet-hint">
                    该维克洛特别版暂无独立舰船资料，载具详情会打开基础型号：
                    <b>{detail.shipName ?? detailShip.name}</b>
                  </p>
                )}
              </>
            )}

            <h3 className="sheet-section-title">可兑换奖励</h3>
            <DetailList items={detail.rewardItems} empty="奖励数据未列出。" />

            <h3 className="sheet-section-title">所需材料</h3>
            <DetailList items={detail.recipeItems} empty="材料清单未列出。" />

            <h3 className="sheet-section-title">声望</h3>
            <div className="sheet-info-grid">
              <div>
                <span>需要声望</span>
                <b>{detail.reputationRequired || "—"}</b>
              </div>
              <div>
                <span>声望奖励</span>
                <b>{detail.reputationReward > 0 ? `+${detail.reputationReward}` : "—"}</b>
              </div>
            </div>

            {detail.description && (
              <>
                <h3 className="sheet-section-title">Wikelo 原话</h3>
                <p className="wikelo-description" lang="en" data-i18n-skip="true">
                  {detail.description}
                </p>
              </>
            )}
          </>
        )}
      </BottomSheet>
    </div>
  );
}
