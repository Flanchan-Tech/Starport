import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Gamepad2, Globe, Orbit, RefreshCw } from "lucide-react";
import { fetchRsiStatusLive, RSI_STATUS_URL, type RsiStatusResult } from "../lib/rsi";

type Tone = "ok" | "warn" | "bad" | "info" | "unknown";

const SYSTEMS: Array<{
  apiName: string;
  label: string;
  sub: string;
  Icon: typeof Orbit;
}> = [
  { apiName: "Persistent Universe", label: "持续性宇宙", sub: "Persistent Universe", Icon: Orbit },
  { apiName: "Platform", label: "官网", sub: "RSI Platform · 网站 / 启动器", Icon: Globe },
  { apiName: "Arena Commander", label: "战斗竞技场", sub: "Arena Commander", Icon: Gamepad2 },
];

function statusMeta(value: string | undefined | null): { label: string; tone: Tone } {
  switch ((value ?? "").toLowerCase().replace(/[-\s]+/g, "_")) {
    case "operational":
      return { label: "运行正常", tone: "ok" };
    case "degraded":
    case "degraded_performance":
    case "disrupted":
    case "partial_outage":
    case "partial":
      return { label: "服务受扰", tone: "warn" };
    case "maintenance":
    case "under_maintenance":
    case "scheduled_maintenance":
      return { label: "维护中", tone: "info" };
    case "major_outage":
    case "outage":
    case "down":
      return { label: "服务中断", tone: "bad" };
    default:
      return { label: "状态未知", tone: "unknown" };
  }
}

function summaryLabel(value: string | undefined | null): { label: string; tone: Tone } {
  const meta = statusMeta(value);
  switch (meta.tone) {
    case "ok":
      return { label: "全部系统运行正常", tone: "ok" };
    case "warn":
      return { label: "部分服务受影响", tone: "warn" };
    case "bad":
      return { label: "部分服务中断", tone: "bad" };
    case "info":
      return { label: "部分系统维护中", tone: "info" };
    default:
      return meta;
  }
}

function formatFetchedAt(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "刚刚";
  const now = new Date();
  const sameDay =
    now.getFullYear() === date.getFullYear() && now.getMonth() === date.getMonth() && now.getDate() === date.getDate();
  const time = date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (sameDay) return time;
  return `${date.getMonth() + 1}.${date.getDate()} ${time}`;
}

/**
 * Launcher-like status panel. The data is the official status.robertsspaceindustries.com
 * payload; failed refreshes fall back to the last successful local snapshot.
 */
export function ServerStatusPanel() {
  const [data, setData] = useState<RsiStatusResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const next = await fetchRsiStatusLive();
      setData(next);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "服务器状态加载失败");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!data) {
    return (
      <section className="status-panel glass status-placeholder" aria-label="RSI 服务器状态">
        {error ? (
          <>
            <div className="status-placeholder-text">
              <b>服务器状态暂时无法获取</b>
              <span>{error}。检查网络后可重试。</span>
            </div>
            <button type="button" className="btn btn-secondary btn-compact" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={15} className={loading ? "spinning" : undefined} aria-hidden="true" />
              重试
            </button>
          </>
        ) : (
          <div className="status-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>正在连接 RSI Status…</span>
          </div>
        )}
      </section>
    );
  }

  const overall = summaryLabel(data.status.summaryStatus);
  const systems = SYSTEMS.map((system) => {
    const found = data.status.systems?.find((item) => item.name === system.apiName);
    const meta = statusMeta(found?.status);
    return {
      ...system,
      meta,
      issues: found?.unresolvedIssues?.length ?? 0,
      found: Boolean(found),
    };
  });

  return (
    <section className="status-panel glass" aria-label="RSI 服务器状态">
      <div className="status-summary">
        <span className={`status-orb tone-${overall.tone}`} aria-hidden="true">
          <i />
        </span>
        <div className="status-summary-text">
          <span className="status-kicker">RSI SERVICE STATUS</span>
          <h3>{overall.label}</h3>
        </div>
        <button
          type="button"
          className="status-refresh"
          onClick={() => void load()}
          disabled={loading}
          aria-label="刷新服务器状态"
          title="刷新服务器状态"
        >
          <RefreshCw size={17} className={loading ? "spinning" : undefined} aria-hidden="true" />
        </button>
      </div>

      <div className="status-rows">
        {systems.map((system) => {
          const Icon = system.Icon;
          return (
            <div className="status-row" key={system.apiName}>
              <span className="status-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className="status-name">
                <b>{system.label}</b>
                <small>{system.sub}</small>
              </span>
              <span className={`status-chip tone-${system.meta.tone}`}>
                <i aria-hidden="true" />
                {system.found ? system.meta.label : "未提供"}
                {system.issues > 0 && <em>{system.issues} 项事件</em>}
              </span>
            </div>
          );
        })}
      </div>

      <div className="status-foot">
        <span>
          {data.cached ? "缓存数据 · " : ""}
          更新于 {formatFetchedAt(data.fetchedAt)}
        </span>
        <a href={RSI_STATUS_URL} target="_blank" rel="noreferrer noopener" className="status-official-link">
          官方 Status
          <ExternalLink size={12} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
