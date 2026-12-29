import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Database,
  ExternalLink,
  GitBranch,
  Image as ImageIcon,
  Info,
  Languages,
  Monitor,
  Moon,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { useData, useDataRuntime } from "../data";
import { useTheme } from "../context/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { useToast } from "../context/ToastContext";
import { TopBar } from "../components/TopBar";
import { PageIntro, Switch } from "../components/Ui";
import { BrandMark } from "../components/BrandMark";
import {
  ACCENT_PRESETS,
  normalizeHex,
  THEME_STORAGE_KEY,
  WALLPAPERS,
  type ThemeMode,
} from "../lib/theme";
import { classNames, fmtInt } from "../lib/format";
import { APP_GITHUB_LABEL, APP_GITHUB_URL, APP_VERSION } from "../lib/about";
import { isTauriDesktop } from "../lib/platform";

export function SettingsPage() {
  const desktopShell = isTauriDesktop();
  const { theme, updateTheme, resetTheme } = useTheme();
  const { language, setLanguage, languages } = useLanguage();
  const { toast } = useToast();
  const data = useData();
  const runtime = useDataRuntime();
  const { status: updateStatus } = runtime;
  const fileRef = useRef<HTMLInputElement>(null);
  const [hexInput, setHexInput] = useState(theme.accent);
  const [hexError, setHexError] = useState<string | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);

  useEffect(() => {
    setHexInput(theme.accent);
  }, [theme.accent]);

  const applyHex = () => {
    const normalized = normalizeHex(hexInput);
    if (!normalized) {
      setHexError("请输入 6 位十六进制颜色，例如 #3DB8F5");
      return;
    }
    setHexError(null);
    setHexInput(normalized);
    updateTheme({ accent: normalized });
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setBgError(null);
    if (!file.type.startsWith("image/")) {
      setBgError("请选择 JPG、PNG 或 WebP 格式的图片。");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setBgError("图片超过 20 MB，请换一张更小的图片。");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas unavailable");
        ctx.fillStyle = "#071624";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        const nextTheme = { ...theme, wallpaper: "custom", customWallpaper: dataUrl };
        try {
          localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(nextTheme));
        } catch {
          setBgError("图片处理后仍然过大，无法保存到本机。请换一张分辨率更低的图片。");
          return;
        }
        updateTheme({ wallpaper: "custom", customWallpaper: dataUrl });
        toast("自定义背景已应用");
      } catch {
        setBgError("图片处理失败，请换一张图片后再试。");
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setBgError("无法读取这张图片，请换一张后再试。");
    };
    img.src = objectUrl;
  };

  const resetAll = () => {
    resetTheme();
    setHexError(null);
    setBgError(null);
    toast("已恢复默认外观", "info");
  };

  return (
    <div className="page settings-page">
      <TopBar back title="外观与设置" />
      <div className="page-pad">
        <PageIntro
          eyebrow="09 / SETTINGS"
          title="外观与设置"
          description="界面语言、主题色、磨砂强度、背景图与动效，都可以在这里调整。"
        />

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">01</span><span>LANGUAGE</span></div>
          <h2 className="detail-title">界面语言</h2>
          <div className="glass settings-card">
            <div className="language-grid" role="radiogroup" aria-label="界面语言">
              {languages.map((item) => {
                const active = language === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={classNames("language-option", active && "active")}
                    onClick={() => setLanguage(item.id)}
                    data-i18n-skip="true"
                  >
                    <span className="language-option-dot" aria-hidden="true">
                      {active && <Check size={13} aria-hidden="true" />}
                    </span>
                    <span className="language-option-text">
                      <b>{item.nativeName}</b>
                      <small>{item.englishName}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="settings-hint">
              <Languages size={13} aria-hidden="true" /> 切换后立即生效并保存在本机；界面文字与常用数据标签会跟随语言；简体 / 繁體中文使用 42Kit global.ini 的名称与描述汉化，English / 日本語 保留游戏数据原文。
            </p>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">02</span><span>ACCENT</span></div>
          <h2 className="detail-title">主题色</h2>
          <div className="glass settings-card">
            <div className="swatch-grid">
              {ACCENT_PRESETS.map((p) => {
                const active = theme.accent.toLowerCase() === p.hex.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={classNames("swatch", active && "active")}
                    style={{ "--sw": p.hex } as CSSProperties}
                    onClick={() => updateTheme({ accent: p.hex })}
                    aria-pressed={active}
                    aria-label={`主题色：${p.name}`}
                  >
                    <span className="swatch-dot" aria-hidden="true">
                      {active && <Check size={15} aria-hidden="true" />}
                    </span>
                    <b>{p.name}</b>
                    <small>{p.en}</small>
                  </button>
                );
              })}
            </div>
            <div className="color-custom">
              <label className="color-picker-label">
                <input
                  type="color"
                  className="color-picker"
                  value={theme.accent}
                  onChange={(e) => updateTheme({ accent: e.target.value })}
                  aria-label="自定义主题色"
                />
                <span>自定义</span>
              </label>
              <div className="hex-field">
                <input
                  className="hex-input"
                  value={hexInput}
                  onChange={(e) => {
                    setHexInput(e.target.value);
                    setHexError(null);
                  }}
                  onBlur={applyHex}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyHex();
                  }}
                  placeholder="#3DB8F5"
                  aria-label="十六进制主题色"
                  spellCheck={false}
                  autoCapitalize="off"
                />
                <button type="button" className="btn btn-secondary btn-compact" onClick={applyHex}>应用</button>
              </div>
            </div>
            {hexError && <p className="settings-error" role="alert">{hexError}</p>}
            <p className="settings-hint"><Palette size={13} aria-hidden="true" /> 主题色会同步到按钮、选中态、图标底色与强调文字；对比度会自动选择深色或白色前景。</p>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">03</span><span>MODE</span></div>
          <h2 className="detail-title">外观模式</h2>
          <div className="segmented glass" role="tablist" aria-label="外观模式">
            {([
              { id: "light", label: "浅色 · 白昼甲板", icon: Sun },
              { id: "dark", label: "深色 · 夜航舰桥", icon: Moon },
            ] as { id: ThemeMode; label: string; icon: typeof Sun }[]).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={theme.mode === m.id}
                  className={classNames("segmented-item", theme.mode === m.id && "active")}
                  onClick={() => updateTheme({ mode: m.id })}
                >
                  <Icon size={16} aria-hidden="true" />
                  {m.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">04</span><span>GLASS</span></div>
          <h2 className="detail-title">磨砂强度</h2>
          <div className="glass settings-card">
            <div className="slider-head">
              <span className="slider-icon"><SlidersHorizontal size={18} aria-hidden="true" /></span>
              <div>
                <b>毛玻璃模糊与透明度</b>
                <small>数值越高越朦胧；0 为完全关闭模糊，低配设备可优先尝试。</small>
              </div>
              <span className="slider-value">{theme.glass}<small>px</small></span>
            </div>
            <input
              type="range"
              className="range"
              min={0}
              max={36}
              step={1}
              value={theme.glass}
              onChange={(e) => updateTheme({ glass: Number(e.target.value) })}
              aria-label="磨砂强度"
              style={{ "--fill": `${(theme.glass / 36) * 100}%` } as CSSProperties}
            />
            <div className="range-ends">
              <span>0 · 通透</span>
              <span>36 · 浓雾</span>
            </div>
            <div className="glass-demo" aria-hidden="true">
              <div className="glass-demo-bg" />
              <div className="glass-demo-card"><span>ORIGIN GLASS</span><b>{theme.glass} px</b></div>
            </div>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">05</span><span>WALLPAPER</span></div>
          <h2 className="detail-title">背景图</h2>
          <div className="glass settings-card">
            <div className="wallpaper-grid">
              {WALLPAPERS.map((w) => {
                const active = theme.wallpaper === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={classNames("wallpaper-option", active && "active", !w.image && "is-gradient")}
                    onClick={() => {
                      setBgError(null);
                      updateTheme({ wallpaper: w.id });
                    }}
                    aria-pressed={active}
                    aria-label={`背景：${w.name}`}
                  >
                    {w.image ? (
                      <img src={w.image} alt="" loading="lazy" />
                    ) : (
                      <span className="wallpaper-gradient-fill" aria-hidden="true" />
                    )}
                    <span className="wallpaper-shade" aria-hidden="true" />
                    <span className="wallpaper-label">
                      <b>{w.name}</b>
                      <small>{w.note}</small>
                    </span>
                    {active && <span className="wallpaper-check"><Check size={14} aria-hidden="true" /></span>}
                  </button>
                );
              })}
              {theme.customWallpaper && (
                <button
                  type="button"
                  className={classNames("wallpaper-option", theme.wallpaper === "custom" && "active")}
                  onClick={() => updateTheme({ wallpaper: "custom" })}
                  aria-pressed={theme.wallpaper === "custom"}
                  aria-label="背景：自定义图片"
                >
                  <img src={theme.customWallpaper} alt="" loading="lazy" />
                  <span className="wallpaper-shade" aria-hidden="true" />
                  <span className="wallpaper-label"><b>自定义图片</b><small>来自本机相册</small></span>
                  {theme.wallpaper === "custom" && <span className="wallpaper-check"><Check size={14} aria-hidden="true" /></span>}
                </button>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="visually-hidden-file"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="wallpaper-actions">
              <button type="button" className="btn btn-secondary btn-compact" onClick={() => fileRef.current?.click()}>
                <Upload size={15} aria-hidden="true" />
                上传本机图片
              </button>
              {theme.customWallpaper && (
                <button
                  type="button"
                  className="btn btn-ghost btn-compact"
                  onClick={() => {
                    updateTheme({ wallpaper: "cosmos", customWallpaper: null });
                    setBgError(null);
                    toast("已移除自定义背景", "info");
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  移除自定义
                </button>
              )}
            </div>
            {bgError && <p className="settings-error" role="alert">{bgError}</p>}
            <p className="settings-hint"><ImageIcon size={13} aria-hidden="true" /> 自定义图片会压缩到最长边 1600px 并保存在本机；清除应用数据后会丢失。当前默认：「{WALLPAPERS.find((w) => w.id === theme.wallpaper)?.name ?? "自定义图片"}」。</p>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">06</span><span>MOTION</span></div>
          <h2 className="detail-title">首页与动效</h2>
          <div className="glass settings-card flush">
            <div className="setting-row">
              <span className="icon-tile"><Play size={18} aria-hidden="true" /></span>
              <span className="setting-row-text">
                <b>首页官网头图视频</b>
                <small>播放 RSI 官网当前头图（M60），关闭后显示静态海报。需要联网。</small>
              </span>
              <Switch checked={theme.heroVideo} onChange={(v) => updateTheme({ heroVideo: v })} label="首页官网头图视频" />
            </div>
            <div className="setting-row">
              <span className="icon-tile"><Sparkles size={18} aria-hidden="true" /></span>
              <span className="setting-row-text">
                <b>减少动效</b>
                <small>关闭首页视频自动播放与大部分过渡动画，更省电。</small>
              </span>
              <Switch checked={theme.reduceMotion} onChange={(v) => updateTheme({ reduceMotion: v })} label="减少动效" />
            </div>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">07</span><span>DATA UPDATE</span></div>
          <h2 className="detail-title">数据更新</h2>
          <div className="glass settings-card flush">
            <div className="setting-row">
              <span className="icon-tile"><RefreshCw size={18} aria-hidden="true" /></span>
              <span className="setting-row-text">
                <b>后台自动更新</b>
                <small>启动后检查 erkul 公共目录；有新版本时自动下载舰船与装备数据。蓝图、任务和 UEX 行情仍保留原有来源。</small>
              </span>
              <Switch
                checked={updateStatus.auto}
                onChange={runtime.setAutoUpdate}
                label="后台自动更新"
              />
            </div>
            <div className="data-update-body">
              <div className="about-meta">
                <Database size={14} aria-hidden="true" />
                <span>
                  当前数据：erkul{" "}
                  <b>{data.meta.dataVersion ?? data.meta.erkulVersion ?? data.meta.wikiVersion}</b> ·{" "}
                  {updateStatus.source === "runtime" ? "本地自动更新" : "内置快照"}
                  {updateStatus.lastCheckedAt > 0
                    ? ` · 上次检查 ${new Date(updateStatus.lastCheckedAt).toLocaleString("zh-CN", { hour12: false })}`
                    : " · 尚未检查"}
                </span>
              </div>
              <div className="data-update-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => void runtime.checkForUpdates(true)}
                  disabled={updateStatus.busy}
                >
                  <RefreshCw
                    size={15}
                    aria-hidden="true"
                    className={classNames(updateStatus.busy && "spinning")}
                  />
                  {updateStatus.busy ? "检查中…" : "立即检查更新"}
                </button>
                {updateStatus.source === "runtime" && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-compact"
                    onClick={() => void runtime.resetRuntimeData()}
                    disabled={updateStatus.busy}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    恢复内置数据
                  </button>
                )}
              </div>
              {updateStatus.busy && (
                <p className="settings-hint data-update-status" role="status">
                  <RefreshCw size={13} aria-hidden="true" className="spinning" />
                  {updateStatus.message || "正在检查…"}
                </p>
              )}
              {!updateStatus.busy && updateStatus.message && !updateStatus.error && (
                <p className="settings-hint data-update-status" role="status">
                  {updateStatus.message}
                </p>
              )}
              {updateStatus.error && (
                <p className="settings-error" role="alert">
                  更新失败：{updateStatus.error}
                </p>
              )}
              <p className="settings-hint">
                <RefreshCw size={13} aria-hidden="true" /> 仅更新 erkul 提供的舰船、武器、导弹、挂架与组件；蓝图、任务、UEX
                物品和行情保持内置快照 / 实时 UEX 来源，不会被覆盖。更新数据保存在本机，可随时恢复内置快照。
              </p>
            </div>
          </div>
        </section>

        <section className="detail-section">
          <div className="eyebrow"><span className="eyebrow-index">08</span><span>DATA & ABOUT</span></div>
          <h2 className="detail-title">数据与关于</h2>
          <div className="glass settings-card">
            <div className="about-head">
              <span className="about-mark"><BrandMark size={38} /></span>
              <div>
                <b>星港 STARPORT</b>
                <small>星际公民辅助终端 · {desktopShell ? "Windows" : "Android"}</small>
              </div>
            </div>
            <div className="about-rows">
              <div className="about-row">
                <span className="about-row-icon"><Info size={15} aria-hidden="true" /></span>
                <span className="about-row-text">
                  <small>软件版本</small>
                  <b>v{APP_VERSION}</b>
                </span>
              </div>
              <a
                className="about-row about-row-link"
                href={APP_GITHUB_URL}
                target="_blank"
                rel="noreferrer noopener"
              >
                <span className="about-row-icon"><GitBranch size={15} aria-hidden="true" /></span>
                <span className="about-row-text">
                  <small>GitHub 地址</small>
                  <b>{APP_GITHUB_LABEL}</b>
                </span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>
            </div>
            <div className="about-counts">
              <div><b>{fmtInt(data.meta.counts.ships)}</b><span>舰船</span></div>
              <div><b>{fmtInt(data.meta.counts.uexItems)}</b><span>UEX 物品</span></div>
              <div><b>{fmtInt(data.meta.counts.blueprints)}</b><span>蓝图</span></div>
              <div><b>{fmtInt(data.meta.counts.missions)}</b><span>任务</span></div>
            </div>
            <div className="about-meta">
              <Database size={14} aria-hidden="true" />
              <span>
                数据快照：{data.meta.generatedAt} · erkul {data.meta.dataVersion ?? data.meta.erkulVersion ?? "—"} · Wiki{" "}
                {data.meta.wikiVersion || "—"} · UEX 行情实时拉取
              </span>
            </div>
            <ul className="source-list">
              {data.meta.sources.map((s) => (
                <li key={s.name}>
                  <span><b>{s.name}</b><small>{s.data}</small></span>
                  <a href={s.url} target="_blank" rel="noreferrer noopener" aria-label={`打开 ${s.name}`}>
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
            <p className="settings-hint">
              <Monitor size={13} aria-hidden="true" /> 星港是非官方粉丝工具，与 Cloud Imperium Games 无关联；所有游戏数据与商标归其各自权利人所有。
            </p>
            <button type="button" className="btn btn-secondary btn-block" onClick={resetAll}>
              <RotateCcw size={16} aria-hidden="true" />
              恢复默认外观
            </button>
            <p className="settings-hint center">仅重置主题、磨砂、背景与动效，不会清除收藏舰船和配装方案。</p>
          </div>
        </section>

        {desktopShell ? (
          <p className="settings-foot">星港 Windows 桌面版 · 设置与本地数据仅保存在这台设备上</p>
        ) : (
          <p className="settings-foot">
            想了解 Windows 桌面版的进度？<Link to="/me" className="inline-link">回到「我的机库」查看桌面端预告 <ExternalLink size={11} aria-hidden="true" /></Link>
          </p>
        )}
      </div>
    </div>
  );
}
