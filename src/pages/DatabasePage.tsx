import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Boxes,
  ChevronRight,
  Clock,
  ExternalLink,
  Hammer,
  PackageSearch,
  Pickaxe,
  Route,
  Search,
  SearchX,
  Settings,
  Users,
  X,
} from "lucide-react";
import { useData } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { TopBar } from "../components/TopBar";
import { BottomSheet } from "../components/BottomSheet";
import { EmptyState, PageIntro, Tag } from "../components/Ui";
import { ItemRow } from "./CodexPage";
import { classNames, fmtCompact, fmtDuration, fmtInt, fmtMissionReward } from "../lib/format";
import type { Blueprint, Mission } from "../types";

type TabKey = "blueprints" | "missions" | "items";
type MissionFilter = "all" | "combat" | "hauling" | "blueprint" | "illegal" | "legal";

const TABS: { id: TabKey; label: string; icon: typeof Hammer }[] = [
  { id: "blueprints", label: "蓝图", icon: Hammer },
  { id: "missions", label: "任务", icon: Clock },
  { id: "items", label: "物品", icon: PackageSearch },
];

const MISSION_FILTERS: { id: MissionFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "combat", label: "战斗" },
  { id: "hauling", label: "货运" },
  { id: "blueprint", label: "蓝图奖励" },
  { id: "illegal", label: "非法" },
  { id: "legal", label: "合法" },
];

const PAGE_SIZE = 24;

function missionMatchesFilter(m: Mission, filter: MissionFilter): boolean {
  switch (filter) {
    case "combat":
      return m.hasCombat;
    case "hauling":
      return m.hasHauling;
    case "blueprint":
      return m.hasBlueprints;
    case "illegal":
      return m.illegal;
    case "legal":
      return !m.illegal;
    default:
      return true;
  }
}

export function DatabasePage() {
  const data = useData();
  const [params, setParams] = useSearchParams();
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<TabKey>(initialTab === "missions" || initialTab === "items" ? initialTab : "blueprints");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [missionFilter, setMissionFilter] = useState<MissionFilter>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [blueprint, setBlueprint] = useState<Blueprint | null>(null);
  const [mission, setMission] = useState<Mission | null>(null);
  const deferredQuery = useDeferredValue(query);

  const q = normalizeChineseQuery(deferredQuery.trim()).toLowerCase();
  const counts = { blueprints: data.blueprints.length, missions: data.missions.length, items: data.uexItems.length };

  const switchTab = (next: TabKey) => {
    setTab(next);
    setQuery("");
    setMissionFilter("all");
    setVisible(PAGE_SIZE);
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("tab", next);
        p.delete("q");
        return p;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, tab, missionFilter]);

  const blueprints = useMemo(() => {
    if (!q) return data.blueprints;
    return data.blueprints.filter((b) => {
      const hay = `${b.name} ${b.typeLabel} ${b.type} ${b.subType} ${b.key} ${b.ingredients.map((i) => i.name).join(" ")} ${gameZh(b.name)} ${b.ingredients.map((i) => gameZh(i.name)).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data.blueprints, q]);

  const missions = useMemo(() => {
    const base = data.missions.filter((m) => missionMatchesFilter(m, missionFilter));
    if (!q) return base;
    return base.filter((m) => {
      const hay = `${m.title} ${m.giver} ${m.faction} ${m.rewardScope} ${m.systems.join(" ")} ${m.description} ${m.legality} ${gameZh(m.title)} ${gameZh(m.description)} ${gameZh(m.giver)} ${gameZh(m.faction)} ${gameZh(m.rewardScope)} ${m.systems.map((s) => gameZh(s)).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data.missions, q, missionFilter]);

  const items = useMemo(() => {
    if (!q) return data.uexItems;
    return data.uexItems.filter((it) => {
      const hay = `${it.name} ${it.company} ${it.category} ${it.categoryZh} ${it.sectionZh} ${it.size} ${gameZh(it.name)} ${gameZh(it.company)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data.uexItems, q]);

  const activeCount = tab === "blueprints" ? blueprints.length : tab === "missions" ? missions.length : items.length;
  const placeholder =
    tab === "blueprints"
      ? "搜索蓝图名称、类型或配方材料"
      : tab === "missions"
        ? "搜索任务标题、发布者或阵营"
        : "搜索物品、厂商或分类";

  return (
    <div className="page database-page">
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
          eyebrow="06 / DATABASE"
          title="资料库"
          description="制造蓝图、任务报酬、全量物品，以及贸易航线与采矿求解工具。"
        />

        <div className="database-tools">
        <Link to="/craft" className="database-craft-entry glass">
          <span className="icon-tile"><Hammer size={21} aria-hidden="true" /></span>
          <span className="database-uex-entry-text">
            <small>BLUEPRINT FABRICATOR</small>
            <b>蓝图制造台</b>
            <em>{fmtInt(data.blueprintCrafting.meta.supportedCount)} 张蓝图支持品质模拟 · 原料品质 → 成品属性</em>
          </span>
          <span className="database-uex-entry-go">
            进入
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </Link>

        <Link to="/trade" className="database-trade-entry glass">
          <span className="icon-tile"><Route size={21} aria-hidden="true" /></span>
          <span className="database-uex-entry-text">
            <small>TRADE ROUTES</small>
            <b>贸易航线</b>
            <em>{fmtInt(data.trade.meta.routeCount)} 条 UEX 航线 · 多站 / 回环 / 货舱利润</em>
          </span>
          <span className="database-uex-entry-go">
            进入
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </Link>

        <Link to="/mining" className="database-mining-entry glass">
          <span className="icon-tile"><Pickaxe size={21} aria-hidden="true" /></span>
          <span className="database-uex-entry-text">
            <small>MINING SOLVER</small>
            <b>采矿激光求解</b>
            <em>
              {data.mining.lasers.length} 激光 · {data.mining.modules.length} 模块 · {data.mining.gadgets.length} 装置 · 破岩曲线
            </em>
          </span>
          <span className="database-uex-entry-go">
            进入
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </Link>

        <Link to="/uex" className="database-uex-entry glass">
          <span className="icon-tile"><Boxes size={21} aria-hidden="true" /></span>
          <span className="database-uex-entry-text">
            <small>UEX ITEM CODEX</small>
            <b>今日 UEX 物品图鉴</b>
            <em>{fmtInt(data.uexItems.length)} 件物品 · {fmtInt(data.uexCategories.length)} 个分类</em>
          </span>
          <span className="database-uex-entry-go">
            进入
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </Link>
        </div>

        <div className="database-controls">
        <div className="segmented glass" role="tablist" aria-label="资料库分类">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={classNames("segmented-item", tab === t.id && "active")}
                onClick={() => switchTab(t.id)}
              >
                <Icon size={16} aria-hidden="true" />
                {t.label}
                <span>{fmtInt(counts[t.id])}</span>
              </button>
            );
          })}
        </div>

        <div className="search-box" role="search">
          <Search size={18} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="clear-btn" onClick={() => setQuery("")} aria-label="清空搜索">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        </div>

        {tab === "missions" && (
          <div className="chip-scroll" role="tablist" aria-label="按任务类型筛选">
            {MISSION_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={missionFilter === f.id}
                className={classNames("chip", missionFilter === f.id && "active")}
                onClick={() => setMissionFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        <div className="list-toolbar">
          <span className="list-count">
            <b>{fmtInt(activeCount)}</b> 条结果
          </span>
          <span className="list-source">
            {tab === "blueprints" ? "制造配方" : tab === "missions" ? "任务合同" : "UEX 全库"}
          </span>
        </div>

        {activeCount === 0 ? (
          <EmptyState
            icon={<SearchX size={26} aria-hidden="true" />}
            title="没有找到匹配的内容"
            text="试试更短的关键词，或切换分类与筛选条件。"
            action={
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setQuery("");
                  setMissionFilter("all");
                }}
              >
                清空搜索与筛选
              </button>
            }
          />
        ) : tab === "blueprints" ? (
          <>
            <div className="db-list">
              {blueprints.slice(0, visible).map((b) => (
                <button key={b.id} type="button" className="db-row glass" onClick={() => setBlueprint(b)}>
                  <span className="icon-tile db-row-icon"><Hammer size={19} aria-hidden="true" /></span>
                  <span className="db-row-main">
                    <b>{b.name}</b>
                    <small>
                      {b.typeLabel || b.type || "物品"} · 制造 {b.craftLabel || fmtDuration(b.craftSeconds)} · {b.ingredientCount} 种材料
                    </small>
                    <span className="db-row-tags">
                      {b.defaultAvailable ? <Tag tone="good">默认可用</Tag> : <Tag tone="warn">{b.missionCount > 0 ? `${b.missionCount} 个任务解锁` : "需解锁"}</Tag>}
                      {b.type && <Tag tone="neutral">{b.typeLabel || b.type}</Tag>}
                    </span>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              ))}
            </div>
            {visible < blueprints.length && (
              <div className="load-more-wrap">
                <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  加载更多 · 还有 {blueprints.length - visible} 条
                </button>
              </div>
            )}
          </>
        ) : tab === "missions" ? (
          <>
            <div className="mission-list">
              {missions.slice(0, visible).map((m) => (
                <button key={m.id} type="button" className="mission-card glass" onClick={() => setMission(m)}>
                  <div className="mission-card-top">
                    <span className="mission-reward">
                      <small>报酬</small>
                      <b>{fmtMissionReward(m.rewardMin, m.rewardMax)}</b>
                      <em>{m.currency}</em>
                    </span>
                    <span className="mission-open"><ChevronRight size={17} aria-hidden="true" /></span>
                  </div>
                  <h3>{m.title}</h3>
                  <p className="mission-giver">{m.giver || m.faction || "未知发布者"}</p>
                  <p className="mission-desc">
                    {m.description || "暂无任务简报。"}
                  </p>
                  <div className="mission-tags">
                    {m.illegal ? <Tag tone="bad">非法</Tag> : <Tag tone="good">合法</Tag>}
                    {m.hasCombat && <Tag tone="accent">战斗</Tag>}
                    {m.hasHauling && <Tag tone="neutral">货运</Tag>}
                    {m.hasBlueprints && <Tag tone="warn">蓝图奖励</Tag>}
                    {m.systems.slice(0, 2).map((s) => <Tag tone="neutral" key={s}>{s}</Tag>)}
                  </div>
                </button>
              ))}
            </div>
            {visible < missions.length && (
              <div className="load-more-wrap">
                <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  加载更多 · 还有 {missions.length - visible} 条
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="card-list tight">
              {items.slice(0, visible).map((it) => (
                <ItemRow key={it.id} item={it} />
              ))}
            </div>
            {visible < items.length && (
              <div className="load-more-wrap">
                <button type="button" className="btn btn-secondary btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  加载更多 · 还有 {items.length - visible} 条
                </button>
              </div>
            )}
          </>
        )}

        <p className="codex-source">
          蓝图、任务与物品总数来自当前内置数据快照（{data.meta.generatedAt}）。任务报酬与可用性随游戏版本变化，请以游戏内合同面板为准。
        </p>
      </div>

      <BottomSheet
        open={!!blueprint}
        onClose={() => setBlueprint(null)}
        title={blueprint?.name ?? "蓝图详情"}
        subtitle={blueprint ? `${blueprint.typeLabel || blueprint.type || "物品"} · 制造 ${blueprint.craftLabel || fmtDuration(blueprint.craftSeconds)}` : undefined}
      >
        {blueprint && (
          <>
            <div className="detail-tags">
              {blueprint.defaultAvailable ? <Tag tone="good">默认可用</Tag> : <Tag tone="warn">需要解锁</Tag>}
              <Tag tone="accent">{blueprint.ingredientCount} 种材料</Tag>
              <Tag tone="neutral">{blueprint.missionCount} 个解锁任务</Tag>
              {blueprint.type && <Tag tone="neutral">{blueprint.type}</Tag>}
            </div>
            <Link to={`/craft?blueprint=${blueprint.id}`} className="btn btn-primary btn-block sheet-craft-btn">
              <Hammer size={16} aria-hidden="true" />
              打开制造模拟
            </Link>
            <h3 className="sheet-section-title">制造材料</h3>
            {blueprint.ingredients.length === 0 ? (
              <p className="sheet-empty">暂无配方材料数据。</p>
            ) : (
              <div className="ingredient-list">
                {blueprint.ingredients.map((ing, i) => (
                  <div className="ingredient-row" key={`${ing.name}-${i}`}>
                    <span className="ingredient-dot" aria-hidden="true" />
                    <span className="ingredient-name">{ing.name}</span>
                    <span className="ingredient-kind">{ing.kind === "resource" ? "资源" : "物品"}</span>
                    <b>{ing.scu !== null && ing.scu !== undefined ? `${ing.scu} SCU` : `${ing.qty ?? "—"} 个`}</b>
                  </div>
                ))}
              </div>
            )}
            <h3 className="sheet-section-title">制造信息</h3>
            <div className="sheet-info-grid">
              <div><span>制造时间</span><b>{blueprint.craftLabel || fmtDuration(blueprint.craftSeconds)}</b></div>
              <div><span>解锁任务</span><b>{blueprint.missionCount} 个</b></div>
              <div><span>默认可用</span><b>{blueprint.defaultAvailable ? "是" : "否"}</b></div>
              <div><span>数据版本</span><b>{blueprint.version || "—"}</b></div>
            </div>
            {blueprint.webUrl && (
              <a href={blueprint.webUrl.replace("/api/", "/")} target="_blank" rel="noreferrer noopener" className="btn btn-secondary btn-block sheet-link-btn">
                在 Star Citizen Wiki 查看蓝图 <ExternalLink size={15} aria-hidden="true" />
              </a>
            )}
          </>
        )}
      </BottomSheet>

      <BottomSheet
        open={!!mission}
        onClose={() => setMission(null)}
        title={mission?.title ?? "任务详情"}
        subtitle={mission ? `${mission.giver || mission.faction || "未知发布者"}${mission.rewardScope ? ` · ${mission.rewardScope}` : ""}` : undefined}
      >
        {mission && (
          <>
            <div className="detail-tags">
              {mission.illegal ? <Tag tone="bad">非法</Tag> : <Tag tone="good">合法</Tag>}
              {mission.hasCombat && <Tag tone="accent">战斗</Tag>}
              {mission.hasHauling && <Tag tone="neutral">货运</Tag>}
              {mission.hasBlueprints && <Tag tone="warn">蓝图奖励</Tag>}
              {mission.shareable && <Tag tone="neutral">可共享</Tag>}
              {mission.onceOnly && <Tag tone="neutral">仅一次</Tag>}
            </div>
            <div className="mission-sheet-reward">
              <div>
                <span>任务报酬</span>
                <b>{fmtMissionReward(mission.rewardMin, mission.rewardMax)} <small>{mission.currency}</small></b>
              </div>
            </div>
            <h3 className="sheet-section-title">任务简报</h3>
            <p className="mission-sheet-desc">{mission.description || "暂无任务描述。"}</p>
            <h3 className="sheet-section-title">合同信息</h3>
            <div className="sheet-info-grid">
              <div><span>任务发布者</span><b>{mission.giver || "—"}</b></div>
              <div><span>阵营</span><b>{mission.faction || "—"}</b></div>
              <div><span>预计时长</span><b>{mission.timeMinutes ? `${mission.timeMinutes} 分钟` : "未标明"}</b></div>
              <div><span>单局人数</span><b>{mission.maxPlayers > 0 ? `${mission.maxPlayers} 人` : "未标明"}</b></div>
              <div><span>星系</span><b>{mission.systems.length > 0 ? mission.systems.join("、") : "未标明"}</b></div>
              <div><span>合法性</span><b>{mission.illegal ? "非法" : "合法"}</b></div>
            </div>
            {mission.webUrl && (
              <a href={mission.webUrl.replace("/api/", "/")} target="_blank" rel="noreferrer noopener" className="btn btn-secondary btn-block sheet-link-btn">
                在 Star Citizen Wiki 查看任务 <ExternalLink size={15} aria-hidden="true" />
              </a>
            )}
          </>
        )}
      </BottomSheet>
    </div>
  );
}
