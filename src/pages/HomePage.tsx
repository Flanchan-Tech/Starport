import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  Search,
  Settings,
  Shuffle,
  Star,
  Rocket,
} from "lucide-react";
import { useData } from "../data";
import { useTheme } from "../context/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { useFavorites } from "../lib/store";
import { fetchGameVersions, type GameVersions } from "../lib/api";
import { BrandMark } from "../components/BrandMark";
import { SectionHead } from "../components/Ui";
import { ShipImage } from "../components/ShipImage";
import { EventCalendar } from "../components/EventCalendar";
import { ServerStatusPanel } from "../components/ServerStatusPanel";
import { RoadmapPanel } from "../components/RoadmapPanel";
import { CampaignPanel } from "../components/CampaignPanel";
import { fmtInt, fmtNum } from "../lib/format";
import { SC_EVENTS_URL } from "../lib/events";
import { RSI_HERO_FALLBACK, RSI_STATUS_URL, readRsiHeroCache, refreshRsiHero, type RsiHero } from "../lib/rsi";
import { RSI_ROADMAP_URL } from "../lib/roadmap";
import { RSI_FUNDING_URL } from "../lib/campaign";
import { useLiveCounts } from "../lib/liveCounts";
import { APP_VERSION } from "../lib/about";
import { useMediaQuery } from "../lib/useMediaQuery";

const FALLBACK_POSTER = "/wallpapers/m60.jpg";

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Small deterministic string hash so the daily ship is stable across reloads. */
function hashText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function HomePage() {
  const desktopLayout = useMediaQuery("(min-width: 1024px)");
  const data = useData();
  const { theme } = useTheme();
  const { language } = useLanguage();
  const { has: isFavorite, toggle: toggleFavorite } = useFavorites();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [query, setQuery] = useState("");
  const [versions, setVersions] = useState<GameVersions | null>(null);
  const [hero, setHero] = useState<RsiHero>(() => readRsiHeroCache()?.hero ?? RSI_HERO_FALLBACK);
  const [videoBroken, setVideoBroken] = useState(false);
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [shipOffset, setShipOffset] = useState(0);
  const liveCounts = useLiveCounts();

  useEffect(() => {
    let alive = true;
    fetchGameVersions().then((v) => alive && setVersions(v));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    refreshRsiHero()
      .then(({ hero: next }) => {
        if (!alive) return;
        setHero(next);
        setVideoBroken(false);
      })
      .catch(() => {
        // Keep the bundled/fallback hero when RSI cannot be reached.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setDay(dayKey(new Date())), 30 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (theme.heroVideo && !theme.reduceMotion) {
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [theme.heroVideo, theme.reduceMotion, hero.videoUrl, videoBroken]);

  const heroVideoUrl = videoBroken ? RSI_HERO_FALLBACK.videoUrl : hero.videoUrl;
  const heroPoster = videoBroken ? FALLBACK_POSTER : hero.posterUrl || FALLBACK_POSTER;
  const heroTitle = hero.title || RSI_HERO_FALLBACK.title;

  const shipPool = useMemo(
    () =>
      data.ships.filter(
        (ship) => !ship.isStale && (ship.imageLocal || ship.image) && ship.career !== "Ground",
      ),
    [data.ships],
  );

  const dailyShip = useMemo(() => {
    if (shipPool.length === 0) {
      return data.ships.find((ship) => ship.name === "600i") ?? data.ships[0];
    }
    const index = (hashText(day) + shipOffset) % shipPool.length;
    return shipPool[index];
  }, [shipPool, data.ships, day, shipOffset]);

  const featured = dailyShip;
  const preferEnglish = language === "en" || language === "ja";
  const featuredDescRaw =
    (preferEnglish && featured.descriptionEn?.trim()) ||
    featured.description?.trim() ||
    featured.descriptionEn?.trim() ||
    `${featured.manufacturerZh} ${featured.roleZh}，${featured.sizeLabel}。`;
  const descLimit = preferEnglish ? 90 : 58;
  const featuredDesc =
    featuredDescRaw.length > descLimit ? featuredDescRaw.slice(0, descLimit).trimEnd() + "…" : featuredDescRaw;
  const favorite = isFavorite(featured.id);
  const liveVersion = versions?.live ?? data.meta.gameVersionLive;

  const stats = [
    {
      label: "收录舰船",
      value: fmtInt(data.ships.length),
      title: "随 erkul 数据自动更新",
    },
    {
      label: "UEX 物品",
      value: fmtInt(liveCounts?.uexItems ?? data.uexItems.length),
      title: "来自 UEX 的实时统计，自动刷新",
    },
    {
      label: "制造蓝图",
      value: fmtInt(liveCounts?.blueprints ?? data.blueprints.length),
      title: "来自 Star Citizen Wiki 的实时统计，自动刷新",
    },
    {
      label: "交易商品",
      value: fmtInt(liveCounts?.commodities ?? data.commodities.length),
      title: "来自 UEX 的实时统计，自动刷新",
    },
  ];

  const submitSearch = () => {
    const q = query.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <div className="page home-page">
      <section className="home-hero" aria-label={`星港首页主视觉 · ${heroTitle}`}>
        <div
          className="home-hero-poster"
          style={{ backgroundImage: `url("${hero.posterUrl || FALLBACK_POSTER}"), url("${FALLBACK_POSTER}")` }}
          aria-hidden="true"
        />
        {theme.heroVideo && !theme.reduceMotion && (
          <video
            key={heroVideoUrl}
            ref={videoRef}
            className="home-hero-video"
            src={heroVideoUrl}
            poster={heroPoster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            onError={() => setVideoBroken(true)}
          />
        )}
        <div className="home-hero-shade" aria-hidden="true" />
        <div className="home-hero-content">
          <div className="hero-topbar">
            <Link to="/" className="hero-brand" aria-label="星港首页">
              <BrandMark size={30} />
              <span className="hero-brand-text">
                <b>星港</b>
                <small>STARPORT · ORIGIN UI</small>
              </span>
            </Link>
            <div className="hero-actions">
              <Link to="/search" className="hero-icon-btn" aria-label="搜索">
                <Search size={19} aria-hidden="true" />
              </Link>
              <Link to="/settings" className="hero-icon-btn" aria-label="设置">
                <Settings size={19} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="hero-copy">
            <div className="hero-feed">
              <span className="hero-feed-main" title={hero.description || undefined}>
                <i className="pulse-dot" aria-hidden="true" />
                RSI 官网头图 · {heroTitle}
              </span>
              <span className="hero-feed-side">LIVE FEED · v{liveVersion}</span>
            </div>
            <h1 className="hero-title">
              以起源之名
              <br />
              <span>驶向群星。</span>
            </h1>
            <p className="hero-sub">
              舰船百科、DPS 配装、UEX 物价与任务资料，收进一块磨砂舷窗。
            </p>

            <form
              className="search-box hero-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                submitSearch();
              }}
            >
              <Search size={18} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索舰船、物品、蓝图或任务"
                aria-label="搜索舰船、物品、蓝图或任务"
                enterKeyHint="search"
              />
              <button type="submit" className="hero-search-btn" aria-label="开始搜索">
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>

            <div className="hero-cta">
              <Link to="/ships" className="btn btn-primary hero-primary">
                <Rocket size={17} aria-hidden="true" />
                浏览舰船
              </Link>
              <Link to="/calculator" className="btn hero-secondary">
                <Crosshair size={17} aria-hidden="true" />
                DPS 配装
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="home-stats glass" aria-label="数据概览，自动更新">
        {stats.map((s) => (
          <div className="home-stat" key={s.label} title={s.title}>
            <span className="home-stat-value">{s.value}</span>
            <span className="home-stat-label">{s.label}</span>
          </div>
        ))}
      </div>

      <div className="page-pad home-body">
        <section id="home-news" aria-label="最新情报">
          <SectionHead index={desktopLayout ? "02" : "01"} label="TRANSMISSION" title="最新情报" />
          <div className="news-list glass">
            {data.news.slice(0, 4).map((item) => (
              <a key={item.id} href={item.url} target="_blank" rel="noreferrer noopener" className="news-row">
                <span className="news-date">
                  {new Date(item.date).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" }).replace("/", ".")}
                </span>
                <span className="news-title">{item.title}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>

        <section id="home-ship" aria-labelledby="featured-title">
          <SectionHead index={desktopLayout ? "01" : "02"} label="SPOTLIGHT" title="今日舰船" to="/ships" toLabel="全部舰船" />
          <article className="featured-ship glass" aria-labelledby="featured-title">
            <Link to={`/ships/${featured.id}`} className="featured-media-link" aria-label={`查看 ${featured.name} 详情`}>
              <div className="featured-media">
                <ShipImage ship={featured} loading="lazy" />
                <div className="featured-shade" aria-hidden="true" />
                <span className="featured-brand">
                  {featured.manufacturerZh} · {featured.roleZh}
                </span>
                <div className="featured-title-wrap">
                  <span className="featured-size">{featured.sizeLabel}</span>
                  <h3 id="featured-title">{featured.name}</h3>
                </div>
              </div>
            </Link>
            <div className="featured-body">
              <div className="featured-body-top">
                <p className="featured-desc">{featuredDesc}</p>
                <button
                  type="button"
                  className={`featured-fav${favorite ? " active" : ""}`}
                  onClick={() => toggleFavorite(featured.id)}
                  aria-pressed={favorite}
                  aria-label={favorite ? `取消收藏 ${featured.name}` : `收藏 ${featured.name}`}
                  title={favorite ? "取消收藏" : "收藏"}
                >
                  <Star size={17} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
                </button>
              </div>
              <div className="featured-stats">
                <div>
                  <b>{fmtInt(featured.cargo)}</b>
                  <span>货舱 SCU</span>
                </div>
                <div>
                  <b>{featured.crewMax ?? featured.crewMin ?? "—"}</b>
                  <span>最大乘员</span>
                </div>
                <div>
                  <b>{fmtInt(featured.shieldHp)}</b>
                  <span>护盾 HP</span>
                </div>
                <div>
                  <b>{fmtNum(featured.speedScm, 0)}</b>
                  <span>SCM m/s</span>
                </div>
              </div>
              <div className="featured-actions">
                <Link
                  to={`/calculator?ship=${encodeURIComponent(featured.id)}`}
                  className="btn btn-primary btn-compact"
                >
                  <Crosshair size={15} aria-hidden="true" />
                  DPS 配装
                </Link>
                <Link to={`/ships/${featured.id}`} className="btn btn-secondary btn-compact">
                  完整规格
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-compact featured-shuffle"
                  onClick={() => setShipOffset((value) => value + 1)}
                  aria-label="换一艘今日舰船"
                >
                  <Shuffle size={15} aria-hidden="true" />
                  换一艘
                </button>
              </div>
            </div>
          </article>
        </section>

        <section id="home-events" aria-label="活动日程">
          <SectionHead
            index={desktopLayout ? "04" : "03"}
            label="EVENTS"
            title="活动日程"
            href={SC_EVENTS_URL}
            toLabel="官方活动"
          />
          <EventCalendar />
          <p className="home-section-note">
            四个近期 UEE 节日 · 光灯节 2956 日期来自 RSI，其余日期按历年节奏预计，以官网公告为准。
          </p>
        </section>

        <section id="home-status" aria-label="服务器状态">
          <SectionHead
            index={desktopLayout ? "06" : "04"}
            label="SERVER STATUS"
            title="服务器状态"
            href={RSI_STATUS_URL}
            toLabel="官方 Status"
          />
          <ServerStatusPanel />
        </section>

        <section id="home-roadmap" aria-label="开发路线图">
          <SectionHead
            index="05"
            label="ROADMAP"
            title="开发路线图"
            href={RSI_ROADMAP_URL}
            toLabel="官方 Release View"
          />
          <RoadmapPanel />
          <p className="home-section-note">
            官方 Release View 与实际开发节奏可能调整；下一版本和计划特性会随 RSI 更新变化。
          </p>
        </section>

        <section id="home-campaign" aria-label="众筹里程碑">
          <SectionHead
            index={desktopLayout ? "03" : "06"}
            label="CROWDFUNDING"
            title="众筹里程碑"
            href={RSI_FUNDING_URL}
            toLabel="官方众筹页"
          />
          <CampaignPanel />
          <p className="home-section-note">
            众筹与支持者数据由 Star Citizen Wiki API 汇总，来自 RSI 官方众筹统计；里程碑按下一整数亿美元计算。
          </p>
        </section>

        <footer className="home-footer">
          <div className="home-footer-brand">
            <BrandMark size={22} />
            <span>星港 STARPORT · v{APP_VERSION}</span>
          </div>
          <p>
            非官方粉丝工具，与 Cloud Imperium Games 无关联。舰船与任务数据来自 Star Citizen Wiki API，物价来自 UEX
            Corp，路线图、头图与服务器状态来自 RSI 官网，众筹统计来自 Star Citizen Wiki API，活动图标来自 Star Citizen Wiki。
          </p>
        </footer>
      </div>
    </div>
  );
}
