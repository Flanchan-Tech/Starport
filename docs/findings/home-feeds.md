# 首页路线图与众筹里程碑（v0.7.2）

## 背景

首页第 05 区块原来的「桌面端能力」与「我的」页「桌面端预告」重复。v0.7.2 保留「我的」页的桌面端预告，把首页该区块替换为两个独立板块：

1. **开发路线图**：官方 RSI Release View。
2. **众筹里程碑**：RSI 众筹总额、支持者、下一整数亿美元里程碑与较上次统计变化。

## 调研过的可用数据

| 来源 | 可用内容 | 结论 |
| --- | --- | --- |
| RSI 官网 | `GET https://robertsspaceindustries.com/api/roadmap/v1/boards/1`，Release View 当前/未来版本与计划特性；`GET .../roadmap/v1/init` 是较小的看板列表 | 采用。官方、内容最贴合补齐「桌面端」留下的位置；无 CORS，走现有 RSI 代理/CapacitorHttp。完整看板约 866 KB，只缓存压缩后的摘要。 |
| Star Citizen Wiki API | `GET https://api.star-citizen.wiki/api/stats?limit=2`（funds / fans / fleet / timestamp）；`/api/stats/latest`；`/api/locations`（描述、矿产、任务数）；`/api/starsystems`、`/api/celestial-objects`（星图）；`/api/galactapedia`（百科，部分中文）；`/api/shipmatrix/vehicles`；`/api/comm-link-images/random` | 采用 stats 做众筹里程碑；locations / starsystems / galactapedia 等保留为后续候选。stats 接口允许 CORS，可直接 fetch。 |
| UEX API 2.0 | 全量商品行情、终端、精炼厂、贸易航线等；项目已有本地贸易快照 | 本次未新增；作为后续「今日行情 / 精炼」候选。 |
| RSI 官网其他 | Comm-Link、Status、首页头图、Ship Matrix、Spectrum | Comm-Link/Status/头图已在用；Ship Matrix 与项目 erkul/Wiki 数据重叠。 |
| 现有本地数据 | 717 条任务、209 种商品、1,634 张蓝图 | 可做「今日合同」等零新增接口的每日轮换，本次未采用。 |

## 实现

- [`src/lib/roadmap.ts`](../../src/lib/roadmap.ts)：通过 [`src/lib/rsi.ts`](../../src/lib/rsi.ts) 的 RSI 传输层读取官方看板；解析 `description` 中的 `Live Version`、`PTU Version` 与 Latest Roadmap Roundup；以 live 版本为锚点取后续两个有内容的版本（当前为 5.1 与 Star Citizen 1.0）；摘要写入 `starport.rsi.roadmap.v1`，缓存 6 小时。失败保留旧缓存并显示错误。
- [`src/lib/campaign.ts`](../../src/lib/campaign.ts)：读取 Wiki stats 最近两条记录，计算金额/支持者日变化；写入 `starport.campaign.v1`，缓存 6 小时。
- [`src/components/RoadmapPanel.tsx`](../../src/components/RoadmapPanel.tsx) / [`src/components/CampaignPanel.tsx`](../../src/components/CampaignPanel.tsx)：首页两张卡片，含刷新、加载、缓存/失败提示与官方链接。
- 首页区块：`home-roadmap`、`home-campaign`；`home-desktop` 已移除；`MePage` 的 `desktop-card` 保留。
- 里程碑口径：按下一整数 **1 亿美元** 计算（例如总额约 10.991 亿时，下一里程碑为 11 亿美元，进度从 10 亿起算）。这是展示口径，不是 CIG/RSI 官方定义的 stretch goal。
- 多数官方路线图卡片名称为英文；若同名恰好命中 42Kit `global.ini`（例如 `Nyx II` → 尼克斯 II），会随中文界面显示。状态 `Tentative / Committed / Released / In development` 在 UI 中译为中文。众筹统计由 Star Citizen Wiki API 汇总。

## 已知限制

- 路线图接口 866 KB；首次无缓存时要等下载完成，之后再 6 小时使用缓存；可手动刷新。
- 无缓存且网络失败时显示占位与重试，不会伪造路线图/众筹数字。
- 众筹统计是 Wiki API 的日级快照，不是实时到账；`fans`/`fleet` 字段在此接口中数值相同，卡片使用 `fans` 作为支持者。
- 路线图官方可能随时调整版本与卡片状态；UI 只展示 live 版本之后的两个版本摘要。
- 多数路线图 feature 名称是英文原文；只有命中 42Kit 游戏译名的条目会随中文界面翻译。 
- 截图：`docs/screenshots/home-roadmap-v072.png`、`docs/screenshots/home-campaign-v072.png`（由首页 QA 产出）。
