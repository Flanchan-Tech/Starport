import { Outlet, useLocation } from "react-router-dom";
import { TabBar } from "./TabBar";
import { useTheme } from "../context/ThemeContext";
import { wallpaperImage } from "../lib/theme";

export function AppShell() {
  const { theme } = useTheme();
  const { pathname } = useLocation();
  const image = wallpaperImage(theme);

  return (
    <div className="app">
      <div
        className={`wallpaper ${image ? "" : "no-image"}`}
        style={image ? { backgroundImage: `url("${image}")` } : undefined}
        aria-hidden="true"
      />
      <div className="app-scrim" aria-hidden="true" />
      <div className="app-column" data-route={pathname}>
        <Outlet />
      </div>
      <TabBar />
    </div>
  );
}
