import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { fmtInt, fmtUsd } from "../lib/format";
import {
  isCampaignCacheFresh,
  loadCampaign,
  readCampaignCache,
  type CampaignSummary,
} from "../lib/campaign";

const MILESTONE_STEP = 100_000_000;

function fmtUsdCompact(value: number): string {
  const abs = Math.abs(value);
  let formatted: string;
  if (abs >= 1_000_000_000) formatted = `${(abs / 1_000_000_000).toFixed(2).replace(/\.?0+$/, "")}B`;
  else if (abs >= 1_000_000) formatted = `${(abs / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  else if (abs >= 1_000) formatted = `${(abs / 1_000).toFixed(1).replace(/\.?0+$/, "")}K`;
  else formatted = Math.round(abs).toLocaleString("en-US");
  return `${value < 0 ? "-" : ""}$${formatted}`;
}

function fmtMilestone(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return fmtUsd(value);
}

function formatDay(timestamp: number): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function deltaCount(value: number | null): string {
  if (value === null) return "—";
  return `${value >= 0 ? "+" : "-"}${fmtInt(Math.abs(value))}`;
}

function deltaMoney(value: number | null): string {
  if (value === null) return "—";
  return `${value >= 0 ? "+" : ""}${fmtUsdCompact(value)}`;
}

/**
 * Crowdfunding milestone card. It shows the latest total, the next $100M
 * integer milestone and the change since the previous daily snapshot.
 */
export function CampaignPanel() {
  const [data, setData] = useState<CampaignSummary | null>(() => readCampaignCache());
  const [loading, setLoading] = useState(() => {
    const cached = readCampaignCache();
    return !cached || !isCampaignCacheFresh(cached);
  });
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async (force = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    const result = await loadCampaign(force);
    if (result.data) setData(result.data);
    setError(result.error);
    setLoading(false);
    inFlight.current = false;
  }, []);

  useEffect(() => {
    const cached = readCampaignCache();
    if (cached && isCampaignCacheFresh(cached)) {
      setData(cached);
      setLoading(false);
      return;
    }
    void load(false);
  }, [load]);

  if (!data) {
    if (loading) {
      return (
        <div className="campaign-card glass campaign-placeholder" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>正在读取众筹统计…</span>
        </div>
      );
    }
    return (
      <div className="campaign-card glass campaign-placeholder">
        <div className="campaign-placeholder-text">
          <b>众筹统计暂时无法读取</b>
          <span>{error || "检查网络后重试，或直接打开官方众筹页。"}</span>
        </div>
        <button type="button" className="btn btn-secondary btn-compact" onClick={() => void load(true)} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spinning" : undefined} aria-hidden="true" />
          重试
        </button>
      </div>
    );
  }

  const nextMilestone = Math.floor(data.funds / MILESTONE_STEP) * MILESTONE_STEP + MILESTONE_STEP;
  const lowerMilestone = nextMilestone - MILESTONE_STEP;
  const progress = Math.min(100, Math.max(0, ((data.funds - lowerMilestone) / MILESTONE_STEP) * 100));

  return (
    <div className="campaign-card glass">
      <div className="campaign-top">
        <div className="campaign-total">
          <span className="campaign-kicker">STAR CITIZEN FUNDING</span>
          <strong>{fmtUsd(data.funds)}</strong>
          <span className="campaign-sub">累计众筹 · 统计于 {formatDay(data.timestamp) || "—"}</span>
        </div>
        <button
          type="button"
          className="campaign-refresh"
          onClick={() => void load(true)}
          disabled={loading}
          aria-label="刷新众筹统计"
          title="刷新众筹统计"
        >
          <RefreshCw size={16} className={loading ? "spinning" : undefined} aria-hidden="true" />
        </button>
      </div>

      <div className="campaign-meter">
        <div className="campaign-meter-head">
          <span>下一里程碑</span>
          <b>{fmtMilestone(nextMilestone)}</b>
        </div>
        <div
          className="campaign-progress"
          role="progressbar"
          aria-label="距离下一众筹里程碑"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 10) / 10}
        >
          <i style={{ width: `${progress}%` }} />
        </div>
        <div className="campaign-meter-foot">
          <span>还差 {fmtUsd(nextMilestone - data.funds)}</span>
          <span>{progress.toFixed(1)}%</span>
        </div>
      </div>

      <div className="campaign-stats">
        <div>
          <b>{fmtInt(data.supporters)}</b>
          <span>支持者</span>
        </div>
        <div>
          <b>{deltaMoney(data.fundsDelta)}</b>
          <span>较上次金额</span>
        </div>
        <div>
          <b>{deltaCount(data.supportersDelta)}</b>
          <span>较上次人数</span>
        </div>
      </div>

      <div className="campaign-foot">
        <span>{error ? "刷新失败，显示上次统计" : "数据来自 Star Citizen Wiki API"}</span>
        <span>{data.previous ? `上次统计 ${formatDay(data.previous.timestamp)}` : "历史对比暂不可用"}</span>
      </div>
    </div>
  );
}
