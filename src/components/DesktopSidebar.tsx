import type { LucideIcon } from "lucide-react";
import {
  Boxes,
  Crosshair,
  Database,
  Hammer,
  House,
  Languages,
  Pickaxe,
  Rocket,
  Route,
  ScrollText,
  Search,
  Settings,
  SlidersHorizontal,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { APP_VERSION } from "../lib/about";
import { classNames } from "../lib/format";
import { isTauriDesktop } from "../lib/platform";
import { BrandMark } from "./BrandMark";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  active: (pathname: string) => boolean;
}

const PRIMARY: NavItem[] = [
  { to: "/", label: "首页", icon: House, active: (p) => p === "/" },
  { to: "/ships", label: "舰船", icon: Rocket, active: (p) => p === "/ships" || p.startsWith("/ships/") },
  { to: "/calculator", label: "配装", icon: Crosshair, active: (p) => p === "/calculator" || p.startsWith("/calculator/") },
  {
    to: "/codex",
    label: "资料库",
    icon: Database,
    active: (p) => p === "/codex" || p === "/database",
  },
  { to: "/me", label: "我的机库", icon: UserRound, active: (p) => p === "/me" },
];

const TOOLS: NavItem[] = [
  { to: "/craft", label: "蓝图制造台", icon: Hammer, active: (p) => p === "/craft" },
  { to: "/market", label: "贸易行情", icon: TrendingUp, active: (p) => p === "/market" },
  { to: "/trade", label: "贸易航线", icon: Route, active: (p) => p === "/trade" },
  { to: "/mining", label: "采矿求解", icon: Pickaxe, active: (p) => p === "/mining" },
  {
    to: "/uex",
    label: "UEX 物品图鉴",
    icon: Boxes,
    active: (p) => p === "/uex" || p.startsWith("/codex/item/"),
  },
];

const GAME: NavItem[] = [
  { to: "/logbook", label: "航行日志", icon: ScrollText, active: (p) => p === "/logbook" },
  { to: "/localization", label: "游戏汉化", icon: Languages, active: (p) => p === "/localization" },
  { to: "/game-settings", label: "游戏设置", icon: SlidersHorizontal, active: (p) => p === "/game-settings" },
];

function SideLink({ item, pathname, small = false }: { item: NavItem; pathname: string; small?: boolean }) {
  const Icon = item.icon;
  const current = item.active(pathname);
  return (
    <Link
      to={item.to}
      className={classNames("desktop-nav-item", small && "is-tool", current && "active")}
      aria-current={current ? "page" : undefined}
    >
      <span className="desktop-nav-icon">
        <Icon size={small ? 17 : 19} strokeWidth={current ? 2.2 : 1.8} aria-hidden="true" />
      </span>
      <span>{item.label}</span>
    </Link>
  );
}

/** Persistent left rail used on wide screens and in the Windows shell. */
export function DesktopSidebar() {
  const { pathname } = useLocation();
  const desktopShell = isTauriDesktop();

  return (
    <aside className="desktop-sidebar" aria-label="桌面导航">
      <Link to="/" className="desktop-brand" aria-label="星港首页">
        <span className="desktop-brand-mark">
          <BrandMark size={38} />
        </span>
        <span className="desktop-brand-text">
          <b>星港</b>
          <small>STARPORT · ORIGIN UI</small>
        </span>
      </Link>

      <Link to="/search" className="desktop-search" aria-label="全库搜索（Ctrl+K）">
        <Search size={16} aria-hidden="true" />
        <span>搜索星港…</span>
        <kbd>Ctrl K</kbd>
      </Link>

      <nav className="desktop-nav" aria-label="主要页面">
        <span className="desktop-nav-label">导航</span>
        {PRIMARY.map((item) => (
          <SideLink key={item.to} item={item} pathname={pathname} />
        ))}
      </nav>

      <nav className="desktop-nav" aria-label="工具">
        <span className="desktop-nav-label">工具</span>
        {TOOLS.map((item) => (
          <SideLink key={item.to} item={item} pathname={pathname} small />
        ))}
      </nav>

      {desktopShell && (
        <nav className="desktop-nav" aria-label="游戏">
          <span className="desktop-nav-label">游戏</span>
          {GAME.map((item) => (
            <SideLink key={item.to} item={item} pathname={pathname} small />
          ))}
        </nav>
      )}

      <div className="desktop-sidebar-spacer" />

      <nav className="desktop-nav desktop-nav-compact" aria-label="其他">
        <SideLink
          item={{ to: "/settings", label: "外观与设置", icon: Settings, active: (p) => p === "/settings" }}
          pathname={pathname}
          small
        />
      </nav>

      <div className="desktop-sidebar-foot">
        <div className="desktop-sidebar-status">
          <span className="desktop-status-dot" aria-hidden="true" />
          本地数据 · 离线可用
        </div>
        <div className="desktop-sidebar-version">
          <span>星港 STARPORT</span>
          <b>v{APP_VERSION}</b>
        </div>
        <small>{desktopShell ? "Windows 桌面版" : "桌面布局 · Web"}</small>
      </div>
    </aside>
  );
}
