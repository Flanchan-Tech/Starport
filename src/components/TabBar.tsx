import { Link, useLocation } from "react-router-dom";
import { Boxes, Crosshair, House, Rocket, UserRound } from "lucide-react";
import { classNames } from "../lib/format";

const TABS = [
  { to: "/", label: "首页", icon: House, group: ["/"] },
  { to: "/ships", label: "舰船", icon: Rocket, group: ["/ships"] },
  { to: "/calculator", label: "配装", icon: Crosshair, group: ["/calculator"] },
  { to: "/codex", label: "图鉴", icon: Boxes, group: ["/codex", "/database", "/uex", "/market", "/craft", "/trade", "/mining"] },
  { to: "/me", label: "我的", icon: UserRound, group: ["/me", "/settings"] },
];

export function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav className="tabbar" aria-label="主导航">
      {TABS.map((tab) => {
        const active = tab.group.some((g) => (g === "/" ? pathname === "/" : pathname === g || pathname.startsWith(g + "/")));
        const Icon = tab.icon;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={classNames("tab-item", active && "active")}
            aria-current={active ? "page" : undefined}
          >
            <span className="tab-icon">
              <Icon size={21} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
            </span>
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
