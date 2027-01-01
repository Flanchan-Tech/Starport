# 仓库结构与平台边界

## 目标结构

```text
starport/
├─ src/                      # 共享 React/TypeScript 应用（Android、Windows 与 Web 共用）
├─ public/                   # Web 公共资源（舰船图、壁纸、图标、manifest 等）
├─ index.html
├─ vite.config.ts            # 共享 Vite 配置与开发代理
├─ tsconfig.json
├─ package.json              # 共享 Web 依赖、脚本与 Node 版本要求
├─ capacitor.config.ts       # Android 平台配置；android.path 指向 platforms/android
├─ platforms/
│  ├─ README.md
│  ├─ android/               # Capacitor Android 原生工程、Gradle、签名示例
│  │  ├─ app/
│  │  ├─ gradle/
│  │  ├─ keystore.properties.example
│  │  └─ README.md
│  └─ windows/               # Windows 桌面端（Tauri 2 + WebView2，v0.7.2 已实现）
│     ├─ src-tauri/          # Cargo / tauri.conf.json / capabilities / icons / src/{main,game,localization,game_settings,overlay,entertainment,util}.rs
│     └─ README.md
├─ tools/                    # 数据抓取/构建、42Kit 自动更新、素材生成、源站审计
├─ tests/                    # 浏览器 QA、原生 WebView QA、smoke
├─ docs/
│  ├─ APP_STATUS.md
│  ├─ AUTO_UPDATE_AUDIT.md
│  ├─ PROJECT_REFERENCE.md   # 旧版详细 README（历史参考）
│  ├─ REPO_STRUCTURE.md
│  ├─ WINDOWS_PLAN.md
│  ├─ GITHUB_READINESS.md
│  ├─ audits/                # 最近一次源站审计 JSON
│  ├─ findings/              # 领域核对记录
│  ├─ qa/                    # QA 结果
│  └─ screenshots/
├─ release/                  # 本地发布产物；APK / EXE / MSI 等二进制不提交
├─ _research/                # 原始缓存/中间数据（git 忽略）
├─ .github/                  # CI、自动更新、源站审计、issue/PR 模板
├─ .gitignore / .gitattributes / .editorconfig
├─ README.md / LICENSE / CONTRIBUTING.md / SECURITY.md / CHANGELOG.md
```

## 当前归类

- **Web 共享核心**仍在根目录。这是有意的：Windows 桌面端只需要换壳，不应复制一份 React 源码；Android 原生工程才是平台特有部分。
- **Android 原生工程**已移到 `platforms/android/`。Capacitor CLI 通过 `capacitor.config.ts` 的 `android.path` 找到它；`npx cap sync android` 会生成正确的 `../../node_modules` 相对 Gradle 路径。
- **数据与构建脚本**已从 `_research/` / `scripts/` 分到 `tools/`；`_research/` 只保留下载缓存、API 原始响应和中间 JSON，可随时重新生成。
- **测试脚本**全部在 `tests/`，从仓库根目录运行（`node tests/qa-*.mjs`）。原生测试需要 APK、adb forward 与 CDP 端口，详见 `docs/QA.md`。
- **Windows 原生工程**在 `platforms/windows/`：Tauri 2 + WebView2（开启 `unstable` 以使用多 WebView 同窗 API），已与 Android 对齐全部功能，并新增原生游戏工具与悬浮功能（`game.rs` 目录检测 / 只读 `Game.log` 解析、`localization.rs` 42Kit 下载校验 / 备份注入 / 恢复、`game_settings.rs` `user.cfg` 白名单 / diff / 备份 / 恢复、`overlay.rs` 全局快捷键 + 透明搜索悬浮窗、`entertainment.rs` 双 WebView 娱乐系统 / 穿透锁 / 保留 Cookie 清缓存 / 关闭销毁、`util.rs` 工具）；共享前端通过 `src/lib/gameDesktop.ts`、`src/lib/windowsTools.ts`、`src/lib/starportSearch.ts` 与平台判断调用，网页 / Android 显示「仅 Windows 桌面版支持」或降级提示，不渲染原生控件。平台差异通过 `src/lib/platform.ts`（网络桥、外链）和 `src/styles/desktop.css` / `src/styles/game-tools.css` 隔离；娱乐系统工具栏使用独立轻量入口 `entertainment.html`（`src/entertainment/` + `src/styles/entertainment.css`），起始页为 `public/entertainment-start.html`。
- **发布产物**在 `release/`，二进制被 git 忽略；GitHub 上请用 Releases 分发。

## 常用命令

```powershell
npm install
npm run dev
npm run typecheck
npm run build

npm run cap:sync              # 构建 Web 并 cap sync android
cd platforms/android
.\gradlew.bat assembleRelease --no-daemon

npm run desktop:dev           # Tauri 开发模式（自动启动根目录 Vite）
npm run desktop:build         # Tauri release + NSIS 安装包
npm run test:desktop          # 桌面布局/断点/居中弹层 QA（需 dev server）
npm run test:game-tools       # 游戏工具 / 悬浮窗 / 设置降级页 QA（需 dev server，23 项）
cd platforms/windows/src-tauri && cargo test   # Game.log / user.cfg / 设置校验 / 原生进程枚举等（14 项）

node tools/audit_sources.mjs  # 源站健康审计
python tools/update_game_localization.py
python tools/update_game_localization.py --check
node tests/qa-home-v04.mjs
node tests/qa-home-feeds-v072.mjs
node tests/qa-game-zh-v071.mjs
node tests/smoke.mjs
```

Windows 端已完成 Rust `cargo check`、`cargo test`（14 项）、release 构建与 NSIS 安装包；原生游戏工具与悬浮功能（游戏目录检测、只读航行日志、42Kit 四档汉化注入 / 备份 / 恢复、`user.cfg` 白名单设置、可自定义全局热键的搜索悬浮窗与舰载娱乐系统）已实现并在 WebView2 与 `_qa` 沙盒验证；游戏工具命令全部后台执行，运行进程检测使用原生 Toolhelp 快照 + 3 秒硬超时；运行时验证记录见 [`QA.md`](QA.md)，构建命令见 [`../platforms/windows/README.md`](../platforms/windows/README.md)。

## 为什么不把共享 UI 放进 `apps/android`

Android 和 Windows 都需要同一套页面、配装计算和 UEX/RSI 数据逻辑；把共享核心放在根目录、把原生壳按平台放入 `platforms/` 是当前最省重复、且能保持现有 Android 构建链稳定的划分。等 Windows 端需要独立发布包时，再考虑把共享核心抽成 npm workspace；本次不为了目录好看先引入跨包重构风险。
