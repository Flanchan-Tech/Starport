export type ThemeMode = "light" | "dark";

export interface ThemeSettings {
  accent: string;
  glass: number;
  mode: ThemeMode;
  wallpaper: string;
  customWallpaper: string | null;
  heroVideo: boolean;
  reduceMotion: boolean;
}

export interface AccentPreset {
  id: string;
  name: string;
  en: string;
  hex: string;
}

export interface WallpaperPreset {
  id: string;
  name: string;
  note: string;
  image: string | null;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "origin", name: "起源浅蓝", en: "ORIGIN BLUE", hex: "#3db8f5" },
  { id: "cobalt", name: "深空钴蓝", en: "DEEP COBALT", hex: "#4a7dff" },
  { id: "nebula", name: "星云紫", en: "NEBULA VIOLET", hex: "#8d7cf8" },
  { id: "aurora", name: "极光青", en: "AURORA TEAL", hex: "#22cdb9" },
  { id: "corona", name: "日冕橙", en: "CORONA AMBER", hex: "#f59a4b" },
  { id: "emerald", name: "翡翠绿", en: "EMERALD", hex: "#3ecf8e" },
];

export const WALLPAPERS: WallpaperPreset[] = [
  { id: "cosmos", name: "星海 · 890 Jump", note: "起源旗舰驶离赫斯顿", image: "/wallpapers/cosmos.jpg" },
  { id: "600i", name: "云上 · 600i", note: "白色船体掠过 MicroTech", image: "/wallpapers/600i.jpg" },
  { id: "300i", name: "破晓 · 300i", note: "银色机身穿过晨雾", image: "/wallpapers/300i.jpg" },
  { id: "m60", name: "M60 · 官网头图", note: "RSI 官网当前头图海报", image: "/wallpapers/m60.jpg" },
  { id: "m50", name: "竞速 · M50", note: "机库里的 M50 Interceptor", image: "/wallpapers/m50.jpg" },
  { id: "starfield", name: "星海渐变", note: "纯 CSS 深空渐变，无图片", image: null },
];

export const DEFAULT_THEME: ThemeSettings = {
  accent: "#3db8f5",
  glass: 22,
  mode: "light",
  wallpaper: "cosmos",
  customWallpaper: null,
  heroVideo: true,
  reduceMotion: false,
};

export const THEME_STORAGE_KEY = "starport.theme.v1";

export function normalizeHex(input: string): string | null {
  let s = input.trim();
  if (!s.startsWith("#")) s = "#" + s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    s = "#" + s.slice(1).split("").map((c) => c + c).join("");
  }
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? "#3db8f5";
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}

export function mixColor(a: string, b: string, amount: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([ca[0] + (cb[0] - ca[0]) * amount, ca[1] + (cb[1] - ca[1]) * amount, ca[2] + (cb[2] - ca[2]) * amount]);
}

function channelLum(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function luminance(rgb: [number, number, number]): number {
  return 0.2126 * channelLum(rgb[0]) + 0.7152 * channelLum(rgb[1]) + 0.0722 * channelLum(rgb[2]);
}

export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function onAccentColor(hex: string): string {
  const bg = hexToRgb(hex);
  const dark: [number, number, number] = [5, 28, 45];
  const light: [number, number, number] = [255, 255, 255];
  return contrastRatio(bg, dark) >= contrastRatio(bg, light) ? "#051c2d" : "#ffffff";
}

export function glassAlpha(glass: number, mode: ThemeMode): number {
  const t = Math.max(0, Math.min(36, glass)) / 36;
  return mode === "light" ? 0.84 - t * 0.36 : 0.8 - t * 0.33;
}

export function applyTheme(theme: ThemeSettings): void {
  const root = document.documentElement;
  const accent = normalizeHex(theme.accent) ?? DEFAULT_THEME.accent;
  const [r, g, b] = hexToRgb(accent);
  const mode = theme.mode;
  const strong = mode === "light" ? mixColor(accent, "#04263e", 0.62) : mixColor(accent, "#ffffff", 0.2);
  const soft = mode === "light" ? mixColor(accent, "#ffffff", 0.72) : mixColor(accent, "#071a2d", 0.74);
  root.dataset.theme = mode;
  root.dataset.reduceMotion = theme.reduceMotion ? "true" : "false";
  root.dataset.glass = theme.glass <= 0 ? "off" : "on";
  root.style.colorScheme = mode;
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-rgb", `${r} ${g} ${b}`);
  root.style.setProperty("--accent-strong", strong);
  root.style.setProperty("--accent-soft", soft);
  root.style.setProperty("--on-accent", onAccentColor(accent));
  const alpha = glassAlpha(theme.glass, mode);
  root.style.setProperty("--glass-blur", `${Math.max(0, Math.min(36, theme.glass))}px`);
  root.style.setProperty("--glass-alpha", alpha.toFixed(3));
  root.style.setProperty("--glass-alpha-strong", Math.min(0.96, alpha + 0.16).toFixed(3));
  root.style.setProperty("--glass-alpha-soft", Math.max(0.3, alpha - 0.1).toFixed(3));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", mode === "light" ? "#0b2338" : "#061422");
}

export function loadTheme(): ThemeSettings {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>;
    return {
      ...DEFAULT_THEME,
      ...parsed,
      accent: normalizeHex(parsed.accent ?? "") ?? DEFAULT_THEME.accent,
      glass: typeof parsed.glass === "number" ? Math.max(0, Math.min(36, parsed.glass)) : DEFAULT_THEME.glass,
      mode: parsed.mode === "dark" ? "dark" : "light",
    };
  } catch {
    return DEFAULT_THEME;
  }
}

export function wallpaperImage(theme: ThemeSettings): string | null {
  if (theme.wallpaper === "custom") return theme.customWallpaper;
  return WALLPAPERS.find((w) => w.id === theme.wallpaper)?.image ?? null;
}
