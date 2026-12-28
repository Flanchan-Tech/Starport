import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  isRoadmapCacheFresh,
  loadRoadmap,
  readRoadmapCache,
  RSI_ROADMAP_URL,
  type RoadmapRelease,
  type RoadmapSummary,
} from "../lib/roadmap";

function statusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "tentative":
      return "暂定";
    case "committed":
      return "已承诺";
    case "released":
      return "已发布";
    case "in progress":
    case "in_progress":
      return "开发中";
    default:
      return status;
  }
}

function statusTone(status: string): string {
  switch (status.toLowerCase()) {
    case "tentative":
      return "tentative";
    case "committed":
      return "committed";
    case "released":
      return "released";
    default:
      return "neutral";
  }
}

function formatDay(timestamp: number): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function featureCountLabel(release: RoadmapRelease): string {
  return `${release.featureCount} 项计划特性`;
}

function moreFeaturesLabel(count: number): string {
  return `还有 ${count} 项计划特性`;
}

/**
 * Official RSI Release View summary. The section replaces the old Windows
 * preview on Home; the desktop preview stays on Me. The full board payload is
 * compacted and cached, and the card falls back to the official link on error.
 */
export function RoadmapPanel() {
  const [data, setData] = useState<RoadmapSummary | null>(() => readRoadmapCache());
  const [loading, setLoading] = useState(() => {
    const cached = readRoadmapCache();
    return !cached || !isRoadmapCacheFresh(cached);
  });
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async (force = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    const result = await loadRoadmap(force);
    if (result.data) setData(result.data);
    setError(result.error);
    setLoading(false);
    inFlight.current = false;
  }, []);

  useEffect(() => {
    const cached = readRoadmapCache();
    if (cached && isRoadmapCacheFresh(cached)) {
      setData(cached);
      setLoading(false);
      return;
    }
    void load(false);
  }, [load]);

  if (!data) {
    if (loading) {
      return (
        <div className="roadmap-card glass roadmap-placeholder" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>正在读取官方路线图…</span>
        </div>
      );
    }
    return (
      <div className="roadmap-card glass roadmap-placeholder">
        <div className="roadmap-placeholder-text">
          <b>官方路线图暂时无法读取</b>
          <span>{error || "检查网络后重试，或直接打开官方 Release View。"}</span>
        </div>
        <button type="button" className="btn btn-secondary btn-compact" onClick={() => void load(true)} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spinning" : undefined} aria-hidden="true" />
          重试
        </button>
      </div>
    );
  }

  const [next, later] = data.upcoming;
  return (
    <div className="roadmap-card glass">
      <div className="roadmap-top">
        <div className="roadmap-top-main">
          <span className="roadmap-kicker">RSI RELEASE VIEW</span>
          <div className="roadmap-live-row">
            {data.liveVersion && (
              <span className="roadmap-live">
                <i aria-hidden="true" />
                LIVE {data.liveVersion}
              </span>
            )}
            {data.ptuVersion && <span className="roadmap-live roadmap-ptu">PTU {data.ptuVersion}</span>}
          </div>
        </div>
        <button
          type="button"
          className="roadmap-refresh"
          onClick={() => void load(true)}
          disabled={loading}
          aria-label="刷新官方路线图"
          title="刷新官方路线图"
        >
          <RefreshCw size={16} className={loading ? "spinning" : undefined} aria-hidden="true" />
        </button>
      </div>

      {next ? (
        <>
          <div className="roadmap-next">
            <div className="roadmap-next-head">
              <div>
                <span className="roadmap-kicker">下一版本</span>
                <div className="roadmap-next-name">{next.name}</div>
                <p className="roadmap-next-meta">
                  {[next.timing, featureCountLabel(next)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className={`roadmap-status status-${statusTone(next.status)}`}>{statusLabel(next.status)}</span>
            </div>
            {next.features.length > 0 && (
              <ul className="roadmap-features">
                {next.features.map((feature) => (
                  <li key={feature.name}>
                    <span>{feature.name}</span>
                    {feature.status && feature.status !== next.status && <em>{statusLabel(feature.status)}</em>}
                  </li>
                ))}
              </ul>
            )}
            {next.featureCount > next.features.length && (
              <p className="roadmap-more">{moreFeaturesLabel(next.featureCount - next.features.length)}</p>
            )}
          </div>

          {later && (
            <div className="roadmap-later">
              <span className="roadmap-later-main">
                <b>{later.name}</b>
                <small>{[later.timing, featureCountLabel(later)].filter(Boolean).join(" · ")}</small>
              </span>
              <span className={`roadmap-status status-${statusTone(later.status)}`}>{statusLabel(later.status)}</span>
            </div>
          )}
        </>
      ) : (
        <p className="roadmap-empty">官方 Release View 暂未列出后续版本。</p>
      )}

      <div className="roadmap-foot">
        <span>{error ? "刷新失败，显示上次路线图" : data.updatedAt ? `路线图更新于 ${formatDay(data.updatedAt)}` : "官方 Release View"}</span>
        {data.latestRoundup ? (
          <a href={data.latestRoundup.url} target="_blank" rel="noreferrer noopener">
            Roadmap Roundup · {data.latestRoundup.date}
          </a>
        ) : (
          <a href={RSI_ROADMAP_URL} target="_blank" rel="noreferrer noopener">
            官方 Release View
          </a>
        )}
      </div>
    </div>
  );
}
