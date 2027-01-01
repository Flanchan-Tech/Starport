import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  FileText,
  Gauge,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  Route,
  ScrollText,
  ShieldCheck,
  Ship,
  Wrench,
} from "lucide-react";
import { useData } from "../data";
import { EmptyState, ErrorNote, PageIntro, Spinner, StatGrid, Tag } from "../components/Ui";
import { GameInstallPicker } from "../components/GameInstallPicker";
import { useGameInstallations } from "../hooks/useGameInstallations";
import { classNames } from "../lib/format";
import { isTauriDesktop } from "../lib/platform";
import {
  analyzeGameLog,
  areaLabel,
  componentLabel,
  errorMessage,
  fmtBytes,
  fmtDateTime,
  fmtDuration,
  fmtShortDate,
  fmtTime,
  portLabel,
  shortHash,
  withTimeout,
  type GameLogReport,
  type LoadoutChange,
  type TimelineEvent,
} from "../lib/gameDesktop";

type EventCategory = "move" | "vehicle" | "ops";
type EventFilter = "all" | EventCategory;

const CATEGORY_BY_KIND: Record<string, EventCategory> = {
  "session-start": "move",
  "session-end": "move",
  "area-enter": "move",
  "area-exit": "move",
  transport: "move",
  "vehicle-board": "vehicle",
  "vehicle-leave": "vehicle",
  "control-release": "vehicle",
  "vehicle-spawn": "ops",
  "vehicle-stow": "ops",
  loadout: "ops",
  claim: "ops",
};

const FILTERS: { id: EventFilter; label: string }[] = [
  { id: "all", label: "全部事件" },
  { id: "move", label: "移动路线" },
  { id: "vehicle", label: "载舰动态" },
  { id: "ops", label: "配装与操作" },
];

function categoryOf(kind: string): EventCategory {
  return CATEGORY_BY_KIND[kind] ?? "ops";
}

function iconFor(kind: string): LucideIcon {
  switch (kind) {
    case "session-start":
      return LogIn;
    case "session-end":
      return LogOut;
    case "area-enter":
    case "area-exit":
      return MapPin;
    case "transport":
      return Route;
    case "vehicle-board":
    case "vehicle-leave":
    case "control-release":
    case "vehicle-spawn":
      return Ship;
    case "vehicle-stow":
      return Archive;
    case "loadout":
      return Wrench;
    case "claim":
      return ShieldCheck;
    default:
      return Gauge;
  }
}

function ChangeRow({
  change,
  componentName,
}: {
  change: LoadoutChange;
  componentName: (className?: string | null) => string;
}) {
  return (
    <li className="gt-change">
      <span className="gt-change-port">{portLabel(change.port)}</span>
      <span className="gt-change-parts">
        {change.removed ? (
          <span className="gt-part" title={change.removed}>
            {componentName(change.removed)}
          </span>
        ) : (
          <span className="gt-part gt-part-empty">（空）</span>
        )}
        <ArrowRight size={13} aria-hidden="true" />
        {change.added ? (
          <span className="gt-part gt-part-new" title={change.added}>
            {componentName(change.added)}
          </span>
        ) : (
          <span className="gt-part gt-part-empty">（移除）</span>
        )}
      </span>
    </li>
  );
}

export function GameLogPage() {
  const desktop = isTauriDesktop();
  const { components } = useData();
  const {
    installations,
    root,
    setRoot,
    loading: installLoading,
    error: installError,
    refresh,
    selectManual,
  } = useGameInstallations();
  const [report, setReport] = useState<GameLogReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventFilter>("all");
  const requestRef = useRef(0);

  const loadReport = useCallback(async (target: string) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await withTimeout(
        analyzeGameLog(target),
        20_000,
        "解析 Game.log 超时（20 秒）。请点击「重试」；若日志仍在写入或文件过大，请稍候再试。",
      );
      if (requestId === requestRef.current) setReport(result);
    } catch (caught) {
      if (requestId === requestRef.current) {
        setReport(null);
        setError(errorMessage(caught));
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!desktop || !root) {
      setReport(null);
      return;
    }
    setReport(null);
    void loadReport(root);
  }, [desktop, root, loadReport]);

  const componentName = useMemo(() => {
    const map = new Map<string, string>();
    for (const component of components) {
      if (component.className) {
        map.set(component.className.toLowerCase(), `${component.manufacturer} ${component.name}`.trim());
      }
    }
    return (className?: string | null) => {
      if (!className) return "—";
      return map.get(className.toLowerCase()) ?? componentLabel(className);
    };
  }, [components]);

  const sessionEvents = useMemo(() => {
    const map = new Map<number, TimelineEvent[]>();
    if (!report) return map;
    for (const event of report.timeline) {
      if (event.session == null) continue;
      const list = map.get(event.session) ?? [];
      list.push(event);
      map.set(event.session, list);
    }
    return map;
  }, [report]);

  const counts = useMemo(() => {
    const result: Record<EventFilter, number> = { all: 0, move: 0, vehicle: 0, ops: 0 };
    for (const event of report?.timeline ?? []) {
      result.all += 1;
      result[categoryOf(event.kind)] += 1;
    }
    return result;
  }, [report]);

  if (!desktop) {
    return (
      <div className="page game-tools-page logbook-page">
        <div className="page-pad">
          <PageIntro
            eyebrow="WINDOWS 特色 · 航行分析"
            title="航行日志"
            description="读取本机 Star Citizen 的 Game.log，重建本次游玩的移动路线、载具活动与配装 / 索赔操作。"
          />
          <EmptyState
            icon={<ScrollText size={28} aria-hidden="true" />}
            title="仅 Windows 桌面版支持"
            text="航行日志需要读取本机安装的《星际公民》Game.log，只在 Windows 桌面版中提供。手机与网页版不会读取本机文件。"
            action={
              <Link to="/" className="btn btn-primary">
                回到首页
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const stats = report?.stats;
  const meta = report?.meta;

  return (
    <div className="page game-tools-page logbook-page">
      <div className="page-pad">
        <PageIntro
          eyebrow="WINDOWS 特色 · 航行分析"
          title="航行日志"
          description="读取本机 Star Citizen 的 Game.log，按会话重建移动路线、载具活动与配装 / 索赔操作。日志只在本机解析，不会上传。"
          aside={
            <button
              type="button"
              className="btn btn-ghost btn-compact"
              onClick={() => root && void loadReport(root)}
              disabled={loading || !root}
            >
              <RefreshCw size={14} aria-hidden="true" />
              重新读取
            </button>
          }
        />

        <GameInstallPicker
          installations={installations}
          value={root}
          loading={installLoading}
          busy={loading}
          onSelect={setRoot}
          onManual={selectManual}
          onRefresh={refresh}
        />

        {installError && <ErrorNote message={installError} onRetry={refresh} />}
        {error && <ErrorNote message={error} onRetry={() => root && void loadReport(root)} />}
        {(installLoading || (loading && !report)) && (
          <div className="gt-loading">
            <Spinner label="正在解析 Game.log…" />
          </div>
        )}

        {report && stats && meta && (
          <>
            <section className="glass gt-logfile" aria-label="日志文件">
              <div className="gt-logfile-main">
                <span className="gt-logfile-icon" aria-hidden="true">
                  <FileText size={20} />
                </span>
                <div className="gt-logfile-text">
                  <div className="gt-logfile-name">
                    <b>{report.path.split(/[\\/]/).slice(-2).join("\\") || "Game.log"}</b>
                    <Tag tone="good">只读解析</Tag>
                  </div>
                  <div className="gt-logfile-path" title={report.path}>
                    {report.path}
                  </div>
                </div>
              </div>
              <div className="gt-logfile-meta">
                <span>
                  构建 <b>{meta.build ?? "—"}</b>
                </span>
                <span>
                  版本 <b>{meta.gameVersion ?? "—"}</b>
                </span>
                <span>
                  玩家 <b>{meta.playerName ?? "—"}</b>
                </span>
                <span>
                  日志时间{" "}
                  <b>
                    {fmtShortDate(stats.firstTimestampMs)} – {fmtShortDate(stats.lastTimestampMs)}
                  </b>
                </span>
                <span title={report.sha256}>
                  SHA-256 <b>{shortHash(report.sha256)}</b>
                </span>
                <span>
                  大小 <b>{fmtBytes(report.fileSize)}</b>
                </span>
              </div>
            </section>

            <section className="glass gt-kpis" aria-label="本次日志概览">
              <StatGrid
                columns={4}
                items={[
                  {
                    label: "PU 会话",
                    value: stats.puSessions,
                    hint: `共解析 ${stats.totalLines.toLocaleString()} 行日志`,
                  },
                  {
                    label: "PU 游玩时长",
                    value: fmtDuration(stats.puDurationMs),
                    hint: meta.lastTimestampMs ? `最后记录 ${fmtDateTime(meta.lastTimestampMs)}` : undefined,
                  },
                  {
                    label: "识别的载具",
                    value: stats.vehicleCount,
                    hint: `登舰 / 离舰共 ${stats.channelChanges} 次`,
                  },
                  {
                    label: "操作与事件",
                    value: stats.timelineEvents,
                    hint: `配装 ${stats.loadoutChanges} · 索赔 ${stats.claims} · 出货 ${stats.vehicleSpawns}`,
                  },
                ]}
              />
            </section>

            <div className="gt-filter-row" role="group" aria-label="事件筛选">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={classNames("chip", filter === item.id && "active")}
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                  <span className="chip-count">{counts[item.id]}</span>
                </button>
              ))}
              <span className="gt-filter-hint">时间按本机时区显示 · 轨迹由事件重建</span>
            </div>

            {report.sessions.length === 0 ? (
              <EmptyState
                icon={<ScrollText size={28} aria-hidden="true" />}
                title="日志里还没有 PU 会话"
                text="Game.log 中尚未发现进入 PU 宇宙的记录。进入游戏（或查看菜单）后再回来重新读取。"
                action={
                  <button type="button" className="btn btn-primary" onClick={() => root && void loadReport(root)}>
                    重新读取
                  </button>
                }
              />
            ) : (
              <div className="gt-log-layout">
                <div className="gt-sessions">
                  {report.sessions.map((session) => {
                    const events = (sessionEvents.get(session.index) ?? []).filter(
                      (event) => filter === "all" || categoryOf(event.kind) === filter,
                    );
                    return (
                      <section key={session.index} className="glass gt-session">
                        <header className="gt-session-head">
                          <div className="gt-session-title">
                            <span className="gt-session-index">{String(session.index + 1).padStart(2, "0")}</span>
                            <div>
                              <h2>{session.label}</h2>
                              <div className="gt-session-time">
                                {fmtShortDate(session.startedAtMs)} → {fmtTime(session.endedAtMs)} ·{" "}
                                {fmtDuration(session.durationMs)}
                              </div>
                            </div>
                          </div>
                          <div className="gt-session-tags">
                            <Tag tone="accent">{areaLabel(session.area)}</Tag>
                            {session.ended ? (
                              <Tag tone="neutral">已结束</Tag>
                            ) : (
                              <Tag tone="warn">日志结束时仍在进行</Tag>
                            )}
                          </div>
                        </header>
                        <div className="gt-session-meta">
                          {session.startLocationId && (
                            <span>
                              库存位置 ID <code>{session.startLocationId}</code>
                            </span>
                          )}
                          {session.endReason && <span>结束方式：{session.endReason}</span>}
                          {session.vehicles.length > 0 && <span>载具：{session.vehicles.join("、")}</span>}
                          <span>事件 {session.eventCount}</span>
                        </div>

                        {events.length === 0 ? (
                          <p className="gt-session-empty">该分类下没有记录。</p>
                        ) : (
                          <ol className="gt-timeline">
                            {events.map((event) => {
                              const Icon = iconFor(event.kind);
                              const category = categoryOf(event.kind);
                              return (
                                <li key={event.id} className={`gt-event is-${category}`}>
                                  <time className="gt-event-time" dateTime={event.timestamp}>
                                    {fmtTime(event.atMs)}
                                  </time>
                                  <span className="gt-event-rail" aria-hidden="true">
                                    <span className="gt-event-dot">
                                      <Icon size={14} />
                                    </span>
                                  </span>
                                  <div className="gt-event-body">
                                    <div className="gt-event-head">
                                      <span className="gt-event-title">{event.title}</span>
                                      {event.vehicle && (
                                        <Tag tone="neutral" className="gt-event-tag">
                                          {event.vehicle}
                                        </Tag>
                                      )}
                                      {event.status && (
                                        <Tag
                                          tone={event.status.toLowerCase() === "success" ? "good" : "warn"}
                                          className="gt-event-tag"
                                        >
                                          {event.status === "Success" ? "已受理" : event.status}
                                        </Tag>
                                      )}
                                    </div>
                                    <div className="gt-event-detail">{event.detail}</div>
                                    {event.changes.length > 0 && (
                                      <ul className="gt-changes">
                                        {event.changes.map((change, idx) => (
                                          <ChangeRow
                                            key={`${event.id}-${change.port}-${idx}`}
                                            change={change}
                                            componentName={componentName}
                                          />
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        )}
                      </section>
                    );
                  })}
                </div>

                <aside className="gt-rail">
                  <section className="glass gt-panel gt-vehicles">
                    <div className="gt-panel-head">
                      <span className="eyebrow">载具活动</span>
                      <span className="gt-panel-count">{report.vehicles.length} 艘</span>
                    </div>
                    {report.vehicles.length === 0 ? (
                      <p className="gt-muted">没有识别到载具频道或驾驶控制记录。</p>
                    ) : (
                      <ul className="gt-vehicle-list">
                        {report.vehicles.map((vehicle) => (
                          <li key={vehicle.name} className="gt-vehicle">
                            <div className="gt-vehicle-top">
                              <b>{vehicle.name}</b>
                              {vehicle.inChannel && <Tag tone="good">结束时在频道中</Tag>}
                            </div>
                            {vehicle.className && (
                              <code className="gt-vehicle-class">{vehicle.className}</code>
                            )}
                            <div className="gt-vehicle-stats">
                              <span>
                                <b>{vehicle.boardCount}</b>登舰
                              </span>
                              <span>
                                <b>{vehicle.leaveCount}</b>离舰
                              </span>
                              <span>
                                <b>{vehicle.controlReleaseCount}</b>释放控制
                              </span>
                              <span>
                                <b>{vehicle.spawnCount}</b>机库出货
                              </span>
                            </div>
                            <div className="gt-vehicle-foot">
                              <span>频道内 {fmtDuration(vehicle.boardedDurationMs)}</span>
                              {vehicle.sessionIndexes.length > 0 && (
                                <span>会话 {vehicle.sessionIndexes.map((i) => i + 1).join("、")}</span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="glass gt-panel gt-notes">
                    <div className="gt-panel-head">
                      <span className="eyebrow">分析边界</span>
                      <AlertTriangle size={15} aria-hidden="true" />
                    </div>
                    <ul>
                      {report.notes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </section>
                </aside>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
