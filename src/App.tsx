import { useEffect, useRef } from "react";
import { BrowserRouter, HashRouter, Link, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { listen } from "@tauri-apps/api/event";
import { Compass } from "lucide-react";
import { DataProvider } from "./data";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { LanguageProvider } from "./context/LanguageContext";
import { ToastProvider } from "./context/ToastContext";
import { AppShell } from "./components/AppShell";
import { TopBar } from "./components/TopBar";
import { EmptyState } from "./components/Ui";
import { HomePage } from "./pages/HomePage";
import { ShipsPage } from "./pages/ShipsPage";
import { ShipDetailPage } from "./pages/ShipDetailPage";
import { CalculatorPage } from "./pages/CalculatorPage";
import { CodexPage } from "./pages/CodexPage";
import { CodexItemPage } from "./pages/CodexItemPage";
import { DatabasePage } from "./pages/DatabasePage";
import { CraftPage } from "./pages/CraftPage";
import { MarketPage } from "./pages/MarketPage";
import { TradePage } from "./pages/TradePage";
import { MiningPage } from "./pages/MiningPage";
import { MePage } from "./pages/MePage";
import { SettingsPage } from "./pages/SettingsPage";
import { SearchPage } from "./pages/SearchPage";
import { GameLogPage } from "./pages/GameLogPage";
import { LocalizationPage } from "./pages/LocalizationPage";
import { GameSettingsPage } from "./pages/GameSettingsPage";
import { OverlaySearchPage } from "./pages/OverlaySearchPage";
import { isTauriDesktop, openExternal } from "./lib/platform";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NativeBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;
  const { theme } = useTheme();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let remove: (() => void) | undefined;
    let alive = true;
    CapacitorApp.addListener("backButton", ({ canGoBack }) => {
      if (document.querySelector(".sheet-backdrop")) {
        window.dispatchEvent(new Event("starport:close-sheet"));
        return;
      }
      if (canGoBack) {
        window.history.back();
      } else if (locationRef.current.pathname !== "/") {
        navigate("/", { replace: true });
      } else {
        CapacitorApp.exitApp();
      }
    }).then((listener) => {
      if (alive) remove = () => listener.remove();
      else listener.remove();
    });
    return () => {
      alive = false;
      remove?.();
    };
  }, [navigate]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    // The home hero and ship-detail hero sit behind the status bar and are dark,
    // so their status-bar icons must be light even in the light theme.
    const darkBackdrop = location.pathname === "/" || /^\/ships\/[^/]+$/.test(location.pathname);
    const useLightIcons = theme.mode === "dark" || darkBackdrop;
    (async () => {
      try {
        await StatusBar.setOverlaysWebView({ overlay: true });
        await StatusBar.setBackgroundColor({ color: "#00000000" });
        if (!cancelled) {
          await StatusBar.setStyle({ style: useLightIcons ? Style.Light : Style.Dark });
        }
      } catch {
        // The status bar plugin is best-effort; the CSS safe-area layout still applies.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [theme.mode, location.pathname]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    document.documentElement.classList.add("native");
    const timer = window.setTimeout(() => {
      SplashScreen.hide().catch(() => undefined);
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  return null;
}

/**
 * Desktop-only (Tauri / WebView2) conveniences: open external links in the
 * system browser and provide familiar Windows keyboard shortcuts.
 */
function DesktopBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!isTauriDesktop()) return;
    let alive = true;
    let unlisten: (() => void) | undefined;
    void listen<string>("overlay:navigate", (event) => {
      const path = event.payload;
      // The overlay window must stay on its own palette route even if it also
      // receives the navigation event.
      if (window.location.hash.startsWith("#/overlay")) return;
      if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) navigate(path);
    })
      .then((fn) => {
        if (alive) unlisten = fn;
        else fn();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      unlisten?.();
    };
  }, [navigate]);

  useEffect(() => {
    if (!isTauriDesktop()) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      if (!modifier || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        navigate("/search");
      } else if (key === ",") {
        event.preventDefault();
        navigate("/settings");
      }
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest("a") : null;
      if (!target || target.getAttribute("target") !== "_blank") return;
      const href = target.getAttribute("href") ?? "";
      if (!/^https?:\/\//i.test(href)) return;
      event.preventDefault();
      void openExternal(href).catch(() => undefined);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onClick, true);
    };
  }, [navigate]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="page">
      <TopBar back title="页面未找到" />
      <div className="page-pad">
        <EmptyState
          icon={<Compass size={28} aria-hidden="true" />}
          title="这片星域还没有航图"
          text="你要找的页面不存在，可能链接写错了，或功能仍在建造中。"
          action={<Link to="/" className="btn btn-primary">回到首页</Link>}
        />
      </div>
    </div>
  );
}

export default function App() {
  const Router = isTauriDesktop() ? HashRouter : BrowserRouter;
  return (
    <LanguageProvider>
      <ThemeProvider>
        <ToastProvider>
          <Router>
            <DataProvider>
              <ScrollToTop />
              <NativeBridge />
              <DesktopBridge />
              <Routes>
                <Route path="/overlay" element={<OverlaySearchPage />} />
                <Route element={<AppShell />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/ships" element={<ShipsPage />} />
                  <Route path="/ships/:id" element={<ShipDetailPage />} />
                  <Route path="/calculator" element={<CalculatorPage />} />
                  <Route path="/codex" element={<DatabasePage />} />
                  <Route path="/craft" element={<CraftPage />} />
                  <Route path="/uex" element={<CodexPage />} />
                  <Route path="/codex/item/:id" element={<CodexItemPage />} />
                  <Route path="/database" element={<DatabasePage />} />
                  <Route path="/market" element={<MarketPage />} />
                  <Route path="/trade" element={<TradePage />} />
                  <Route path="/mining" element={<MiningPage />} />
                  <Route path="/me" element={<MePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/logbook" element={<GameLogPage />} />
                  <Route path="/localization" element={<LocalizationPage />} />
                  <Route path="/game-settings" element={<GameSettingsPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </DataProvider>
          </Router>
        </ToastProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
