import { Outlet, useLocation } from "react-router-dom";
import { TabBar } from "./TabBar";
import { DesktopSidebar } from "./DesktopSidebar";
import { useTheme } from "../context/ThemeContext";
import { wallpaperImage } from "../lib/theme";
import { useMediaQuery } from "../lib/useMediaQuery";
import { classNames } from "../lib/format";

export function AppShell() {
  const { theme } = useTheme();
  const { pathname } = useLocation();
  const image = wallpaperImage(theme);
  const desktop = useMediaQuery("(min-width: 1024px)");

  return (
    <div className={classNames("app", desktop && "is-desktop")}>
      <div
        className={`wallpaper ${image ? "" : "no-image"}`}
        style={image ? { backgroundImage: `url("${image}")` } : undefined}
        aria-hidden="true"
      />
      <div className="app-scrim" aria-hidden="true" />
      {desktop && <DesktopSidebar />}
      <div className="app-workspace">
        <div className="app-column" data-route={pathname}>
          <Outlet />
        </div>
      </div>
      {!desktop && <TabBar />}
    </div>
  );
}
