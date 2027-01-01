# GitHub 发布清单（2027-01-01）

仓库：<https://github.com/Flanchan-Tech/Starport>

## 已完成

- 目录归类：共享 Web 核心在根目录；Android 原生工程在 `platforms/android/`；Windows Tauri 2 + WebView2 桌面端在 `platforms/windows/`；数据/构建工具在 `tools/`；QA 在 `tests/`。
- `.gitignore`：忽略 `node_modules/`、`dist/`、`_qa/`、`_research/`、`__pycache__/`、`*.log`、APK/Release 二进制、Gradle 构建输出、**keystore / `keystore.properties` / `local.properties`**、`.env` 等。
- `.gitattributes`、`.editorconfig`。
- CI：`.github/workflows/ci.yml`（Node 24：`npm ci` + `typecheck` + `build`）；主分支 CI 已通过。
- 数据维护：`.github/workflows/audit-sources.yml`（每周源站审计，上传报告 artifact）；`.github/workflows/update-localization.yml`（每周 42Kit 检查，变更时创建 PR）。
- 协作模板：`.github/ISSUE_TEMPLATE/`、`.github/PULL_REQUEST_TEMPLATE.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md`。
- 首页 README：功能 + 宣传版，并保留旧版详细 README 于 [`docs/PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md)。
- 关于页与 issue 配置中的应用链接已指向实际仓库：`src/lib/about.ts` 的 `APP_GITHUB_URL` 为 `https://github.com/Flanchan-Tech/Starport`，测试断言同步更新。
- **许可证**：项目原创代码、文档与其他原创内容采用 **CC BY-NC 4.0**，完整文本见 [`LICENSE`](../LICENSE)；根 README、`package.json`、`docs/PROJECT_REFERENCE.md` 与 `docs/THIRD_PARTY_NOTICES.md` 已同步。第三方数据、社区汉化与游戏素材不在此许可范围内。
- **签名**：`platforms/android/app/build.gradle` 的 release buildType 使用 `signingConfigs.debug`；`assembleRelease` 产出的 `app-release.apk` 由本机 Android debug keystore 签名（证书 DN `C=US, O=Android, CN=Android Debug`，证书 SHA-256 `2d094f9518592578faddfb4d9fd3113190bfe5baa31ffe18b7fdfe7a008e9b61`）。早期演示 keystore 不再被构建引用。
- **APK 发布**：Release `v0.7.2` 的资产包含 `starport-0.7.2-android.apk`（26,968,986 字节，SHA-256 `79e7b6a17a89eb89b6401b07ddf47dc62ba631de2dc944bec950ce6228d5d30e`）与对应的 `.sha256`。
- **Windows 发布**：Release `v0.7.2` 增加 `starport-0.7.2-windows-x64-setup.exe`（27,382,352 字节，SHA-256 `77a0d5452fe85dfcae144976f6890071efb29e993163b17f41dd30265dd756a4`）、`starport-0.7.2-windows-x64-portable.zip`（28,518,464 字节，SHA-256 `e6a44196a6a3bc4b7b36ce2e9d2711bd9a14a30c0018e767216883f03262ee0c`）及对应 `.sha256`。2027-01-01 重新构建的 Windows 资产包含原生游戏工具（只读 `Game.log` 航行日志、42Kit 四档汉化下载校验 / 备份注入 / 恢复、`user.cfg` 白名单游戏设置、可自定义全局热键的搜索悬浮窗与舰载娱乐系统迷你浏览器）。Windows 安装包/exe **未做代码签名**。
- 已添加远程 `origin` 并推送 `main`；仓库简介与 topics 已更新。

## 仍需处理 / 注意事项

1. **debug 签名的限制**：Android debug keystore 是公开的通用测试密钥，不能证明发布者身份；适合直接安装体验，但不适合作为长期正式发行签名。后续如需切换私有 release 密钥：
   - 在 `platforms/android/app/build.gradle` 中重新加入 release signingConfig（模板见 `platforms/android/keystore.properties.example`），把 keystore 放入 Secrets 或密码管理器；
   - 提升 `versionCode` 并发布新的安装包——同一包名不能用新密钥覆盖安装已发布的 debug 包，用户需要先卸载旧包。
2. **确认 42Kit 再分发条款**：当前只提交派生的紧凑映射 `game-zh.json` 和来源哈希，不提交约 11 MB 的原始 `global.ini`；请核对 42Kit / 社区汉化组的使用条款。`_research/` 已被忽略，不会上传。
3. **决定 Actions 权限**：自动本地化 PR 需要 `contents: write` 与 `pull-requests: write`；若组织策略禁止，可先只保留 `--check` 或手动运行。
4. **分支保护与密钥**：建议在 `main` 上启用分支保护：要求 PR 与 CI 通过；禁止直接 push 二进制/密钥。不要提交 `release/*.apk`、`release/*.exe`、`release/*.zip`、`release/archive/`、keystore、`keystore.properties`、`local.properties`、`.env`、`_research/`、`_qa/`、`dist/`、`node_modules/`、`platforms/windows/src-tauri/target/`。
5. **Windows 签名与更新**：当前 Windows 构建未签名（SmartScreen 会提示未知发布者），且未接入自动更新。正式发布前应配置代码签名证书并设计 Tauri updater 的签名/公钥。原生游戏工具与悬浮功能已交付：游戏目录检测、只读 `Game.log` 航行日志、42Kit 四档汉化下载 / 校验 / 备份注入 / 恢复、`user.cfg` 的 `g_language` 与 11 项白名单设置编辑、可自定义全局热键的磨玻璃搜索悬浮窗与独立置顶舰载娱乐系统迷你浏览器；`Game.log` 实测不含玩家世界坐标，因此不提供坐标轨迹；测试机无法启动游戏，未在游戏全屏内实测悬浮显示（部分独占全屏可能遮挡置顶窗口，建议无边框窗口）；后续待补更多 `user.cfg` / 启动参数字段、游戏信息置顶小窗（舰船 / DPS / 活动）等。
6. **许可证范围**：CC BY-NC 4.0 是非商业许可，不能因为项目采用该许可而重新授权第三方数据/素材；商业使用需另行联系维护者。GitHub 的许可证识别可能显示 `Other` 或 `CC-BY-NC-4.0`，以仓库内 [`LICENSE`](../LICENSE) 文本为准。

## 推送命令

```powershell
git remote add origin https://github.com/Flanchan-Tech/Starport.git
git branch -M main
git push -u origin main
```

- 推送后检查 Actions：CI、Source audit、Update 42Kit localization 三条工作流。
- 如需在 Actions 中构建 APK，注意当前公开构建走 debug 签名；私有签名见上文第 1 条。

## 当前仓库状态

- 分支 `main`，远程 `origin` 指向 <https://github.com/Flanchan-Tech/Starport>。
- 最新发布：<https://github.com/Flanchan-Tech/Starport/releases/tag/v0.7.2>（Android v0.7.2 debug 签名 APK；Windows v0.7.2 未签名 NSIS 安装包与便携版）。
- 提交历史与工作区状态用 `git log --oneline`、`git status --short` 查看。
- 详细结构与命令：[`REPO_STRUCTURE.md`](REPO_STRUCTURE.md)。
