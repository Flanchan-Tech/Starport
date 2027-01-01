# 星港 Windows 端（Tauri 2 + WebView2）

当前状态（2026-12-29）：**Windows 桌面版已实现并可构建**。桌面壳使用 Tauri 2 + 系统 WebView2，复用仓库根目录的共享 React + TypeScript + Vite 核心；Android / Web 上已有的舰船、配装、制造、资料库、贸易、采矿、维克洛、四语与本地数据功能全部在 Windows 可用。

## 已实现

- **完整功能**：首页（官网头图、情报、今日舰船、活动、服务器状态、路线图、众筹）、舰船百科、维克洛图鉴、DPS 配装台、蓝图制造台、资料库、UEX 物品图鉴、贸易行情、贸易航线、采矿激光求解、我的机库、设置与全库搜索。
- **桌面显示**：≥1024px 使用固定左侧导航、顶部工具条、宽屏网格（舰船/资料库/行情等 2–3 列）、首页 12 列信息排布、设置/机库双栏、配装台左侧粘性控制栏，以及居中的对话框（替代手机底部弹层）。
- **Windows 窗口**：默认 **1360×860**，最小 **1100×720**，可缩放/最大化，系统原生标题栏；窗口尺寸/位置由系统管理。
- **平台桥**：Rust 命令 `http_request`（仅 HTTPS GET，带超时与默认桌面 UA）绕开上游 CORS，与 Android 的 CapacitorHttp 对等；`open_external` 用系统默认浏览器打开外链。
- **键盘与交互**：`Ctrl+K` 打开全库搜索，`Ctrl+,` 打开外观与设置，`Esc` 关闭弹层；内部路由使用 HashRouter，避免静态壳下刷新子页面丢路由。
- **本地数据**：收藏、舰长档案、配装方案、主题与背景沿用 localStorage / IndexedDB；无账号、无云同步；应用内 erkul 自动更新同样可用。
- **原生游戏工具（2027-01-01 新增）**：
  - **游戏目录检测**：自动扫描 A–Z 盘符的 RSI 常见安装路径（`Roberts Space Industries\StarCitizen` 等），识别 LIVE / PTU / EPTU / HOTFIX / TECH-PREVIEW；也支持手动粘贴绝对路径或 `StarCitizen` 主目录。侧栏「游戏」分组只在 Windows 桌面版显示「航行日志」与「游戏汉化」。
  - **航行日志**（`/logbook`）：Rust 只读解析 `Game.log`，重建 PU 会话、辖区 / 监控区域通知、载具频道登舰 / 离舰、驾驶控制释放、站内交通、载具出货 / 入库、配装组件更换与保险索赔，并汇总载具活动；`Game.log` 没有玩家世界坐标，页面明确说明这是事件重建而非连续坐标轨迹。日志只在本机解析、不上传。
  - **游戏汉化**（`/localization`）：从 42Kit 下载完整汉化 / 双语汉化 / 半汉化 / 英文原版四档 `global.ini`，校验大小、UTF-8 与键值数量（实测 94,907 条），流式进度事件；下载缓存在应用数据目录，HEAD `Content-Length` 一致时复用，下载失败回退缓存。注入前备份现有 `global.ini` 与 `user.cfg`，原子写入 `data\Localization\chinese_(simplified)\global.ini`，仅替换 `user.cfg` 的 `g_language` 行（保留注释、其他设置、换行与 `g_languageAudio`）；支持恢复最近备份与逐条备份恢复（恢复前快照，可再次还原）；检测到 `StarCitizen.exe` 正在运行时拒绝注入 / 恢复。

尚未实现（属于后续 Windows 原生能力路线）：通用 `user.cfg` / 启动参数编辑、日志历史归档与对比、置顶小窗。详见 [`docs/WINDOWS_PLAN.md`](../../docs/WINDOWS_PLAN.md)。

## 目录

```text
platforms/windows/
├─ package.json              @tauri-apps/cli 开发依赖与脚本
├─ README.md
└─ src-tauri/
   ├─ Cargo.toml             tauri 2 + reqwest (rustls/stream) + regex + sha2 + base64 + open
   ├─ build.rs
   ├─ tauri.conf.json        窗口尺寸、标题、打包配置（NSIS）
   ├─ capabilities/default.json
   ├─ icons/                 从 assets/icon-only.png 生成的 Windows 图标
   └─ src/
      ├─ main.rs             Tauri 入口与命令注册
      ├─ game.rs             安装检测、只读 Game.log 解析（含单元测试）
      ├─ localization.rs     汉化状态 / 下载校验 / 备份 / 注入 / 恢复（含单元测试）
      └─ util.rs             哈希、时间、原子写入、user.cfg 读取、进程检测
```

共享前端仍在仓库根目录：`src/`、`public/`、`index.html`、`vite.config.ts`、`tsconfig.json`。`tauri.conf.json` 的 `build.frontendDist` 指向 `../../../dist`，`beforeDevCommand` / `beforeBuildCommand` 在仓库根目录执行 `npm run dev` / `npm run build`。

## 环境要求

1. Windows 10/11，已安装 **Microsoft Edge WebView2 Runtime**（Windows 11 通常自带）。
2. **Node.js 22.12+**（CI 使用 Node 24）。
3. **Rust stable MSVC 工具链**：`rustup` 默认 `stable-x86_64-pc-windows-msvc`。
4. **Visual Studio C++ Build Tools**（工作负载 `VCTools`，含 MSVC 与 Windows SDK）。
5. 首次在 `platforms/windows` 安装依赖：`npm install`（包含 `@tauri-apps/cli`）。

> 本机开发时提示：如果 `cargo` 不在 PATH，请把 `%USERPROFILE%\.cargo\bin` 加入 PATH；我们的验证机即通过该方式运行 Tauri CLI。

## 开发与构建

```powershell
# 仓库根目录：安装共享前端依赖
npm install

# 开发模式（Tauri 会自动在根目录启动 Vite 开发服务器，devUrl = http://127.0.0.1:5173）
cd platforms/windows
npm install
npm run dev            # 等价于 tauri dev

# 或从仓库根目录使用快捷脚本
npm run desktop:dev
```

```powershell
# 生产构建 + NSIS 安装包
cd platforms/windows
npm run build          # tauri build；输出见下方

# 只要可执行文件、不要安装包
npm run build:exe      # tauri build --no-bundle
```

产物位置：

- 可执行文件：`platforms/windows/src-tauri/target/release/starport.exe`
- NSIS 安装包：`platforms/windows/src-tauri/target/release/bundle/nsis/Starport_0.7.2_x64-setup.exe`

> 本地发布副本放在 `release/`，二进制不进入 Git 历史（见 [release/README.md](../../release/README.md)）。

## 平台桥与安全

- `src/lib/platform.ts` 是共享前端的平台适配层：
  - `isTauriDesktop()` 检测 `window.__TAURI_INTERNALS__`；
  - `appFetch()` 在 Tauri 中通过 `invoke("http_request", …)` 调用 Rust，在浏览器 / Android 中回退到标准 `fetch`（Android 原生仍使用 CapacitorHttp）；
  - `openExternal()` 调用 `open_external`。
- `http_request` 仅接受 `https://`、仅发起 GET；默认 UA 为桌面 Chrome 兼容 UA，过滤 `host` / `connection` / `content-length` / `user-agent` 等传输头；响应体用 base64 回传，erkul 的 deflate 压缩数据在 WebView 中解压，行为与 Android 相同。
- 原生游戏命令：`detect_game_installations`、`inspect_game_installation`、`analyze_game_log`、`get_localization_state`、`install_localization`、`restore_localization_backup`（均为 Tauri command；`Game.log` 解析只读）。写入操作只发生在用户点击「下载并注入所选汉化」或「恢复备份」时，目标限定为用户在界面中选择的游戏目录（`global.ini` 与 `user.cfg`）；写入前自动备份到应用数据目录 `game-tools\localization\backups\<rootHash>\`，失败回滚；不修改游戏内存，不绕过反作弊。
- 缓存与备份不写入游戏目录：下载缓存位于 `<应用数据>/game-tools/localization/cache`，备份位于 `<应用数据>/game-tools/localization/backups`，注入记录位于 `<应用数据>/game-tools/localization/state`。`http_request` 仍只允许 HTTPS GET。
- 应用未签名（NSIS 安装包和 exe 均未使用代码签名证书）。Windows SmartScreen 可能提示未知发布者；请从本仓库的 Release 下载并核对 SHA-256。签名方案将在后续发布流程中确定。

## 验证

- 共享前端测试：`npm run typecheck`、`npm run build`、`npm run test:desktop`（浏览器桌面布局回归，25 项）、`npm run test:game-tools`（游戏工具网页 / 移动端降级页，16 项）。
- Tauri / Rust：`cargo check`、`cargo test`（7 项）、`npm run build`（release + NSIS）。
- 运行时：Windows 构建产物在本机 WebView2 中启动并验证页面、数据桥与两个原生游戏工具；真实 `Game.log` 只读解析、四档 42Kit 汉化下载 / 缓存 / 注入 / 恢复、`user.cfg` 保留与运行中保护均在 `_qa` 沙盒验证，E 盘真实游戏文件测试前后不变；详见 [`docs/QA.md`](../../docs/QA.md) 的 Windows 章节 5.4 与 [`docs/APP_STATUS.md`](../../docs/APP_STATUS.md)。

## 许可证

本项目原创代码、文档与其他原创内容采用 CC BY-NC 4.0；第三方依赖、数据、社区汉化与游戏素材保留各自许可或权利。详见仓库根目录 [`LICENSE`](../../LICENSE) 与 [`docs/THIRD_PARTY_NOTICES.md`](../../docs/THIRD_PARTY_NOTICES.md)。
