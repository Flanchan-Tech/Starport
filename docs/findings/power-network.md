# 电力网络、系统开关与 SCM / NAV 核对（v0.6.2）

## 本机游戏文件（只读）

- 游戏目录：`E:\Roberts Space Industries\StarCitizen`；只读取了 `LIVE\build_manifest.id`、`Data.p4k` 的元信息与 `Game.log` 开头，没有写入、替换或移动任何文件。
- 本机 LIVE 版本：`4.10.0`，Build `13220821`（`Data.p4k` 约 159.8 GB，修改时间 2026-12-09）。
- App 当前内置的舰船/组件数据为 erkul `5.0.0-LIVE.13468618`，因此具体数值与公式核对使用了 5.0 的 game-ships / game-ship-components 导出（build `5.0.205.51942`）与 Star Citizen Wiki API；本机 4.10 文件仅用于确认版本与资源网络所在，未修改。

## 已确认的规则

1. **组件可以单独断电。** 游戏中的 `resource.states[Online]` 给出每个组件的 Power 消耗、`minFraction` 与 `powerRanges`；断电组件不消耗电力、不产出护盾/冷却/雷达距离，也不贡献 Online 信号。v0.6.2 的组件开关与系统总开关按此建模。
2. **组件可以空置。** 空置等于槽位没有组件：不安装、不耗电、不冷却、不提供部件属性；不是把部件保留在槽位里但断电。v0.6.2 在组件挑选面板新增「空置」，保存和分享码都会保留空槽。
3. **SCM / NAV：** SCM 下武器、护盾可用，量子引擎待机；NAV 下量子引擎可分配电力，武器与护盾离线（DPS = 0，护盾 HP / 回盾 = 0）。冷却器、雷达、生命维持与引擎在两个模式都可用。
4. **多台动力装置不是简单相加。** 两台同尺寸发电机并联时每台约按 60% 计算。以下对照来自 Star Citizen Wiki API v2 的 `power.generation_segments`：
   - Anvil Asgard：2 × Maelstrom（20）→ **24**（每台 ×0.6）
   - RSI Perseus：2 台 S3 → **30**（每台 ×0.6）
   - MISC Starlancer MAX：2 × LuxCore（20）→ **24**（每台 ×0.6）
   - Anvil Paladin：3 × Maelstrom（20）→ **33**（每台 ×0.55）
   - 单台时输出全额；全部关闭 / 空置时为 0。
5. **3 台以上的近似：** 3 台按 ×0.55，4 台及以上按 ×0.5。RSI Scorpius Antares 的 API 数值（3 × Regulus 16 → 21，约 ×0.4375）与 Paladin 不一致，属于上游/舰船特例；App 未为其写特例，仅在说明中保留为已知缺口。
6. **不支持/未建模：** 组件损伤、耐久、继电器/保险丝、过载、过热累积、自动修复、电力节流（Power Throttle）、武器电容曲线与距离衰减，以及炮塔/队友武器。系统开关和空置是规划模拟，不是游戏内电力 MFD 的逐项复刻。

## 参考

- [Star Citizen Wiki API](https://api.star-citizen.wiki/)（`power.generation_segments`、`resource_network`）
- [Fleetyards — Loadout Stat Formulas](https://github.com/fleetyards/fleetyards/blob/ef681e8767955a6787c659f4cd0fc40bb6b66721/docs/findings/loadout-stat-formulas.md)
- [Star Citizen Wiki — Master Modes Guide](https://star-citizen.wiki/Comm-Link:20053/en)
- 5.0 game data dumps（`voidput/sc-gamedata-dumps`）仅作为公式核对，不随 APK 打包。
