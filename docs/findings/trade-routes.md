# 贸易航线数据与求解口径（v0.7.0）

## 快照

- 数据：**UEX Corp API 2.0** `commodities_routes`、`terminals`、`commodities`，2026-12-24 抓取。
- 抓取方法：`commodities_routes` 至少需要 `id_commodity` 或 `id_terminal_origin` 之一，因此按 209 个商品各取一次，共得到 **8,937** 条 UEX 常见单程航线。
- 入库过滤：买卖价 > 0、卖价 > 买价、起始库存 > 0、目的需求 > 0、终端与商品均存在、排除同终端自环；合计 **7,730 条**，覆盖 **112 个贸易终端、77 个商品、3 个星系**（Stanton 78 / Pyro 27 / Nyx 7）。
- 仓库中压缩后的数据约 **0.5 MB**：`src/datasets/trade.json`，随 APK 离线可用；当前不参与 erkul 自动更新，需要重新抓取并构建。

## 航线模型

- 搜索目标：最多 2–3 个航段的单程或回环路线，起点可为全宇宙或指定星系。
- 每个航段使用 UEX 的 `price_origin` / `price_destination`、`scu_origin` / `scu_destination`、`distance`。
- **利润** = Σ 每段 `units × (sell − buy)`；`units` 由货舱容量、起始库存、目的需求、当前现金预算共同限制。预算为 0 表示不限；预算有限时，前一段卖出所得会进入下一段可用现金。
- 排序按总利润降序；界面同时显示总距离（Gm）和每 Gm 利润。
- 搜索使用有限束搜索：起点最多看 16 条高分边，中间航段 12 条，第三段 10 条，回程边单独建立同起点-终点索引。这样能在浏览器/WebView 中快速给出候选，但不是对所有 7,730 条边的穷举证明。
- **仅安全区**：按星系定义，Stanton 与 Nyx 视为安全，Pyro 排除；不是逐终端的势力/监控状态。
- **仅自动装货**：要求起降两端终端在 UEX 的 `is_auto_load` 都为真。
- **忽略库存与需求**：数量只受货舱与预算限制。
- 起点星系只限制第一段的起点终端，不限制后续航段跨星系。

## 已知口径与限制

- UEX 航线只包含社区上报的常见路线，不代表所有可行买卖；库存/需求会随游戏变化。
- 不含燃料、量子燃料、装载/等待时间、风险、海盗/扫描、货柜尺寸限制、任务货和玩家间交易。
- 利润没有扣除购买装备、维修或保险；非法商品会在卡片上标注，但未额外过滤。
- 数据在构建时抓取；当前 App 没有 UEX 航线实时刷新/自动更新。
- 抓取与构建脚本：`tools/fetch_trade.py`、`tools/build_trade.py`。UEX 公共 API 只读使用，App 不内嵌账号或 API token。
- 参考：[UEX commodities_routes](https://uexcorp.space/api/documentation/id/get_commodities_routes/)、[UEX terminals_distances](https://uexcorp.space/api/documentation/id/get_terminals_distances/)。
