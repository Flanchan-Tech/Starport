# Windows 端现状与路线（2027-01-01）

## 现状

- **Windows 桌面版已实现并可构建、可运行**：`platforms/windows/` 是 Tauri 2 + 系统 WebView2 桌面壳，复用仓库根目录的共享 React + TypeScript + Vite 核心。
- **功能与 Android / Web 对齐**：首页（官网头图、情报、今日舰船、活动、服务器状态、开发路线图、众筹里程碑）、舰船百科、维克洛图鉴、DPS 配装台、蓝图制造台、资料库、UEX 物品图鉴、贸易行情、贸易航线、采矿激光求解、我的机库、设置、全库搜索。
- **桌面显示**：≥1024px 使用固定左侧导航（240px；主页面不再显示手机样式顶部栏）、宽屏网格（舰船/资料库/贸易行情等 2–3 列）、首页 12 列排布、设置/机库双栏、配装台粘性侧栏和居中对话框；Android 端仍保留原有底部标签栏与 640px 单列布局（断点以下完全沿用）。
- **Windows 窗口**：默认 `1360×860`，最小 `1100×720`，可缩放/最大化，系统原生标题栏；当前未使用无边框自绘标题栏。
- **平台桥**：Rust 命令 `http_request`（仅 HTTPS GET、超时、桌面 UA、base64 响应体）绕过上游 CORS，对应 Android 的 CapacitorHttp；`open_external` 用系统默认浏览器打开外链；桌面使用 HashRouter。
- **原生游戏工具（2027-01-01 新增）**：
  - **游戏目录检测**：扫描 A–Z 盘符的 RSI 常见安装位置，识别 `LIVE` / `PTU` / `EPTU` / `HOTFIX` / `TECH-PREVIEW`，同时支持手动粘贴绝对路径（自动解析 `StarCitizen` 主目录）。
  - **航行日志**（`/logbook`）：Rust 只读解析 `Game.log`，重建 PU 会话、辖区 / 监控区域通知、载具频道登舰 / 离舰、驾驶控制释放、站内交通、载具出货 / 入库、配装组件更换与保险索赔，并汇总载具活动。`Game.log` 没有玩家世界坐标，页面明确说明这是事件重建而非连续坐标轨迹。
  - **游戏汉化**（`/localization`）：从 42Kit 下载完整汉化 / 双语汉化 / 半汉化 / 英文原版四档 `global.ini`，校验大小、UTF-8 与 94,907 条键值，流式进度回传；下载缓存在应用数据目录（HEAD `Content-Length` 校验可复用，下载失败回退缓存）；注入前把现有 `global.ini` 与 `user.cfg` 备份到应用数据目录，原子写入 `data\Localization\chinese_(simplified)\global.ini`，并只替换 `user.cfg` 中 `g_language` 行（保留注释、其他设置、换行与 `g_languageAudio`）；支持恢复最近备份与逐条备份恢复（恢复前先快照当前状态，可再次还原）；`StarCitizen.exe` 运行中时拒绝注入 / 恢复。
  - **游戏设置**（`/game-settings`）：白名单式读取 / 修改 11 项 `user.cfg` 常用设置（`r_DisplayInfo`、`r_VSync`、`sys_MaxFPS`、`r_MotionBlur`、`r_Sharpening`、`r_SSDO`、`r_DepthOfField`、`r_Fullscreen`、`r_FullscreenWindow`、`r_Width`、`r_Height`）；每项可保持「不写入（游戏默认）」，服务端校验范围 / 枚举 / 步进；先展示 diff（旧 / 新值 + 原行）与警告（如独占全屏与无边框窗口同时开启），确认后才写入；写入前自动备份 `user.cfg` 到 `game-tools/settings/backups/<rootHash>/`，失败回滚；支持恢复最近 / 指定备份（恢复前先快照）；其余行（注释、`g_language`、`g_languageAudio` 与其他 CVar）原样保留；`StarCitizen.exe` 运行中时拒绝写入。
  - **全局搜索悬浮窗**（`/overlay`）：独立透明、无边框、置顶的 760×640 小窗（`search-overlay`）；深色磨砂半透明面板（渐变 + `backdrop-filter` + 柔和光斑）；输入即搜舰船 / 蓝图 / UEX 物品 / 商品行情 / 任务五个资料库（与 `/search` 共用搜索索引）；↑↓ 选择、Enter 通过 Tauri 事件让主窗口打开详情并隐藏，Esc / 窗口失焦自动隐藏；再次按热键在「已聚焦可见」时切换为隐藏。
  - **舰载娱乐系统**：一个原生无边框置顶窗口（`entertainment`）内含两个 WebView：本地工具栏（`entertainment.html`，独立轻量 Vite 入口）与网页内容（`entertainment-content`，起始页 `public/entertainment-start.html`）。支持自由缩放与网页自适应、失焦自动隐藏顶部控件并让内容铺满、重新聚焦恢复；工具栏含后退 / 前进 / 刷新 / 起始页 / 地址栏 / 清缓存（WebView2 `ClearBrowsingData` 仅 `DISK_CACHE | CACHE_STORAGE`，保留 Cookie / localStorage）/ 鼠标穿透锁（`set_ignore_cursor_events`，锁定时隐藏工具栏）/ 最小化 / 关闭（销毁窗口与 WebView2，重置状态）。内置 Bilibili / YouTube / 哔哩哔哩 FM / Bing / Twitch / 网易云音乐入口，也支持任意 `http(s)` URL；多 WebView 继承主窗口 `additionalBrowserArgs`，避免 WebView2 同一数据目录环境参数不一致导致 `0x8007139F`。
  - **全局快捷键**：`tauri-plugin-global-shortcut` 注册三个可录制组合键（默认 `Ctrl+Shift+Space` 搜索悬浮窗、`Ctrl+Shift+E` 舰载娱乐系统、`Ctrl+Shift+L` 鼠标穿透锁），配置保存在应用数据目录 `game-tools/overlay.json`；保存前校验格式 / 修饰键 / 重复并在注册失败时回滚旧快捷键；启动时自动注册并在失败时显示警告。
  - **稳定性（2027-01-01 修复）**：游戏运行检测改用 Windows 原生 Toolhelp 快照（`CreateToolhelp32Snapshot` / `Process32FirstW` / `Process32NextW`）并包裹 3 秒硬超时，不调用 `tasklist.exe`（其经 WMI `framedynos.dll`，WMI 繁忙时可能长时间无响应）；目录检测、日志解析、汉化状态读取与 `user.cfg` 设置读取 / 预览 / 应用 / 恢复均在 `spawn_blocking` 后台线程执行，不占用 WebView2 UI 线程。前端对目录检测（15 秒）与状态 / 日志读取（20 秒）设置超时与重试，后端变慢时页面不会再无限转圈。
- **键盘**：`Ctrl+K` 搜索、`Ctrl+,` 设置、`Esc` 关闭弹层；Windows 另有三个全局热键（见上）。
- **交付物**：`platforms/windows/src-tauri/target/release/starport.exe` 与 NSIS 安装包 `bundle/nsis/Starport_0.7.2_x64-setup.exe`；本地副本放在 `release/`，二进制不进入 Git。
- **尚未实现**：更多受支持的 `user.cfg` / 启动参数、日志历史归档与对比、游戏信息置顶小窗（当前舰船 / DPS / 活动）；以及代码签名和自动更新。这些是后续 Native 功能，不影响现有功能使用。
- **未签名提示**：当前 Windows 构建未做代码签名，SmartScreen 可能提示未知发布者；请核对 SHA-256。

## 架构

```text
仓库根目录共享 UI / 计算 / 数据集 / 本地化
        │
        ├─ Android: Capacitor 9 WebView + CapacitorHttp（RSI/UEX 等无 CORS 源）
        ├─ Windows: Tauri 2 + WebView2
        │            ├─ 根目录 dist/ 作为 frontendDist
        │            ├─ Rust command http_request（reqwest + rustls）绕开 CORS，返回 base64 字节
        │            ├─ Rust command open_external（默认浏览器）
        │            ├─ game.rs：游戏目录检测、只读 Game.log 解析
        │            ├─ localization.rs：42Kit 下载 / 校验 / 备份 / 注入 / 恢复
        │            ├─ game_settings.rs：user.cfg 白名单校验 / diff / 备份 / 恢复
        │            ├─ overlay.rs：全局热键 + 透明搜索悬浮窗
        │            ├─ entertainment.rs：双 WebView 娱乐系统、鼠标穿透、清缓存
        │            └─ util.rs：哈希 / 时间 / 原子写入 / 进程检测
        └─ Web: fetch + Vite 代理 / 公共 CORS 中转
```

关键代码：

- `src/lib/platform.ts`：`isTauriDesktop()`、`appFetch()`、`openExternal()`；桌面走 Tauri `invoke`，浏览器/Android 回退到原 `fetch` / CapacitorHttp。
- `src/lib/rsi.ts`、`liveCounts.ts`、`api.ts`、`campaign.ts`、`erkul.ts`：网络请求接入平台桥；erkul 的 raw-deflate 解压逻辑与 Android 共用。
- `src/App.tsx`：Tauri 中使用 HashRouter，并处理外链交给系统浏览器与桌面快捷键；`AppShell.tsx` 按视口切换侧边栏/底部栏。
- `src/components/DesktopSidebar.tsx`：桌面左侧导航（主导航、工具、游戏、设置、版本）；「游戏」分组含航行日志、游戏汉化、游戏设置（Tauri 桌面版才显示）。
- `src/components/GameInstallPicker.tsx`、`src/hooks/useGameInstallations.ts`：Windows 游戏目录选择与手动路径校验；`src/lib/gameDesktop.ts`、`src/lib/windowsTools.ts` 封装 Rust 命令与类型；`src/lib/starportSearch.ts` 为 `/search` 与悬浮窗共用的搜索索引。
- `src/pages/GameLogPage.tsx`、`LocalizationPage.tsx`、`GameSettingsPage.tsx`、`OverlaySearchPage.tsx` 与 `src/styles/game-tools.css`：航行日志 / 汉化 / 游戏设置（两标签：`user.cfg` 白名单、悬浮窗与快捷键）/ 搜索悬浮窗页面。`src/entertainment/EntertainmentBar.tsx` + `entertainment.html` + `src/styles/entertainment.css` 为娱乐系统工具栏；`public/entertainment-start.html` 为静态起始页。
- `src/styles/desktop.css`：所有 ≥1024px 的桌面覆盖样式，不改动移动端基础样式。
- `src/pages/CalculatorPage.tsx`、`DatabasePage.tsx`、`HomePage.tsx`、`MePage.tsx`、`SettingsPage.tsx`：为宽屏布局/桌面文案提供的轻量结构适配（移动端顺序不变）。
- `platforms/windows/src-tauri/src/main.rs`：Tauri 入口与命令注册、全局快捷键插件与状态管理；`game.rs`、`localization.rs`、`game_settings.rs`、`overlay.rs`、`entertainment.rs`、`util.rs` 为原生游戏工具后端；`capabilities/default.json` 的窗口范围为 `main`、`search-overlay`、`entertainment`；`tauri.conf.json` 配置窗口与 NSIS 打包。

## 已交付清单（2027-01-01）

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| 游戏安装目录检测（只读） | ✅ 已交付 | 自动识别 LIVE / PTU 等模式，显示 `Data.p4k`、`Game.log`、`user.cfg` 与语言文件状态；支持手动目录。 |
| 只读 `Game.log` 航行日志 | ✅ 已交付 | 按 PU 会话重建路线 / 操作时间线、载具活动汇总与分析边界说明；不上传日志。 |
| 42Kit 汉化包管理 | ✅ 已交付 | 四档下载 / 校验 / 缓存 / 备份 / 注入 / 恢复；显示目标路径与进度。 |
| `user.cfg` 的 `g_language` 维护 | ✅ 已交付 | 仅修改 `g_language`，保留其他内容；写入前备份、失败回滚。 |
| 游戏设置白名单编辑 | ✅ 已交付 | 11 项显示 / 画面 / 分辨率字段；diff 预览、备份、恢复、范围校验、运行中拒绝写入。 |
| 全局搜索悬浮窗 | ✅ 已交付 | 透明置顶磨砂面板；五资料库搜索；↑↓ / Enter / Esc；可自定义全局热键；失焦隐藏。 |
| 舰载娱乐系统 | ✅ 已交付 | 独立置顶可缩放迷你浏览器；失焦隐藏顶部控件；鼠标穿透锁；保留 Cookie 清缓存；关闭销毁 WebView2；全局热键可自定义。 |
| 游戏工具卡死修复 | ✅ 已交付 | 原生 Toolhelp 进程检测 + 3 秒硬超时；游戏工具命令全部后台执行；前端 15–20 秒超时与重试；`cargo test` 14/14。 |

验证边界：测试机性能不足以启动《星际公民》，因此**未在游戏全屏内实测悬浮显示**；已通过系统级按键注入验证全局热键，并在真实 WebView2 窗口中验证置顶 / 透明属性、失焦隐藏工具栏、窗口缩放时网页自适应、鼠标穿透锁、保留 Cookie 清理缓存与关闭销毁 WebView2。部分游戏的独占全屏会遮挡系统置顶窗口，若悬浮窗或娱乐系统未显示在游戏之上，请改用无边框窗口 / 窗口化全屏。

## 后续 Windows 原生能力路线

| 优先级 | 功能 | 说明 |
| --- | --- | --- |
| P1 | 更多 `user.cfg` / 启动参数编辑 | 在现有 11 项白名单之上扩展已核对字段；沿用 diff 预览、写前备份、恢复入口、失败回滚。 |
| P2 | 日志历史归档 / 对比 | 保留多次 `Game.log` 副本，对比会话、载具与操作变化；数据只保留本机。 |
| P2 | 游戏信息置顶小窗 | 当前舰船、DPS、常用贸易路线、活动倒计时（与已交付的娱乐系统浏览器区分）。 |
| P2 | 自动更新与正式签名 | 代码签名证书、更新签名、版本发布流程；当前仅手动安装 NSIS 包。 |

原则：任何写游戏文件的操作都只做本地、可还原、用户明确触发的合规修改；不修改游戏内存、不绕过反作弊，不上传日志/存档；不自动下载可执行代码或无授权素材。详见 [`../SECURITY.md`](../SECURITY.md)。

## 构建前置条件

1. Windows 10/11 + WebView2 Runtime。
2. Node.js 22.12+（CI 使用 Node 24）。
3. Rust stable MSVC 工具链（`rustup default stable-x86_64-pc-windows-msvc`）。
4. Visual Studio Build Tools 的 C++ 构建工具工作负载（含 Windows SDK）。
5. `platforms/windows` 下执行 `npm install` 安装 `@tauri-apps/cli`。

```powershell
# 根目录
npm install
npm run desktop:dev      # tauri dev（自动起 Vite 开发服务器）
npm run desktop:build    # tauri build（release + NSIS 安装包）
```

共享前端验证：

```powershell
npm run typecheck
npm run build
npm run test:desktop     # 桌面布局/居中弹层/响应式断点（浏览器 25 项）
npm run test:game-tools  # 游戏工具网页与移动端降级页（23 项）

# Rust 后端
cd platforms/windows/src-tauri
cargo test               # Game.log 解析、user.cfg 编辑、设置校验、原生进程枚举（14 项）
```

## 推荐下一步

1. 在现有 11 项白名单之上扩展更多已核对的 `user.cfg` / 启动参数字段，沿用 diff 预览、写前备份与失败回滚。
2. 为 `Game.log` 增加历史归档与多次会话对比；保持只读、本机存储。
3. 开发游戏信息置顶小窗（当前舰船 / DPS / 活动倒计时），与娱乐系统浏览器并存但互不干扰。
4. 发布流程补齐代码签名与 Release SHA-256；评估自动更新（Tauri updater）的签名方案。
