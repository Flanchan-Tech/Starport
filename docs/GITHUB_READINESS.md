# GitHub 上传准备清单（2026-12-28）

## 已完成

- 目录归类：共享 Web 核心在根目录；Android 原生工程在 `platforms/android/`；Windows Tauri 脚手架在 `platforms/windows/`；数据/构建工具在 `tools/`；QA 在 `tests/`。
- `.gitignore`：忽略 `node_modules/`、`dist/`、`_qa/`、`_research/`、`__pycache__`、`*.log`、APK/Release 二进制、Gradle 构建输出、**keystore / `keystore.properties` / `local.properties`**、`.env` 等。
- `.gitattributes`、`.editorconfig`。
- CI：`.github/workflows/ci.yml`（Node 24：`npm ci` + `typecheck` + `build`）。
- 数据维护：`.github/workflows/audit-sources.yml`（每周源站审计，上传报告 artifact）；`.github/workflows/update-localization.yml`（每周 42Kit 检查，变更时创建 PR）。
- 协作模板：`.github/ISSUE_TEMPLATE/`、`.github/PULL_REQUEST_TEMPLATE.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md`。
- 平台与数据文档：`docs/APP_STATUS.md`、`docs/AUTO_UPDATE_AUDIT.md`、`docs/REPO_STRUCTURE.md`、`docs/WINDOWS_PLAN.md`、`docs/findings/*`。
- 已在仓库根目录初始化 git（无远程），并做首个基线提交；提交信息见 `git log -1`。

## 上传前必须处理

1. **确认许可证**：当前 README 写了“代码可自由用于个人与非商业用途”，但没有标准 `LICENSE` 文件。公开仓库前请决定许可证（例如 MIT / PolyForm Noncommercial / 其他）并添加；第三方数据、42Kit、SeekND/Wikelo、图片/游戏文本不能因为代码许可证而被重新授权。
2. **轮换 Android keystore**：旧 README 曾公开演示 keystore 的密码。`platforms/android/keystore.properties` 和 keystore 现已 gitignore，但公开签名 APK 前应新建 keystore；本地 APK 可继续用于覆盖安装测试。
3. **确认 GitHub 账号/仓库名**：README 当前指向 `https://github.com/Flanchan-Tech` 账号主页；建立仓库后替换为实际仓库 URL（README、`src/lib/about.ts` 的 `APP_GITHUB_URL` 与 `.github/ISSUE_TEMPLATE/config.yml` 中的占位链接）。
4. **决定 Actions 权限**：自动本地化 PR 需要 `contents: write` 与 `pull-requests: write`；若组织策略禁止，可先只保留 `--check` 或手动运行。
5. **确认 42Kit 再分发条款**：当前只提交派生的紧凑映射 `game-zh.json` 和来源哈希，不提交 11 MB 原始 `global.ini`；公开仓库前请核对 42Kit/社区汉化组的使用条款。`_research/` 已被忽略，不会上传。
6. **不要提交**：`release/*.apk`、`release/archive/`、keystore、`keystore.properties`、`local.properties`、`.env`、`_research/`、`_qa/`、`dist/`、`node_modules/`。这些规则已写入 `.gitignore`。
7. **Windows 状态说明**：`platforms/windows/` 只是未编译的 Tauri 脚手架。公开 README 已明确 Windows 未交付，避免让用户误以为可安装。
8. **首次 push 前检查**：`git status`、`git ls-files | rg -i "keystore|password|local.properties|\.apk$"` 应无敏感/二进制命中；`git log --stat -1` 检查提交范围。

## 推送命令（仓库创建后）

```powershell
# 在 GitHub 创建空仓库（不要初始化 README/LICENSE），然后：
git remote add origin https://github.com/Flanchan-Tech/<repo>.git
git branch -M main
git push -u origin main
```

- 首次推送后开启 Actions；检查 CI、Source audit、Update 42Kit localization 三条工作流。
- 建议在 `main` 上启用分支保护：要求 PR 与 CI 通过；禁止直接 push 二进制/密钥。
- 建议将 `release/starport-0.7.2-android.apk` 与 `.sha256` 上传为 GitHub Release 资产，仓库里只保留 `release/README.md`。
- 如需在 Actions 中构建签名 APK，新增 workflow，把 keystore 作为 Base64 Secret（如 `ANDROID_KEYSTORE_BASE64`）并临时还原到 `platforms/android/`；不要提交到仓库。

## 当前仓库状态

- 本地已 `git init -b main` 并提交基线；无远程。
- 最新提交后可用 `git log --oneline`、`git status --short` 查看。
- 详细结构与命令：[`REPO_STRUCTURE.md`](REPO_STRUCTURE.md)。
