import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  ExternalLink,
  Gauge,
  Package,
  Rocket,
  Shield,
  Star,
  Users,
} from "lucide-react";
import { useData, useDataIndex } from "../data";
import { isWikeloShip } from "../lib/wikelo";
import { useFavorites } from "../lib/store";
import { useLanguage } from "../context/LanguageContext";
import { ShipImage } from "../components/ShipImage";
import { EmptyState, PageIntro, Tag } from "../components/Ui";
import {
  classNames,
  fmtCompact,
  fmtCredits,
  fmtInt,
  fmtLength,
  fmtMass,
  fmtNum,
  fmtQuantumSpeed,
  fmtRange,
  fmtSpeed,
  fmtUsd,
} from "../lib/format";

export function ShipDetailPage() {
  const { id } = useParams<{ id: string }>();
  const data = useData();
  const { shipById } = useDataIndex();
  const ship = id ? shipById.get(id) : undefined;
  const { has, toggle } = useFavorites();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [showEnglish, setShowEnglish] = useState(false);
  const preferEnglish = language === "en" || language === "ja";
  const effectiveShowEnglish = showEnglish || preferEnglish;

  const siblings = useMemo(() => {
    if (!ship) return [];
    return data.ships
      .filter((s) => s.manufacturer === ship.manufacturer && s.id !== ship.id && !isWikeloShip(s))
      .sort((a, b) => Number(!!b.image) - Number(!!a.image))
      .slice(0, 6);
  }, [data.ships, ship]);

  if (!ship) {
    return (
      <div className="page">
        <TopBack />
        <div className="page-pad">
          <EmptyState
            icon={<Rocket size={26} aria-hidden="true" />}
            title="找不到这艘舰船"
            text="它可能已从当前数据版本中移除，或链接有误。"
            action={
              <Link to="/ships" className="btn btn-primary">
                返回舰船列表
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const favorite = has(ship.id);
  const crew = ship.crewMin === ship.crewMax || ship.crewMax === null ? `${ship.crewMax ?? ship.crewMin ?? "—"}` : `${ship.crewMin ?? "?"}–${ship.crewMax}`;
  const canConfigure = ship.hardpoints.length > 0 || ship.racks.length > 0;
  const desc = ship.description || `${ship.manufacturerZh} ${ship.roleZh}，${ship.sizeLabel} 级舰体。`;
  const shownDesc = effectiveShowEnglish ? ship.descriptionEn || desc : desc;
  const weaponry = ship.weaponry;

  const specs = [
    { label: "尺寸（长 × 宽 × 高）", value: `${fmtLength(ship.dimensions.length)} × ${fmtLength(ship.dimensions.width)} × ${fmtLength(ship.dimensions.height)}` },
    { label: "质量", value: fmtMass(ship.mass) },
    { label: "量子引擎速度", value: fmtQuantumSpeed(ship.quantumSpeed) },
    { label: "量子航程", value: fmtRange(ship.quantumRange) },
    { label: "量子燃料", value: fmtNum(ship.quantumFuel, 1) },
    { label: "极速", value: fmtSpeed(ship.speedMax) },
    { label: "机动性 俯仰 / 偏航 / 滚转", value: `${fmtNum(ship.agility.pitch, 0)} / ${fmtNum(ship.agility.yaw, 0)} / ${fmtNum(ship.agility.roll, 0)} °/s` },
    { label: "生产状态", value: ship.status },
  ];

  return (
    <div className="page ship-detail-page">
      <section className="ship-hero" aria-label={`${ship.name} 舰船头图`}>
        <ShipImage ship={ship} className="ship-hero-img" loading="eager" />
        <div className="ship-hero-shade" aria-hidden="true" />
        <div className="ship-hero-top">
          <button
            type="button"
            className="icon-btn on-dark"
            aria-label="返回"
            onClick={() => {
              if (window.history.length > 1) navigate(-1);
              else navigate("/ships");
            }}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={classNames("icon-btn on-dark", favorite && "active-fav")}
            aria-label={favorite ? `取消收藏 ${ship.name}` : `收藏 ${ship.name}`}
            aria-pressed={favorite}
            onClick={() => toggle(ship.id)}
          >
            <Star size={19} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </div>
        <div className="ship-hero-copy">
          <div className="ship-hero-manu">
            <span>{ship.manufacturerZh}</span>
            <i>{ship.manufacturer}</i>
          </div>
          <h1>{ship.name}</h1>
          <div className="ship-hero-tags">
            <Tag tone="accent">{ship.roleZh}</Tag>
            <Tag tone="neutral">{ship.sizeLabel}</Tag>
            <Tag tone="neutral">{ship.careerZh}</Tag>
            {ship.status && <Tag tone="good">{ship.status}</Tag>}
          </div>
        </div>
      </section>

      <div className="page-pad ship-detail-body">
        <div className="ship-key-stats glass">
          <div className="ship-key-stat">
            <span className="ship-key-ico"><Package size={17} aria-hidden="true" /></span>
            <b>{fmtInt(ship.cargo)}<small> SCU</small></b>
            <span>标准货舱</span>
          </div>
          <div className="ship-key-stat">
            <span className="ship-key-ico"><Users size={17} aria-hidden="true" /></span>
            <b>{crew}<small> 人</small></b>
            <span>乘员</span>
          </div>
          <div className="ship-key-stat">
            <span className="ship-key-ico"><Shield size={17} aria-hidden="true" /></span>
            <b>{fmtInt(ship.shieldHp)}</b>
            <span>护盾 HP</span>
          </div>
          <div className="ship-key-stat">
            <span className="ship-key-ico"><Gauge size={17} aria-hidden="true" /></span>
            <b>{fmtInt(ship.speedScm)}<small> m/s</small></b>
            <span>SCM 速度</span>
          </div>
        </div>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">01</span><span>PROFILE</span></div>
          <h2 className="detail-title">舰船档案</h2>
          <div className="glass profile-card">
            <p className="profile-desc">{shownDesc}</p>
            {!preferEnglish && ship.descriptionEn && ship.description !== ship.descriptionEn && (
              <button type="button" className="text-btn" onClick={() => setShowEnglish((v) => !v)}>
                {showEnglish ? "收起英文原文" : "查看英文原文"}
                <ArrowUpRight size={13} aria-hidden="true" />
              </button>
            )}
            <div className="profile-facts">
              {ship.msrp !== null && (
                <div>
                  <span>官网标价</span>
                  <b>{fmtUsd(ship.msrp)}</b>
                </div>
              )}
              {ship.addedIn && (
                <div>
                  <span>加入版本</span>
                  <b>{ship.addedIn}</b>
                </div>
              )}
              {ship.loaner.length > 0 && (
                <div>
                  <span>借用舰船</span>
                  <b>{ship.loaner.join("、")}</b>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">02</span><span>SPECIFICATIONS</span></div>
          <h2 className="detail-title">详细规格</h2>
          <div className="glass spec-card">
            {specs.map((s) => (
              <div className="spec-row" key={s.label}>
                <span>{s.label}</span>
                <b>{s.value}</b>
              </div>
            ))}
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">03</span><span>ARMAMENT</span></div>
          <h2 className="detail-title">原厂武装</h2>
          <div className="glass armament-card">
            <div className="armament-metrics">
              <div>
                <b>{fmtInt(weaponry.pilotDps)}</b>
                <span>爆发 DPS</span>
              </div>
              <div>
                <b>{fmtInt(weaponry.pilotSustainedDps)}</b>
                <span>持续 DPS</span>
              </div>
              <div>
                <b>{fmtInt(weaponry.pilotAlpha)}</b>
                <span>Alpha 伤害</span>
              </div>
              <div>
                <b>{fmtInt(weaponry.missileDamage)}</b>
                <span>导弹总伤</span>
              </div>
            </div>
            {weaponry.fixedWeapons.length > 0 && (
              <div className="armament-list">
                {weaponry.fixedWeapons.map((w, i) => (
                  <div className="armament-row" key={`${w.uuid}-${i}`}>
                    <span className="armament-dot" aria-hidden="true" />
                    <span className="armament-name">{w.name}</span>
                    <span className="armament-num">{fmtNum(w.dps, 0)} DPS</span>
                  </div>
                ))}
              </div>
            )}
            {(weaponry.missileCount > 0 || weaponry.turretDps > 0) && (
              <p className="card-note">
                {weaponry.missileCount > 0 && `导弹共 ${weaponry.missileCount} 枚。`}
                {weaponry.turretDps > 0 && `另有炮塔 DPS ${fmtInt(weaponry.turretDps)}（需其他乘员操作，未计入驾驶位 DPS）。`}
              </p>
            )}
            {(ship.hardpoints.length > 0 || ship.racks.length > 0) && (
              <div className="mount-block">
                {ship.hardpoints.length > 0 && (
                  <div className="mount-line">
                    <span className="mount-label">枪炮挂点</span>
                    <div className="mount-tags">
                      {ship.hardpoints.map((h) => (
                        <span className="mount-tag" key={h.id}>{h.label}<b>S{h.size}</b></span>
                      ))}
                    </div>
                  </div>
                )}
                {ship.racks.length > 0 && (
                  <div className="mount-line">
                    <span className="mount-label">导弹挂架</span>
                    <div className="mount-tags">
                      {ship.racks.map((r) => (
                        <span className="mount-tag" key={r.id}>{r.label}<b>{r.slots.length} × S{r.slots[0]?.size ?? "?"}</b></span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {!canConfigure && <p className="card-note">这艘舰船在资料库中暂无可用挂点数据，无法在配装台模拟。</p>}
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">04</span><span>ACQUISITION</span></div>
          <h2 className="detail-title">购买与租用</h2>
          <div className="glass buy-card">
            <div className="buy-head">
              <div>
                <span>官网标价</span>
                <b>{fmtUsd(ship.msrp)}</b>
              </div>
              {ship.pledgeUrl && (
                <a href={ship.pledgeUrl} target="_blank" rel="noreferrer noopener" className="btn btn-secondary btn-compact">
                  官网页面
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              )}
            </div>
            {ship.pricesBuy.length > 0 ? (
              <div className="price-list">
                <div className="price-list-head">
                  <span>游戏内购买（aUEC）</span>
                  <small>数据来自 UEX</small>
                </div>
                {ship.pricesBuy.slice(0, 5).map((p, i) => (
                  <div className="price-row" key={`${p.terminal}-${i}`}>
                    <div className="price-row-main">
                      <b>{p.terminal || p.location}</b>
                      <span>{[p.location, p.system].filter(Boolean).join(" · ") || "未知地点"}</span>
                    </div>
                    <span className="price-row-num">{fmtCredits(p.price)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="card-note">暂无社区记录的常驻购买地点；部分舰船仅在限时活动或官网发售。</p>
            )}
            {ship.pricesRent.length > 0 && (
              <div className="price-list">
                <div className="price-list-head">
                  <span>游戏内租用（aUEC / 天）</span>
                  <small>数据来自 UEX</small>
                </div>
                {ship.pricesRent.slice(0, 3).map((p, i) => (
                  <div className="price-row" key={`${p.terminal}-rent-${i}`}>
                    <div className="price-row-main">
                      <b>{p.terminal || p.location}</b>
                      <span>{[p.location, p.system].filter(Boolean).join(" · ") || "未知地点"}</span>
                    </div>
                    <span className="price-row-num">{fmtCredits(p.price)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {canConfigure && (
          <Link to={`/calculator?ship=${encodeURIComponent(ship.id)}`} className="btn btn-primary btn-block detail-cta">
            <Crosshair size={18} aria-hidden="true" />
            在 DPS 配装台打开
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        )}

        {siblings.length > 0 && (
          <section className="detail-section">
            <div className="eyebrow"><span className="eyebrow-index">05</span><span>SAME MANUFACTURER</span></div>
            <h2 className="detail-title">同厂舰船</h2>
            <div className="h-scroll">
              {siblings.map((s) => (
                <Link to={`/ships/${s.id}`} className="mini-ship glass" key={s.id}>
                  <div className="mini-ship-media">
                    <ShipImage ship={s} />
                  </div>
                  <b>{s.name}</b>
                  <span>{s.roleZh} · {s.sizeLabel}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <p className="detail-source">
          规格来自 Star Citizen Wiki API（{ship.version || data.meta.wikiVersion}），价格与地点来自 UEX 社区。数据仅供参考，以游戏内为准。
          {ship.webUrl && (
            <a href={ship.webUrl.replace("/api/", "/")} target="_blank" rel="noreferrer noopener">
              在 Wiki 查看 <ExternalLink size={12} aria-hidden="true" />
            </a>
          )}
        </p>
      </div>
    </div>
  );
}

function TopBack() {
  const navigate = useNavigate();
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn"
        aria-label="返回"
        onClick={() => {
          if (window.history.length > 1) navigate(-1);
          else navigate("/ships");
        }}
      >
        <ArrowLeft size={20} aria-hidden="true" />
      </button>
      <div className="topbar-title">舰船详情</div>
      <div className="topbar-right" />
    </header>
  );
}
