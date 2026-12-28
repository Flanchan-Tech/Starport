import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Copy, ExternalLink, Info, SearchX, Settings, Ship, SlidersHorizontal } from "lucide-react";
import { useData } from "../data";
import { useToast } from "../context/ToastContext";
import { TopBar } from "../components/TopBar";
import { EmptyState, PageIntro, Switch, Tag } from "../components/Ui";
import { copyText } from "../lib/clipboard";
import { fmtInt } from "../lib/format";
import { planTradeRoutes, tradeTerminalLabel, type TradeParams, type TradeRoutePlan } from "../lib/trade";

const STOP_OPTIONS = [2, 3];

function routePath(route: TradeRoutePlan): string {
  const first = tradeTerminalLabel(route.legs[0].from);
  return [first, ...route.legs.map((leg) => tradeTerminalLabel(leg.to))].join(" → ");
}

export function TradePage() {
  const data = useData();
  const { toast } = useToast();
  const [startSystem, setStartSystem] = useState("ALL");
  const [shipId, setShipId] = useState("custom");
  const [cargo, setCargo] = useState(696);
  const [budgetInput, setBudgetInput] = useState("");
  const [maxStops, setMaxStops] = useState(3);
  const [roundTrip, setRoundTrip] = useState(true);
  const [safeOnly, setSafeOnly] = useState(true);
  const [autoLoadOnly, setAutoLoadOnly] = useState(false);
  const [ignoreStock, setIgnoreStock] = useState(false);

  const budget = Math.max(0, Math.floor(Number(budgetInput) || 0));
  const cargoShips = useMemo(
    () =>
      data.ships
        .filter((ship) => !ship.isStale && (ship.cargo ?? 0) > 0)
        .sort((a, b) => (b.cargo ?? 0) - (a.cargo ?? 0)),
    [data.ships],
  );
  const systems = useMemo(() => {
    const preferred = ["Stanton", "Nyx", "Pyro"];
    return [...data.trade.systems].sort((a, b) => {
      const ai = preferred.indexOf(a);
      const bi = preferred.indexOf(b);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return a.localeCompare(b);
    });
  }, [data.trade.systems]);

  const params: TradeParams = {
    cargo,
    budget,
    maxStops,
    roundTrip,
    startSystem,
    safeOnly,
    autoLoadOnly,
    ignoreStock,
  };
  const routes = useMemo(() => planTradeRoutes(data.trade, params, 24), [
    data.trade,
    cargo,
    budget,
    maxStops,
    roundTrip,
    startSystem,
    safeOnly,
    autoLoadOnly,
    ignoreStock,
  ]);

  const selectShip = (value: string) => {
    setShipId(value);
    if (value === "custom") return;
    const ship = cargoShips.find((item) => item.id === value);
    if (ship) setCargo(Math.max(1, Math.floor(ship.cargo ?? 0)));
  };

  const copyRoute = async (route: TradeRoutePlan) => {
    const lines = [
      `${route.legs.length} 站${route.roundTrip ? " · 回环" : ""} · ${routePath(route)}`,
      ...route.legs.map((leg, index) => {
        const from = tradeTerminalLabel(leg.from);
        const to = tradeTerminalLabel(leg.to);
        return `#${index + 1} ${from} → ${to} · ${leg.commodity.n} · ${fmtInt(leg.units)} SCU · ${fmtInt(leg.edge.b)} → ${fmtInt(leg.edge.s)} · +${fmtInt(leg.profit)} aUEC`;
      }),
      `总利润 +${fmtInt(route.profit)} aUEC · ${fmtInt(route.distance)} Gm · ${fmtInt(Math.round(route.profitPerGm))} / Gm`,
    ];
    const ok = await copyText(lines.join("\n"));
    toast(ok ? "航线已复制" : "复制失败，请检查系统剪贴板权限", ok ? "ok" : "info");
  };

  const startLabel = startSystem === "ALL" ? "全宇宙" : startSystem;
  const budgetLabel = budget > 0 ? `${fmtInt(budget)} aUEC` : "不限";
  const noRoutes = cargo <= 0 || routes.length === 0;

  return (
    <div className="page trade-page">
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
          eyebrow="10 / TRADE ROUTES"
          title="贸易航线"
          description="按 UEX 的买卖价、库存、需求与终端距离，搜索最多 3 站的多站 / 回环航线；每个航段独立按当前货舱与预算计算利润。"
          aside={
            <span className="intro-count">
              {fmtInt(data.trade.meta.routeCount)}
              <small>ROUTES</small>
            </span>
          }
        />

        <section className="trade-planner glass" aria-label="贸易航线参数">
          <div className="trade-planner-head">
            <div>
              <div className="eyebrow">PLANNER</div>
              <h2>航线条件</h2>
            </div>
            <span className="trade-live-note">
              <span className="trade-live-dot" aria-hidden="true" />
              UEX 快照 · {data.trade.meta.fetchedAt}
            </span>
          </div>

          <div className="trade-fields">
            <label className="trade-field">
              <span>起点</span>
              <select value={startSystem} onChange={(event) => setStartSystem(event.target.value)} aria-label="起点星系">
                <option value="ALL">全宇宙</option>
                {systems.map((system) => (
                  <option value={system} key={system}>{system}</option>
                ))}
              </select>
            </label>
            <label className="trade-field">
              <span>载具</span>
              <select value={shipId} onChange={(event) => selectShip(event.target.value)} aria-label="载具货舱">
                <option value="custom">自定义货舱容量</option>
                {cargoShips.map((ship) => (
                  <option value={ship.id} key={ship.id}>
                    {ship.name} · {fmtInt(ship.cargo)} SCU
                  </option>
                ))}
              </select>
            </label>
            <label className="trade-field">
              <span>货舱</span>
              <div className="trade-input-wrap">
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={cargo}
                  onChange={(event) => setCargo(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
                  aria-label="货舱容量 SCU"
                />
                <small>SCU</small>
              </div>
            </label>
            <label className="trade-field">
              <span>预算</span>
              <div className="trade-input-wrap">
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={budgetInput}
                  placeholder="不限"
                  onChange={(event) => setBudgetInput(event.target.value.replace(/[^\d]/g, ""))}
                  aria-label="预算 aUEC"
                />
                <small>aUEC</small>
              </div>
            </label>
            <label className="trade-field">
              <span>最多站点</span>
              <select value={maxStops} onChange={(event) => setMaxStops(Number(event.target.value))} aria-label="最多站点">
                {STOP_OPTIONS.map((value) => (
                  <option value={value} key={value}>{value} 站</option>
                ))}
              </select>
            </label>
          </div>

          <div className="trade-toggles">
            <label className="trade-toggle">
              <Switch checked={roundTrip} onChange={setRoundTrip} label="回环路线（返回起点循环）" />
              <span><b>回环路线</b><small>返回起点循环</small></span>
            </label>
            <label className="trade-toggle">
              <Switch checked={safeOnly} onChange={setSafeOnly} label="仅安全区" />
              <span><b>仅安全区</b><small>排除 Pyro</small></span>
            </label>
            <label className="trade-toggle">
              <Switch checked={autoLoadOnly} onChange={setAutoLoadOnly} label="仅自动装货" />
              <span><b>仅自动装货</b><small>起降两端都需自动装货</small></span>
            </label>
            <label className="trade-toggle">
              <Switch checked={ignoreStock} onChange={setIgnoreStock} label="忽略库存与需求" />
              <span><b>忽略库存与需求</b><small>只看价差与货舱</small></span>
            </label>
          </div>
        </section>

        <div className="trade-summary" aria-live="polite">
          <span><Ship size={14} aria-hidden="true" />{startLabel}任意起点</span>
          <span>货舱 {fmtInt(cargo)} SCU</span>
          <span>预算 {budgetLabel}</span>
          <span>最多 {maxStops} 站</span>
          {roundTrip && <span>回环</span>}
          {safeOnly && <span>仅安全区</span>}
          {autoLoadOnly && <span>仅自动装货</span>}
          {ignoreStock && <span>忽略库存</span>}
          <b>{routes.length > 0 ? `${routes.length} 条候选` : "无候选"}</b>
        </div>

        {noRoutes ? (
          <EmptyState
            icon={<SearchX size={28} aria-hidden="true" />}
            title="没有符合条件的航线"
            text={
              cargo <= 0
                ? "货舱容量必须大于 0。"
                : "试着放宽安全区、自动装货、回环或库存限制，或增加最多站点。"
            }
          />
        ) : (
          <div className="trade-routes">
            {routes.map((route, index) => {
              const crossSystem = new Set(route.legs.flatMap((leg) => [leg.from.sys, leg.to.sys])).size > 1;
              return (
                <article className="trade-route glass" key={route.key}>
                  <header className="trade-route-head">
                    <div className="trade-route-heading">
                      <div className="trade-badges">
                        <Tag tone="accent">{route.legs.length} 站</Tag>
                        {route.roundTrip && <Tag tone="good">回环</Tag>}
                        {crossSystem && <Tag tone="neutral">跨星系</Tag>}
                        {index === 0 && <Tag tone="warn">利润最高</Tag>}
                      </div>
                      <h3>{routePath(route)}</h3>
                    </div>
                    <div className="trade-profit">
                      <b>+{fmtInt(route.profit)}</b>
                      <small>aUEC</small>
                      <span>{fmtInt(route.distance)} Gm · {fmtInt(Math.round(route.profitPerGm))} / Gm</span>
                    </div>
                  </header>

                  <div className="trade-legs">
                    {route.legs.map((leg, legIndex) => (
                      <div className="trade-leg" key={`${route.key}-${legIndex}`}>
                        <span className="trade-leg-no">#{legIndex + 1}</span>
                        <div className="trade-leg-main">
                          <div className="trade-leg-route">
                            <b>{tradeTerminalLabel(leg.from)}</b>
                            <ArrowRight size={13} aria-hidden="true" />
                            <b>{tradeTerminalLabel(leg.to)}</b>
                          </div>
                          <small>
                            {leg.commodity.n}
                            {leg.commodity.kind ? ` · ${leg.commodity.kind}` : ""}
                            {leg.commodity.illegal && <Tag tone="bad">非法</Tag>}
                          </small>
                        </div>
                        <div className="trade-leg-numbers">
                          <span><small>装载</small><b>{fmtInt(leg.units)} SCU</b></span>
                          <span><small>买入</small><b>{fmtInt(leg.edge.b)}</b></span>
                          <span><small>卖出</small><b>{fmtInt(leg.edge.s)}</b></span>
                          <span><small>利润</small><b className="up">+{fmtInt(leg.profit)}</b></span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <footer className="trade-route-foot">
                    <span>
                      <Info size={13} aria-hidden="true" />
                      按 {fmtInt(route.cargo)} SCU、当前库存/需求估算；未计燃料、等待与风险
                    </span>
                    <button type="button" className="text-btn" onClick={() => void copyRoute(route)} aria-label="复制这条航线">
                      <Copy size={13} aria-hidden="true" />
                      复制路线
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        )}

        <div className="trade-footnote glass">
          <div>
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>
              数据来自 UEX Corp 公共 API（{fmtInt(data.trade.meta.routeCount)} 条常见单程航线、{fmtInt(data.trade.meta.terminalCount)} 个终端）；利润为按货舱/预算的规划估算，不是游戏内保证。安全区以排除 Pyro 定义。
            </span>
          </div>
          <a href="https://uexcorp.space/api/documentation/id/get_commodities_routes/" target="_blank" rel="noreferrer noopener">
            UEX 航线数据说明
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
