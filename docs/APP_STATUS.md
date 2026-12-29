# 星港当前状态盘点（2026-12-29）

## 1. 版本与平台

| 项 | 状态 |
| --- | --- |
| 版本 | Android `0.7.2`，`versionCode 13`（仓库版本号同步为 `0.7.2`） |
| 已发布平台 | Android（Capacitor 9 / WebView），另有可直接运行的 Web 构建 |
| Web 核心 | 根目录 `src/` + Vite + React 19 + TypeScript；E2E 与数据校验脚本已移到 `tests/`、`tools/` |
| Windows | **仅脚手架**：`platforms/windows/` 为 Tauri 2 目录与配置，所在机器无 Rust，因此尚未编译验证；见 `docs/WINDOWS_PLAN.md` |
| Android 壳 | 从旧根目录 `android/` 移到 `platforms/android/`；`capacitor.config.ts` 设置 `android.path = "platforms/android"`；已从新路径重新构建成功 |
| 仓库 | 已推送至 GitHub `main`：<https://github.com/Flanchan-Tech/Starport>（2026-12-28）；v0.7.2 APK（debug 签名）随 GitHub Releases 发布（2026-12-29）；许可证为 CC BY-NC 4.0 |

## 2. 功能面

- **首页**：RSI 官网头图自动跟随、四格数据概览（自动计数）、最新情报、今日舰船、活动日程/节日倒计时、官方服务器状态、**开发路线图**（RSI Release View）、**众筹里程碑**（Star Citizen Wiki stats）。首页不再有桌面端区块；桌面端预告只在「我的」页。
- **舰船**：291 条记录（230 艘 5.0 / 61 条旧版变体）；普通百科 250 条；维克洛专用图鉴 76 项在售兑换（47 载具）。
- **配装**：230 艘 5.0 可配装舰船；SCM/NAV、系统/单件开关、空置组件、动力并联（2×0.6、3×0.55、4+×0.5）、雷达供电距离、护盾/冷却/信号估算；保存、`SP1:` 分享码、购物清单。
- **资料库**：1,634 张蓝图（其中 1,631 张可做品质模拟/配方展示）、717 条任务；蓝图制造台（Q500 归一、材料品质 → 成品品质）；UEX 物品图鉴 7,813 件 / 66 类。
- **市场与工具**：209 种商品行情；UEX 7,730 条贸易航线（多站/回环/预算/安全区）；17 激光 / 29 模块 / 6 装置采矿求解器。
- **本地化**：简体中文源文、繁體中文、English、日本語；42Kit 中文游戏数据映射 8,653 条（任务/蓝图/矿石/地点/舰船/组件/UEX 物品等）；中文搜索别名、繁体查询转简体、组合路径/模块列表翻译。
- **本地数据**：舰长档案/头像、收藏、配装方案、主题/背景；无账号、无云同步。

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

## 5. 风险与待办

- **签名方案**：公开 APK 使用 Android 标准 debug 证书（`signingConfigs.debug`，证书 `C=US, O=Android, CN=Android Debug`）签名；旧演示 keystore 不再参与构建，也已从发布链路移除。debug 密钥是公开的通用测试密钥，不能证明发布者身份；若未来切换私有 release 密钥，需要提升 `versionCode` 并另行发布安装包，详见 `docs/GITHUB_READINESS.md`。
- **自动更新缺口**：蓝图/任务/UEX 明细、贸易/采矿/维克洛/新闻没有自动更新；首页只给总数。需要按 `docs/AUTO_UPDATE_AUDIT.md` 的优先级补数据包/定时脚本。
- **汉化**：42Kit 构建期更新已自动化；运行期热更新尚未实现，需公开托管派生映射后再做。
- **Windows**：Tauri 脚手架未编译；共享代码仍有 2 处 Capacitor 直接调用（`rsi.ts`、`liveCounts.ts`），需要平台适配层；汉化注入/设置/日志功能尚未落地。
- **发布**：APK 被 `.gitignore` 排除，通过 GitHub Releases 分发。v0.7.2 资产为 `starport-0.7.2-android.apk`（26,968,986 字节，SHA-256 `79e7b6a17a89eb89b6401b07ddf47dc62ba631de2dc944bec950ce6228d5d30e`）与 `.sha256`；`platforms/android` 的 release build 使用 debug 签名，可直接由 `gradlew assembleRelease` 复现。
- **体积**：数据快照、图片、i18n 映射与 42Kit 文件较大；`_research`/`node_modules`/`dist`/APK 不应进入 git。 
