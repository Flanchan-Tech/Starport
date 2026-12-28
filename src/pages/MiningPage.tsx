import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ChevronRight, ExternalLink, Gauge, Info, Settings, Sparkles, XCircle } from "lucide-react";
import { useData } from "../data";
import { TopBar } from "../components/TopBar";
import { PageIntro, Switch, Tag } from "../components/Ui";
import { classNames, fmtInt, fmtNum } from "../lib/format";
import {
  calcMining,
  DEFAULT_MINING_TARGET,
  MINING_PRESETS,
  miningMaxMassAtResistance,
  solveMining,
  type MiningConfig,
  type MiningResult,
  type MiningSort,
  type MiningTarget,
} from "../lib/mining";
import type { MiningData } from "../types";

const SORTS: { id: MiningSort; label: string }[] = [
  { id: "balanced", label: "综合均衡" },
  { id: "max", label: "最大可破质量" },
  { id: "cost", label: "最低造价" },
];

function findLaser(data: MiningData, name: RegExp): number {
  return (data.lasers.find((laser) => name.test(laser.name)) ?? data.lasers[0]).id;
}

function preferredModule(data: MiningData, name: string): number | null {
  return data.modules.find((module) => module.name === name)?.id ?? null;
}

function initialSlots(data: MiningData): (number | null)[] {
  const laser = data.lasers.find((item) => item.id === findLaser(data, /Helix I /)) ?? data.lasers[0];
  const first = preferredModule(data, "Rieger-C3 Module");
  const second = preferredModule(data, "Focus III Module");
  return Array.from({ length: laser.slots }, (_, index) => (index === 0 ? first : index === 1 ? second : null));
}

function money(value: number, known: boolean): string {
  return `${known ? "" : "≥"}${fmtInt(value)} aUEC`;
}

function MiningChart({
  current,
  best,
  target,
}: {
  current: MiningResult;
  best: MiningResult;
  target: MiningTarget;
}) {
  const width = 330;
  const height = 170;
  const left = 38;
  const top = 12;
  const right = 10;
  const bottom = 28;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const yMax = Math.max(
    1,
    Math.ceil(
      Math.max(
        target.mass * 1.35,
        miningMaxMassAtResistance(current, 0),
        miningMaxMassAtResistance(best, 0),
        target.mass,
        1000,
      ) / 1000,
    ) * 1000,
  );
  const samples = Array.from({ length: 17 }, (_, index) => index * 5);
  const points = (result: MiningResult): string =>
    samples
      .map((resistance) => {
        const mass = Math.min(yMax, miningMaxMassAtResistance(result, resistance));
        const x = left + (resistance / 80) * plotW;
        const y = top + plotH - (mass / yMax) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  const xFor = (resistance: number): number => left + (Math.min(80, Math.max(0, resistance)) / 80) * plotW;
  const yFor = (mass: number): number => top + plotH - (Math.min(yMax, Math.max(0, mass)) / yMax) * plotH;
  const targetX = xFor(target.resistance);
  const targetY = yFor(target.mass);
  const ticks = [0, 20, 40, 60, 80];

  return (
    <div className="mining-chart-wrap">
      <svg
        className="mining-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="可破质量随岩石抗性变化的曲线"
      >
        <line x1={left} y1={top} x2={left} y2={top + plotH} className="mining-chart-axis" />
        <line x1={left} y1={top + plotH} x2={left + plotW} y2={top + plotH} className="mining-chart-axis" />
        {[0, 0.5, 1].map((fraction) => (
          <g key={fraction}>
            <line
              x1={left}
              x2={left + plotW}
              y1={top + plotH - fraction * plotH}
              y2={top + plotH - fraction * plotH}
              className="mining-chart-grid"
            />
            <text x={left - 5} y={top + plotH - fraction * plotH + 3} textAnchor="end" className="mining-chart-label">
              {fmtInt(yMax * fraction)}
            </text>
          </g>
        ))}
        {ticks.map((tick) => (
          <text
            key={tick}
            x={left + (tick / 80) * plotW}
            y={top + plotH + 15}
            textAnchor="middle"
            className="mining-chart-label"
          >
            {tick}%
          </text>
        ))}
        <line
          x1={left}
          x2={left + plotW}
          y1={targetY}
          y2={targetY}
          className="mining-chart-target-line"
        />
        <polyline points={points(current)} fill="none" className="mining-chart-line current" />
        <polyline points={points(best)} fill="none" className="mining-chart-line best" />
        <circle cx={targetX} cy={targetY} r={3.5} className="mining-chart-target-dot" />
        <text x={left} y={height - 4} className="mining-chart-axis-title">抗性</text>
        <text x={left + plotW} y={height - 4} textAnchor="end" className="mining-chart-axis-title">可破质量 kg</text>
      </svg>
      <div className="mining-chart-legend">
        <span><i className="legend-line current" aria-hidden="true" />当前配装</span>
        <span><i className="legend-line best" aria-hidden="true" />推荐 #1</span>
        <span><i className="legend-dot" aria-hidden="true" />目标岩石</span>
      </div>
    </div>
  );
}

export function MiningPage() {
  const data = useData();
  const [target, setTarget] = useState<MiningTarget>(DEFAULT_MINING_TARGET);
  const [laserId, setLaserId] = useState(() => findLaser(data.mining, /Helix I /));
  const [moduleSlots, setModuleSlots] = useState<(number | null)[]>(() => initialSlots(data.mining));
  const [gadgetId, setGadgetId] = useState<number | null>(null);
  const [allowActive, setAllowActive] = useState(false);
  const [allowGadget, setAllowGadget] = useState(true);
  const [sort, setSort] = useState<MiningSort>("balanced");

  const laser = data.mining.lasers.find((item) => item.id === laserId) ?? data.mining.lasers[0];
  const config: MiningConfig = {
    laserId: laser.id,
    moduleIds: moduleSlots.filter((id): id is number => id !== null),
    gadgetId,
  };
  const current = useMemo(
    () => calcMining(data.mining, config, target),
    [data.mining, laser.id, moduleSlots, gadgetId, target],
  );
  const solver = useMemo(
    () => solveMining(data.mining, target, { allowActive, allowGadget, sort }, 32),
    [data.mining, target, allowActive, allowGadget, sort],
  );
  if (!current) return null;
  const best = solver[0] ?? current;

  const updateTarget = (field: keyof MiningTarget, raw: string) => {
    setTarget((previous) => ({ ...previous, [field]: Math.max(0, Number(raw) || 0) }));
  };
  const selectLaser = (value: string) => {
    const next = data.mining.lasers.find((item) => item.id === Number(value));
    if (!next) return;
    setLaserId(next.id);
    setModuleSlots((previous) => Array.from({ length: next.slots }, (_, index) => previous[index] ?? null));
  };
  const setSlot = (index: number, value: string) => {
    setModuleSlots((previous) => {
      const next = Array.from({ length: laser.slots }, (_, slot) => previous[slot] ?? null);
      next[index] = value ? Number(value) : null;
      return next;
    });
  };
  const applyResult = (result: MiningResult) => {
    setLaserId(result.laser.id);
    setModuleSlots(
      Array.from({ length: result.laser.slots }, (_, index) => result.modules[index]?.id ?? null),
    );
    setGadgetId(result.gadget?.id ?? null);
  };
  const costLabel = money(current.cost, current.costKnown);
  const verdictTitle = !current.rangeOk ? "超出最大射程" : current.feasible ? "可破岩" : "无法破岩";
  const verdictText = !current.rangeOk
    ? `目标距离 ${fmtInt(target.distance)} m 超过激光最大射程 ${fmtInt(laser.maxRange)} m`
    : `有效功率 / 破岩阈值 ${fmtInt(current.effectivePower)} / ${fmtInt(current.threshold)} W`;
  const pulseLabel = current.feasible ? `功率余量 +${fmtInt(Math.max(0, (current.ratio - 1) * 100))}%` : `功率余量 ${fmtInt(current.ratio * 100)}%`;

  return (
    <div className="page mining-page">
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
          eyebrow="11 / MINING SOLVER"
          title="采矿激光求解"
          description="输入目标岩石，手动配装激光头、模块与采矿装置，或让求解器在 17 款激光、29 款模块和 6 款装置中找最优组合。"
          aside={
            <span className="intro-count">
              {data.mining.lasers.length}
              <small>LASERS</small>
            </span>
          }
        />

        <div className="mining-layout">
          <div className="mining-column">
            <section className="mining-panel glass" aria-label="目标岩石参数">
              <div className="mining-panel-head">
                <div>
                  <div className="eyebrow">TARGET ROCK</div>
                  <h2>目标岩石参数</h2>
                </div>
                <Gauge size={18} aria-hidden="true" />
              </div>
              <div className="mining-presets">
                {MINING_PRESETS.map((preset) => {
                  const active = target.mass === preset.mass && target.resistance === preset.resistance;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      className={classNames("chip", active && "active")}
                      onClick={() => setTarget((previous) => ({ ...previous, mass: preset.mass, resistance: preset.resistance }))}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="mining-fields">
                <label className="mining-field">
                  <span>岩石质量 (kg)</span>
                  <input type="number" min={1} step={100} value={target.mass} aria-label="岩石质量 (kg)" onChange={(event) => updateTarget("mass", event.target.value)} />
                </label>
                <label className="mining-field">
                  <span>岩石抗性 (%)</span>
                  <input type="number" min={0} max={100} step={1} value={target.resistance} aria-label="岩石抗性 (%)" onChange={(event) => updateTarget("resistance", event.target.value)} />
                </label>
                <label className="mining-field">
                  <span>不稳定性</span>
                  <input type="number" min={0} max={100} step={1} value={target.instability} aria-label="不稳定性" onChange={(event) => updateTarget("instability", event.target.value)} />
                </label>
                <label className="mining-field">
                  <span>距离 (m)</span>
                  <input type="number" min={0} max={1000} step={1} value={target.distance} aria-label="距离 (m)" onChange={(event) => updateTarget("distance", event.target.value)} />
                </label>
              </div>
            </section>

            <section className="mining-panel glass" aria-label="手动激光与模块配装">
              <div className="mining-panel-head">
                <div>
                  <div className="eyebrow">MANUAL FIT</div>
                  <h2>手动激光与模块配装</h2>
                </div>
                <Tag tone="neutral">1×S{laser.size || 0}</Tag>
              </div>
              <label className="mining-field">
                <span>激光头</span>
                <select value={laser.id} onChange={(event) => selectLaser(event.target.value)} aria-label="激光头">
                  {data.mining.lasers.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name} · {fmtInt(item.power)} W · {item.slots} 槽
                    </option>
                  ))}
                </select>
              </label>
              <div className="mining-laser-spec">
                <span>{laser.manufacturer}</span>
                <span>{fmtInt(laser.power)} W</span>
                <span>{fmtInt(laser.optimalRange)}–{fmtInt(laser.maxRange)} m</span>
                <span>{laser.slots} 模块槽</span>
              </div>
              <div className="mining-fields">
                {Array.from({ length: laser.slots }, (_, index) => (
                  <label className="mining-field" key={`slot-${index}`}>
                    <span>模块槽 {index + 1}</span>
                    <select value={moduleSlots[index] ?? ""} onChange={(event) => setSlot(index, event.target.value)} aria-label={`模块槽 ${index + 1}`}>
                      <option value="">无模块</option>
                      {data.mining.modules.map((module) => (
                        <option value={module.id} key={module.id}>
                          {module.name}{module.active ? " · 主动" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label className="mining-field">
                  <span>采矿装置</span>
                  <select value={gadgetId ?? ""} onChange={(event) => setGadgetId(event.target.value ? Number(event.target.value) : null)} aria-label="采矿装置">
                    <option value="">不使用装置</option>
                    {data.mining.gadgets.map((gadget) => (
                      <option value={gadget.id} key={gadget.id}>{gadget.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              {laser.slots === 0 && <p className="mining-hint">这款激光头没有模块槽位；请直接调整模块或更换激光头。</p>}
            </section>
          </div>

          <div className="mining-column mining-results-column">
            <section className={classNames("mining-verdict glass", current.feasible ? "ok" : "bad")} aria-live="polite">
              <div className="mining-verdict-icon">
                {current.feasible ? <CheckCircle2 size={22} aria-hidden="true" /> : <XCircle size={22} aria-hidden="true" />}
              </div>
              <div className="mining-verdict-text">
                <div className="eyebrow">BREAKABILITY</div>
                <h2>{verdictTitle}</h2>
                <p>{verdictText}</p>
              </div>
              <span className="mining-verdict-ratio">{pulseLabel}</span>
            </section>

            <div className="mining-metrics">
              <div className="mining-metric">
                <small>最大可破质量</small>
                <b>{fmtInt(current.maxMass)} <em>kg</em></b>
                <span>{current.rangeOk ? "当前配装" : "超出射程"}</span>
              </div>
              <div className="mining-metric">
                <small>修正后抗性</small>
                <b>{fmtNum(current.resistance * 100, 1)}<em>%</em></b>
                <span>原始 {fmtNum(target.resistance, 0)}%</span>
              </div>
              <div className="mining-metric">
                <small>修正后不稳定性</small>
                <b>{fmtNum(current.instability, 1)}</b>
                <span>原始 {fmtNum(target.instability, 0)}</span>
              </div>
              <div className="mining-metric">
                <small>绿区窗口倍率</small>
                <b>×{fmtNum(current.window, 2)}</b>
                <span>模块 / 装置修正</span>
              </div>
              <div className="mining-metric">
                <small>总造价参考</small>
                <b className="mining-cost">{costLabel}</b>
                <span>{current.modules.length + (current.gadget ? 1 : 0) + 1} 件装备</span>
              </div>
              <div className="mining-metric">
                <small>有效功率 / 阈值</small>
                <b>{fmtInt(current.effectivePower)} <em>W</em></b>
                <span>阈值 {fmtInt(current.threshold)} W</span>
              </div>
            </div>

            <section className="mining-panel glass" aria-label="可破质量曲线">
              <div className="mining-panel-head">
                <div>
                  <div className="eyebrow">BREAKABILITY CHART</div>
                  <h2>可破质量曲线</h2>
                </div>
                <span className="mining-chart-note">目标岩石 {fmtInt(target.mass)} kg / {fmtNum(target.resistance, 0)}%</span>
              </div>
              <MiningChart current={current} best={best} target={target} />
            </section>
          </div>
        </div>

        <section className="mining-panel glass mining-solver" aria-label="自动求解最优配装">
          <div className="mining-solver-head">
            <div>
              <div className="eyebrow">SOLVER</div>
              <h2>自动求解最优配装</h2>
              <p>在当前的岩石目标下，遍历单激光头、可用模块槽与可选采矿装置；主动模块按其短时生效值计入。</p>
            </div>
            <Sparkles size={19} aria-hidden="true" />
          </div>
          <div className="mining-solver-options">
            <label className="trade-toggle">
              <Switch checked={allowActive} onChange={setAllowActive} label="允许主动消耗模块" />
              <span><b>允许主动消耗模块</b><small>Active 模块只在短时内生效</small></span>
            </label>
            <label className="trade-toggle">
              <Switch checked={allowGadget} onChange={setAllowGadget} label="允许采矿装置" />
              <span><b>允许采矿装置</b><small>每个方案最多 1 个</small></span>
            </label>
            <label className="mining-sort">
              <span>排序</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as MiningSort)} aria-label="求解排序">
                {SORTS.map((option) => (
                  <option value={option.id} key={option.id}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="mining-solver-list">
            {solver.slice(0, 10).map((result, index) => {
              const resultConfig = `${result.laser.id}:${result.modules.map((module) => module.id).join(",")}:${result.gadget?.id ?? "none"}`;
              const isCurrent = resultConfig === `${laser.id}:${moduleSlots.filter((id) => id !== null).join(",")}:${gadgetId ?? "none"}`;
              return (
                <button
                  type="button"
                  className={classNames("mining-solution", isCurrent && "active")}
                  key={resultConfig}
                  onClick={() => applyResult(result)}
                  aria-label={`应用方案：${result.laser.name}`}
                >
                  <span className="mining-solution-rank">#{index + 1}</span>
                  <span className="mining-solution-main">
                    <b>{result.laser.name}</b>
                    <small>
                      {result.modules.length > 0 ? result.modules.map((module) => module.name).join(" + ") : "无模块"}
                      {result.gadget ? ` + ${result.gadget.name}` : ""}
                    </small>
                  </span>
                  <span className="mining-solution-nums">
                    <b>{fmtInt(result.maxMass)} kg</b>
                    <small>{result.feasible ? "可破岩" : "不足"} · {money(result.cost, result.costKnown)}</small>
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>

        <div className="mining-footnote glass">
          <div>
            <Info size={16} aria-hidden="true" />
            <span>
              破岩采用社区线性模型：P_eff = P_base × (1 − R_eff)，最大可破质量 = 5 × P_eff；模块、激光头与装置的抗性/功率/不稳定性和绿区修正分别按乘数叠加。它不是 CIG 官方公式，窄余量结果请以游戏内为准。
            </span>
          </div>
          <a href="https://api.star-citizen.wiki/api/items" target="_blank" rel="noreferrer noopener">
            数据来源：Star Citizen Wiki API / UEX
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
