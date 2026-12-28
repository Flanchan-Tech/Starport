# 采矿装备与破岩模型（v0.7.0）

## 数据

- 装备清单与价格：**UEX Corp API 2.0** `items` / `items_prices`（2026-12-24 快照）；数值字段：**Star Citizen Wiki API** `items`。
- 17 款采矿激光头（含 4 款 S0）、29 款采矿模块（排除通用 `Mining Modules` 与 `ROC Module`）、6 款采矿装置（BoreMax / Okunis / OptiMax / Sabir / Stalwart / Waveshift）。与参考截图的 17 / 29 / 6 口径一致。
- 激光头字段：最大激光功率、模块槽位、最佳/最大射程、抗性/功率/不稳定性/绿区修正。模块与装置：主动/被动、使用次数与持续时间、`power_modifier`、`modifier_map`。
- 价格：取 UEX 该装备各终端 `price_buy` 的最小值；Pitman 激光头与 Clearcut / Deluge / Overrun 三个模块没有可查购买价，界面显示 `≥` 参考造价。
- 抓取与构建：`tools/fetch_mining.py`、`tools/build_mining.py`；产物 `src/datasets/mining.json`（约 15 KB）。随 APK 离线使用，不参与自动更新。

## 破岩公式（社区模型，非 CIG 官方）

- 有效抗性：`R_eff = clamp(R × Π(1 + resistanceMod/100), 0, 0.99)`，激光头、每个模块与可选装置的有效抗性修正按乘数叠加。
- 基础功率：`P_base = laser.power × Π(1 + power_modifier)`（模块与装置的功率修正；激光头字段本身不提供独立功率修正）。
- 有效功率：`P_eff = P_base × (1 − R_eff)`。
- 破岩阈值：`P_threshold = 0.2 × mass`（等价于最大可破质量 `maxMass = 5 × P_eff`）。
- 可破条件：`P_eff >= P_threshold` 且目标距离 ≤ 激光最大射程；界面不模拟射程内距离衰减。
- 不稳定性：`instability_eff = target.instability × Π(1 + instabilityMod/100)`。
- 绿区窗口倍率：`window = Π(1 + optimal_charge_window_size/100)`；例如默认 Helix I + Rieger-C3 + Focus III 为 `0.60 × 0.99 × 1.40 = 0.8316 → ×0.83`。
- 参考造价：激光头 + 所选模块 + 可选装置的最低购买价之和；缺价时显示 `≥`。

## 求解器

- 遍历 1 款激光头（当前只支持单头）、其槽位内可重复的非空模块组合（最多 3 槽）与 0/1 个采矿装置。
- `允许主动消耗模块` 默认关闭；打开后才把 Active 模块的短时效果计入求解。`允许采矿装置` 默认打开。
- 排序：综合均衡（按可破质量比、绿区与成本）、最大可破质量、最低造价；可破方案优先于不可破方案。
- 手动配装与求解器结果共用同一套计算；点击求解器条目会把其激光、模块与装置应用到手动配装，再重算曲线。
- 默认目标 15,000 kg / 35% / 不稳定性 30 / 距离 30 m；默认手动配装 Helix I + Rieger-C3 + Focus III 的参考造价为 **152,100 aUEC**，`R_eff=24.5%`，`window=×0.83`；这些与参考截图一致。截图中的有效功率 1,748 W 与参考组合不完全吻合（我们的社区公式对同一组合给出 3,497 W），因此不宣称逐数字复刻截图，而是公开公式与可验证的输入。

## 已知缺口

- 只支持单激光头，不模拟多激光头/多船员同时开采；不模拟 ROC、ROC-DS、ATLS GEO、手采工具等另一套尺度。
- 不模拟绿区/不稳定性的时间过程、超载、充能速率、热量、模块消耗顺序、矿物收取、精炼与出售利润。
- S0 手持/小口径激光头保留用于完整性；主动模块允许多个同时叠加是求解器的简化。
- 没有 RS 信号对照、矿物分布（按矿种）/地点岩种分布、精炼厂等参考截图的其它采矿标签页。
- 数据为社区整理；窄余量结果请以游戏内为准。参考：[Star Citizen Wiki API](https://api.star-citizen.wiki/)、[WingRock](https://github.com/Sokren/wingrock)、[SCmining](https://github.com/SFPoldi/SCmining)、[Fleetlab Mining](https://fleetlab.space/mining)。
