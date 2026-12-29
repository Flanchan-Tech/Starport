# Windows 端现状与路线（2026-12-29）

## 现状

- **Windows 桌面版已实现并可构建、可运行**：`platforms/windows/` 是 Tauri 2 + 系统 WebView2 桌面壳，复用仓库根目录的共享 React + TypeScript + Vite 核心。
- **功能与 Android / Web 对齐**：首页（官网头图、情报、今日舰船、活动、服务器状态、开发路线图、众筹里程碑）、舰船百科、维克洛图鉴、DPS 配装台、蓝图制造台、资料库、UEX 物品图鉴、贸易行情、贸易航线、采矿激光求解、我的机库、设置、全库搜索。
- **桌面显示**：≥1024px 使用固定左侧导航、顶部工具条、宽屏网格（舰船/资料库/贸易行情等 2–3 列）、首页 12 列排布、设置/机库双栏、配装台粘性侧栏和居中对话框；Android 端仍保留原有底部标签栏与 640px 单列布局（断点以下完全沿用）。
- **Windows 窗口**：默认 `1360×860`，最小 `1100×720`，可缩放/最大化，系统原生标题栏；当前未使用无边框自绘标题栏。
- **平台桥**：Rust 命令 `http_request`（仅 HTTPS GET、超时、桌面 UA、base64 响应体）绕过上游 CORS，对应 Android 的 CapacitorHttp；`open_external` 用系统默认浏览器打开外链；桌面使用 HashRouter。
- **键盘**：`Ctrl+K` 搜索、`Ctrl+,` 设置、`Esc` 关闭弹层。
- **交付物**：`platforms/windows/src-tauri/target/release/starport.exe` 与 NSIS 安装包 `bundle/nsis/Starport_0.7.2_x64-setup.exe`；本地副本放在 `release/`，二进制不进入 Git。
- **尚未实现**：游戏安装目录检测、42Kit 注入/备份/还原、`game.log` 轨迹、`user.cfg`/启动参数编辑、置顶小窗；以及代码签名和自动更新。这些是下一阶段 Native 功能，不影响本版本使用全部 Android 已有功能。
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
        │            └─ 原生能力预留：游戏目录 / 文件 / 日志 / 设置
        └─ Web: fetch + Vite 代理 / 公共 CORS 中转
```

关键代码：

- `src/lib/platform.ts`：`isTauriDesktop()`、`appFetch()`、`openExternal()`；桌面走 Tauri `invoke`，浏览器/Android 回退到原 `fetch` / CapacitorHttp。
- `src/lib/rsi.ts`、`liveCounts.ts`、`api.ts`、`campaign.ts`、`erkul.ts`：网络请求接入平台桥；erkul 的 raw-deflate 解压逻辑与 Android 共用。
- `src/App.tsx`：Tauri 中使用 HashRouter，并处理外链交给系统浏览器与桌面快捷键；`AppShell.tsx` 按视口切换侧边栏/底部栏。
- `src/components/DesktopSidebar.tsx`：桌面左侧导航（主导航、工具、设置、版本）。
- `src/styles/desktop.css`：所有 ≥1024px 的桌面覆盖样式，不改动移动端基础样式。
- `src/pages/CalculatorPage.tsx`、`DatabasePage.tsx`、`HomePage.tsx`、`MePage.tsx`、`SettingsPage.tsx`：为宽屏布局/桌面文案提供的轻量结构适配（移动端顺序不变）。
- `platforms/windows/src-tauri/src/main.rs`：Tauri 入口与两个原生命令；`tauri.conf.json` 配置窗口与 NSIS 打包。

## 后续 Windows 原生能力路线

| 优先级 | 功能 | 说明 |
| --- | --- | --- |
| P0 | 游戏安装目录检测（只读） | 识别 LIVE / PTU、`Data.p4k`、`Bin64`、`user.cfg`、`game.log`；仅按用户选择路径读取，不上传。 |
| P0 | 只读 `game.log` 浏览 | 在页面内查看路径与基础会话信息，先不做写操作。 |
| P1 | 42Kit 汉化包管理 | 下载/校验/备份/注入/还原；写前备份，一键还原；显示目标路径与变更文件。 |
| P1 | `user.cfg` / 启动参数编辑 | 仅支持已核对字段；展示 diff、写前备份、恢复入口、失败回滚。 |
| P2 | 轨迹回放 | 基于 `game.log` 的只读解析；数据只保留本机。 |
| P2 | 置顶小窗 | 当前舰船、DPS、常用贸易路线、活动倒计时。 |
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
npm run test:desktop     # 桌面布局/居中弹层/响应式断点（浏览器 20 项）
```

## 推荐下一步

1. 先做**只读**的目录检测与 `game.log` 信息面板，验证 Tauri command / scope / 权限模型。
2. 做 42Kit 管理时先实现“备份 + 还原”骨架，再加注入；每一步写操作都要求显式触发并展示 diff。
3. 发布流程补齐代码签名与 Release SHA-256；评估自动更新（Tauri updater）的签名方案。
4. 如需减少安装包依赖 WebView2 的顾虑，可在 NSIS 中切换固定版本 WebView2 引导/内嵌策略（当前使用系统 WebView2）。
