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
- **键盘**：`Ctrl+K` 搜索、`Ctrl+,` 设置、`Esc` 关闭弹层。
- **交付物**：`platforms/windows/src-tauri/target/release/starport.exe` 与 NSIS 安装包 `bundle/nsis/Starport_0.7.2_x64-setup.exe`；本地副本放在 `release/`，二进制不进入 Git。
- **尚未实现**：通用 `user.cfg` / 启动参数编辑、日志历史归档与对比、置顶小窗；以及代码签名和自动更新。这些是后续 Native 功能，不影响现有功能使用。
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
        │            └─ localization.rs：42Kit 下载 / 校验 / 备份 / 注入 / 恢复
        └─ Web: fetch + Vite 代理 / 公共 CORS 中转
```

关键代码：

- `src/lib/platform.ts`：`isTauriDesktop()`、`appFetch()`、`openExternal()`；桌面走 Tauri `invoke`，浏览器/Android 回退到原 `fetch` / CapacitorHttp。
- `src/lib/rsi.ts`、`liveCounts.ts`、`api.ts`、`campaign.ts`、`erkul.ts`：网络请求接入平台桥；erkul 的 raw-deflate 解压逻辑与 Android 共用。
- `src/App.tsx`：Tauri 中使用 HashRouter，并处理外链交给系统浏览器与桌面快捷键；`AppShell.tsx` 按视口切换侧边栏/底部栏。
- `src/components/DesktopSidebar.tsx`：桌面左侧导航（主导航、工具、设置、版本）。
- `src/components/GameInstallPicker.tsx`、`src/hooks/useGameInstallations.ts`：Windows 游戏目录选择与手动路径校验；`src/lib/gameDesktop.ts` 封装 Rust 命令与类型；`src/pages/GameLogPage.tsx`、`src/pages/LocalizationPage.tsx`、`src/styles/game-tools.css` 为两个原生游戏工具页面及样式。
- `src/styles/desktop.css`：所有 ≥1024px 的桌面覆盖样式，不改动移动端基础样式。
- `src/pages/CalculatorPage.tsx`、`DatabasePage.tsx`、`HomePage.tsx`、`MePage.tsx`、`SettingsPage.tsx`：为宽屏布局/桌面文案提供的轻量结构适配（移动端顺序不变）。
- `platforms/windows/src-tauri/src/main.rs`：Tauri 入口与命令注册；`game.rs`（安装检测 / `Game.log` 解析）、`localization.rs`（汉化状态 / 下载 / 注入 / 恢复）、`util.rs`（哈希、时间、原子写入、进程检测）为原生游戏工具后端；`tauri.conf.json` 配置窗口与 NSIS 打包。

## 已交付清单（2027-01-01）

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| 游戏安装目录检测（只读） | ✅ 已交付 | 自动识别 LIVE / PTU 等模式，显示 `Data.p4k`、`Game.log`、`user.cfg` 与语言文件状态；支持手动目录。 |
| 只读 `Game.log` 航行日志 | ✅ 已交付 | 按 PU 会话重建路线 / 操作时间线、载具活动汇总与分析边界说明；不上传日志。 |
| 42Kit 汉化包管理 | ✅ 已交付 | 四档下载 / 校验 / 缓存 / 备份 / 注入 / 恢复；显示目标路径与进度。 |
| `user.cfg` 的 `g_language` 维护 | ✅ 已交付 | 仅修改 `g_language`，保留其他内容；写入前备份、失败回滚。 |

## 后续 Windows 原生能力路线

| 优先级 | 功能 | 说明 |
| --- | --- | --- |
| P1 | `user.cfg` / 启动参数编辑 | 仅支持已核对字段；展示 diff、写前备份、恢复入口、失败回滚。 |
| P2 | 日志历史归档 / 对比 | 保留多次 `Game.log` 副本，对比会话、载具与操作变化；数据只保留本机。 |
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
npm run test:desktop     # 桌面布局/居中弹层/响应式断点（浏览器 25 项）
npm run test:game-tools  # 航行日志 / 游戏汉化网页与移动端降级页（16 项）

# Rust 后端
cd platforms/windows/src-tauri
cargo test               # Game.log 解析、user.cfg 编辑、文件校验（7 项）
```

## 推荐下一步

1. 在已交付的 `g_language` 维护之上，扩展受支持的 `user.cfg` 字段编辑（展示 diff、写前备份、失败回滚）。
2. 为 `Game.log` 增加历史归档与多次会话对比；保持只读、本机存储。
3. 发布流程补齐代码签名与 Release SHA-256；评估自动更新（Tauri updater）的签名方案。
4. 如需减少安装包依赖 WebView2 的顾虑，可在 NSIS 中切换固定版本 WebView2 引导/内嵌策略（当前使用系统 WebView2）。
