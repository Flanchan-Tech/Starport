<p align="center">
  <img src="public/favicon.png" width="112" alt="星港 Starport 应用图标" />
</p>

<h1 align="center">星港 · Starport</h1>

<p align="center">
  <b>把《星际公民》的资料库、配装台与贸易工具，收进一块磨砂舷窗。</b><br />
  <i>以起源之名，驶向群星。</i>
</p>

<p align="center">
  <a href="https://github.com/Flanchan-Tech/Starport/releases/tag/v0.7.2"><img src="https://img.shields.io/badge/version-v0.7.2-38bdf8?style=for-the-badge" alt="Version v0.7.2" /></a>
  <img src="https://img.shields.io/badge/platform-Android%208.0%2B%20%7C%20Windows%20%7C%20Web-0f172a?style=for-the-badge" alt="Android 8.0+ / Windows / Web" />
  <img src="https://img.shields.io/badge/UI%20languages-4-0ea5e9?style=for-the-badge" alt="4 UI languages" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-CC%20BY--NC%204.0-16a34a?style=for-the-badge" alt="License: CC BY-NC 4.0" /></a>
  <a href="https://github.com/Flanchan-Tech/Starport/actions/workflows/ci.yml"><img src="https://github.com/Flanchan-Tech/Starport/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
</p>

> **Starport** is an unofficial, offline-first companion for *Star Citizen* — ship encyclopedia, DPS loadout lab, blueprint crafting simulator, Wikelo catalogue, UEX market, multi-stop trade planner, mining solver and a live RSI home feed, in one frosted-glass app for **Android, Windows desktop and the web**. Chinese-first, with English, 日本語 and 繁體中文.

<p align="center">
  <img src="docs/screenshots/android-home-v04-top-phone.png" width="330" alt="星港首页：以起源之名，驶向群星" />
</p>

<p align="center"><sub>首页 · 官网头图自动跟随、实时数据概览、最新情报与活动入口</sub></p>

星港是一个面向《星际公民》玩家的**非官方 Android / Windows / Web 辅助终端**。它把散落在 erkul、UEX、Star Citizen Wiki、RSI 官网与 42Kit 汉化里的信息整合进一个 App：既能**查**——舰船、装备、物价、蓝图、任务；也能**算**——DPS 配装、制造品质、贸易利润、采矿破石；还能**看**——官网头图、服务器状态、开发路线图与众筹里程碑。界面以「起源浅蓝 + 毛玻璃」为视觉主线，默认简体中文，支持 4 种界面语言；不登录、无账号、无云同步，资料与配装只保存在本机。

---

## 亮点速览

| 亮点 | 说明 |
| --- | --- |
| 🔭 **一站到位** | 首页、舰船、配装、图鉴、我的五个入口：新闻、活动、路线图、众筹、百科、市场、工具都在同一块舷窗里。 |
| 🖥️ **Windows 桌面版** | Tauri 2 + WebView2 桌面壳，完整功能、左侧导航、宽屏网格、居中弹层与 `Ctrl+K` 搜索；默认 1360×860 窗口。 |
| 🎮 **Windows 原生游戏工具** | 读取 `Game.log` 重建 PU 会话、辖区 / 区域、登舰离舰、站内交通、配装与索赔时间线（日志没有玩家坐标，不伪造轨迹）；42Kit 完整 / 双语 / 半汉化 / 英文原版四档自动下载校验、备份后注入 `global.ini` 与 `user.cfg`，可逐次恢复。仅 Windows 桌面版侧栏「游戏」分组提供。 |
| 🧮 **能算，不只是查** | 逐件开关的电力配装、Q1000 蓝图制造品质模拟、多站贸易利润搜索、采矿激光求解，全部在设备本地计算。 |
| 🌏 **为中文玩家打磨** | 42Kit 社区汉化映射 8,653 条游戏词条，中文搜索别名、繁体查询转简体；另有 English / 日本語 / 繁體中文界面。 |
| 📡 **数据会自己长大** | 首页自动刷新官方头图、情报与服务器状态；erkul 舰船与装备、首页计数支持应用内自动更新。 |
| 🔒 **本地优先** | 舰长档案、收藏、配装方案、主题只存在本机；离线也能查阅随包数据。 |

### 数据一览（随包快照）

| 数据 | 数量 | 数据 | 数量 |
| :--- | ---: | :--- | ---: |
| 舰船记录 | 291 | 5.0 可配装舰船 | 230 |
| 蓝图 | 1,634 | 任务 | 717 |
| UEX 物品 | 7,813 | UEX 物品分类 | 66 |
| 交易商品 | 209 | 贸易航线 | 7,730 |
| 采矿激光 / 模块 / 装置 | 17 / 29 / 6 | 维克洛在售兑换 | 76 |
| 中文游戏词条 | 8,653 | 界面语言 | 4 |

> 291 条舰船记录 = 230 艘 5.0 舰船 + 61 条旧版特殊变体；普通图鉴展示 250 条，维克洛专用图鉴收录 76 项在售兑换（47 项载具）。

---

## 画面一览（移动端）

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/android-home-v04-top-phone.png" width="230" alt="首页" /><br /><sub>首页 · 官网头图与实时概览</sub></td>
    <td align="center"><img src="docs/screenshots/ships-codex-v061.png" width="230" alt="舰船百科" /><br /><sub>舰船百科 · 筛选、收藏与规格</sub></td>
    <td align="center"><img src="docs/screenshots/wikelo-catalog-v061.png" width="230" alt="维克洛图鉴" /><br /><sub>维克洛图鉴 · 76 项在售兑换</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/calculator-power.png" width="230" alt="配装台" /><br /><sub>DPS 配装台 · 逐项供电开关</sub></td>
    <td align="center"><img src="docs/screenshots/craft-p4ar-v06.png" width="230" alt="蓝图制造台" /><br /><sub>蓝图制造台 · 品质与批量</sub></td>
    <td align="center"><img src="docs/screenshots/localization-blueprints-v071.png" width="230" alt="中文图鉴" /><br /><sub>中文游戏数据 · 蓝图与任务</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/home-roadmap-v072.png" width="230" alt="开发路线图" /><br /><sub>开发路线图 · RSI Release View</sub></td>
    <td align="center"><img src="docs/screenshots/home-campaign-v072.png" width="230" alt="众筹里程碑" /><br /><sub>众筹里程碑 · 官方统计汇总</sub></td>
    <td align="center"><img src="docs/screenshots/trade-routes-v070.png" width="230" alt="贸易航线" /><br /><sub>贸易航线 · 多站 / 回环搜索</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mining-solver-v070.png" width="230" alt="采矿激光求解" /><br /><sub>采矿激光求解 · 破岩曲线</sub></td>
    <td align="center"><img src="docs/screenshots/android-home-v04-events-phone.png" width="230" alt="活动日程" /><br /><sub>活动日程 · 节日倒计时</sub></td>
    <td align="center"><img src="docs/screenshots/android-home-v04-status-phone.png" width="230" alt="服务器状态" /><br /><sub>服务器状态 · 官方 Status</sub></td>
  </tr>
</table>

<sub>部分截图为早期版本界面，功能细节以当前 v0.7.2 为准；更多截图见 [docs/screenshots](docs/screenshots)。</sub>

### Windows 桌面版

<p align="center">
  <img src="docs/screenshots/windows-home-v072.png" width="860" alt="Windows 桌面版首页：侧边导航与宽屏主视觉" /><br />
  <sub>Windows 桌面版 · Tauri 2 + WebView2（实际应用窗口）</sub>
</p>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/windows-ships-v072.png" width="520" alt="Windows 舰船百科" /><br /><sub>宽屏舰船网格</sub></td>
    <td align="center"><img src="docs/screenshots/windows-calculator-v072.png" width="520" alt="Windows 配装台" /><br /><sub>左侧粘性配装控制栏</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/windows-trade-v072.png" width="520" alt="Windows 贸易航线" /><br /><sub>五列航线条件与双列结果</sub></td>
    <td align="center"><img src="docs/screenshots/windows-craft-v072.png" width="520" alt="Windows 蓝图制造台" /><br /><sub>蓝图制造台 · 桌面宽屏</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/windows-market-v072.png" width="520" alt="Windows 贸易行情" /><br /><sub>搜索与排序合一的行情工具栏</sub></td>
    <td align="center"><img src="docs/screenshots/windows-settings-v072.png" width="520" alt="Windows 外观与设置" /><br /><sub>双栏设置页与返回式标题栏</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/windows-logbook.png" width="520" alt="Windows 航行日志" /><br /><sub>Game.log 会话 · 路线与操作时间线</sub></td>
    <td align="center"><img src="docs/screenshots/windows-localization.png" width="520" alt="Windows 游戏汉化" /><br /><sub>42Kit 汉化选择 · 校验 · 备份注入</sub></td>
  </tr>
</table>

---

## 功能详解

### 01 · 首页：一眼读完今天的宇宙

- **官网头图自动跟随**：进入首页时检查 RSI 官网 Slideshow，内容变化才下载大图 / 视频；失败保留本地缓存。
- **四格数据概览**：收录舰船、UEX 物品、制造蓝图、交易商品；联网时自动刷新总数。
- **最新情报、今日舰船与活动日程**：官方新闻、每日推荐舰船、节日倒计时一屏直达。
- **官方服务器状态**：5 分钟自动刷新，支持手动刷新与缓存兜底。
- **开发路线图**：接入 RSI Release View 官方接口，6 小时本地缓存，手动刷新。
- **众筹里程碑**：Star Citizen Wiki API 汇总官方众筹统计，6 小时缓存，展示下一里程碑进度。

### 02 · 舰船百科与维克洛图鉴

- 291 条舰船记录：查看规格、硬点、价格、购买地点与厂商资料；支持按用途、厂商筛选，排序与收藏。
- 点亮「今日舰船」，换一艘看看。
- **维克洛 Emporium** 图鉴：收录 76 项在售兑换（47 项载具），列出奖励、所需材料、声望要求，并直达对应载具详情。

### 03 · DPS 配装实验室

- 覆盖 230 艘 5.0 舰船；SCM / NAV 模式切换，系统开关与单件开关，支持空置组件。
- **动力网络**：动力装置并联效率（2 台 ×0.6、3 台 ×0.55、4 台及以上 ×0.5）、逐件供电分配、冷却 / 护盾 / 信号 / 雷达估算。
- 原厂配置对比、还原原厂、方案命名保存、`SP1:` 分享码导入导出、自动生成购物清单。
- 配装数据来自 erkul，可在设置中开启自动更新，无需等待发版。

### 04 · 蓝图制造台

- 1,634 张蓝图，其中 1,631 张支持制造品质模拟与配方展示。
- 成品品质 Q0–Q1000、批量数量、各槽位材料品质加权、属性预览与最高门槛计算。
- 材料总计与花费时间一目了然，制造结果以游戏内制造机为准。

### 05 · 市场、贸易与采矿

- **UEX 物品图鉴**：7,813 件物品、66 个分类；**交易商品** 209 种，行情与终端价在打开时按需实时获取。
- **贸易航线**：基于 7,730 条 UEX 航线快照，按买卖价、库存、需求与终端距离搜索最多 3 站的多站 / 回环路线；可按货舱、预算、安全区、自动装货等条件筛选，逐段计算利润。
- **采矿激光求解器**：17 款激光、29 款模块、6 款装置；输入目标岩石参数，手动配装或自动推荐，给出破岩曲线、采集功率 / 范围等指标。

### 06 · 为中文玩家准备的四语体验

- 界面语言：简体中文、繁體中文、English、日本語，设置即时切换并记忆。
- 42Kit 社区汉化映射 8,653 条游戏词条，覆盖任务、蓝图、矿石、地点、舰船、组件、UEX 物品等；中文界面下显示中文游戏名，英文 / 日文界面保留英文原名。
- 中文搜索别名、繁体查询自动转简体；航线的路径 / 模块列表也做了中文映射。
- **本地数据**：舰长档案与头像、收藏、配装方案、主题 / 背景，全部保存在本机，无账号、无云同步。

### 07 · Windows 原生：航行日志与游戏汉化

- **航行日志**（`/logbook`）：自动检测 LIVE / PTU 或手动选择游戏目录，只读解析 `Game.log`；按 PU 会话还原辖区 / 监控区域通知、载具频道登舰 / 离舰、驾驶控制释放、站内交通、载具出货 / 入库、配装调整（组件更换）与保险索赔，并汇总每艘载具的登舰次数、频道内时长与会话归属。`Game.log` 不含玩家世界坐标，页面明确标注「事件重建、非连续轨迹」及分析边界。
- **游戏汉化**（`/localization`）：识别当前 `global.ini`（SHA-256 / 大小匹配 42Kit 版本或星港本次注入记录）与 `user.cfg` 的 `g_language`；提供完整汉化、双语汉化（推荐）、半汉化、英文原版四档，自动从 42Kit 下载、校验大小 / UTF-8 / 94,907 条键值、显示进度；注入前自动备份现有 `global.ini` 与 `user.cfg` 到应用数据目录，并保留 `user.cfg` 的其他设置 / 注释 / 换行与 `g_languageAudio`；支持「恢复最近备份」与逐条备份恢复（恢复前再快照，可再次还原）。检测到 `StarCitizen.exe` 运行时拒绝注入 / 恢复。
- **安全边界**：仅 Windows 桌面版提供并写入用户明确选择的游戏目录；日志只读、不上传，不修改游戏内存、不绕过反作弊；网页与 Android 显示「仅 Windows 桌面版支持」。

---

## 下载与安装

### Android（APK）

- 版本 **v0.7.2**（`versionCode 13`），要求 **Android 8.0+**（minSdk 26，targetSdk 37）；APK 约 **26.9 MB**。
- 在 [GitHub Releases](https://github.com/Flanchan-Tech/Starport/releases/tag/v0.7.2) 下载 `starport-0.7.2-android.apk` 与对应 `.sha256`；APK 不进入 Git 历史，由 Releases 分发。构建说明见 [release/README.md](release/README.md)。
- 下载后可用 SHA-256 校验：

```text
79e7b6a17a89eb89b6401b07ddf47dc62ba631de2dc944bec950ce6228d5d30e  starport-0.7.2-android.apk
```

- **debug 签名**：v0.7.2 的公开 APK 使用 Android 标准 debug 证书签名（`C=US, O=Android, CN=Android Debug`，证书 SHA-256 `2d094f9518592578faddfb4d9fd3113190bfe5baa31ffe18b7fdfe7a008e9b61`）。debug 密钥是公开的通用测试密钥，适合直接安装体验；后续升级包需使用同一签名密钥才能覆盖安装。若将来切换私有 release 密钥，需要另行发布安装包；详见 [docs/GITHUB_READINESS.md](docs/GITHUB_READINESS.md)。

### Windows 桌面版（v0.7.2）

- 要求 **Windows 10 / 11**，需要系统自带或已安装的 **WebView2 Runtime**（Windows 11 通常自带）；默认窗口 1360×860，最小 1100×720。
- 推荐安装包：[starport-0.7.2-windows-x64-setup.exe](https://github.com/Flanchan-Tech/Starport/releases/download/v0.7.2/starport-0.7.2-windows-x64-setup.exe)（约 **25.9 MiB**，NSIS 安装程序）。
- 便携版：[starport-0.7.2-windows-x64-portable.zip](https://github.com/Flanchan-Tech/Starport/releases/download/v0.7.2/starport-0.7.2-windows-x64-portable.zip)（解压后直接运行 `starport.exe`）。
- 下载后可用 SHA-256 校验：

```text
d73c2317b8e2e8d1cee640f3d599f60881e4dc40660f5f29e7afc658ee56bc89  starport-0.7.2-windows-x64-setup.exe
18655e4187c0fec3c03a054923657de6543844a5272e5ea4559ffd32d6a8a366  starport-0.7.2-windows-x64-portable.zip
```

- **未签名提示**：当前 Windows 安装包与 exe **没有代码签名**，Windows SmartScreen 可能提示「未知发布者」；请从本仓库 GitHub Releases 下载并核对上方 SHA-256。Windows 端已实现 Android 的全部功能与适合宽屏的桌面布局，并新增原生「航行日志」与「游戏汉化」工具（`Game.log` 只读分析；42Kit 下载校验、备份注入、`user.cfg` 维护与恢复），详见 [docs/WINDOWS_PLAN.md](docs/WINDOWS_PLAN.md)。

### Web 开发运行

```powershell
# Node.js 22.12+（CI 使用 Node 24）
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # 类型检查 + 生产构建到 dist/
npm run typecheck
```

同一套代码同时驱动 Android、Windows 桌面版与 Web。

### 从源码构建 Android APK

需要 JDK 17+、Android SDK Platform 37 / Build-Tools 37。

```powershell
npm install
npm run build
npx cap sync android
$env:JAVA_HOME = "<your JDK 17+ installation>"
$env:ANDROID_HOME = "<your Android SDK>"
cd platforms/android
.\gradlew.bat assembleRelease --no-daemon
# 产物：platforms/android/app/build/outputs/apk/release/app-release.apk
```

release 构建默认使用 Android debug keystore（`signingConfigs.debug`），因此无需本地签名文件即可复现发布包。若改用私有 release 密钥，需在 `platforms/android/app/build.gradle` 中增加 release signingConfig；模板见 [`platforms/android/keystore.properties.example`](platforms/android/keystore.properties.example)，`keystore.properties` 与 keystore 文件已被 git 忽略，**切勿提交**。

### 从源码构建 Windows 桌面版

需要 Rust stable MSVC 工具链、Visual Studio C++ Build Tools（含 Windows SDK）与 WebView2 Runtime；详见 [`platforms/windows/README.md`](platforms/windows/README.md)。

```powershell
npm install
npm run desktop:build
# 或：cd platforms/windows; npm install; npm run build
# 产物：platforms/windows/src-tauri/target/release/starport.exe
#       platforms/windows/src-tauri/target/release/bundle/nsis/Starport_0.7.2_x64-setup.exe
npm run desktop:dev   # 开发模式（Tauri + Vite）
```

桌面壳使用 **Tauri 2 + WebView2**；应用内网络请求经 Rust 命令走 HTTPS，与 Android 的 CapacitorHttp 对等，外链使用系统默认浏览器打开。

---

## 数据来源与更新

| 数据 | 来源 | 更新方式 |
| --- | --- | --- |
| 舰船、枪炮、导弹、挂架、组件、飞控、生命维持 | [erkul.games](https://erkul.games) 公共目录 | **应用内自动更新**：启动后检查，4 小时节流，可在设置关闭 |
| 首页计数（UEX 物品 / 蓝图 / 商品） | UEX 页面 + Star Citizen Wiki API + UEX API | **自动**：4 小时缓存刷新总数 |
| 官网头图 / 视频、服务器状态 | RSI 官网、RSI Status | **自动**：进入首页检查；状态 5 分钟刷新 |
| 开发路线图 | RSI Release View 官方接口 | **按需自动**：6 小时缓存 + 手动刷新 |
| 众筹里程碑 | Star Citizen Wiki API `stats` | **按需自动**：6 小时缓存 + 手动刷新 |
| 蓝图、任务明细 | [Star Citizen Wiki API](https://api.star-citizen.wiki) | 随包快照 |
| UEX 物品 / 商品 / 贸易航线 / 采矿装备 | [UEX Corp API 2.0](https://uexcorp.space) | 随包快照；行情与终端价按需实时读取 |
| 维克洛在售兑换 | [SeekND/Wikelo](https://github.com/SeekND/Wikelo) | 随包快照 |
| 中文游戏名称 / 描述 | [42Kit](https://ini.42kit.com) 双语 `global.ini` + 英文原文 | **构建期自动**：`tools/update_game_localization.py` + 每周 GitHub Action PR |

- 数据来自公开社区项目，属于**非官方**资料；随包快照会落后于上游。2026-12-28 的源站审计 **11/11 端点可达**，其中 erkul 内置 `13468618` 而远端已到 `13486822`（应用内自动更新可补齐），UEX 物品 `7,813` vs 远端 `7,938`，蓝图 `1,634` vs `1,721`，任务 `717` vs `2,129`。明细类数据目前需要重新抓取 / 发版更新。
- 完整自动更新矩阵、口径与限制：[docs/AUTO_UPDATE_AUDIT.md](docs/AUTO_UPDATE_AUDIT.md)、[docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)，原始审计结果：[docs/audits/data-sources.json](docs/audits/data-sources.json)。

```powershell
# 刷新 42Kit 中文映射（来源未变时不写文件，本机实测约 3 秒）
python tools/update_game_localization.py
python tools/update_game_localization.py --check    # 只检查
# 源站健康审计（只读）
node tools/audit_sources.mjs
```

---

## 验证与质量

- ✅ **构建**：`npm run typecheck`、`npm run build` 通过；CI 使用 Node 24。
- ✅ **浏览器 QA**：首页 35/35、首页路线图 / 众筹 11/11、中文游戏映射 29/29、档案与四语 33/33、配装 26/26、制造 21/21、维克洛 21/21、贸易与采矿 35/35、桌面布局 **25/25**、Windows 游戏工具降级页 **16/16** 通过，0 个 JavaScript 错误。
- ✅ **源站审计**：11/11 端点可达；42Kit 两份源文件哈希与本地记录一致。
- ✅ **Android**：`assembleRelease` 构建成功，APK Signature Scheme v2 校验通过；已在 Android 16 模拟器与 Xiaomi 13 真机上验证核心页面与原生 WebView 流程。
- ✅ **Windows**：Rust `cargo check`、`cargo test`（7/7）与 Tauri release / NSIS 构建成功；在 WebView2 实际窗口中验证了首页实时数据、侧边导航、`Ctrl+K` 搜索、erkul 自动更新与 UEX 行情弹窗；桌面端完成第二轮美观度调整（240px 侧边栏、主页面移除手机样式顶部栏、搜索/筛选工具栏对齐、三列纵向舰船卡片、2 列行情/数据库卡片）；**原生游戏工具**在真实 `Game.log` 上解析出 2 个 PU 会话 / 5 艘载具 / 92 条事件，在 `_qa` 沙盒完成「完整 / 双语 / 半汉化 / 英文原版」下载校验、缓存复用、注入、备份与字节级恢复，并用运行中的同名进程验证了游戏运行保护；E 盘真实游戏文件在测试前后哈希 / 大小不变；详见 [docs/QA.md](docs/QA.md#windows-桌面版验证)。
- 🧪 **自动化脚本**：`tests/` 下 21 个浏览器 / WebView QA 与冒烟脚本；对应结果记录在 [docs/QA.md](docs/QA.md) 与 [docs/qa/](docs/qa)。

```powershell
npm run test:home          # 首页专项
npm run test:localization  # 中文映射专项
npm run test:desktop       # Windows / 宽屏桌面布局回归
npm run test:game-tools    # 航行日志 / 游戏汉化网页降级页回归
npm run test:smoke         # 冒烟
# 更多脚本见 tests/
```

> 原生 WebView 测试需要在已安装 APK 的设备/模拟器上运行，并开启 WebView DevTools；浏览器 / 桌面布局测试需先启动 `npm run dev`。

---

## 技术栈与仓库结构

**React 19 + TypeScript + Vite 8 + Capacitor 9** 构成 Android 与 Web 共享核心；Windows 桌面版使用 **Tauri 2 + WebView2 + Rust**；数据工具使用 Node.js / Python。

```text
Starport/
├─ src/                     共享 React + TypeScript 应用（页面、计算、数据集）
├─ public/                  图标、字体、舰船图、壁纸、manifest
├─ platforms/
│  ├─ android/              Capacitor Android 原生工程（已发布 v0.7.2）
│  └─ windows/              Tauri 2 + WebView2 桌面端（v0.7.2，已构建）
├─ tools/                   数据抓取 / 构建、42Kit 更新、源站审计、素材生成
├─ tests/                   浏览器 QA、原生 WebView QA、冒烟脚本
├─ docs/                    状态、数据说明、审计、QA、路线图、截图
├─ release/                 发布说明（APK / EXE / ZIP 等二进制不提交）
├─ .github/                 CI、数据审计、42Kit 周更 PR、issue/PR 模板
├─ capacitor.config.ts      Android 工程路径配置
└─ package.json
```

平台边界与命令入口详见 [docs/REPO_STRUCTURE.md](docs/REPO_STRUCTURE.md)，贡献流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。

---

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/PROJECT_REFERENCE.md](docs/PROJECT_REFERENCE.md) | 旧版完整技术参考：功能细节、数据口径、构建与验证记录（历史文档） |
| [docs/APP_STATUS.md](docs/APP_STATUS.md) | 当前版本功能、数据状态、验证与待办盘点 |
| [docs/AUTO_UPDATE_AUDIT.md](docs/AUTO_UPDATE_AUDIT.md) | 自动更新矩阵与源站审计结论 |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | 全部数据来源、字段口径、刷新方式 |
| [docs/QA.md](docs/QA.md) | 浏览器 / 原生 QA 记录与限制 |
| [docs/REPO_STRUCTURE.md](docs/REPO_STRUCTURE.md) | 仓库目录、平台边界、命令 |
| [docs/WINDOWS_PLAN.md](docs/WINDOWS_PLAN.md) | Windows 端现状、Tauri 2 桌面壳架构、原生游戏工具与后续能力路线 |
| [docs/GITHUB_READINESS.md](docs/GITHUB_READINESS.md) | GitHub 发布清单、debug 签名与 Actions 说明 |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Android / Windows 后续功能 |
| [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) | 第三方依赖、数据与许可说明 |
| [CHANGELOG.md](CHANGELOG.md) | 版本更新记录 |

---

## 路线图

- **Windows 原生能力**：已交付游戏目录检测、只读 `Game.log` 航行日志、42Kit 四档汉化下载 / 校验 / 备份 / 注入 / 恢复与 `user.cfg` 的 `g_language` 维护；后续加入更完整的 `user.cfg` / 启动参数编辑、置顶小窗与日志历史归档。详见 [docs/WINDOWS_PLAN.md](docs/WINDOWS_PLAN.md)。
- **Windows 发布流程**：补齐代码签名与自动更新（Tauri updater）；当前安装包未签名，需核对 SHA-256。
- **数据更新**：为蓝图、任务、UEX 明细与贸易 / 采矿 / 维克洛快照增加构建期自动刷新与定时 PR；探索把大体积明细放到 Release 数据包并按需下载。
- **汉化热更新**：把紧凑的 `game-zh.json` 作为可校验数据包发布，支持运行期更新与回滚。
- **更多自动化**：扩展真机 / 模拟器回归，完善发布与签名流程。

如果你有想要的功能、数据源或界面改进，欢迎开 [Issue](https://github.com/Flanchan-Tech/Starport/issues) 反馈。

---

## 许可证与免责声明

- **非官方粉丝项目**：星港与 Cloud Imperium Games、Roberts Space Industries 无任何关联，也未获其认可或背书。*Star Citizen*、*Squadron 42* 及相关名称、舰船、图片、视频与游戏内文本版权归 CIG / RSI 所有。
- **项目许可证**：本项目原创代码、文档与其他原创内容采用 [Creative Commons Attribution-NonCommercial 4.0 International（CC BY-NC 4.0）](LICENSE) 许可。你可以在**署名、注明是否修改、且不用于商业目的**的前提下分享与改编；完整法律文本见 [`LICENSE`](LICENSE)，摘要见 <https://creativecommons.org/licenses/by-nc/4.0/>。如需商业使用，请先联系维护者获得单独授权。
- **第三方数据与社区汉化**：erkul.games、Star Citizen Wiki API、UEX Corp、RSI 官网、SeekND/Wikelo、42Kit、字体与 opencc-js 等版权归各自权利人，**不适用本项目的 CC BY-NC 4.0 许可**，也不因本项目许可而重新授权；详见 [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) 与 [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)。
- **数据仅供参考**：游戏数据、行情、路线利润、制造品质、采矿与配装计算均为社区资料或近似模型，可能滞后于游戏版本或与实际结果有差异，最终以游戏内为准。
- **安全承诺**：Android / Web 版本不读写游戏安装目录；Windows 桌面版的 `Game.log` 解析只读且不上传，写入仅限用户明确触发的「游戏汉化」注入（`global.ini` 与 `user.cfg`），写入前自动备份、支持恢复。所有版本都不修改游戏内存，也不绕过任何反作弊或在线检查。请勿在 Issue 中粘贴 keystore、密码、令牌或含个人信息的 `Game.log`。

---

<p align="center">
  <b>如果星港帮你省下了一次查表的时间，点个 ⭐ Star 就是最好的支持。</b><br />
  <sub>以起源之名，驶向群星。</sub>
</p>
