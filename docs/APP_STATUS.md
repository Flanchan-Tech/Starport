# 星港当前状态盘点（2027-01-01）

## 1. 版本与平台

| 项 | 状态 |
| --- | --- |
| 版本 | `0.7.2`（Android `versionCode 13`；Windows Tauri 产品版本 `0.7.2`） |
| 已发布平台 | Android（Capacitor 9 / WebView）、Windows 桌面版（Tauri 2 + WebView2）；另有可直接运行的 Web 构建 |
| Web 核心 | 根目录 `src/` + Vite + React 19 + TypeScript；E2E 与数据校验脚本已移到 `tests/`、`tools/` |
| Windows | **已实现并可构建**：`platforms/windows/` 为 Tauri 2 + WebView2 桌面壳，复用根目录共享核心，Android 功能全部可用；已适配 ≥1024px 的侧边导航、宽屏网格、居中弹层与桌面快捷键；`cargo check`、`cargo test`（14/14）、release 构建与 NSIS 安装包均已通过；**原生游戏工具**已交付：游戏目录检测、只读 `Game.log` 航行日志、42Kit 四档汉化下载 / 校验 / 备份 / 注入 / 恢复、`user.cfg` 白名单设置与可自定义全局热键的搜索悬浮窗 / 舰载娱乐系统；见 `docs/WINDOWS_PLAN.md` |
| Android 壳 | 从旧根目录 `android/` 移到 `platforms/android/`；`capacitor.config.ts` 设置 `android.path = "platforms/android"`；已从新路径重新构建成功 |
| 仓库 | 已推送至 GitHub `main`：<https://github.com/Flanchan-Tech/Starport>（2026-12-28）；v0.7.2 APK（debug 签名）随 GitHub Releases 发布（2026-12-29）；许可证为 CC BY-NC 4.0 |

## 2. 功能面

- **首页**：RSI 官网头图自动跟随、四格数据概览（自动计数）、最新情报、今日舰船、活动日程/节日倒计时、官方服务器状态、**开发路线图**（RSI Release View）、**众筹里程碑**（Star Citizen Wiki stats）。首页不再有桌面端预告区块；「我的」页在 Android 显示未来桌面能力预告，在 Windows 显示已交付的桌面版信息。
- **舰船**：291 条记录（230 艘 5.0 / 61 条旧版变体）；普通百科 250 条；维克洛专用图鉴 76 项在售兑换（47 载具）。
- **配装**：230 艘 5.0 可配装舰船；SCM/NAV、系统/单件开关、空置组件、动力并联（2×0.6、3×0.55、4+×0.5）、雷达供电距离、护盾/冷却/信号估算；保存、`SP1:` 分享码、购物清单。
- **资料库**：1,634 张蓝图（其中 1,631 张可做品质模拟/配方展示）、717 条任务；蓝图制造台（Q500 归一、材料品质 → 成品品质）；UEX 物品图鉴 7,813 件 / 66 类。
- **市场与工具**：209 种商品行情；UEX 7,730 条贸易航线（多站/回环/预算/安全区）；17 激光 / 29 模块 / 6 装置采矿求解器。
- **本地化**：简体中文源文、繁體中文、English、日本語；42Kit 中文游戏数据映射 8,653 条（任务/蓝图/矿石/地点/舰船/组件/UEX 物品等）；中文搜索别名、繁体查询转简体、组合路径/模块列表翻译。
- **本地数据**：舰长档案/头像、收藏、配装方案、主题/背景；无账号、无云同步。
- **Windows 原生游戏工具**（仅 Tauri 桌面版侧栏「游戏」分组）：**航行日志** `/logbook` 只读解析 `Game.log`，重建 PU 会话、辖区 / 监控区域通知、载具频道登舰 / 离舰、驾驶控制释放、站内交通、载具出货 / 入库、配装组件更换与保险索赔，并汇总每艘载具的登舰次数、频道内时长与会话归属；明确标注日志无坐标、路线为事件重建。**游戏汉化** `/localization` 识别当前 `global.ini` 与 `user.cfg` 状态，提供 42Kit 完整汉化 / 双语汉化 / 半汉化 / 英文原版四档，流式下载 + 校验（大小、UTF-8、94,907 条键值）+ 缓存复用，注入前备份、原子写入、仅替换 `g_language`、支持恢复；游戏运行中拒绝注入 / 恢复。
- **Windows 游戏设置与悬浮窗（仅 Tauri 桌面版）**：`/game-settings` 分「游戏配置 `user.cfg`」与「悬浮窗与快捷键」两标签；白名单 11 项（`r_DisplayInfo`、`r_VSync`、`sys_MaxFPS`、`r_MotionBlur`、`r_Sharpening`、`r_SSDO`、`r_DepthOfField`、`r_Fullscreen`、`r_FullscreenWindow`、`r_Width`、`r_Height`），每项可保持「不写入（游戏默认）」；范围 / 枚举 / 步进校验、diff 预览（旧 / 新值与原行）、独占全屏与无边框窗口同时开启警告、写前备份 `user.cfg`、失败回滚、逐条 / 最近备份恢复、运行中拒绝写入；其余行原样保留。**全局搜索悬浮窗** `/overlay`：透明无边框置顶 760×640 磨砂面板，输入即搜舰船 / 蓝图 / UEX 物品 / 商品行情 / 任务，↑↓ 选择、Enter 在主窗口打开、Esc 或失焦隐藏。**舰载娱乐系统**：独立无边框置顶可缩放迷你浏览器（本地工具栏 WebView + 网页 WebView），网页随窗口缩放、失焦自动隐藏顶部控件、鼠标穿透锁、工具栏清缓存仅清 `DISK_CACHE | CACHE_STORAGE` 并保留 Cookie / localStorage、关闭销毁 WebView2 并重置状态、内置 Bilibili / YouTube / 哔哩哔哩 FM / Bing / Twitch / 网易云音乐入口与任意 `http(s)` 地址。三个全局快捷键默认 `Ctrl+Shift+Space` / `Ctrl+Shift+E` / `Ctrl+Shift+L`，可在设置中录制自定义组合键并持久化到应用数据目录 `game-tools/overlay.json`。

## 3. 数据现状（本次审计）

本次 `tools/audit_sources.mjs` 的 11 个源站端点全部可达；详见 `docs/audits/data-sources.json` 和 `docs/AUTO_UPDATE_AUDIT.md`。

- **erkul**：上游 `5.0.0-LIVE.13486822`，随包 `5.0.0-LIVE.13468618`。错误项不是“没更新机制”：浏览器实测启动后自动检查能把 erkul 运行时数据升级到新版本（约 25 秒，0 JS 错误）；但 APK 内置快照仍落后一版，首次安装需要联网或重新打包含新快照的 APK。
- **首页计数**：UEX 物品上游 7,938（随包 7,813）、Wiki 蓝图 1,721（随包 1,634）、Wiki 任务 2,129（随包 717，且随包过滤占位/非合约条目）、UEX 商品 209（与随包一致）。这些计数中，UEX/蓝图/商品总数会自动刷新，但**明细列表不自动更新**。
- **RSI**：Live 5.0；Release View 40 个 release；Status operational（3 系统）。
- **42Kit**：本次核对源哈希与 `game-zh.source.json` 一致（both `de005d55…`、original `2f95fad1…`，8,653 条映射）；源站可达。
- **新闻/集市/任务/蓝图/贸易/采矿/维克洛**：随包快照；不是后台自动更新。更新机制见 `docs/AUTO_UPDATE_AUDIT.md` 的矩阵。

## 4. 最近验证状态

在 v0.7.2 的最后一次验收中：

- 浏览器：首页 35/35；新增首页路线图/众筹 11/11；语言/档案 33/33；`smoke` 0 页面错误；其他专项（配装/配装方案/制造/维克洛/贸易采矿/中文映射）通过。
- 浏览器 `qa-calculator` 的最后一步外部 erkul 数据更新检查仍在 51/51 后超时（依赖第三方下载速度；与本次整理无关；原生 calculator 18/18 通过）。
- Android 原生（Xiaomi 13 真机与 Android 16 模拟器）：首页 29/29、配装 18/18、语言/档案 18/18、v0.6 专项 19/19、配装电力 12/12、贸易/采矿 12/12、中文数据 7/7，均 0 JS 异常、0 条网络错误日志。
- 2026-12-28 移动 Android 工程后已重新执行 `npm run build`、`npx cap sync android` 和 `platforms/android/gradlew assembleRelease`，构建成功。2026-12-29 仅为公开包切换为 Android debug 签名并重新构建，应用代码与 Web 资源未变；上述浏览器/原生回归结果仍代表同一应用代码。
- 2026-12-29 Windows 桌面版：Rust `cargo check` 通过；`tauri build` release + NSIS 安装包构建成功（`Starport_0.7.2_x64-setup.exe`）；桌面布局回归 `tests/qa-desktop-layout.mjs` **25/25** 通过（1440×900、1100×720、390×844；无横向溢出、侧栏/底部栏切换、配装双栏、居中弹层、搜索/筛选工具栏对齐、纵向舰船卡片）；在 WebView2 实际窗口中验证了首页实时数据（RSI Status / Release View / 众筹、UEX 与 Wiki 计数）、侧边导航、`Ctrl+K` 搜索、erkul 自动更新至 `5.0.0-LIVE.13486822`、UEX 市场终端行情弹窗、关于页 Windows 标识与系统浏览器外链处理。
- 2027-01-01 Windows 原生游戏工具：Rust `cargo test` **7/7** 通过；在 WebView2 实际窗口（CDP）中只读解析 E 盘真实 `Game.log`：2 个 PU 会话（13 分 01 秒 + 45 分 36 秒）、5 艘载具、92 条事件（4 次区域通知、32 次登舰/离舰、13 次驾驶控制释放、7 次站内交通、8 次载具出货、18 次入库、2 次配装调整、4 次索赔）；识别出 LIVE 当前为「双语汉化」（SHA-256 `de005d55…`）且 `user.cfg` 已启用中文；在 `_qa` 沙盒完成完整 / 双语 / 半汉化 / 英文原版下载、缓存复用、注入、`user.cfg` 保留注释与 CRLF、备份恢复后字节级一致、运行中同名进程触发保护（注入与恢复均被拒绝，按钮禁用）；测试前后 E 盘真实 `global.ini` / `user.cfg` / `Game.log` 的 SHA-256 与大小不变；浏览器降级页 `tests/qa-windows-game-tools.mjs` **16/16** 通过；桌面布局回归 **25/25** 通过；Tauri 在 720px 高度下侧边栏 `scrollHeight=720/clientHeight=720` 无内部滚动。
- 2027-01-01 Windows 游戏设置 / 全局快捷键 / 悬浮窗与娱乐系统：Rust `cargo test` **12/12** 通过（新增 5 项 `user.cfg` 白名单编辑单测）；沙盒 `user.cfg` 端到端验证：5 项修改（`r_DisplayInfo` 1→3、新增 `r_VSync=1` / `sys_MaxFPS=120` / `r_Sharpening=0.25`、移除 `r_MotionBlur`）先预览（文件不变）再应用，注释 / `g_language` / `g_languageAudio` / CRLF 保留，恢复后与测试前字节一致；非法键 / 超范围 / 非步进 / 非法开关值均被拒绝；同名 `StarCitizen.exe` 进程运行时拒绝写入且界面显示警告；E 盘真实 `user.cfg` 哈希不变。关键词设置页录制自定义热键 `Ctrl+Shift+F9/F10/F11` 并保存，重复 / 无修饰键 / 未知键被拒绝且旧快捷键保留；由系统级 `keybd_event` 实测默认全局热键：`Ctrl+Shift+Space` 打开悬浮窗（失焦 / Esc / 再次热键隐藏）、Enter 打开舰船详情且悬浮窗保持 `#/overlay`；`Ctrl+Shift+E` 打开娱乐系统；`Ctrl+Shift+L` 锁定 / 解锁鼠标穿透。娱乐系统实测：地址栏导航 / 后退 / 起始页 / 刷新正常；清缓存后 Cookie `starport_keep=1` 与 localStorage 保留、CacheStorage 清空；主窗口获焦时内容区高度 580→620（工具栏隐藏），娱乐窗口获焦恢复 580；窗口缩放到 820×520 时内容与工具栏同步缩放；穿透锁定时工具栏隐藏且内容铺满；点击关闭后两个 WebView 目标消失、`entertainmentOpen=false`，再次打开为全新窗口；系统样式检查娱乐窗口与搜索悬浮窗均 `WS_EX_TOPMOST`。浏览器降级页 **23/23** 通过；桌面布局回归 **25/25** 通过；Tauri 720px 高度侧边栏 `scrollHeight=720/clientHeight=720`。本机性能不足以启动游戏，**未在游戏全屏内实测悬浮显示**；部分独占全屏会遮挡系统置顶窗口，建议使用无边框窗口 / 窗口化全屏。
- 2027-01-01 Windows 游戏工具卡死修复：根因是 `check_game_running()` 无超时调用 `tasklist.exe`（依赖 WMI `framedynos.dll`），同时目录检测 / 日志解析是主线程同步 Tauri 命令；WMI 停滞时日志页主线程卡死、汉化状态也永远不返回。已改为原生 Toolhelp 进程枚举 + 3 秒硬超时（不创建子进程、不经过 WMI），并将目录检测、日志解析、汉化状态、设置读取 / 预览 / 应用 / 恢复移入 `spawn_blocking`；前端对目录检测（15 秒）与状态 / 日志读取（20 秒）增加超时与重试。Rust `cargo test` **14/14**（新增原生进程枚举与有界检查 2 项）；优化版探针 `detect_game_installations` 平均 235→16 ms、汉化状态 336→106 ms、游戏设置 225→15 ms，全程无 `tasklist`；100 次并发 / 84 次高并发 / 30 轮路由快速切换（42 个页面加载）全部成功、0 超时；假 `StarCitizen.exe` 运行时检测 / 汉化 / 设置均报告运行中且汉化注入被拒绝；生产包真实鼠标点击航行日志 / 游戏汉化 / 游戏设置均保持响应并完整加载。

## 5. 风险与待办

- **签名方案**：公开 APK 使用 Android 标准 debug 证书（`signingConfigs.debug`，证书 `C=US, O=Android, CN=Android Debug`）签名；旧演示 keystore 不再参与构建，也已从发布链路移除。debug 密钥是公开的通用测试密钥，不能证明发布者身份；若未来切换私有 release 密钥，需要提升 `versionCode` 并另行发布安装包，详见 `docs/GITHUB_READINESS.md`。
- **自动更新缺口**：蓝图/任务/UEX 明细、贸易/采矿/维克洛/新闻没有自动更新；首页只给总数。需要按 `docs/AUTO_UPDATE_AUDIT.md` 的优先级补数据包/定时脚本。
- **汉化**：42Kit 构建期更新已自动化；运行期热更新尚未实现，需公开托管派生映射后再做。
- **Windows**：已完成全部 Android 功能、桌面布局，以及原生游戏工具（目录检测、只读 `Game.log` 航行日志、42Kit 四档汉化注入/备份/恢复、`g_language` 维护、11 项 `user.cfg` 白名单设置编辑、可自定义全局热键的搜索悬浮窗与舰载娱乐系统迷你浏览器）；尚未实现更多 `user.cfg` / 启动参数字段、日志历史归档与对比、游戏信息置顶小窗（舰船 / DPS / 活动）；当前构建未做代码签名，SmartScreen 会提示未知发布者，需核对 SHA-256。`Game.log` 没有玩家世界坐标，航行日志只能重建事件时间线，不能还原连续坐标轨迹；42Kit 文件以服务器最新版本为准，注入前校验；悬浮窗 / 娱乐系统未在游戏全屏内实测（本机无法启动游戏），独占全屏可能遮挡置顶窗口，建议无边框窗口；娱乐系统内嵌真实浏览器，访问的网站受其自身条款约束。
- **发布**：APK / EXE / ZIP 均被 `.gitignore` 排除，通过 GitHub Releases 分发。v0.7.2 资产包括 `starport-0.7.2-android.apk`（26,968,986 字节，SHA-256 `79e7b6a1…`）、Android `.sha256`，以及 Windows 的 `starport-0.7.2-windows-x64-setup.exe`、`starport-0.7.2-windows-x64-portable.zip` 与对应 `.sha256`（2026-12-29 新增）。`platforms/android` 的 release build 使用 debug 签名；Windows 端使用 Tauri 2 + WebView2，产物可由 `npm run desktop:build` 复现。
- **体积**：数据快照、图片、i18n 映射与 42Kit 文件较大；`_research`/`node_modules`/`dist`/APK 不应进入 git。 
