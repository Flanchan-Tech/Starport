# GitHub 发布清单（2026-12-28）

仓库：<https://github.com/Flanchan-Tech/Starport>

## 已完成

- 目录归类：共享 Web 核心在根目录；Android 原生工程在 `platforms/android/`；Windows Tauri 脚手架在 `platforms/windows/`；数据/构建工具在 `tools/`；QA 在 `tests/`。
- `.gitignore`：忽略 `node_modules/`、`dist/`、`_qa/`、`_research/`、`__pycache__`、`*.log`、APK/Release 二进制、Gradle 构建输出、**keystore / `keystore.properties` / `local.properties`**、`.env` 等。
- `.gitattributes`、`.editorconfig`。
- CI：`.github/workflows/ci.yml`（Node 24：`npm ci` + `typecheck` + `build`）。
- 数据维护：`.github/workflows/audit-sources.yml`（每周源站审计，上传报告 artifact）；`.github/workflows/update-localization.yml`（每周 42Kit 检查，变更时创建 PR）。
- 协作模板：`.github/ISSUE_TEMPLATE/`、`.github/PULL_REQUEST_TEMPLATE.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md`。
- 首页 README：重写为功能 + 宣传版，并保留旧版详细 README 于 [`docs/PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md)。
- 关于页与 issue 配置中的应用链接已指向实际仓库：`src/lib/about.ts` 的 `APP_GITHUB_URL` 为 `https://github.com/Flanchan-Tech/Starport`，测试断言同步更新。
- 已添加远程 `origin` 并推送 `main`；首次推送包含仓库整理、GitHub 首页与链接更新的提交。

## 仍需处理

1. **确认许可证**：根 README 写明“代码可用于个人与非商业用途”，但仓库尚无标准 `LICENSE` 文件。请决定许可证（例如 MIT / PolyForm Noncommercial / 其他）并添加；第三方数据、42Kit、SeekND/Wikelo、图片/游戏文本不能因为代码许可证而被重新授权。
2. **轮换 Android keystore**：旧 README 曾公开演示 keystore 的密码。`platforms/android/keystore.properties` 和 keystore 已 gitignore，但公开分发签名 APK 前应新建 keystore；本地 APK 可继续用于覆盖安装测试。
3. **确认 42Kit 再分发条款**：当前只提交派生的紧凑映射 `game-zh.json` 和来源哈希，不提交约 11 MB 的原始 `global.ini`；请核对 42Kit / 社区汉化组的使用条款。`_research/` 已被忽略，不会上传。
4. **决定 Actions 权限**：自动本地化 PR 需要 `contents: write` 与 `pull-requests: write`；若组织策略禁止，可先只保留 `--check` 或手动运行。
5. **发布 APK**：`release/starport-0.7.2-android.apk`（SHA-256 `48bb5f09eed459a05c803a6c2e4ecb98c33ef1994fbd386eccf612f712c70a9b`）与对应 `.sha256` 需作为 GitHub Release 资产上传；仓库里只保留 `release/README.md`。
6. **分支保护与密钥**：建议在 `main` 上启用分支保护：要求 PR 与 CI 通过；禁止直接 push 二进制/密钥。
7. **不要提交**：`release/*.apk`、`release/archive/`、keystore、`keystore.properties`、`local.properties`、`.env`、`_research/`、`_qa/`、`dist/`、`node_modules/`。这些规则已写入 `.gitignore`。

## 推送命令

```powershell
git remote add origin https://github.com/Flanchan-Tech/Starport.git
git branch -M main
git push -u origin main
```

- 推送后检查 Actions：CI、Source audit、Update 42Kit localization 三条工作流。
- 如需在 Actions 中构建签名 APK，新增 workflow，把 keystore 作为 Base64 Secret（如 `ANDROID_KEYSTORE_BASE64`）并临时还原到 `platforms/android/`；不要提交到仓库。

## 当前仓库状态

- 分支 `main`，远程 `origin` 指向 <https://github.com/Flanchan-Tech/Starport>。
- 提交历史与工作区状态用 `git log --oneline`、`git status --short` 查看。
- 详细结构与命令：[`REPO_STRUCTURE.md`](REPO_STRUCTURE.md)。
