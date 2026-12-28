import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import { classNames } from "../lib/format";

interface SectionHeadProps {
  index?: string;
  label?: string;
  title: string;
  to?: string;
  /** External link, used by the events and server-status sections. */
  href?: string;
  toLabel?: string;
}

export function SectionHead({ index, label, title, to, href, toLabel = "查看全部" }: SectionHeadProps) {
  return (
    <div className="section-head">
      <div className="section-head-text">
        {(index || label) && (
          <div className="eyebrow">
            {index && <span className="eyebrow-index">{index}</span>}
            {label && <span>{label}</span>}
          </div>
        )}
        <h2 className="section-title">{title}</h2>
      </div>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer noopener" className="section-link">
          {toLabel}
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      ) : (
        to && (
          <Link to={to} className="section-link">
            {toLabel}
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        )
      )}
    </div>
  );
}

interface PageIntroProps {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
}

export function PageIntro({ eyebrow, title, description, aside }: PageIntroProps) {
  return (
    <div className="page-intro">
      <div className="page-intro-main">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {aside && <div className="page-intro-aside">{aside}</div>}
    </div>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  return (
    <div className="empty-state glass">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-note" role="alert">
      <AlertCircle size={17} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="text-btn" onClick={onRetry}>
          <RefreshCw size={13} aria-hidden="true" />
          重试
        </button>
      )}
    </div>
  );
}

export function LoadingRows({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={classNames("loading-rows", className)} aria-label="正在加载" role="status">
      {Array.from({ length: count }).map((_, i) => (
        <div className="skeleton-row glass" key={i}>
          <div className="skeleton skeleton-img" />
          <div className="skeleton-col">
            <div className="skeleton skeleton-line" style={{ width: "42%" }} />
            <div className="skeleton skeleton-line" style={{ width: "72%" }} />
            <div className="skeleton skeleton-line" style={{ width: "56%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Spinner({ label = "加载中" }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={classNames("switch", checked && "on")}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-thumb" />
    </button>
  );
}

export interface StatItem {
  label: string;
  value: ReactNode;
  hint?: string;
}

export function StatGrid({ items, columns = 2 }: { items: StatItem[]; columns?: 2 | 3 | 4 }) {
  return (
    <div className={classNames("stat-grid", `cols-${columns}`)}>
      {items.map((item) => (
        <div className="stat-cell" key={item.label}>
          <div className="stat-cell-label">{item.label}</div>
          <div className="stat-cell-value">{item.value}</div>
          {item.hint && <div className="stat-cell-hint">{item.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function Tag({
  children,
  tone = "accent",
  className,
}: {
  children: ReactNode;
  tone?: "accent" | "neutral" | "warn" | "good" | "bad";
  className?: string;
}) {
  return <span className={classNames("tag", `tag-${tone}`, className)}>{children}</span>;
}

export function SkeletonBlock({ height = 120, className }: { height?: number; className?: string }) {
  return <div className={classNames("skeleton skeleton-block", className)} style={{ height }} aria-hidden="true" />;
}
