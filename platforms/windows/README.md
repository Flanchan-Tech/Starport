# 星港 Windows 端（Tauri 2 脚手架）

当前状态：**仅完成目录与脚手架准备，未在本机编译**。本机没有 Rust/Cargo 工具链，因此这里的 Tauri 2 配置尚未经过 `tauri build` 验证；首次在 Windows 开发机上运行前请按下方清单安装依赖并验证。

## 与 Android 端的关系

- 复用仓库根目录的 React + TypeScript + Vite 共享核心：`src/`、`public/`、`index.html`、`vite.config.ts`、`tsconfig.json`。
- Android 原生壳已归类到 `platforms/android/`；本目录只承载 Windows 桌面壳与 Windows 进程能力。
- 桌面壳读取根目录的 `dist/` 作为前端资源；开发时复用根目录 `npm run dev` 的 `http://127.0.0.1:5173`。
- 当前共享代码中的 `@capacitor/core` 只在 `src/lib/rsi.ts` 与 `src/lib/liveCounts.ts` 出现（CapacitorHttp 直连）。Windows 端下一步应把这些调用抽成平台适配层，再接入 Tauri 的 HTTP 权限或 Rust 命令。

## 开发前提

1. Windows 10/11，安装 **Microsoft Edge WebView2 Runtime**。
2. 安装 Rust（MSVC 工具链）与 **Visual Studio Build Tools** 的 C++ 桌面开发组件。
3. 安装 Node.js 22.12+（仓库要求）。
4. 安装 Tauri CLI：在本目录 `npm install`，或使用 `cargo install tauri-cli --version "^2"`。

```powershell
# 仓库根目录：先起共享 Web 开发服务（或让 tauri dev 自动启动）
npm install
npm run dev
# 另一个终端
cd platforms/windows
npm install
npm run dev
```

## 规划中的 Windows 专属能力

- 游戏安装目录检测（LIVE/PTU）。
- 本机 42Kit 汉化包下载/校验/备份/注入/还原（写操作前备份，支持一键还原）。
- 只读解析 `game.log`，绘制航行轨迹与本次会话摘要。
- 编辑受支持的用户级设置（`user.cfg` / 启动参数），写入前检查游戏进程并备份。
- 置顶小窗：当前舰船、DPS、常用贸易路线、活动倒计时。

详见 [`docs/WINDOWS_PLAN.md`](../../docs/WINDOWS_PLAN.md) 与 [`docs/ROADMAP.md`](../../docs/ROADMAP.md)。任何写游戏文件的操作都只做本地、可还原、用户明确触发的合规修改；不修改游戏内存、不绕过反作弊。

## 图标

`src-tauri/icons/` 由 `assets/icon-only.png` 生成：`32x32.png`、`128x128.png`、`128x128@2x.png`、`icon.ico`。
