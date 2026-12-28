import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Clock, Hammer, Search, SearchX, Sparkles, TrendingUp, X } from "lucide-react";
import { useData } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { usePersistentState } from "../lib/store";
import { TopBar } from "../components/TopBar";
import { EmptyState, PageIntro, Tag } from "../components/Ui";
import { ShipImage } from "../components/ShipImage";
import { ItemRow } from "./CodexPage";
import { classNames, fmtCredits, fmtInt, fmtMissionReward } from "../lib/format";

const SUGGESTIONS = ["Gladius", "量子", "头盔", "Agricium", "Omnisky", "货运"];
const RECENT_KEY = "starport.searches.v1";

export function SearchPage() {
  const data = useData();
  const [params, setParams] = useSearchParams();
  const initial = params.get("q") ?? "";
  const [query, setQuery] = useState(initial);
  const [recent, setRecent] = usePersistentState<string[]>(RECENT_KEY, []);
  const deferred = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = normalizeChineseQuery(deferred.trim()).toLowerCase();

  const remember = (value: string) => {
    const term = value.trim();
    if (!term) return;
    setRecent((prev) => [term, ...prev.filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 8));
    setParams({ q: term }, { replace: true });
  };

  const results = useMemo(() => {
    if (!q) return null;
    const shipsAll = data.ships.filter((s) =>
      `${s.name} ${s.gameName} ${s.manufacturer} ${s.manufacturerZh} ${s.roleZh} ${s.careerZh} ${s.sizeLabel} ${gameZh(s.name)} ${gameZh(s.gameName)} ${gameZh(s.manufacturer)} ${gameZh(s.role)} ${gameZh(s.career)}`.toLowerCase().includes(q),
    );
    const itemsAll = data.uexItems.filter((it) =>
      `${it.name} ${it.company} ${it.category} ${it.categoryZh} ${it.sectionZh} ${it.size} ${gameZh(it.name)} ${gameZh(it.company)}`.toLowerCase().includes(q),
    );
    const commoditiesAll = data.commodities.filter((c) =>
      `${c.name} ${c.code} ${c.kind} ${c.slug} ${gameZh(c.name)}`.toLowerCase().includes(q),
    );
    const blueprintsAll = data.blueprints.filter((b) =>
      `${b.name} ${b.typeLabel} ${b.type} ${b.key} ${b.ingredients.map((i) => i.name).join(" ")} ${gameZh(b.name)} ${b.ingredients.map((i) => gameZh(i.name)).join(" ")}`.toLowerCase().includes(q),
    );
    const missionsAll = data.missions.filter((m) =>
      `${m.title} ${m.giver} ${m.faction} ${m.rewardScope} ${m.systems.join(" ")} ${m.description} ${gameZh(m.title)} ${gameZh(m.description)} ${gameZh(m.giver)} ${gameZh(m.faction)} ${gameZh(m.rewardScope)} ${m.systems.map((s) => gameZh(s)).join(" ")}`.toLowerCase().includes(q),
    );
    const total = shipsAll.length + itemsAll.length + commoditiesAll.length + blueprintsAll.length + missionsAll.length;
    return {
      total,
      ships: shipsAll.slice(0, 5),
      items: itemsAll.slice(0, 6),
      commodities: commoditiesAll.slice(0, 5),
      blueprints: blueprintsAll.slice(0, 5),
      missions: missionsAll.slice(0, 5),
    };
  }, [q, data]);

  const setQueryAndMaybeRemember = (value: string) => {
    setQuery(value);
  };

  const submit = () => {
    remember(query);
    inputRef.current?.blur();
  };

  return (
    <div className="page search-page">
      <TopBar back title="全库搜索" />
      <div className="page-pad">
        <PageIntro
          eyebrow="GLOBAL SEARCH"
          title="搜索星港"
          description="一次跨过舰船、UEX 物品、商品、蓝图与任务五个资料库。"
        />

        <form
          className="search-box search-box-lg"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Search size={19} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQueryAndMaybeRemember(e.target.value)}
            placeholder="输入舰船、物品、商品或任务关键词"
            aria-label="在星港全库搜索"
            enterKeyHint="search"
            autoFocus
            autoCapitalize="off"
            spellCheck={false}
          />
          {query && (
            <button type="button" className="clear-btn" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="清空搜索">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </form>

        {!q ? (
          <div className="search-start">
            <section>
              <div className="eyebrow"><span className="eyebrow-index">01</span><span>SUGGESTIONS</span></div>
              <h2 className="search-section-title">试试这些</h2>
              <div className="search-chips">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="chip" data-i18n-skip="true" onClick={() => { setQuery(s); remember(s); }}>
                    <Sparkles size={13} aria-hidden="true" />
                    {s}
                  </button>
                ))}
              </div>
            </section>
            {recent.length > 0 && (
              <section>
                <div className="search-section-head">
                  <div>
                    <div className="eyebrow"><span className="eyebrow-index">02</span><span>RECENT</span></div>
                    <h2 className="search-section-title">最近搜索</h2>
                  </div>
                  <button type="button" className="text-btn" onClick={() => setRecent([])}>清空记录</button>
                </div>
                <div className="search-chips">
                  {recent.map((r) => (
                    <button key={r} type="button" className="chip" data-i18n-skip="true" onClick={() => { setQuery(r); remember(r); }}>
                      <Clock size={13} aria-hidden="true" />
                      {r}
                    </button>
                  ))}
                </div>
              </section>
            )}
            <div className="glass search-tip">
              <Sparkles size={17} aria-hidden="true" />
              <p>
                可以搜中文类别（如「头盔」「量子」），也可以搜英文型号（如「Gladius」「Omnisky」）或商品代码（如「AGRI」）。任务描述与名称目前以英文数据为主。
              </p>
            </div>
          </div>
        ) : !results || results.total === 0 ? (
          <EmptyState
            icon={<SearchX size={26} aria-hidden="true" />}
            title="没有找到相关内容"
            text="换个更短的关键词，或试试英文型号 / 商品代码。"
            action={<button type="button" className="btn btn-secondary" onClick={() => { setQuery(""); inputRef.current?.focus(); }}>重新输入</button>}
          />
        ) : (
          <div className="search-results">
            <p className="search-count">找到 <b>{fmtInt(results.total)}</b> 条与「<span data-i18n-skip="true">{query.trim()}</span>」相关的内容</p>

            {results.ships.length > 0 && (
              <section>
                <div className="search-group-head"><h2>舰船</h2><Link to="/ships" className="section-link">舰船百科 <ChevronRight size={14} aria-hidden="true" /></Link></div>
                <div className="search-ship-list">
                  {results.ships.map((s) => (
                    <Link key={s.id} to={`/ships/${s.id}`} className="search-ship glass" onClick={() => remember(query)}>
                      <span className="search-ship-media"><ShipImage ship={s} /></span>
                      <span className="search-ship-text">
                        <small>{s.manufacturerZh} · {s.sizeLabel}</small>
                        <b>{s.name}</b>
                        <em>{s.roleZh}</em>
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {results.items.length > 0 && (
              <section>
                <div className="search-group-head"><h2>UEX 物品</h2><Link to={`/uex?q=${encodeURIComponent(query.trim())}`} className="section-link">在 UEX 图鉴查看 <ChevronRight size={14} aria-hidden="true" /></Link></div>
                <div className="card-list tight">
                  {results.items.map((it) => <ItemRow key={it.id} item={it} />)}
                </div>
              </section>
            )}

            {results.commodities.length > 0 && (
              <section>
                <div className="search-group-head"><h2>商品行情</h2><Link to="/market" className="section-link">贸易行情 <ChevronRight size={14} aria-hidden="true" /></Link></div>
                <div className="search-row-list">
                  {results.commodities.map((c) => (
                    <Link key={c.id} to={`/market?q=${encodeURIComponent(c.name)}`} className="search-row glass" onClick={() => remember(query)}>
                      <span className="icon-tile"><TrendingUp size={18} aria-hidden="true" /></span>
                      <span className="search-row-text"><b>{c.name} <em>{c.code}</em></b><small>{c.kind} · 买入 {fmtCredits(c.priceBuy)} · 卖出 {fmtCredits(c.priceSell)}</small></span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {results.blueprints.length > 0 && (
              <section>
                <div className="search-group-head"><h2>蓝图</h2><Link to="/database?tab=blueprints" className="section-link">资料库 <ChevronRight size={14} aria-hidden="true" /></Link></div>
                <div className="search-row-list">
                  {results.blueprints.map((b) => (
                    <Link key={b.id} to={`/database?tab=blueprints&q=${encodeURIComponent(b.name)}`} className="search-row glass" onClick={() => remember(query)}>
                      <span className="icon-tile"><Hammer size={18} aria-hidden="true" /></span>
                      <span className="search-row-text"><b>{b.name}</b><small>{b.typeLabel || b.type || "蓝图"} · 制造 {b.craftLabel} · {b.ingredientCount} 种材料</small></span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {results.missions.length > 0 && (
              <section>
                <div className="search-group-head"><h2>任务</h2><Link to="/database?tab=missions" className="section-link">资料库 <ChevronRight size={14} aria-hidden="true" /></Link></div>
                <div className="search-row-list">
                  {results.missions.map((m) => (
                    <Link key={m.id} to={`/database?tab=missions&q=${encodeURIComponent(m.title)}`} className="search-row glass" onClick={() => remember(query)}>
                      <span className="icon-tile"><Clock size={18} aria-hidden="true" /></span>
                      <span className="search-row-text">
                        <b>{m.title}</b>
                        <small>{m.giver || m.faction || "未知发布者"} · {fmtMissionReward(m.rewardMin, m.rewardMax)} {m.currency}</small>
                      </span>
                      <span className="search-row-tags">{m.illegal ? <Tag tone="bad">非法</Tag> : <Tag tone="good">合法</Tag>}</span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
