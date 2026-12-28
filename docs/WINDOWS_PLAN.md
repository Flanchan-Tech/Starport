# Windows 端准备与规划（2026-12-28）

## 现状

- 共享 Web 应用留在仓库根目录；`platforms/windows/` 已放入 **Tauri 2 脚手架**：
  - `src-tauri/Cargo.toml`、`build.rs`、`src/main.rs`
  - `tauri.conf.json`（窗口 1280×800，开发 URL `http://127.0.0.1:5173`，产物 `../../../dist`，图标已生成）
  - `capabilities/default.json`
- **尚未编译**：当前开发机没有 Rust/Cargo，也没有 Windows 构建所需的 Rust MSVC 工具链。第一次在 Windows 开发机使用前，请在 `platforms/windows` 执行 `npm install` 并按 `README.md` 安装依赖；如果 Tauri 2 配置路径或版本有差异，以 `cargo tauri build` 的提示为准修正。
- 当前共享代码中只有两处直接使用 Capacitor：
  - `src/lib/rsi.ts`（官网/Status/路线图请求）
  - `src/lib/liveCounts.ts`（UEX 页面与计数）
  
  Windows 壳需要把这两处接到平台适配层，或者使用 Tauri 的 HTTP 权限；不能直接依赖 Android 的 CapacitorHttp。

## 推荐架构

```text
根目录共享 UI / 计算 / 数据
        │
        ├─ Android: Capacitor WebView + CapacitorHttp + Android 原生能力
        └─ Windows: Tauri 2 + WebView2
                     ├─ tauri-plugin-http / reqwest（需要 CORS 绕过的 HTTP）
                     ├─ Rust commands：游戏目录检测、文件读写、日志追踪
                     └─ 前端平台适配层 src/lib/platform/
```

建议准备的小适配器（尚未实现）：

- `src/lib/platform/http.ts`：`requestText/requestJson`，Android 走 CapacitorHttp，Windows 走 Tauri HTTP 或 invoke，浏览器走 Vite 代理/公开 CORS 中转。
- `src/lib/platform/storage.ts`：已有 `localStorage`/IndexedDB 在 WebView2 上通常可用，不需要为了 Windows 重写；大文件（壁纸、日志）走原生文件系统。
- `src/lib/platform/game.ts`（Windows only）：检测 `Data.p4k`/`Bin64`/`user.cfg`/`game.log`；仅在用户明确触发时读写受支持文件。

## Windows 专属功能路线

| 优先级 | 功能 | 说明 |
| --- | --- | --- |
| P0 | 壳可启动、共享页面可用 | 先验证 WebView2 加载根目录 `dist`、路由、主题、本地存储；修复所有 `@capacitor/core` 直接依赖。 |
| P0 | 平台 HTTP 适配 | 官网/Status/路线图/计数在 Windows 下不走 AllOrigins 兜底也能稳定读取。 |
| P1 | 42Kit 汉化安装/还原 | 检测 LIVE/PTU；下载/校验 42Kit 包；写入前备份，展示 diff，一键还原。**不要在未确认时自动写游戏目录**。 |
| P1 | `game.log` 只读追踪 | 解析坐标/移动/量子跃迁/会话，生成轨迹和摘要；默认只读，不上传。 |
| P1 | 游戏外设置 | 只支持白名单用户级设置；检测游戏进程；写入前备份。 |
| P2 | 置顶小窗 / 托盘 | 当前舰船、DPS、贸易路线、倒计时。 |
| P2 | 自动更新 | Tauri updater 与数据包分离；APK/Windows 安装包走 GitHub Releases。 |

## Tauri 权限与安全边界

- 初始 capability 只启用 `core:default`；新增文件读写/HTTP/shell 能力时逐项增加 scope，不要直接开全局 fs。
- 任何游戏目录写入都要有：路径校验、版本识别、备份、用户确认、恢复入口、失败回滚。
- `game.log`、设置、截图只保存在本机；无账号、无上传。
- Windows 端不修改游戏内存、不绕过反作弊、不做联机优势改动。

## 开发顺序建议

1. 在 Windows 开发机安装 Rust MSVC + WebView2；让 `platforms/windows` 的 `tauri dev` 跑起来。
2. 抽出 HTTP/平台适配层，并让 Android/浏览器回归继续通过（不要破坏现有 Capacitor 行为）。
3. 做只读的 `game.log` 浏览/目录检测，验证权限模型。
4. 再做 42Kit 备份/注入/还原与设置编辑；每一步加显式备份/恢复。
5. 接入 Windows 安装包构建和 GitHub Release 流程；在公开前完成签名与许可核查。
