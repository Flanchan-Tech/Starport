import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  Compass,
  Crosshair,
  Gamepad2,
  Languages,
  Pencil,
  Rocket,
  RotateCcw,
  Route,
  Settings,
  Shield,
  Star,
  Trash2,
  TrendingUp,
  Upload,
  Warehouse,
} from "lucide-react";
import { useData, useDataIndex } from "../data";
import { useFavorites, useLoadouts, useProfile } from "../lib/store";
import { useToast } from "../context/ToastContext";
import { useLanguage } from "../context/LanguageContext";
import { TopBar } from "../components/TopBar";
import { BottomSheet } from "../components/BottomSheet";
import { SectionHead, EmptyState, PageIntro } from "../components/Ui";
import { ShipCard } from "../components/ShipCard";
import { ShipImage } from "../components/ShipImage";
import { BrandMark } from "../components/BrandMark";
import { classNames, fmtInt } from "../lib/format";
import { APP_VERSION } from "../lib/about";
import { isTauriDesktop } from "../lib/platform";

const AVATAR_PRESETS = [
  { id: "preset:star", label: "星芒", icon: Star },
  { id: "preset:rocket", label: "火箭", icon: Rocket },
  { id: "preset:compass", label: "罗盘", icon: Compass },
  { id: "preset:shield", label: "盾牌", icon: Shield },
] as const;

function PilotAvatar({ avatar, size }: { avatar: string | null; size: number }) {
  if (avatar?.startsWith("data:")) {
    return <img className="pilot-avatar-img" src={avatar} alt="" draggable={false} />;
  }
  if (avatar?.startsWith("preset:")) {
    const preset = AVATAR_PRESETS.find((item) => item.id === avatar);
    if (preset) {
      const Icon = preset.icon;
      return <Icon size={Math.round(size * 0.62)} aria-hidden="true" />;
    }
  }
  return <BrandMark size={size} />;
}

export function MePage() {
  const desktopShell = isTauriDesktop();
  const data = useData();
  const { shipById } = useDataIndex();
  const { ids, has, toggle } = useFavorites();
  const { loadouts, remove } = useLoadouts();
  const { profile, setProfile } = useProfile();
  const { language } = useLanguage();
  const { toast } = useToast();
  const [profileOpen, setProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftAvatar, setDraftAvatar] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const favoriteShips = ids.map((id) => shipById.get(id)).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const defaultPilotName =
    language === "en" ? "Captain" : language === "zh-CN" ? "舰长" : "艦長";
  const displayName = profile.name.trim() || defaultPilotName;

  const openProfileEditor = () => {
    setDraftName(profile.name);
    setDraftAvatar(profile.avatar);
    setProfileError(null);
    setProfileOpen(true);
  };

  const saveProfile = () => {
    const name = draftName.trim();
    if (!name) {
      setProfileError("请输入舰长名。");
      return;
    }
    if (name.length > 24) {
      setProfileError("舰长名最多 24 个字符。");
      return;
    }
    setProfile({ name, avatar: draftAvatar });
    setProfileOpen(false);
    setProfileError(null);
    toast("舰长档案已保存");
  };

  const handleAvatarFile = (file: File | undefined) => {
    if (!file) return;
    setProfileError(null);
    if (!file.type.startsWith("image/")) {
      setProfileError("请选择 JPG、PNG 或 WebP 格式的图片。");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setProfileError("图片超过 8 MB，请换一张更小的图片。");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas unavailable");
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        ctx.fillStyle = "#071624";
        ctx.fillRect(0, 0, 256, 256);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
        setDraftAvatar(canvas.toDataURL("image/jpeg", 0.86));
      } catch {
        setProfileError("头像处理失败，请换一张图片后再试。");
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setProfileError("无法读取这张图片，请换一张后再试。");
    };
    img.src = objectUrl;
  };

  const quickLinks = [
    { to: "/database", label: "资料库", desc: "蓝图、任务与物品一览", icon: BookOpen },
    { to: "/market", label: "贸易行情", desc: "商品参考价与终端行情", icon: TrendingUp },
    { to: "/settings", label: "外观与设置", desc: "主题色、磨砂、背景图", icon: Settings },
  ];

  return (
    <div className="page me-page">
      <TopBar
        title="星港"
        right={
          <Link to="/settings" className="icon-btn" aria-label="设置">
            <Settings size={19} aria-hidden="true" />
          </Link>
        }
      />
      <div className="page-pad">
        <PageIntro
          eyebrow="08 / HANGAR"
          title="我的机库"
          description="收藏的舰船、保存的配装，都停在这台设备里。"
        />

        <section className="pilot-card glass" aria-label="本地档案">
          <div className="pilot-top">
            <button
              type="button"
              className="pilot-mark pilot-avatar-btn"
              aria-label="编辑头像"
              onClick={openProfileEditor}
            >
              <PilotAvatar avatar={profile.avatar} size={42} />
            </button>
            <div className="pilot-text">
              <span className="eyebrow">LOCAL PROFILE</span>
              <h2 data-i18n-skip="true">{displayName}</h2>
              <p>不需要登录。收藏与配装只保存在这台设备上。</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-compact pilot-edit-btn"
              onClick={openProfileEditor}
              aria-label="编辑舰长档案"
            >
              <Pencil size={14} aria-hidden="true" />
              编辑档案
            </button>
          </div>
          <div className="pilot-stats">
            <div>
              <b>{favoriteShips.length}</b>
              <span>收藏舰船</span>
            </div>
            <div>
              <b>{loadouts.length}</b>
              <span>配装方案</span>
            </div>
            <div>
              <b>{fmtInt(data.ships.length)}</b>
              <span>在库舰船</span>
            </div>
          </div>
        </section>

        <BottomSheet
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          title="编辑舰长档案"
          subtitle="名称和头像只保存在这台设备上。"
          footer={
            <div className="profile-editor-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setProfileOpen(false)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={saveProfile}>
                保存
              </button>
            </div>
          }
        >
          <div className="profile-editor">
            <div className="profile-editor-preview">
              <span className={classNames("pilot-mark profile-preview-avatar", draftAvatar?.startsWith("data:") && "has-photo")}>
                <PilotAvatar avatar={draftAvatar} size={72} />
              </span>
              <div className="profile-editor-preview-text">
                <span className="eyebrow">LOCAL PROFILE</span>
                <b data-i18n-skip="true">{draftName.trim() || defaultPilotName}</b>
              </div>
            </div>

            <label className="field-label" htmlFor="pilot-name-input">舰长名</label>
            <input
              id="pilot-name-input"
              className="text-field"
              value={draftName}
              onChange={(event) => {
                setDraftName(event.target.value);
                setProfileError(null);
              }}
              placeholder="输入舰长名"
              maxLength={24}
              autoComplete="off"
              spellCheck={false}
              aria-label="舰长名"
            />
            {profileError && <p className="settings-error" role="alert">{profileError}</p>}

            <div className="field-label">头像</div>
            <div className="avatar-preset-grid" role="group" aria-label="头像">
              {AVATAR_PRESETS.map(({ id, label, icon: Icon }) => {
                const active = draftAvatar === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={classNames("avatar-preset", active && "active")}
                    aria-label={label}
                    aria-pressed={active}
                    title={label}
                    onClick={() => setDraftAvatar(id)}
                  >
                    <Icon size={22} aria-hidden="true" />
                  </button>
                );
              })}
              <button
                type="button"
                className={classNames("avatar-preset avatar-preset-default", !draftAvatar && "active")}
                aria-label="默认头像"
                aria-pressed={!draftAvatar}
                title="默认头像"
                onClick={() => setDraftAvatar(null)}
              >
                <BrandMark size={24} />
              </button>
            </div>

            <div className="profile-editor-actions">
              <button type="button" className="btn btn-secondary btn-compact" onClick={() => avatarFileRef.current?.click()}>
                <Upload size={15} aria-hidden="true" />
                上传本机图片
              </button>
              {draftAvatar && (
                <button type="button" className="btn btn-ghost btn-compact" onClick={() => setDraftAvatar(null)}>
                  <RotateCcw size={15} aria-hidden="true" />
                  恢复默认头像
                </button>
              )}
            </div>
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              className="visually-hidden-file"
              onChange={(event) => {
                handleAvatarFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <p className="settings-hint">
              图片会裁成 256×256 并压缩后保存在本机；清除应用数据后会丢失。
            </p>
          </div>
        </BottomSheet>

        <section aria-label="收藏舰船">
          <SectionHead index="01" label="FAVORITES" title="收藏舰船" to="/ships" toLabel="去舰船百科" />
          {favoriteShips.length === 0 ? (
            <EmptyState
              icon={<Star size={26} aria-hidden="true" />}
              title="机库还是空的"
              text="在舰船列表点一下星标，把喜欢的船停进这里。"
              action={<Link to="/ships" className="btn btn-primary">去挑选舰船</Link>}
            />
          ) : (
            <div className="card-list">
              {favoriteShips.map((ship) => (
                <ShipCard key={ship.id} ship={ship} favorite={has(ship.id)} onToggleFavorite={toggle} />
              ))}
            </div>
          )}
        </section>

        <section aria-label="配装方案">
          <SectionHead index="02" label="SAVED LOADOUTS" title="配装方案" to="/calculator" toLabel="新建配装" />
          {loadouts.length === 0 ? (
            <EmptyState
              icon={<Crosshair size={26} aria-hidden="true" />}
              title="还没有保存的配装"
              text="在 DPS 配装台换好武器与导弹后点「保存方案」，就会出现在这里。"
              action={<Link to="/calculator" className="btn btn-primary">打开 DPS 配装台</Link>}
            />
          ) : (
            <div className="saved-list">
              {loadouts.map((l) => {
                const ship = shipById.get(l.shipId);
                return (
                  <article className="saved-loadout glass" key={l.id}>
                    <div className="saved-loadout-head">
                      <div className="saved-loadout-media">
                        {ship ? <ShipImage ship={ship} /> : <Warehouse size={22} />}
                      </div>
                      <div className="saved-loadout-title">
                        <small>{new Date(l.createdAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</small>
                        <b>{l.shipName}</b>
                        <span>爆发 {fmtInt(l.dps)} · 持续 {fmtInt(l.sustained)} DPS</span>
                      </div>
                      <button
                        type="button"
                        className="icon-btn saved-remove"
                        aria-label={`删除配装 ${l.shipName}`}
                        onClick={() => {
                          remove(l.id);
                          toast("配装方案已删除", "info");
                        }}
                      >
                        <Trash2 size={17} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="saved-loadout-actions">
                      <Link to={`/calculator?ship=${encodeURIComponent(l.shipId)}&loadout=${encodeURIComponent(l.id)}`} className="btn btn-secondary btn-compact">
                        <Crosshair size={15} aria-hidden="true" />
                        载入配装台
                      </Link>
                      <Link to={`/ships/${l.shipId}`} className="btn btn-ghost btn-compact">
                        舰船详情
                        <ChevronRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section aria-label="快捷入口">
          <SectionHead index="03" label="SHORTCUTS" title="快捷入口" />
          <div className="me-links glass">
            {quickLinks.map((q) => {
              const Icon = q.icon;
              return (
                <Link to={q.to} className="me-link" key={q.to}>
                  <span className="icon-tile"><Icon size={19} aria-hidden="true" /></span>
                  <span className="me-link-text"><b>{q.label}</b><small>{q.desc}</small></span>
                  <ChevronRight size={17} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </section>

        <section aria-label={desktopShell ? "Windows 桌面端" : "桌面端预告"}>
          <SectionHead index="04" label="WINDOWS DESKTOP" title={desktopShell ? "Windows 桌面端" : "桌面端预告"} />
          <div className="desktop-card glass">
            <div className="desktop-head">
              <span className="icon-tile"><Gamepad2 size={20} aria-hidden="true" /></span>
              <div>
                <h3>{desktopShell ? "Windows 桌面版 · 完整功能已就绪" : "Windows 版将解锁的三项能力"}</h3>
                <p>
                  {desktopShell
                    ? "与 Android 相同的舰船、配装、资料库与工具，已适配宽屏布局、键盘快捷键与系统浏览器打开链接。"
                    : "安卓端只读云端资料；桌面端可直接和本机游戏打交道。"}
                </p>
              </div>
            </div>
            <ul className="desktop-list">
              {desktopShell ? (
                <>
                  <li>
                    <span className="desktop-ico"><BookOpen size={16} aria-hidden="true" /></span>
                    <span><b>完整功能</b><small>舰船百科、配装台、资料库、贸易行情与采矿工具</small></span>
                    <em>Windows</em>
                  </li>
                  <li>
                    <span className="desktop-ico"><Gamepad2 size={16} aria-hidden="true" /></span>
                    <span><b>桌面体验</b><small>左侧导航、宽屏网格、居中弹层与 Ctrl+K 搜索</small></span>
                    <em>Windows</em>
                  </li>
                  <li>
                    <span className="desktop-ico"><Shield size={16} aria-hidden="true" /></span>
                    <span><b>本地数据</b><small>收藏、配装方案与设置保存在本机，无需账号</small></span>
                    <em>Windows</em>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <span className="desktop-ico"><Languages size={16} aria-hidden="true" /></span>
                    <span><b>社区汉化下载与注入</b><small>检测安装目录，校验后放到正确位置</small></span>
                    <em>Windows</em>
                  </li>
                  <li>
                    <span className="desktop-ico"><Gamepad2 size={16} aria-hidden="true" /></span>
                    <span><b>游戏外修改部分设置</b><small>画质、按键与界面选项</small></span>
                    <em>Windows</em>
                  </li>
                  <li>
                    <span className="desktop-ico"><Route size={16} aria-hidden="true" /></span>
                    <span><b>game.log 轨迹分析</b><small>解析坐标与移动并回放路线</small></span>
                    <em>Windows</em>
                  </li>
                </>
              )}
            </ul>
          </div>
        </section>

        <footer className="home-footer">
          <div className="home-footer-brand">
            <BrandMark size={22} />
            <span>星港 STARPORT · v{APP_VERSION}</span>
          </div>
          <p>非官方粉丝工具，与 Cloud Imperium Games 无关联。收藏和配装保存在本机 localStorage，清除应用数据会一并清空。</p>
        </footer>
      </div>
    </div>
  );
}
