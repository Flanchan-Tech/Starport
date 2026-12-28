export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Math.round(n).toLocaleString("en-US");
}

export function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export function fmtCredits(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return "¤" + Math.round(n).toLocaleString("en-US");
}

export function fmtCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (Math.abs(n) >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B";
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (Math.abs(n) >= 10_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return Math.round(n).toLocaleString("en-US");
}

export function fmtSpeed(mps: number | null | undefined): string {
  if (!mps) return "—";
  return Math.round(mps).toLocaleString("en-US") + " m/s";
}

/** Quantum speed in m/s, expressed as a fraction of c. */
export function fmtQuantumSpeed(mps: number | null | undefined): string {
  if (!mps) return "—";
  return (mps / 299_792_458).toFixed(2) + " c";
}

/** Quantum range in meters, expressed in Gm. */
export function fmtRange(meters: number | null | undefined): string {
  if (!meters) return "—";
  return (meters / 1_000_000_000).toFixed(1) + " Gm";
}

export function fmtMass(kg: number | null | undefined): string {
  if (!kg) return "—";
  if (kg >= 1_000_000) return (kg / 1_000_000).toFixed(1) + " kt";
  return (kg / 1_000).toFixed(1) + " t";
}

export function fmtLength(m: number | null | undefined): string {
  if (!m) return "—";
  return m.toFixed(1).replace(/\.0$/, "") + " m";
}

export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
  if (!withTime) return date;
  return date + " " + d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = Date.now() - t;
  const day = 86_400_000;
  if (diff < day) return "今天";
  if (diff < day * 2) return "昨天";
  if (diff < day * 30) return Math.floor(diff / day) + " 天前";
  if (diff < day * 365) return Math.floor(diff / (day * 30)) + " 个月前";
  return Math.floor(diff / (day * 365)) + " 年前";
}

export function fmtDuration(seconds: number | null | undefined): string {
  if (!seconds) return "—";
  const m = Math.round(seconds / 60);
  if (m < 60) return m + " 分钟";
  return Math.floor(m / 60) + " 小时 " + (m % 60) + " 分";
}

export function fmtMissionReward(min: number, max: number): string {
  if (!min && !max) return "—";
  const lo = fmtCompact(min);
  const hi = fmtCompact(max);
  return min === max || !max ? lo : `${lo} – ${hi}`;
}

export function classNames(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
