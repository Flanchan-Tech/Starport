import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Copy, ExternalLink, Hammer, Minus, Plus, Search, Settings, X } from "lucide-react";
import { useData } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { useToast } from "../context/ToastContext";
import { TopBar } from "../components/TopBar";
import { BottomSheet } from "../components/BottomSheet";
import { EmptyState, PageIntro, Tag } from "../components/Ui";
import { copyText } from "../lib/clipboard";
import {
  evaluateCraft,
  groupQualityMin,
  initialGroupQualities,
  maxThreshold,
  qualityDirection,
  uniformGroupQualities,
  type CraftStatValue,
} from "../lib/crafting";
import { classNames, fmtDuration, fmtInt, fmtNum } from "../lib/format";
import type { Blueprint, BlueprintCraftGroup } from "../types";

type CraftCategory = "all" | "fps" | "armor" | "ship" | "component" | "other";

const CRAFT_CATEGORIES: { id: CraftCategory; label: string }[] = [
  { id: "all", label: "全部类别" },
  { id: "fps", label: "个人武器" },
  { id: "armor", label: "护甲" },
  { id: "ship", label: "舰船武器" },
  { id: "component", label: "舰船组件" },
  { id: "other", label: "其他" },
];

const COMPONENT_TYPES = new Set([
  "Power Plant",
  "Cooler",
  "Shield",
  "Radar",
  "Quantum Drive",
  "Docking Collar",
  "Tractor Beam",
  "Salvage Modifier",
  "Mining Modifier",
]);

function craftCategory(typeLabel: string): Exclude<CraftCategory, "all"> {
  if (typeLabel === "FPS Weapon") return "fps";
  if (typeLabel === "Weapon Gun") return "ship";
  if (typeLabel.includes("Armor") || typeLabel === "Undersuit (Armor)") return "armor";
  if (COMPONENT_TYPES.has(typeLabel)) return "component";
  return "other";
}

function signedPercent(factor: number): string {
  const percent = (factor - 1) * 100;
  if (Math.abs(percent) < 0.05) return "0.0%";
  return `${percent > 0 ? "+" : ""}${fmtNum(percent, 1)}%`;
}

function statValue(stat: CraftStatValue, value: number | null): string {
  if (value === null) return "—";
  if (stat.unit === "%") return `${fmtNum(value * 100, 1)}%`;
  if (stat.unit === "RPM") return `${fmtNum(value, 0)} RPM`;
  if (stat.unit === "DPS") return `${fmtNum(value, 1)} DPS`;
  return `${fmtNum(value, 1)}${stat.unit ? ` ${stat.unit}` : ""}`;
}

function formatScu(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value);
}

function materialAmount(group: BlueprintCraftGroup, batch: number): string {
  const { material } = group;
  if (typeof material.scu === "number") {
    return `${formatScu(material.scu)} SCU × ${batch} = ${formatScu(material.scu * batch)} SCU`;
  }
  if (typeof material.qty === "number") {
    return `${fmtInt(material.qty)} 个 × ${batch} = ${fmtInt(material.qty * batch)} 个`;
  }
  return "—";
}

function allIngredients(blueprint: Blueprint) {
  return blueprint.ingredients.length === 0 ? (
    <p className="sheet-empty">暂无配方材料数据。</p>
  ) : (
    <div className="ingredient-list">
      {blueprint.ingredients.map((ing, index) => (
        <div className="ingredient-row" key={`${ing.name}-${index}`}>
          <span className="ingredient-dot" aria-hidden="true" />
          <span className="ingredient-name">{ing.name}</span>
          <span className="ingredient-kind">{ing.kind === "resource" ? "资源" : "物品"}</span>
          <b>{ing.scu !== null && ing.scu !== undefined ? `${ing.scu} SCU` : `${ing.qty ?? "—"} 个`}</b>
        </div>
      ))}
    </div>
  );
}

export function CraftPage() {
  const data = useData();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const blueprintId = params.get("blueprint");
  const blueprint = blueprintId ? data.blueprints.find((item) => item.id === blueprintId) : undefined;
  const recipe = blueprint ? data.blueprintCrafting.recipes[blueprint.id] : undefined;
  const [qualities, setQualities] = useState<Record<string, number>>({});
  const [batch, setBatch] = useState(1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CraftCategory>("all");

  useEffect(() => {
    const next = blueprint ? data.blueprintCrafting.recipes[blueprint.id] : undefined;
    setQualities(next && !next.complex ? initialGroupQualities(next) : {});
    setBatch(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blueprintId]);

  useEffect(() => {
    if (!blueprint) setPickerOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blueprintId]);

  const groups = recipe?.groups ?? [];
  const evaluation = useMemo(
    () => (recipe && !recipe.complex ? evaluateCraft(recipe, qualities) : null),
    [recipe, qualities],
  );
  const supportedCount = data.blueprintCrafting.meta.supportedCount;

  const filteredBlueprints = useMemo(() => {
    const q = normalizeChineseQuery(query.trim()).toLowerCase();
    return data.blueprints.filter((candidate) => {
      if (category !== "all" && craftCategory(candidate.typeLabel) !== category) return false;
      if (!q) return true;
      const haystack = `${candidate.name} ${candidate.typeLabel} ${candidate.ingredients.map((item) => item.name).join(" ")} ${gameZh(candidate.name)} ${candidate.ingredients.map((item) => gameZh(item.name)).join(" ")}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [data.blueprints, query, category]);

  const chooseBlueprint = (id: string) => {
    setPickerOpen(false);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("blueprint", id);
        return next;
      },
      { replace: false },
    );
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const applyQuality = (value: number) => {
    if (!recipe) return;
    setQualities(uniformGroupQualities(recipe, value));
  };

  const presetActive = (value: number): boolean => {
    if (!recipe || groups.length === 0) return false;
    const target = uniformGroupQualities(recipe, value);
    return groups.every((group) => (qualities[group.key] ?? target[group.key]) === target[group.key]);
  };

  const copyPlan = async () => {
    if (!blueprint || !recipe || !evaluation) return;
    const lines = [
      `${blueprint.name} × ${batch}`,
      ...groups.map((group, index) => {
        const quality = qualities[group.key] ?? initialGroupQualities(recipe)[group.key] ?? 500;
        return `${index + 1}. ${group.name} · ${group.material.name} ${materialAmount(group, batch)} · Q${quality}`;
      }),
      "",
      `综合品质 Q${Math.round(evaluation.weightedQuality)} · 总耗时 ${fmtDuration(blueprint.craftSeconds * batch)}`,
    ];
    const copied = await copyText(lines.join("\n"));
    toast(copied ? "材料与品质清单已复制" : "复制失败，请长按选择文本", copied ? "ok" : "info");
  };

  const openPicker = () => {
    setQuery("");
    setCategory("all");
    setPickerOpen(true);
  };

  return (
    <div className="page craft-page">
      <TopBar
        back
        title="蓝图制造台"
        right={
          <Link to="/settings" className="icon-btn" aria-label="设置">
            <Settings size={19} aria-hidden="true" />
          </Link>
        }
      />
      <div className="page-pad">
        <PageIntro
          eyebrow="07 / FABRICATOR"
          title="蓝图制造台"
          description="调整蓝图每个槽位的原材料品质，查看成品综合品质与属性加成；批量制造会同步汇总材料用量与耗时。"
          aside={
            <span className="intro-count">
              {fmtInt(supportedCount)}
              <small>QUALITY BLUEPRINTS</small>
            </span>
          }
        />

        {!blueprint ? (
          <EmptyState
            icon={<Hammer size={28} aria-hidden="true" />}
            title={blueprintId ? "没有找到这张蓝图" : "选择一张蓝图开始模拟"}
            text="从资料库选择一张蓝图，设置每个槽位的材料品质，查看品质会怎样改变成品属性。"
            action={
              <button type="button" className="btn btn-primary" onClick={openPicker}>
                <Hammer size={16} aria-hidden="true" />
                选择蓝图
              </button>
            }
          />
        ) : (
          <>
            <section className="craft-hero glass" aria-label="蓝图">
              <div className="craft-hero-main">
                <div className="eyebrow">
                  <span className="eyebrow-index">01</span>
                  <span>BLUEPRINT</span>
                </div>
                <h2 className="craft-title">{blueprint.name}</h2>
                <div className="detail-tags">
                  {blueprint.typeLabel && <Tag tone="neutral">{blueprint.typeLabel}</Tag>}
                  <Tag tone="accent">{blueprint.ingredientCount} 种材料</Tag>
                  {blueprint.defaultAvailable ? <Tag tone="good">默认可用</Tag> : <Tag tone="warn">需要解锁</Tag>}
                  <Tag tone="neutral">{blueprint.craftLabel || fmtDuration(blueprint.craftSeconds)}</Tag>
                </div>
              </div>
              <div className="craft-hero-actions">
                <button type="button" className="btn btn-secondary craft-switch" onClick={openPicker}>
                  <Hammer size={16} aria-hidden="true" />
                  更换蓝图
                </button>
              </div>
            </section>

            {!recipe ? (
              <section className="craft-card glass" aria-label="蓝图品质数据">
                <p className="sheet-empty">这张蓝图还没有可用的品质数据，暂时只能查看基础材料。</p>
                {allIngredients(blueprint)}
              </section>
            ) : recipe.complex ? (
              <section className="craft-card glass" aria-label="组合槽位说明">
                <div className="section-head compact">
                  <div className="section-head-text">
                    <div className="eyebrow">
                      <span className="eyebrow-index">02</span>
                      <span>ASPECTS</span>
                    </div>
                    <h2 className="section-title">组合槽位暂不支持品质模拟</h2>
                  </div>
                </div>
                <p className="sheet-hint">
                  这张蓝图包含可选的组合槽位（ASPECTS）。当前数据源把它拆成多个可选子槽，无法可靠映射成单一品质曲线；基础材料清单仍可查看，品质模拟将在后续版本补齐。
                </p>
                {allIngredients(blueprint)}
              </section>
            ) : (
              <>
                <section className="craft-card glass" aria-label="品质与批量">
                  <div className="section-head compact">
                    <div className="section-head-text">
                      <div className="eyebrow">
                        <span className="eyebrow-index">02</span>
                        <span>QUALITY</span>
                      </div>
                      <h2 className="section-title">品质与批量</h2>
                    </div>
                    <span className="section-side">Q500 中性</span>
                  </div>

                  {evaluation && (
                    <>
                      <div className="craft-quality-grid">
                        <div className="craft-overall">
                          <span className="craft-quality-label">成品综合品质（估算）</span>
                          <b>Q{Math.round(evaluation.weightedQuality)}</b>
                          <small>
                            槽位品质 Q{Math.round(evaluation.qualityMin)} – Q{Math.round(evaluation.qualityMax)}
                          </small>
                        </div>
                        <div className="craft-batch">
                          <span className="craft-quality-label">批量数量</span>
                          <div className="craft-batch-row">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setBatch((value) => Math.max(1, value - 1))}
                              disabled={batch <= 1}
                              aria-label="减少批量"
                            >
                              <Minus size={17} aria-hidden="true" />
                            </button>
                            <b>{batch}</b>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setBatch((value) => Math.min(99, value + 1))}
                              disabled={batch >= 99}
                              aria-label="增加批量"
                            >
                              <Plus size={17} aria-hidden="true" />
                            </button>
                          </div>
                          <small>总耗时 {fmtDuration(blueprint.craftSeconds * batch)}</small>
                        </div>
                      </div>
                      <div
                        className="craft-meter"
                        role="img"
                        aria-label={`成品综合品质 Q${Math.round(evaluation.weightedQuality)}，Q500 为中性`}
                      >
                        <span style={{ width: `${Math.max(0, Math.min(100, evaluation.weightedQuality / 10))}%` }} />
                        <i aria-hidden="true" />
                      </div>
                      <div className="craft-meter-scale" aria-hidden="true">
                        <span>Q0</span>
                        <span>Q500</span>
                        <span>Q1000</span>
                      </div>

                      <div className="craft-preset-row">
                        <span className="craft-quality-label">统一品质</span>
                        <div className="craft-presets" role="group" aria-label="统一设置所有槽位品质">
                          {[0, 500, 750, 900, 1000].map((value) => (
                            <button
                              key={value}
                              type="button"
                              className={classNames("craft-preset-chip", presetActive(value) && "active")}
                              onClick={() => applyQuality(value)}
                            >
                              {value}
                            </button>
                          ))}
                          <button
                            type="button"
                            className={classNames("craft-preset-chip", presetActive(maxThreshold(recipe)) && "active")}
                            onClick={() => applyQuality(maxThreshold(recipe))}
                          >
                            最高门槛
                          </button>
                        </div>
                      </div>
                      <p className="sheet-hint craft-hint">
                        综合品质按各槽位的材料消耗量加权平均；某项属性受多个槽位影响时，各槽位倍率相乘。同一槽位混合不同品质的材料时，先按用量加权平均：
                        Σ(数量 × 品质) ÷ Σ数量。500 为中性，低于门槛的槽位会被抬到最低门槛。
                      </p>
                    </>
                  )}
                </section>

                {evaluation && (
                  <section className="craft-card glass" aria-label="属性预览">
                    <div className="section-head compact">
                      <div className="section-head-text">
                        <div className="eyebrow">
                          <span className="eyebrow-index">03</span>
                          <span>MODIFIERS</span>
                        </div>
                        <h2 className="section-title">属性预览</h2>
                      </div>
                      <span className="section-side">品质加成对比</span>
                    </div>

                    {evaluation.stats.length === 0 ? (
                      <p className="sheet-empty">这张蓝图没有受原材料品质影响的属性。</p>
                    ) : (
                      <div className="craft-stat-list">
                        {evaluation.stats.map((stat) => {
                          if (stat.additiveOnly) {
                            return (
                              <div className="craft-stat craft-stat-additive" key={stat.key}>
                                <div className="craft-stat-head">
                                  <span>{stat.label}</span>
                                  <b className="craft-delta neutral">段位</b>
                                </div>
                                <p>该属性按品质段位增减；当前数据源未提供具体增减量，因此未计入模拟。</p>
                              </div>
                            );
                          }
                          const direction = qualityDirection(stat.better, stat.factor);
                          const unknownBase = stat.base === null;
                          return (
                            <div className="craft-stat" key={stat.key}>
                              <div className="craft-stat-head">
                                <span>{stat.label}</span>
                                <b className={classNames("craft-delta", direction)}>{signedPercent(stat.factor)}</b>
                              </div>
                              <div className="craft-stat-flow">
                                <span className="craft-base">{unknownBase ? "基准未映射" : statValue(stat, stat.base)}</span>
                                <ChevronRight size={14} aria-hidden="true" />
                                <strong>{unknownBase ? `×${fmtNum(stat.factor, 3)}` : statValue(stat, stat.result)}</strong>
                                <em>
                                  区间 {signedPercent(stat.factorMin)} ~ {signedPercent(stat.factorMax)}
                                </em>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                <section className="craft-card glass" aria-label="原料与品质">
                  <div className="section-head compact">
                    <div className="section-head-text">
                      <div className="eyebrow">
                        <span className="eyebrow-index">04</span>
                        <span>MATERIALS</span>
                      </div>
                      <h2 className="section-title">原料与品质</h2>
                    </div>
                    <span className="section-side">
                      {groups.length} 槽 · 批量 ×{batch}
                    </span>
                  </div>

                  <div className="craft-slot-list">
                    {groups.map((group) => {
                      const quality = qualities[group.key] ?? initialGroupQualities(recipe)[group.key] ?? 500;
                      const minQuality = groupQualityMin(group);
                      return (
                        <div className="craft-slot" key={group.key}>
                          <div className="craft-slot-head">
                            <div className="craft-slot-title">
                              <span>{group.name}</span>
                              <b>{group.material.name}</b>
                            </div>
                            <em>{materialAmount(group, batch)}</em>
                          </div>
                          <div className="craft-slot-meta">
                            <span>{group.material.kind === "resource" ? "资源" : "物品"}</span>
                            {minQuality > 0 && <span className="craft-floor">最低门槛 Q{minQuality}</span>}
                            <span className="craft-slot-q">Q{quality}</span>
                          </div>
                          <input
                            className="range"
                            type="range"
                            min={minQuality}
                            max={1000}
                            step={1}
                            value={quality}
                            onChange={(event) => {
                              const next = Number(event.target.value);
                              setQualities((prev) => ({ ...prev, [group.key]: next }));
                            }}
                            style={{ "--fill": `${Math.min(100, Math.max(0, (quality / 1000) * 100))}%` } as CSSProperties}
                            aria-label={`${group.material.name} 品质`}
                          />
                          <div className="range-ends" aria-hidden="true">
                            <span>Q{minQuality}</span>
                            <span>Q1000</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button type="button" className="btn btn-secondary btn-block craft-copy-btn" onClick={copyPlan}>
                    <Copy size={16} aria-hidden="true" />
                    复制材料与品质清单
                  </button>
                  <p className="sheet-hint">
                    每个槽位对应一组属性曲线。拖动原料品质时，成品只看对应属性的变化；批量数量按
                    <b> ×{batch}</b> 汇总材料用量与制造耗时，不会改变品质曲线。
                  </p>
                </section>
              </>
            )}

            <p className="craft-source">
              品质数据来自 Star Citizen Wiki API（{data.blueprintCrafting.meta.gameVersion || "当前快照"}）；规则为社区对游戏数据的拆解：Q500
              中性、属性倍率相乘、同槽混装按用量加权。综合品质是规划估算，实际结果以游戏内制造机为准。
              {blueprint.webUrl && (
                <>
                  {" "}
                  <a href={blueprint.webUrl.replace("/api/", "/")} target="_blank" rel="noreferrer noopener">
                    在 Wiki 查看蓝图 <ExternalLink size={12} aria-hidden="true" />
                  </a>
                </>
              )}
            </p>
          </>
        )}
      </div>

      <BottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="选择蓝图"
        subtitle={`${fmtInt(data.blueprints.length)} 张蓝图 · ${fmtInt(supportedCount)} 张支持品质模拟`}
      >
        <p className="sheet-hint">
          品质模拟覆盖 {fmtInt(supportedCount)} 张蓝图；包含组合槽位的蓝图会先显示原始材料清单。选好后可在页面里拖动每个槽位的原料品质。
        </p>
        <div className="search-box sheet-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索蓝图名称、类型或材料"
            aria-label="搜索蓝图"
          />
          {query && (
            <button type="button" className="clear-btn" onClick={() => setQuery("")} aria-label="清空搜索">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="chip-scroll sheet-chips" aria-label="按蓝图类别筛选">
          {CRAFT_CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={classNames("chip", category === item.id && "active")}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="sheet-hint">
          {query || category !== "all"
            ? `找到 ${fmtInt(filteredBlueprints.length)} 张蓝图${filteredBlueprints.length > 60 ? "，显示前 60 张" : ""}`
            : `共 ${fmtInt(filteredBlueprints.length)} 张蓝图，显示前 60 张`}
        </p>
        <div className="option-list">
          {filteredBlueprints.slice(0, 60).map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              className="option-row craft-pick-row"
              onClick={() => chooseBlueprint(candidate.id)}
            >
              <span className="option-mark">
                <Hammer size={18} aria-hidden="true" />
              </span>
              <span className="option-main">
                <b>{candidate.name}</b>
                <small>
                  {candidate.typeLabel || candidate.type} · {candidate.ingredientCount} 种材料 ·{" "}
                  {candidate.craftLabel || fmtDuration(candidate.craftSeconds)}
                </small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ))}
          {filteredBlueprints.length === 0 && <p className="sheet-empty">没有匹配的蓝图，换个关键词或类别试试。</p>}
        </div>
      </BottomSheet>
    </div>
  );
}
