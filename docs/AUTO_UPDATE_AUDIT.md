# 自动更新能力与源站审计（2026-12-28）

本次审计使用 [`tools/audit_sources.mjs`](../tools/audit_sources.mjs) 对上游端点做只读检查，结果保存在 [`docs/audits/data-sources.json`](audits/data-sources.json)。本次 11/11 个端点可达；自动更新能力按代码逐项核对，并在浏览器中实际验证了 erkul 自动更新和 42Kit 本地方案。

## 1. 当前应用的自动更新矩阵

| 数据/资产 | 来源 | 运行时自动刷新 | 触发与缓存 | 备注 |
| --- | --- | --- | --- | --- |
| 舰船、枪炮、导弹、挂架、组件、飞控、生命维持 | erkul.games LIVE catalog | **是** | 启动后 1.6s 检查；成功检查后 4 小时节流；可在设置关闭；结果写 IndexedDB `starport-data/erkul` | manifest-first，只下载并重建 erkul 负责的部分；失败不推进最后检查时间。本次浏览器实测：`13468618 → 13486822`，约 25 秒，0 错误。 |
| 首页计数：UEX 物品 / 蓝图 / 交易商品 | UEX 页面 + Wiki API + UEX API | **是** | `useLiveCounts`，缓存 4 小时；首页挂载时刷新 | 只刷新三个**总数**，不刷新明细列表。 |
| UEX 游戏版本 | UEX API | **是** | 首页挂载时请求，7 秒超时 | 只用于显示，不触发数据下载。 |
| 官网头图/视频 | RSI 官网 | **是** | 每次进入首页检查官网壳；内容 URL 变化才下载大块内容 | 缓存 `starport.rsi.hero.v2`；失败保留 M60。 |
| 服务器状态 | RSI Status | **是** | 首页挂载；5 分钟定时 + 手动刷新 | 失败保留 `starport.rsi.status.v2`。 |
| 首页开发路线图 | RSI Release View 官方 API | **是（按需）** | 首页挂载；6 小时缓存 + 手动刷新 | 首次无缓存约 866 KB；`starport.rsi.roadmap.v1`。 |
| 首页众筹统计 | Star Citizen Wiki API `stats` | **是（按需）** | 首页挂载；6 小时缓存 + 手动刷新 | `starport.campaign.v1`；日级快照。 |
| 市场商品报价 / UEX 物品终端价 | UEX API | **否** | 打开商品/物品时按需请求 | 页面显示实时来源；不是后台刷新；没有持久化自动刷新。 |
| 蓝图明细、任务明细 | Star Citizen Wiki API | **否** | 随包快照 | 首页 Wiki 蓝图总数会刷新，但明细列表不会；本次远端 1,721 / 2,129，随包 1,634 / 717（任务快照过滤了占位/非合约条目）。 |
| UEX 物品明细、商品明细 | UEX API | **否** | 随包快照 | 远端 UEX 页面显示 7,938 件，随包 7,813；商品 209 与随包一致。 |
| 贸易航线 | UEX API 快照 | **否** | 随包 `trade.json` | 需要重新运行 `tools/fetch_trade.py` + `tools/build_trade.py`。 |
| 采矿装备 | UEX/Wiki 快照 | **否** | 随包 `mining.json` | 需要重新运行 `tools/fetch_mining.py` + `tools/build_mining.py`。 |
| 维克洛图鉴 | SeekND/Wikelo 快照 | **否** | 随包 `wikelo.json` | 需要重新运行 `tools/fetch_wikelo.py` + `tools/build_wikelo.py`。 |
| 新闻/情报 | Wiki API 快照 | **否** | 随包 `news.json` | 首页情报不是运行时 comm-link 拉取。 |
| 中文游戏名称/描述（42Kit） | 42Kit `global.ini` | **否（应用运行期）；是（构建期）** | `tools/update_game_localization.py` + GitHub Actions 计划任务 | 生成 `src/i18n/game-zh.json`；见下节。 |
| English / 日本語 UI 字典 | 源码提取 + MyMemory + 人工覆盖 | **否** | `tools/extract_i18n_ast.mjs` + `tools/build_translations.py` | 不是社区词典；需要重新构建并提交。 |
| APK / 应用本体 | 本地发布 | **否** | 手动安装 | 没有应用内自更新；正式版建议走 GitHub Releases。 |

## 2. 本次源站审计结果

审计时间：2026-12-28（Asia/Shanghai）。原始数据见 [`docs/audits/data-sources.json`](audits/data-sources.json)。

| 端点 | 本次上游 | 随包/本地 | 判断 |
| --- | --- | --- | --- |
| erkul catalog | `5.0.0-LIVE.13486822` | `5.0.0-LIVE.13468618` | **有更新**；运行时自动更新机制已实测可升至新版本，随包快照仍是旧版本。 |
| UEX game_versions | live `5.0.0`，PTU 未给出 | `gameVersionLive 5.0.0` | 一致 |
| UEX 商品 | 209 | 209 | 一致 |
| UEX 物品总数 | 7,938 | 7,813 | 有差值；首页显示实时总数，明细快照不自动更新 |
| Wiki 蓝图总数 | 1,721 | 1,634 | 有差值；首页显示实时总数，蓝图明细不自动更新 |
| Wiki 任务总数 | 2,129 | 717 | 有差值；任务明细不自动更新且本地过滤占位/非合约项 |
| Wiki 众筹 | 最新 2026-12-27，funds `1100450340.74` | 首页实时读取 | 可用；日级 |
| RSI Release View | LIVE 5.0，40 个 release | 首页实时读取 | 可用 |
| RSI Status | `operational`，3 个系统 | 首页实时读取 | 可用 |
| 42Kit both | 11,167,371 字节，SHA-256 `de005d55…` | `game-zh.source.json` 记录一致 | 一致 |
| 42Kit original | 11,304,293 字节，SHA-256 `2f95fad1…` | 记录一致 | 一致 |

**结论：** 当前“自动更新”分成两层：
1. **真正随运行自动刷新**：erkul 的舰船/装备、首页计数、官网头图/状态、路线图与众筹（缓存 TTL 内自动读取）。
2. **仍是手动/构建时更新**：蓝图/任务/UEX 物品/商品/贸易/采矿/维克洛/新闻等明细，以及构建期汉化。

## 3. 42Kit 汉化词典能否自动更新

**可以，但当前采用的是构建期自动更新，不是 APK 运行时热更新。**

- [`tools/update_game_localization.py`](../tools/update_game_localization.py) 会下载 42Kit `both/global.ini` 与 `orginal/global.ini`，校验文件大小和哈希，调用 `tools/build_game_loc.py` 重建 `src/i18n/game-zh.json`，并写入 `src/i18n/game-zh.source.json`（SHA-256 / ETag / map count）。
- 同一来源哈希不变时退出 0、不写文件；带 ETag 的再次检查约 3 秒（本机实测）。
- `.github/workflows/update-localization.yml` 每周一 03:17 UTC 运行，变化时创建 PR；需要仓库开启 Actions 并授予 `contents: write` / `pull-requests: write` 权限。当前仓库尚未创建远端，工作流只是准备。
- 42Kit 原始文件约 11 MB×2，不随 APK 分发，也不提交到 git；原始缓存位于 gitignored 的 `_research/42kit/`。
- 运行时热更新（不重新发 APK 直接下载新的 `game-zh.json`）**尚未实现**。它需要先有公开的托管地址/Release、版本校验、缓存和回滚；而且 42Kit 的 `global.ini` 是完整游戏文本文件，直接把 11 MB 原始文件交给 App 解析不合适。建议 GitHub 仓库公开后，用 Action 把生成的 `game-zh.json` 发到 Release 或 Pages，再实现运行期拉取。
- **风险**：42Kit 是社区非官方资源，没有稳定的 SLA；原英文入口偶发连接波动。更新器对 both 优先，original 下载失败时会回退本地缓存；若两者都不存在则失败，不会伪造映射。42Kit 也不是官方完整汉化，覆盖率仍有限。原始文件的许可/再分发条款需要在上游公开前确认；本仓库只保留派生映射并注明来源。

## 4. 建议的补齐顺序

1. 在 GitHub 公开前，用最新 erkul 运行时结果更新一次内置 `ships/guns/...` 快照，避免 APK 首次安装时落后一个版本（当前运行时能自动升，但首次下载需要网络）。
2. 给蓝图、任务、UEX 物品/商品增加“构建时快照更新 + 定时 PR”的通道；若要真正自动，需要把完整明细搬到 Release/数据包，而不是 APK 内置。
3. GitHub 仓库建立后，把 `game-zh.json` 作为可验证的数据包发布，再加运行期热更新；在此之前构建期更新已经避免手工编辑词典。
4. 贸易/采矿/维克洛按现有 fetch/build 脚本纳入定时更新或按补丁周期手动更新；目前不要把它描述为自动更新。
