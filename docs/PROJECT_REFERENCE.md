# 星港 · 星际公民辅助终端（Android v0.7.2）

> **历史参考文档**：本文件是 v0.7.2 开发期的详细功能、数据与验证记录，由旧版根目录 README 迁移而来。当前项目介绍、下载与快速开始请看根目录 [README.md](../README.md)，最新状态见 [APP_STATUS.md](APP_STATUS.md)。文中个别路径与“无远程 / 尚未公开”等表述属于当时状态。

以《星际公民》**起源跃动（Origin Jumpworks）** 的浅蓝、洁净、精密气质为灵感的非官方辅助 App。默认是「起源浅蓝 + 毛玻璃」界面：官网头图视频自动跟随 RSI 首页更新，情报、今日舰船、节日倒计时与官方服务器状态在首页一屏直达；舰船、DPS 配装、蓝图制造台、维克洛图鉴、UEX 物价、蓝图与任务资料都收进同一块磨砂舷窗。

> 非官方粉丝工具，与 Cloud Imperium Games 无关联。游戏名称、舰船、图片与视频版权归其各自权利人所有。

---

## 本次交付（Android 端 v0.7.2）

| 文件 | 说明 |
| --- | --- |
| `release/starport-0.7.2-android.apk` | debug 签名的 release APK，可直接安装到 Android 8.0+（minSdk 26） |
| `release/starport-0.7.2-android.apk.sha256` | APK 校验值（SHA-256） |
| `README.md` | 本文件：功能、运行、构建、数据说明 |
| `docs/ROADMAP.md` | 扩展功能思路与 Windows 桌面端方案 |
| `docs/DATA_SOURCES.md` | 数据来源、字段口径、刷新方式、自动更新机制 |
| `docs/QA.md` | 设计检查与真机/浏览器自动化测试记录 |
| `docs/findings/power-network.md` | 电力网络、SCM/NAV、组件开关与动力并联的核对记录 |
| `docs/findings/trade-routes.md` | UEX 贸易航线数据、过滤与利润核对 |
| `docs/findings/mining.md` | 采矿装备数据、破岩模型与求解器核对 |
| `docs/findings/chinese-localization.md` | 42Kit global.ini 中文映射、覆盖范围与限制 |
| `docs/findings/home-feeds.md` | 首页路线图与众筹里程碑的数据来源、口径与限制 |
| `docs/README.md` | 文档索引 |
| `docs/APP_STATUS.md` | 当前版本功能、数据状态与待办盘点 |
| `docs/AUTO_UPDATE_AUDIT.md` | 各数据源自动更新能力与本次源站审计结果 |
| `docs/REPO_STRUCTURE.md` | 当前目录规划、平台边界与命令入口 |
| `docs/WINDOWS_PLAN.md` / `docs/GITHUB_READINESS.md` | Windows 端准备与 GitHub 发布清单 |
| `docs/screenshots/` | 关键界面截图 |

**技术栈**：React 19 + TypeScript + Vite 8 + Capacitor 9（Android WebView 壳）。
同一套 Web 代码可以直接作为 Windows 桌面版的界面层，Windows 原生能力（汉化注入、读写游戏设置、`game.log` 轨迹）后续用 Tauri 2 承载，无需重写界面。
当前仓库已按平台整理：共享核心在根目录，Android 原生工程在 `platforms/android/`，Windows Tauri 脚手架在 `platforms/windows/`，数据/汉化工具在 `tools/`，测试在 `tests/`；结构与发布准备见 [`docs/REPO_STRUCTURE.md`](REPO_STRUCTURE.md)、[`docs/GITHUB_READINESS.md`](GITHUB_READINESS.md)。

### 安装

1. 把 `release/starport-0.7.2-android.apk` 传到 Android 手机（Android 8.0 及以上）。
2. 允许「安装未知来源应用」，点击 APK 安装。可从 v0.6.0 及更早版本覆盖升级并保留本机数据。
3. 首次打开会显示品牌启动页，随后进入首页。舰船、装备、蓝图、任务和 UEX 物品数据全部**随 APK 内置，离线可用**；UEX 实时终端价、官网头图/状态、节日倒计时计算需要联网或本机日期。舰船/装备数据还可在联网时自动更新到 erkul 最新目录（见下）。

---

## 功能清单

### 首页
- **主图视频自动跟随 RSI 官网**：每次进入首页检查官网首页的 Slideshow 首屏，读取最新标题、视频与海报；只有内容 URL 变化时才重新下载大块内容。Android 用 Capacitor 原生 HTTP 直连官方（真机已验证），浏览器开发用 Vite 同源代理，静态 Web 用公共中转兜底；失败保留 Origin M60 视频与本地海报。可在设置里关闭自动播放或开启「减少动效」。
- 全库搜索框：一次搜索舰船、UEX 物品、商品、蓝图、任务。
- **首页层次（v0.7.2）**：主图 → 数据概览条（压在主图下沿的磨玻璃条）→ 最新情报 → 今日舰船 → 活动日程 → 服务器状态 → 开发路线图 → 众筹里程碑。原「桌面端能力」已移到「我的」页单独展示，不重复。
- **开发路线图（v0.7.2）**：读取 RSI 官方 Release View 接口，显示当前 LIVE 版本、下一版本与其计划特性、后续版本摘要和 Latest Roadmap Roundup；6 小时本地缓存，可手动刷新；失败时保留旧缓存或给出官方入口。
- **众筹里程碑（v0.7.2）**：读取 Star Citizen Wiki API 的 RSI 众筹统计，显示累计金额、支持者、较上次变化和下一整数 1 亿美元里程碑进度；6 小时缓存，可手动刷新。
- **数据概览自动刷新**：收录舰船取当前 erkul 数据（随自动更新变化；当前 291 条记录，含维克洛特别版，普通百科显示其中 250 条）；UEX 物品 / 交易商品取 UEX 公开统计，制造蓝图取 Star Citizen Wiki API 的 `meta.total`。进入首页时读取本地缓存并每 4 小时后台刷新；来源临时不可达时保留缓存/内置数量，不影响页面。计数是来源当前总量，UEX / 蓝图完整明细仍是随包快照（见「已知限制」）。
- **最新情报**：4 条官方情报，位于主图下沿的数据概览条之后。
- **今日舰船（实际功能）**：按本机日期稳定选出一艘 5.0 舰船；支持「换一艘」、收藏、直接进入 DPS 配装和舰船详情，并展示货舱/乘员/护盾/SCM 实时数据。
- **活动日程**：2×2 磨玻璃卡片展示光灯节、火红节、舰队周、奠基节；每张含官方/社区图标、名称、日期与倒计时：正在举行的节日显示「进行中」与距结束的「还剩 X 天」，尚未开始的节日显示「距今 X 天」。光灯节 2956 日期来自 RSI 社区活动页，其余 2027 年日期为社区预估并在界面标注，以官方公告为准。
- **服务器状态**：从 RSI 官方 Status 读取「持续性宇宙」「官网（Platform）」「战斗竞技场」，顶部为总览状态、每行状态胶囊、更新时间与刷新按钮；失败时回退上次成功缓存并标注「缓存数据」。
- **已移除「航行终端」**：它与底栏 / 其他入口重复；资料库现在就是底部「图鉴」，UEX 图鉴从资料库顶部按钮进入。

### 1. 飞船百科
- 291 条舰船记录：其中 230 艘已更新到 Live **5.0** 数据；61 条是 erkul 5.0 尚未收录的旧 Wiki 特殊变体。**普通图鉴展示 250 条**：41 条维克洛特别版已移出普通列表（39 条在售维克洛载具记录 + 2 条未列入当前清单的旧 IKTI 变体）；当前 76 项在售兑换统一在新增的「维克洛」专用图鉴中查看。
- **维克洛 Wikelo 专用图鉴（v0.6.1）**：顶部模式切换「全部舰船 250 / 维克洛 76」。收录 `SeekND/Wikelo` 社区整理的 **76 项当前在售兑换**：42 艘飞船、5 辆地面载具、11 件武器、10 套护甲、3 件装备，以及 5 项恩惠/货币兑换。支持按奖励名、任务名、配方材料搜索与按类型筛选；每条可打开兑换详情，查看奖励、材料与声望；**47 项载具均可直达详情页**。其中 39 个有独立的维克洛变体记录，8 个较新的特别版暂无独立舰船资料，会明确标注并指向基础型号详情。普通图鉴（含图鉴内搜索）不再显示这 41 条维克洛特别版；舰船详情的同厂推荐也不再混入这些变体。
- 数据：维克洛清单来自 [SeekND/Wikelo](https://github.com/SeekND/Wikelo)（版本 5.0，更新于 2026-12-21）；只列当前在售条目，17 条退役/下架装备兑换未列入。中文界面会按 42Kit global.ini 映射汉化可匹配的奖励/任务/配方名称；English / 日本語保留英文原文。
- 搜索、按用途（战斗/运输/探索/工业/竞速等）筛选、按厂商筛选、排序、只看收藏；数量按普通图鉴 250 条口径显示。
- 舰船详情：中文官方简介 + 英文原文切换、规格、原厂武装（DPS / 持续 DPS / Alpha / 导弹总伤）、挂点与挂架、官网标价、aUEC 购买/租用地点（UEX）、同厂舰船。
- 收藏舰船保存在本机。

### 2. DPS 配装台（v0.3 船况模拟）
- 选择 **230 艘 5.0 可配装舰船**，换装枪炮、导弹挂架与导弹、护盾、动力装置、冷却器、量子引擎、雷达和飞控。
- **船况模拟**：按 erkul 的电力分配思路模拟每艘船的电力预算；可手动给武器、护盾、冷却器、雷达、引擎/飞控、生命维持、量子引擎逐段加电，也可一键自动分配。每一步改装后会自动重新分配，手动分配不会超过预算。
- **真实电力模拟（v0.6.2）**：面板顶部可切换 **SCM / NAV**；武器、护盾、冷却器、雷达、引擎/飞控、生命维持、量子引擎都有系统开关，多护盾 / 多冷却器可再逐个开关；可换组件槽位新增「空置」（不安装、不耗电、不冷却）。关闭或空置的组件不再提供属性、冷却、电力需求与在线信号。SCM 下量子待机，NAV 下量子引擎在线、武器 / 护盾离线。多台动力装置按 2 台 ×0.6、3 台 ×0.55、4 台及以上 ×0.5 计算并联效率（如 Asgard 2×20 = 24 段），单台全额；全部关闭或空置时显示“无供电”警告。规则与数据核对见 [`docs/findings/power-network.md`](findings/power-network.md)。
- **雷达给几段电 = 多少米**：雷达面板按真实供电段数列出辅助瞄准距离（例如 Avenger 的 Ecouter：2 电 949 m、3 电 1,001 m、4 电 1,053 m、5 电 1,105 m），并随手动加电/减电实时变化。自动分配会先满足武器与冷却，再按 erkul 的 SCM 策略给护盾、雷达、引擎加电；Avenger Stalker 原厂自动分配得到 3/5 电、1,001 m。
- **电力与冷却**：显示已用/总供电段、剩余段数、按系统着色的预算条；冷却显示有效制冷、估算热负载、满额制冷与余量。供电超载、散热不足、武器供电不足都会给出提示。
- **护盾**：只统计能够获得供电的护盾发生器，按供电段数计算有效回盾；超过护盾供电上限的槽位会明确显示（如 Hull B：4 个护盾槽、最多 2 个供电）。
- **武器**：按挂点可接受的尺寸范围列出武器，显示原厂枪座（如 VariPuck S3/S4 Gimbal Mount）。当挂点接受多个尺寸（如 Herald 的 S1–S2）时提供尺寸筛选；只有单一尺寸的挂点会明确提示这是游戏硬点限制。候选列表按舰船/端口标签过滤专属武器（如 Hornet 专属 TMSB-5 不会出现在 Avenger 上）。武器供电不足时 DPS 按供电比例缩放。
- **导弹**：可在挂点尺寸范围内更换不同挂架（例如 Hornet 的 S3–S4 挂点可换 MSD-414 等 S4 挂架，Avenger 的 S3 挂点可换 MSD-313 单发 S3 挂架），再按挂架上的每个导弹位单独选弹。换挂架后会按舰船平均导弹伤害挑选接近原厂的默认弹。Gatac / MOTH 等专属挂架会按标签过滤，不会错误地出现在普通舰船上。
- **部件**：65 个护盾、81 个动力装置、76 个冷却器、57 个量子引擎、63 个雷达、95 个飞控叶片、7 个生命维持（共 444 件）。部件候选按尺寸和标签过滤；护盾、冷却器、雷达行会显示当前供电下的有效数值，选项弹层保留额定对比。
- **信号特征**：按 erkul 的供电信号模型近似计算 EM / IR（动力装置、武器、护盾、冷却器、雷达、飞控、生命维持按当前供电段数与功率带贡献），再乘装甲倍率；IR 额外按当前冷却比例缩放。CS 截面由车体截面 × 装甲截面倍率得到。Avenger Stalker 原厂约 EM 10,468 / IR 6,389 / CS 6,515 × 2,231 × 8,925（装甲 ×1.10）。
- **雷达探测灵敏度**：雷达块同时显示 erkul 的被动探测灵敏度（如 Ecouter：IR/EM/CS 各 80%）；辅助瞄准距离随供电段数变化，探测灵敏度是雷达固有属性，不随供电变化。
- **总览**：爆发 / 持续 DPS、齐射 Alpha、导弹总伤、实弹 / 能量 / 畸变构成，以及护盾 HP / 有效回盾、雷达辅助瞄准、电力分配、冷却生成 / 需求、量子航程 / 速度、SCM / 极速；附带分区快速跳转。
- **原厂参考**：Avenger Stalker 5.0 原厂显示：爆发 4,593、持续 2,750、Alpha 1,167、导弹 15,386、护盾 5,250 / 回盾 1,108、供电 14/14、冷却 27.2 / 19.1、雷达 1,001 m、SCM 262 / 极速 1,425 m/s。
- **方案管理（v0.6）**：顶部工具条支持自定义方案名后保存；「我的方案」弹层可跨舰船载入或删除本地方案（最多 30 套），载入后自动切换到对应舰船。「我的机库」仍保留旧版方案列表，旧方案可打开，新增字段回退为原厂默认/自动供电。
- **分享 / 导入（v0.6）**：生成 `SP1:` 开头的分享码，只包含与原厂不同的挂点/挂架/部件/手动供电/SCM-NAV 模式/系统与部件开关/空槽差异；导入时会按舰船兼容挂点重新校验，并在需要时自动切换舰船。提供复制码、导入与错误提示；不改变原厂配置的字段。
- **购物清单（v0.6）**：自动计算当前配装与原厂的差集，按武器 / 导弹 / 部件分组列出数量；可复制清单（不含价格与采购地点，UEX 采购路线尚未接入）。
- 一键还原原厂；工具栏提供舰船百科入口。
- 口径：驾驶位枪炮、所选挂架/导弹、所选可换部件与 SCM / NAV 电力分配；不含炮塔、队友武器（远程炮塔/PDC 不计入驾驶位）、目标抗性、距离衰减、完整热容/热传导、接线/损伤、继电器/保险丝与组件耐久。页面底部有说明。

### 3. 自动数据更新（新增）
- **数据版本**：内置快照由 erkul 公共目录生成（当前 `5.0.0-LIVE.13468618`），蓝图/任务继续使用 Wiki 快照（`4.10.3-LIVE.13165946`），UEX 行情实时拉取。
- **启动自动检查**：默认开启。App 启动后延迟约 1.6 秒检查 `https://cdn.erkul.games/LIVE/catalog.bin`；距离上次检查超过 4 小时才自动查询（手动可随时查）。远程版本比当前新时，下载 erkul 的装备族与舰船数据，重建舰船挂点、挂架、部件、电力/冷却字段并热更新页面，无需重新安装 APK。
- **范围**：只更新 erkul 提供的舰船、武器、导弹、挂架、组件（含从舰船槽位采集的生命维持）、制造商与相关统计；蓝图、任务、UEX 物品/行情继续保留原有来源。erkul 没有的旧 Wiki 特殊变体会标记为旧数据，不参与 5.0 配装。
- **本机保存**：更新后的数据保存在 IndexedDB（`starport-data`）；下次启动先读取本地更新再决定是否继续检查。设置页显示当前数据版本、来源（内置快照/本地自动更新）、上次检查时间与进度/错误。
- **控制**：设置 →「数据更新」可以关闭/开启后台自动更新、立即检查、恢复内置数据。更新失败不会影响内置数据；临时断网不会推进“上次检查”时间，下次启动重试。
- **实测**：桌面浏览器与 Xiaomi 13 真机均能从 WebView 直接访问 erkul CDN；真机自动检查并显示“当前已是最新数据”。完整重建链路已用当前 5.0 源验证：291 条舰船（230 艘 5.0 + 61 条旧版）、140 枪、61 导弹、123 挂架、444 组件与原内置数据一致。

### 4. 资料库（底部「图鉴」）
- 底部「图鉴」现在直接打开真正的资料库页：蓝图、任务、物品三张表。
- 页头新增 **「今日 UEX 物品图鉴」入口按钮**（显示 7,813 件物品 · 66 个分类），点击进入 UEX 物品图鉴；图鉴内物品详情仍可返回 UEX，底部「图鉴」保持高亮。
- **蓝图**：1,634 份；制造时间、所需材料（资源 SCU / 物品数量）、解锁任务数、默认可用标记；详情可跳转 Wiki，并可打开「制造模拟」进入蓝图制造台。
- **任务**：从 Wiki API 的 1,829 条记录中过滤掉标题/简报仍带 `[Contractor|...]` 原始本地化键的条目后保留 717 条可读任务；可按战斗、货运、蓝图奖励、非法/合法筛选，查看报酬、发布者、星系、人数与简报。
- **物品**：与 UEX 同源的紧凑列表，支持搜索。

### 4.1 蓝图制造台（v0.6）
- 从「图鉴」顶部的 **蓝图制造台** 入口，或任一蓝图详情里的「打开制造模拟」进入 `/craft`。
- 支持 **1,631 张蓝图**的槽位品质模拟（全部 1,634 张蓝图中，3 张 Aztalan 护腿含可选择组合槽 `ASPECTS`，当前只展示基础材料并说明暂不支持品质模拟）。
- 每个槽位的原料品质用滑块在 0–1000 之间调整，受蓝图最低品质门槛约束；统一品质预设提供 500 / 750 / 900 / 1000 与「最高门槛」。
- 输出 **成品综合品质（估算）**、槽位品质范围，以及每项属性的 **基础值 → 制造结果**、品质修正百分比和品质区间。批量数量会同步放大材料用量与制造总耗时，不改变品质曲线。
- 基础值数据：FPS 武器（伤害/射速/衍生 DPS）、舰船火箭与枪炮（同 erkul 数据）、后坐力（以 100% 归一化）、耐久、护盾上限、冷却、雷达辅助瞄准距离、护甲温度/辐射、量子速度。无法可靠映射的护甲减伤、量子燃料消耗与电源段数（Additive pips）不伪造基础值；电源段数明确标注“当前数据源未提供具体增减量，未计入模拟”。
- 数据来源：Star Citizen Wiki API 的 `requirement_groups` / 输出物品数据（当前快照为 `4.10.3-LIVE.13165946`，随包）。构建脚本与开发缓存位于 `tools/fetch_blueprint_crafting.py`、`tools/build_blueprint_crafting.py` 与 `_research/api-cache/`。
- 计算模型（社区对游戏数据的拆解，详见 `docs/DATA_SOURCES.md`）：
  - 每张蓝图以 Q500 为基准；对少量在 Q500 偏离 1.0 的 API 曲线做归一化，使基准一致。
  - 每个槽位有各自品质；同一属性的各槽位因子相乘。
  - 同一材料混合不同品质时，先按用量加权平均：Σ(数量×品质) ÷ Σ数量；当前界面用一个滑块代表该槽位混合后的品质。
  - 「成品综合品质」按各槽位材料的消耗量加权平均，仅用于规划参考；实际属性由对应槽位曲线分别决定。游戏内结果以制造机为准。

### 5. UEX 物品图鉴（从资料库进入）
- 7,813 件 UEX 物品，66 个分类、按大类归类；支持跨全库搜索和分类浏览（路由 `/uex`）。
- 物品详情实时调用 UEX 公共 API，拉取最低买入价、最高卖出价以及各终端报价；加载、失败、重试、空状态都做了处理。
- 提供 UEX 原始页面入口；从搜索页的「在 UEX 图鉴查看」也会进入这里。

### 6. 贸易行情（扩展）
- 209 种 UEX 商品：参考买入/卖出价、价差排序、搜索。
- 打开商品实时拉取 UEX 终端行情：玩家卖出的收购终端、玩家买入的出售终端，显示价格、地点与库存/需求。

### 6.1 贸易航线（v0.7.0）
- 从资料库「贸易航线」进入（`/trade`）。使用 UEX 的 **7,730 条常见单程航线、112 个贸易终端、77 种商品**；支持 **最多 2–3 站** 的单程 / 回环路线，可从 **全宇宙** 或指定星系出发。
- 可设置 **载具货舱**（C2 Hercules 等）或自定义货舱容量、预算（留空表示不限）、**仅安全区**（排除 Pyro）、**仅自动装货**、**忽略库存与需求**。利润按每段 `units × (卖出 − 买入)` 计算，并受货舱、库存、需求和滚动预算约束；同时显示总距离与每 Gm 利润。
- 每条航线显示 3 个航段的起点 / 终点、商品、装载 SCU、买入 / 卖出价与利润；支持复制路线文字。 
- 数据快照 2026-12-24，详见 [`docs/findings/trade-routes.md`](findings/trade-routes.md)。不包含燃料、等待时间、风险与货柜限制；UEX 航线不参与自动更新。

### 6.2 采矿激光求解（v0.7.0）
- 从资料库「采矿激光求解」进入（`/mining`）。内置 **17 款激光头、29 款模块、6 款采矿装置**。输入目标岩石质量、抗性、不稳定性与距离，手动选择激光头、每个模块槽与采矿装置。
- 按社区模型计算 `R_eff = R × Π(1 + resistanceMod)`、`P_eff = P_base × (1 − R_eff)`、最大可破质量 `= 5 × P_eff`，并给出可破 / 无法破、功率余量、最大可破质量、修正后抗性 / 不稳定性、绿区窗口倍率、参考造价与可破质量 / 抗性曲线。
- 「自动求解最优配装」遍历单激光头、最多 3 个模块槽（可重复）与 0 / 1 个装置；可切换 **综合均衡 / 最大可破质量 / 最低造价**，并控制是否允许主动消耗模块与采矿装置。点击求解结果可回填到手动配装。
- 公式、示例与限制见 [`docs/findings/mining.md`](findings/mining.md)。只支持单激光头；不包含 RS 信号对照、矿点分布、精炼厂、充能/热量过程与多船员开采。

### 6.3 中文游戏数据汉化（v0.7.1）
- 读取用户提供的 42Kit 双语 `global.ini`，按 key 与英文原文对齐，提取游戏名称、任务标题 / 描述、蓝图与材料、矿石 / 商品、舰船、组件、UEX 物品和地点名称；映射仅对简体 / 繁體中文界面生效，English / 日本語 界面保持英文游戏数据。
- 覆盖（构建报告）：任务标题 437 / 717、任务描述 129 / 717、蓝图 1,610 / 1,634、商品 190 / 209、UEX 物品 6,823 / 7,813、贸易终端标签 112 / 112；地图共 8,653 个英文→中文条目。未覆盖或仍为英文的条目保持原样，不进行机器翻译。
- 支持中文搜索别名（Traditional 查询先用 OpenCC 转简体）、组合地点路径（`→`、`·`、`、`）和模块列表（`+`）；中文界面的游戏数据名称、任务简报、蓝图类别与地点将显示中文。详见 [`docs/findings/chinese-localization.md`](findings/chinese-localization.md)。

### 6.4 首页路线图与众筹里程碑（v0.7.2）
- 首页保留「我的」页的桌面端预告，第 05 区块改为 **开发路线图**，新增第 06 区块 **众筹里程碑**。
- 路线图来自 RSI 官方 `https://robertsspaceindustries.com/api/roadmap/v1/boards/1`，显示 LIVE 版本、下一版本、计划特性摘要与后续版本；众筹数据来自 `https://api.star-citizen.wiki/api/stats?limit=2`。
- 两者均使用 6 小时 localStorage 缓存，无缓存/网络失败时显示可重试占位，不编造数据。里程碑按下一整数 1 亿美元计算。官方路线图多数 feature 名保留英文，状态标签翻译为中文；命中 42Kit 游戏译名的名称会随中文显示。
- 调研中还确认 Star Citizen Wiki API 有星图/地点/矿产/Galactapedia/官方舰船矩阵等可用端点，UEX 有全量行情/精炼厂；本次未启用。详见 [`docs/findings/home-feeds.md`](findings/home-feeds.md)。

### 7. 我的机库 / 外观与设置
- 本地舰长档案（无需登录）：收藏舰船、保存的配装方案；**舰长名可直接编辑**，**头像支持 4 个内置图标预设、默认品牌头像以及上传本机图片**（裁成 256×256 后压缩保存在本机）。档案写入 `starport.profile.v1`；名字不参与界面翻译，最多 24 个字符。
- **界面语言（v0.5）**：设置顶部可在 **简体中文 / 繁體中文 / English / 日本語** 间切换，立即生效并保存到 `starport.language.v1`，刷新和重启后保持；`<html lang>` 与页面标题同步变化。界面文案、常用按钮和数据标签跟随语言；繁體中文由 OpenCC 在运行时转换。简体 / 繁體中文还会按 42Kit global.ini 映射显示游戏名称、任务、蓝图、矿石与地点，English / 日本語保留英文游戏数据。语言选项本身始终显示各自的母语名称。
- **关于条目（v0.5）**：设置底部「数据与关于」新增可点击的 **软件版本**（当前 `v0.7.2`）与 **GitHub 地址** 条目；GitHub 地址指向项目仓库 `https://github.com/Flanchan-Tech/Starport`（`src/lib/about.ts` 中的 `APP_GITHUB_URL`）。
- **主题色**：6 套 Origin 风格预设（起源浅蓝、深空钴蓝、星云紫、极光青、日冕橙、翡翠绿）+ 任意自定义十六进制颜色；文字前景对比度自动选择深/浅色。
- **浅色 / 深色** 两套模式。
- **磨砂强度**：0–36px 模糊半径，同时联动玻璃透明度，带实时样张；调到 0 会完全关闭 `backdrop-filter`，低配设备可作兜底。
- **背景图**：5 张 Origin 舰船壁纸 + 纯 CSS 星海渐变 + 上传本机图片（自动压缩至最长边 1600px 后保存在本机）。
- 首页官网视频开关、减少动效开关、**后台自动数据更新开关**。
- 恢复默认外观（不会清空收藏、配装与自动更新数据；自动更新数据可在「数据更新」里单独恢复内置快照）。

### Windows 端功能（准备中，本版本不包含）
- 已建立 `platforms/windows/` 目录与 Tauri 2 脚手架，详见 [`docs/WINDOWS_PLAN.md`](WINDOWS_PLAN.md)。
- 计划能力：社区汉化下载与注入（检测安装目录）、游戏外修改部分游戏设置、解析 `game.log` 并回放玩家运动轨迹。

「我的机库」中仍保留「Windows 桌面端」预告卡片，避免误以为安卓端缺失；首页不再重复展示。

---

## 开发与运行

环境：Node.js 22.12+（CI 使用 24）、npm；Android 构建需要 JDK 17+、Android SDK Platform 37、Build-Tools 37（Capacitor 9 默认配置）。

```powershell
# 1) 安装依赖
npm install

# 2) 浏览器开发（默认 http://127.0.0.1:5173）
npm run dev

# 3) 类型检查 + 生产构建
npm run build

# 4) 同步 Web 资源到 Android 工程
npx cap sync android

# 5) 构建 release APK（Windows；Gradle 工程位于 platforms/android）
$env:JAVA_HOME = "<your JDK 17+ installation>"
$env:ANDROID_HOME = "<your Android SDK>"
cd platforms/android
.\gradlew.bat assembleRelease --no-daemon
```

产物位置：`platforms/android/app/build/outputs/apk/release/app-release.apk`。`release/starport-0.7.2-android.apk` 即由该流程构建（26,968,986 字节，约 26.9 MB，versionCode 13，versionName 0.7.2，minSdk 26，targetSdk 37，debug 签名；详见 [QA.md](QA.md) 与 [GITHUB_READINESS.md](GITHUB_READINESS.md)）。

> 首页官网头图、服务器状态与自动计数在 `npm run dev` 下通过 `vite.config.ts` 中的 `/rsi-proxy`、`/rsi-status-proxy`、`/uex-proxy` 同源代理请求官方；Android 包用 Capacitor 原生 HTTP 直连；直接部署静态 Web 时使用公共 CORS 中转兜底（见「数据口径与已知限制」）。

### 数据构建脚本

```powershell
# Wiki 快照（蓝图/任务/UEX/旧舰船元数据）：保留在 _research/，输出基础数据集
python tools/build-data.py

# 用 erkul LIVE 目录覆盖舰船/武器/导弹/挂架/部件（构建时生成 5.0 快照）
python tools/build-erkul-5.py

# 逐屏查看原始数据与派生字段（开发用）
# _research/erkul5/ 保存了本次 5.0 目录抓取结果；build-erkul-5.py 优先用它作为源

# 蓝图品质 / 物品基础值（v0.6 制造台）：抓取后生成随包 blueprintCrafting.json
python tools/fetch_blueprint_crafting.py
python tools/build_blueprint_crafting.py

# 维克洛图鉴（v0.6.1）：抓取 SeekND/Wikelo 当前补丁数据，生成随包 wikelo.json
python tools/fetch_wikelo.py
python tools/build_wikelo.py

# 社区 42Kit 汉化（v0.7.1+）：下载最新 both / original，按需重建 game-zh.json
python tools/update_game_localization.py
python tools/update_game_localization.py --check   # 只检查是否变化，不写文件
python tools/update_game_localization.py --offline # 使用本地缓存
```

> 构建时的 5.0 数据来自 `_research/erkul5/`；App 运行时的自动更新会直接读 erkul 的 LIVE CDN，因此不依赖本机 Python。`tools/build-erkul-5.py` 与前端运行时构建器 `src/lib/erkul.ts` 使用同一套映射/公式，并已用同一份 5.0 输入核对输出一致。

### 签名说明

- 当前公开构建使用 **Android debug 签名**：`platforms/android/app/build.gradle` 的 release buildType 配置为 `signingConfig signingConfigs.debug`，由本机 Android debug keystore（`~/.android/debug.keystore`，证书 `C=US, O=Android, CN=Android Debug`）签名。**debug 密钥是公开的通用测试密钥，不能证明发布者身份**；后续正式发行如需私有 release 密钥，应提升 `versionCode` 并另行发布安装包。
- 早期本地构建使用的演示 keystore（`platforms/android/keystore.properties` 与 `platforms/android/app/starport-release.keystore`）已不再被构建引用，并继续被 `.gitignore` 忽略；旧 README 曾公开其演示密码，**不要再用该密钥发布任何 APK，也不要提交到 GitHub**。模板见 `platforms/android/keystore.properties.example`。
- 若将来在 GitHub Actions 中构建私有签名 APK，请把 keystore 放入 Secrets（Base64）并在工作流临时还原，不要写入仓库：
  ```powershell
  keytool -genkeypair -v -keystore platforms/android/app/starport-release.keystore -alias starport `
    -keyalg RSA -keysize 2048 -validity 10000
  ```

### 目录结构

```
.
├─ src/                   # React 应用源码
│  ├─ pages/              # 首页、舰船、配装、制造台、图鉴、资料库、行情、机库、设置、搜索
│  ├─ components/         # 壳层、标签栏、底部弹层、舰船卡片等
│  ├─ context/            # 主题、Toast、语言（含 DOM 翻译桥与 OpenCC）
│  ├─ i18n/               # en/ja 离线翻译字典与繁简转换入口
│  ├─ lib/                # 配装计算、erkul 自动更新、主题变量、UEX API、本地存储、关于/版本
│  ├─ styles/             # tokens.css 设计变量 + app.css 界面样式
│  └─ datasets/           # 构建时同步打包的 JSON 数据集（?raw 同步解析）
├─ public/                # 字体、舰船缩略图、壁纸、图标、manifest
├─ platforms/
│  ├─ android/            # Capacitor Android 原生工程 + Android 构建/签名配置
│  └─ windows/            # Windows 端目录（Tauri 规划与后续桌面实现）
├─ tools/                 # 数据抓取/构建、42Kit 汉化自动更新、素材生成、源站审计
├─ tests/                 # 浏览器 QA / 原生 WebView QA / 冒烟测试
├─ assets/                # 图标/启动图源文件
├─ docs/                  # 状态、自动更新审计、Windows 规划、数据来源、QA 与截图
├─ release/               # 本地发布产物（APK 被 git 忽略，正式版走 GitHub Releases）
├─ _research/             # 原始抓取缓存与构建中间产物（git 忽略，不进入 APK）
├─ .github/               # CI、源站审计、自动更新工作流与协作模板
└─ capacitor.config.ts    # Android 平台路径指向 platforms/android
```

---

## 数据口径与已知限制

- **数据来源分工**：舰船、枪炮、导弹、挂架、组件、飞控叶片与生命维持来自 **erkul.games 公共目录**（当前快照 `5.0.0-LIVE.13468618`，包含电力/冷却/信号等字段）；蓝图、任务、情报与旧版特殊变体来自 **Star Citizen Wiki API**（快照 `4.10.3-LIVE.13165946`）；UEX 物品分类/商品行情来自 **UEX API 2.0**；首页头图标题/视频与服务器状态来自 **RSI 官网**（首页 Slideshow 内容、`status.robertsspaceindustries.com/index.json`）；光灯节等四个节日图标来自 **Star Citizen Wiki** 媒体文件（`public/events/`）。v0.6 的蓝图制造台数据来自 Star Citizen Wiki API 的蓝图 `requirement_groups` 与输出物品记录；**维克洛图鉴**来自 **SeekND/Wikelo** 社区整理（当前 5.0，2026-12-21），其清单来源于游戏内合同与社区核对，不是 CIG 官方 API。**v0.6.2 的电力并联效率 / SCM-NAV 规则**参考 5.0 game data 与 Star Citizen Wiki API 的 `power.generation_segments`，以及 FleetYards 的 Loadout Stat Formulas；本机 `E:` 盘 LIVE 4.10.0 文件仅作只读版本核对，未修改，详见 [`docs/findings/power-network.md`](findings/power-network.md)。**v0.7.0 的贸易航线**来自 UEX API 2.0 的 `commodities_routes` / `terminals` / `commodities` 快照（2026-12-24）；**采矿装备**来自 UEX 物品类别与价格、Star Citizen Wiki API 的 `mining_laser` / `mining_modifier` 字段（2026-12-24），破岩公式为社区模型，详见 [`docs/findings/trade-routes.md`](findings/trade-routes.md) 与 [`docs/findings/mining.md`](findings/mining.md)。**v0.7.2 的首页数据**来自 RSI 官方 Release View 接口（路线图，6 小时缓存）与 Star Citizen Wiki API 的 `stats` 接口（众筹，6 小时缓存），详见 [`docs/findings/home-feeds.md`](findings/home-feeds.md)。**v0.7.1 的中文游戏数据**来自用户提供的 42Kit 双语 `global.ini` 与英文本 `global-en.ini`（下载自 <https://ini.42kit.com/both/global.ini> / `/orginal/global.ini`），仅作为中文界面名称/描述映射；覆盖与限制详见 [`docs/findings/chinese-localization.md`](findings/chinese-localization.md)。
- **旧版舰船**：当前共 291 条舰船记录，230 条已升级到 5.0，61 条为 erkul 5.0 未收录的旧 Wiki 变体（部分特殊版本/PYAM/Wikelo 等），标记为 `isStale`；配装台不提供，直接打开失效的配装链接会回退并显示说明。其中 **41 条维克洛特别版不再出现在普通百科**（39 条在售维克洛载具记录 + 2 条未列入当前 76 项清单的旧 IKTI 变体），剩余 20 条旧版变体仍在普通百科可见。新版本若删掉某艘船，也会自动转为旧数据。
- **维克洛图鉴（v0.6.1）**：只列 SeekND/Wikelo 当前在售条目（76 项 = 47 载具 + 24 装备 + 5 恩惠/货币）；17 条退役/下架装备兑换不列入。47 项载具中 39 项有独立维克洛变体记录，8 项较新的特别版暂无独立舰船资料，卡片标注“基础载具详情”并在弹层说明会打开基础型号。中文界面会按 42Kit global.ini 映射汉化可匹配的奖励名、任务名、配方与描述；English / 日本語保留英文原文。数据需要重新运行 `fetch_wikelo.py` + `build_wikelo.py` 才会更新，不参与 erkul 自动更新。另：本次清空了 47 条指向不存在本地文件的舰船缩略图引用（含 12 条旧版普通舰船和 35 条维克洛变体），避免 WebView 产生无意义 404。
- **自动更新范围**：自动更新只覆盖 erkul 的官网目录；蓝图/任务/UEX 不在此机制内，需要更新内置快照（发版或重新运行构建脚本）；UEX 行情本来就是实时请求。**贸易航线与采矿装备是构建时快照**（当前 2026-12-24），也不会随 erkul 自动更新；要刷新需重新运行对应的 fetch/build 脚本。更新后的新舰船/新物品没有内置图，会使用占位图；描述/制造商等元数据若旧数据里没有则显示源数据。
- **贸易航线（v0.7.0）**：只包含 UEX 的常见单程航线（7,730 条），不是全量组合；搜索使用有限束搜索，按货舱 / 预算模拟利润。不包含燃料、量子燃料、等待时间、海盗/扫描风险、货柜尺寸限制与采购价格；`仅安全区` 以排除 Pyro 定义，并未逐终端检查势力。
- **采矿求解（v0.7.0）**：只支持单激光头、最多 3 个模块槽与 1 个装置；17 款激光头 / 29 款模块 / 6 款装置是 UEX 类别快照；参考造价取最低购买价，Pitman 与 Clearcut / Deluge / Overrun 没有可查价格。不模拟多激光头、充能/热量过程、矿物收取、精炼、RS 信号对照、矿点/岩种分布与精炼厂；主动模块按短时效果直接计入，不等同于逐帧仿真。
- **自动更新应用**：直接解析 erkul 的 raw-deflate JSON 并在浏览器/WebView 中重建数据。依赖 `DecompressionStream("deflate-raw")`；Android 13（Xiaomi 13）已验证可用。失败时保留当前数据并显示原因；旧版 WebView 不支持时只能使用内置快照（手动恢复内置数据也可用）。
- **DPS 与配装计算（近似模型）**：
  - 枪炮：使用 erkul 动作数据计算 alpha / burst / sustained，支持单发、连发、burst、charged、beam 与多 fireAction 的排列；持续 DPS 使用回充（能量）或过热（实弹/charged）模型。当前 5.0 的 230 艘舰船原厂 DPS 与 erkul 的 `precomputed.dps.pilotBurst` 逐艘核对一致。
  - 驾驶位武器只计入操纵位/默认驾驶位挂点：排除 MannedTurret/TurretBase、远程遥控（有非驾驶座位）炮塔、PDC（M2C Swarm）、导弹/功能炮塔；A1 Spirit 的 `weapon_controller_pilot` 这类无座位挂点按 erkul 的默认逻辑算作驾驶位。
  - 电力：把武器、护盾、冷却器、雷达、引擎/飞控、生命维持、量子引擎分为供电族；武器按池大小/原始功耗取整；组件按 Online 流的 Power 消耗与 powerRanges 计算有效回盾、有效制冷、有效雷达辅助瞄准。SCM 下量子引擎待机，NAV 下量子引擎可分配供电、武器与护盾离线。每个已装组件有单独开关，拥有多个发生器/冷却器的家族还提供逐件开关；可换组件槽位可空置。断电 / 空置的组件不耗电、不产热、不产生 Online 信号，并立即参与自动重分配。护盾只让前 `shieldMaxItemCount` 个发生器参与供电（如 Hull B 只计前 2 个），其余显示未供电；这会影响栏内护盾 HP/回盾总数。
  - 并联动力：多台动力装置按 2 台 ×0.6、3 台 ×0.55、4 台及以上 ×0.5 计算；单台全额，全部关闭或空置时总供电 0。依据为 5.0 数据与 Star Citizen Wiki API：Asgard 2×20 → 24、Paladin 3×20 → 33 等；少数舰船（如 Scorpius Antares）的 API 数值与通用曲线不一致，未做特例，详见 [`docs/findings/power-network.md`](findings/power-network.md)。
  - 冷却：需求按 erkul 公式思路估算（各供电族的电力段 + 护盾/生命维持/雷达的供电段乘功率带），与冷却器有效制冷比较；没有完整的热容、热传导、武器热积累过程，数字用于配装比较而非逐帧还原。
  - 武器供电不足：DPS / 持续 / Alpha 统一按“已供电段 / 所需段”等比缩放；武器完全断电时为 0。警告会在状态面板显示。
  - 雷达：辅助瞄准按 `min + (max-min) * pips/units * powerBand(pips)` 计算，门限与曲线取 erkul Online 流；不同雷达的探测灵敏度字段已收录但尚未做完整信号探测模拟。
  - 信号：EM/IR 按 erkul 的供电信号贡献模型做了近似（功率源按总负载、武器按武器池比例、其他组件按当前 pips/units × 功率带，再乘装甲倍率；IR 再乘冷却比例）；CS 截面取车体 `crossSection` × 装甲 CS 倍率。未实现完整的热衰减、目标信号/探测判定、干扰/隐匿与 CS 的物理单位换算；雷达探测灵敏度以 erkul 的百分比显示，不换算成随供电变化的探测距离（辅助瞄准距离已逐段计算）。
  - 不包含：炮塔/队友武器（远程炮塔/PDC 已排除）、护盾抗性、穿透/偏转、距离衰减、目标抗性、导弹锁定/命中、完整热容、组件损伤/耐久、继电器/保险丝、电力节流与 SKD 模式。
- **换装兼容性**：枪炮/挂架/部件按硬点尺寸范围与 `requiredTags` 过滤。原厂枪可能比挂点标称尺寸小（如 Titan Renegade 的 VariPuck S4 装 S3 Broadsword），因此原厂枪尺寸会始终保留在可选项中；飞控使用端口专用叶片标签匹配叶片 `tags[]`。这些规则已对当前 230 艘 5.0 舰船逐项验证：原厂枪炮、挂架、部件与飞控均不缺失、原厂 DPS 对齐。
- **图片**：内置快照为大部分既有舰船准备了缩略图；5.0 新舰船（如新变体/新船）如果没有内置图，会使用统一矢量占位；详情头图仍优先使用内置图以保证离线可见。
- **自定义背景**：压缩后以 data URL 存入本机 localStorage；清除应用数据或卸载会丢失。
- **WebView 调试**：`capacitor.config.ts` 中 `webContentsDebuggingEnabled` 当前为 `true`，便于 QA 用 DevTools 检查；正式公开上架前建议改为 `false` 并重新构建。
- **真机与模拟器验证**：v0.7.2 release APK 已在 Android 16 模拟器与 Xiaomi 13（Android 13）真机上通过 WebView DevTools 验证：首页/统计条/资料库/UEX 入口/路线图/众筹 **29/29**、配装台回归 **18/18**、语言/档案/关于 **18/18**、配装管理/制造台/维克洛专项 **19/19**、配装电源开关专项 **12/12**、贸易航线/采矿求解专项 **12/12**、中文游戏数据专项 **7/7**，均为 0 个 JS 异常、0 条网络错误日志。首页 QA 包含 `CapacitorHttp` 直连官方 Status 探针、清缓存后的官网头图/状态实时拉取、UEX/Wiki 计数实时拉取、路线图/众筹新缓存实时拉取、数据概览条位置与过渡、节日倒计时、今日舰船交互以及「图鉴 → 资料库 → 今日 UEX 物品图鉴」路径。语言/档案 QA 覆盖四种语言切换与持久化、中/英/日/繁界面、关于区版本与 GitHub 链接、舰长名与预设头像保存及重启恢复；新专项在最终 v0.7.2 版本上验证了贸易航线过滤/回环/最多站点、采矿 152,100 aUEC 默认配置、28k 目标、主动模块与距离超限，以及方案命名保存、购物清单、`SP1:` 分享码导入、制造台 Q500→Q1000 的 195.0 DPS、Q625 加权品质与蓝图选择器、维克洛图鉴 76 条/47 个载具入口与基础型号回退、SCM/NAV 和 2 台动力并联 ×0.6（24 段）。自动更新卡片显示“当前已是最新数据（erkul 5.0.0-LIVE.13468618）”与自动检查落盘仍以 v0.3.0 真机测试为证（v0.7.0 未改动该模块；v0.7.2 浏览器回归中该外部更新仍未在 60 秒内完成，前 51 项通过）。模拟器首次统计条检查因 Wi-Fi 未连接缺 UEX 交易商品数，执行 `adb shell cmd wifi connect-network AndroidWifi open` 后 29/29；详见 [`docs/QA.md`](QA.md)。
- **实时数据**：UEX API 需要联网；若网络不可达，App 会显示明确错误与重试按钮，不会回退到过期价格。
- **官网头图、服务器状态与自动计数（CORS）**：RSI 官网页面和 Status 接口不返回 CORS 头，UEX 物品页也只允许同源；Android 通过 Capacitor 原生 HTTP 直连（Xiaomi 13 实测包含 `CapacitorHttp` 直接读取 status 与自动计数），`npm run dev` 的浏览器预览走 Vite 同源代理，静态 Web 生产构建走 AllOrigins 公共中转兜底；中转不可用时保留 M60 视频、状态错误/缓存与内置计数。官方头图每次进入首页检查，内容 URL 不变时只请求小体积首页壳；状态每 5 分钟刷新；首页计数每 4 小时后台刷新，来源失败时保留缓存/内置数量。
- **自动计数与明细**：首页统计里的舰船数随 erkul 自动更新；UEX 物品/交易商品数量来自 UEX 网站/API 当前总量，制造蓝图数量来自 Star Citizen Wiki 的 `meta.total`，因此可能高于随包 UEX/蓝图明细数（例如 UEX 物品当前总量 7,938，随包明细 7,813）。UEX 物品完整清单与蓝图清单的自动增量更新不在本次范围，仍是随包快照。
- **节日日期**：四个节日卡按本机日期计算倒计时；光灯节 2956 使用 RSI 社区活动页的 12 月 11 日—1 月 12 日，其余 2027 年日期为社区预估（界面注明），后续年份按历年日期推算，需以 RSI 官方公告为准。
- **多语言**：简体中文为源文；繁體中文由 `opencc-js` 在运行时做 s2twp 转换（包括数据标签与长描述）；English / 日本語 使用随包翻译字典，覆盖导航、按钮、设置、错误提示、船体/部件标签、UEX 分类、配装管理、制造台属性与提示等。**简体 / 繁體中文**还使用 42Kit `global.ini` 映射显示游戏名称、任务、蓝图、矿石与地点（覆盖见 `docs/findings/chinese-localization.md`）；English / 日本語 下游戏数据保持英文原文（包括舰船长描述、任务描述与维克洛奖励名），不做逐句日译。语言选项名称保持各语言原文，不参与翻译。
- **本地舰长档案**：名字与头像只存本机 `starport.profile.v1`，清除应用数据/卸载会丢失；头像上传会裁成 256×256 再保存，名字上限 24 个字符；默认名按当前语言显示（舰长 / Captain / 艦長）。
- **配装方案 / 分享 / 购物清单**：方案只保存在本机 `starport.loadouts.v1`（最多 30 套，按配置去重），卸载/清数据会丢失；`SP1:` 分享码是 Base64URL 编码的 JSON（未加密，不含账号信息），导入时会逐项做舰船兼容性校验，不兼容项回退原厂。购物清单是逐项差集，不包含 UEX 价格、库存与多站采购路线。保存时使用当前输入的方案名；名称为空时回退为「舰船名 · 爆发 DPS」。
- **蓝图制造台（估算）**：蓝图/物品品质曲线快照为 Wiki API 的 `4.10.3-LIVE.13165946`。3 张含可选组合槽（ASPECTS）的 Aztalan 护腿暂不支持品质模拟；电源段数（additive pips）因 API 未提供增减量而只显示说明；护甲减伤与量子燃料消耗暂未映射基础值。Q500 归一化、多槽位因子相乘、混装加权平均、同属性以对应槽位曲线的模型参考社区数据拆解（详见 `docs/DATA_SOURCES.md`）；「成品综合品质」是按材料消耗量加权的估算，不等于游戏内可保证的统一 Q 值，最终以游戏内制造机为准。数据更新只覆盖 erkul 的舰船/装备，不会自动更新蓝图品质快照。
- **GitHub 地址**：软件目前对应公开仓库 `https://github.com/Flanchan-Tech/Starport`；设置里的 GitHub 条目指向该仓库（`src/lib/about.ts` 的 `APP_GITHUB_URL`）；版本显示来自 `APP_VERSION`。
- **字体**：`Chakra Petch`（SIL Open Font License 1.1）；中文、日文使用系统字体栈（HarmonyOS Sans / MiSans / Noto Sans SC / Noto Sans JP / 微软雅黑等）。
- **设计工作台提示**：v0.6 新增的配装工具条 / 方案弹层与 `/craft` 制造台、v0.6.1 的维克洛图鉴（普通模式与维克洛模式）、v0.6.2 的电力分配面板（SCM/NAV、系统与单件开关、空置组件、动力源）、v0.7.0 的贸易航线与采矿激光求解、v0.7.1 的中文游戏数据、v0.7.2 的首页路线图/众筹里程碑在 390×844、375×667、430×932 三种尺寸、English / 日本語 / 繁體中文下用无头浏览器做了页面宽度扫描，无横向溢出；`/settings`、`/me`、`/`、`/codex`、`/uex` 继续通过既有检查。`/calculator` 与 `/settings` 仍有既有的一批 10px 微型说明字（如配装行说明、英文色卡名）与制造台沿用的 `.tag` 10px 标签，未在本次改动中重做。

---

## 扩展方向（摘要）

在当前 Android 版本中已经加入了 3 项低门槛扩展：**全库搜索、贸易行情、本地机库/配装方案**；v0.3 加入了 **船况模拟** 与 **erkul 自动数据更新**；v0.4 加入了**官网头图自动跟随、活动日程、官方服务器状态、资料库/UEX 入口重组**；v0.5 加入了 **四种界面语言、可编辑舰长名与头像、软件版本/GitHub 关于条目**；v0.6 加入了 **配装方案管理/分享码/购物清单** 与 **蓝图制造台（原料品质 → 成品属性）**；v0.6.1 加入了 **维克洛 Emporium 专用图鉴（76 项在售兑换、载具详情直达，普通图鉴移除维克洛特别版）**；v0.6.2 加入了 **SCM/NAV 模式、系统与组件开关、空置组件、动力装置并联效率**；v0.7.0 加入了 **UEX 多站/回环贸易航线** 与 **采矿激光求解（破岩曲线/自动配装）**；v0.7.1 加入了 **任务/蓝图/矿石/地点等中文游戏数据映射**；v0.7.2 加入了 **首页开发路线图** 与 **众筹里程碑**。更多适合下一步的功能见 [`docs/ROADMAP.md`](ROADMAP.md)，包括：

- CCU 升级链与机库资产表（带价格提醒）
- 挖矿/精炼收益计算、矿点信号图谱与精炼厂
- 舰船对比、社区 Fit 码兼容与更多分享格式
- 补丁/版本倒计时、舰队周免费试飞与活动提醒推送
- Windows 端：汉化注入、游戏设置编辑器、`game.log` 轨迹回放、桌面悬浮窗。

## 质量验证

- `tests/smoke.mjs`：无头 Edge 覆盖首页、搜索、筛选收藏、详情、配装换装、保存/载入、UEX 实时价格、任务/蓝图弹层、行情实时终端、主题切换/持久化/自定义背景、404 等流程，0 个页面错误。
- `tests/qa-profile-i18n.mjs`：v0.5 语言/档案/关于专项 **33 项断言，33/33 通过**、0 个控制台错误。覆盖语言四选项、English / 繁體中文 / 日本語 切换与刷新持久化、页面标题与 `<html lang>`、关于区软件版本 v0.7.2 与 GitHub 链接、English 下 `/ships`、`/calculator`、`/me` 的正文与 `placeholder/aria-label/title/alt` 均无未翻译中文（语言选项的母语名称除外）、返回简体、舰长名/预设头像保存与刷新恢复、本机图片上传裁成 256×256 后持久化、用户自定义名字不被翻译、English 档案编辑器本地化。结果见 [`docs/qa/profile-i18n-results.json`](qa/profile-i18n-results.json)。
- `tests/qa-home-v04.mjs`：v0.5 首页/资料库/UEX 共 **35 项断言，35/35 通过**、0 个控制台错误。覆盖数据概览条回到主图下沿并压住过渡、四格计数、计数从模拟 UEX/Wiki 来源自动刷新并写入缓存、首页六段顺序、移除桌面端重复块、官方路线图 LIVE/下一版本/特性、众筹总额/里程碑/支持者、移除航行终端、官网标题/视频实时读取、模拟官网内容 URL 改变后标题/视频自动跟随、今日舰船换一艘/收藏/配装跳转、四张节日卡（含进行中/未开始倒计时方向）、官方状态三系统与故障变体、图鉴→资料库→UEX 入口。结果见 [`docs/qa/home-v04-results.json`](qa/home-v04-results.json)。
- `tests/qa-home-feeds-v072.mjs`：v0.7.2 首页路线图 / 众筹里程碑专项 **11 项断言，11/11 通过**、0 个 JS 错误。用固定 API fixture 验证路线图 LIVE / 下一版本 / 特性 / Roundup 链接、众筹总额 / $100M 里程碑 / 进度 / 日变化、离线缓存、English / 日本語 文案、失败占位与 `Me` 页保留桌面端预告；结果见 [`docs/qa/home-feeds-v072-results.json`](qa/home-feeds-v072-results.json)。
- `tests/qa-calculator.mjs`：v0.5 回归 **52/52 通过**、0 个控制台错误：5.0 原厂数值（含 Avenger 与截图逐项一致）、船况面板与冷却余量、EM/IR/CS 信号与雷达探测灵敏度、雷达逐段供电、雷达/武器手动供电、自动分配、部件/挂架/导弹/枪炮换装、保存格式含电力、重新载入后状态恢复、还原原厂、旧版舰船回退、Hull B 护盾上限、数据更新设置卡与手动检查。v0.7.2 最后重跑时外部数据更新检查未在超时内完成（erkul 目录下载缓慢/第三方源波动），前 51 项通过，最后一步检查更新等待超时；结果文件仍是较早的完整 52/52 记录。
- `tests/qa-loadout-v06.mjs`：v0.6 配装管理/分享/购物清单专项 **17 项断言，17/17 通过**、0 个控制台错误。覆盖工具栏、盾换装、购物清单差集、命名保存、我的方案与删除、重置后载入、`SP1:` 分享码生成与跨舰船导入、无效码提示，以及 English 下分享字段的 `aria-label`/placeholder 翻译。结果见 [`docs/qa/loadout-v06-results.json`](qa/loadout-v06-results.json)。
- `tests/qa-craft-v06.mjs`：v0.6 蓝图制造台专项 **21 项断言，21/21 通过**、0 个控制台错误。覆盖 P4-AR Q500 基准（162.0 DPS）、Q1000（195.0 DPS / 12.9 伤害 / 907 RPM / 两个后坐力槽位相乘）、单槽 Q1000 时整体加权 Q625、批量材料 ×3、Q500 非对称曲线归一化、护甲/船载武器基础值、最低品质门槛（Clearcut Q800）、电源段数提示、组合槽位说明、蓝图选择器搜索与 English 无未翻译中文。结果见 [`docs/qa/craft-v06-results.json`](qa/craft-v06-results.json)。
- `tests/qa-wikelo-v061.mjs`：v0.6.1 维克洛图鉴专项 **21 项断言，21/21 通过**、0 个控制台错误。覆盖普通百科 250 艘/维克洛 76 项、普通图鉴无维克洛结果、76 条在售兑换、分类 47 载具/11 武器/10 护甲/3 装备/5 恩惠、47 个载具详情入口（8 个基础回退 + 39 个独立变体）、`Kopion` 配方搜索、基础型号与独立变体直达、兑换详情、空态与清除筛选、English 无未翻译中文；三档宽度与 EN/JA/繁中无横向溢出。结果见 [`docs/qa/wikelo-v061-results.json`](qa/wikelo-v061-results.json)。
- `tests/qa-loadout-v062.mjs`：v0.6.2 配装电力专项 **26 项断言，26/26 通过**、0 个控制台错误。覆盖 Asgard 双发生器并联 ×0.6（24 段）、关掉一台变 20 段、全部关闭时无供电警告；武器 / 护盾 / 冷却器 / 生命维持开关、双护盾单件开关、SCM/NAV 切换（NAV 下武器/护盾离线、量子在线、无武器欠压提示）、组件空置与替换、保存与 `SP1:` 分享码往返恢复 NAV/开关/空槽，以及 English 无未翻译中文。结果见 [`docs/qa/loadout-v062-results.json`](qa/loadout-v062-results.json)。
- `tests/qa-trade-mining-v070.mjs`：v0.7.0 贸易航线 / 采矿求解专项 **35 项断言，35/35 通过**、0 个控制台错误。覆盖默认安全 3 站回环航线、安全区开关放行 Pyro、Pyro 起点空态、Stanton 恢复、单程/最多 2 站、复制路线；采矿 17/29/6 计数、默认 152,100 aUEC / 24.5% / ×0.83、曲线、求解器、28k 目标应用、主动模块、最大质量排序、关闭装置、Helix II 三个模块槽、50m 超程；English 无未翻译中文、375/430 无横向溢出。结果见 [`docs/qa/trade-mining-v070-results.json`](qa/trade-mining-v070-results.json)。
- `tests/qa-game-zh-v071.mjs`：v0.7.1 中文游戏数据专项 **29 项断言，29/29 通过**、0 个控制台错误。覆盖映射覆盖率、任务标题/描述/地点、蓝图名称与类别、占位蓝图、矿石商品、舰船购买地点、中文与繁體搜索、English/日本語保持原文、动态语言切换，以及 375/430 宽度无横向溢出。结果见 [`docs/qa/game-zh-v071-results.json`](qa/game-zh-v071-results.json)。
- `tests/webview-cdp-home.mjs`：通过 WebView DevTools 验证安装后的 v0.7.2 release APK 首页、统计条、路线图、众筹与图鉴链路；Android 16 模拟器与 Xiaomi 13（Android 13）真机各 **29/29** 通过、0 个 JS 异常、0 条网络错误日志。结果见 [`docs/qa/native-home-results.json`](qa/native-home-results.json) 与 [`docs/qa/native-home-results-phone.json`](qa/native-home-results-phone.json)。
- `tests/webview-cdp-profile.mjs`：同一 v0.7.2 APK 的语言/档案/关于原生 QA；Android 16 模拟器和 Xiaomi 13 真机各 **18/18** 通过、0 个 JS 异常、0 条网络错误日志。结果见 [`docs/qa/native-profile-results.json`](qa/native-profile-results.json) 与 [`docs/qa/native-profile-results-phone.json`](qa/native-profile-results-phone.json)。
- `tests/webview-cdp-calculator.mjs`：同一 v0.7.2 release APK 在 Android 16 模拟器和 Xiaomi 13 真机各 **18/18** 通过、0 个 JS 异常、0 条网络错误日志。结果见 [`docs/qa/native-calculator-results.json`](qa/native-calculator-results.json) 与 [`docs/qa/native-calculator-results-phone.json`](qa/native-calculator-results-phone.json)，真机截图见 `docs/screenshots/*-phone.png`。
- `tests/webview-cdp-v06.mjs`：同一 v0.7.2 APK 的配装方案/分享/购物清单、制造台与维克洛图鉴原生专项；Android 16 模拟器和 Xiaomi 13 真机各 **19/19** 通过、0 个 JS 异常、0 条网络错误日志。结果见 [`docs/qa/native-v06-results.json`](qa/native-v06-results.json) 与 [`docs/qa/native-v06-results-phone.json`](qa/native-v06-results-phone.json)。
- `tests/webview-cdp-loadout-v062.mjs`：同一 v0.7.2 APK 的配装电力原生专项；Android 16 模拟器和 Xiaomi 13 真机各 **12/12** 通过、0 个 JS 异常、0 条网络错误日志。覆盖 Asgard 双动力 24 段与单台 20 段、武器/护盾开关、组件空置、重置恢复、NAV 模式量子在线与武器/护盾离线。结果见 [`docs/qa/native-loadout-v062-results.json`](qa/native-loadout-v062-results.json) 与 [`docs/qa/native-loadout-v062-results-phone.json`](qa/native-loadout-v062-results-phone.json)。
- `tests/webview-cdp-trade-mining-v070.mjs`：同一 v0.7.2 APK 的贸易航线 / 采矿求解原生专项；Android 16 模拟器与 Xiaomi 13 真机各 **12/12** 通过、0 个 JS 异常、0 条网络错误日志。覆盖原生贸易默认航线、安全区开关、最多 2 站、采矿默认 152,100 aUEC、28k 目标、求解器应用、主动模块与 50m 超程。结果见 [`docs/qa/native-trade-mining-v070-results.json`](qa/native-trade-mining-v070-results.json) 与 [`docs/qa/native-trade-mining-v070-results-phone.json`](qa/native-trade-mining-v070-results-phone.json)。
- `tests/webview-cdp-game-zh-v071.mjs`：同一 v0.7.2 APK 的中文游戏数据原生专项；Android 16 模拟器与 Xiaomi 13 真机各 **7/7** 通过、0 个 JS 异常、0 条网络错误日志。覆盖蓝图/任务/贸易地点/舰船购买地点/中文搜索与 English 动态切换。结果见 [`docs/qa/native-game-zh-v071-results.json`](qa/native-game-zh-v071-results.json) 与 [`docs/qa/native-game-zh-v071-results-phone.json`](qa/native-game-zh-v071-results-phone.json)。
- 自动更新机制的验证：使用当前 erkul 5.0 目录实际抓取一遍，运行时构建器与构建时 Python 输出在舰船数（291/230/61）、枪炮/导弹/挂架/组件数量、230 艘舰船的原厂 DPS、Hull B、F7A 等样例上完全一致；IndexedDB 写入→重启读取→应用→恢复内置数据链路在浏览器验证；v0.3.0 真机确认从 WebView 访问 erkul CDN 并显示最新状态。v0.7.2 未改动自动更新模块；该外部更新在本次最终浏览器回归中仍未在 60 秒内完成，前 51 项通过、检查更新等待超时。
- 记录见 [`docs/QA.md`](QA.md)。

## 功能对标与数据参考（v0.6–v0.7.2）

- **星舷 Starboard**（[发布仓库](https://github.com/CuteSharkBee/Starboard---StarCitizen-Toolbox-Release)）的「模拟改装工作台」「蓝图制造模拟器」「维克洛 Emporium 图鉴」以及「贸易航线 / 采矿激光求解器」用作功能对标。本项目的界面、交互与实现为独立编写，只参考其公开 README、公开截图与社区数据说明，未使用其程序代码。
- 已对标并落地：配装方案命名/本地多方案、分享码导入导出、原厂差集购物清单、还原原厂、舰船百科入口；SCM/NAV 切换、系统与单件开关、空置组件、动力装置并联效率（2 台 ×0.6）；**贸易航线的多站/回环搜索、货舱/预算约束、安全区/自动装货/库存过滤、利润与每 Gm 指标、路线复制**；**采矿激光求解器的目标岩石、手动配装、破岩曲线、主动模块/装置开关、排序与最优方案回填**；蓝图制造台的槽位品质、最低品质门槛、统一品质预设、批量材料/耗时、属性倍率/区间、基础值展示与批量材料清单；维克洛商店全系在售兑换检索、分类与载具详情直达。维克洛清单采用公开的 [SeekND/Wikelo](https://github.com/SeekND/Wikelo) 数据（5.0，2026-12-21），而非复刻 Starboard 的提取程序。
- 尚未对标/仍需补齐：载人炮塔与队友武器、同类型同尺寸挂点一键同步、含价格与多站路线的采购、护甲核心部位/抗性全量展示；电力模型的组件损伤/耐久、继电器/保险丝、电力节流、完整热容与武器电容曲线；采矿的 RS 信号对照表、矿物分布（按矿种）、地点/岩种分布、精炼厂、多激光头与多船员开采；贸易的燃料/时间/风险与自动更新；制造台的组合槽位（ASPECTS）、电源段数（Additive pips）精确数值、全部属性的基础值映射，以及采矿/精炼到蓝图物料的完整链路。维克洛图鉴方面：8 条新版特别版没有独立舰船资料（详情回退基础型号）、2 条旧 IKTI 变体不在当前 76 项清单内、只列 5.0 在售条目，中文界面按 42Kit global.ini 映射名称与描述、English/日本語保持英文；不具备 Starboard 的退役条目视图。
- 品质规则参考：[Fleetyards 制造数据拆解](https://github.com/fleetyards/fleetyards/blob/ef681e8767955a6787c659f4cd0fc40bb6b66721/docs/findings/sc-data-crafting-and-contracts.md)、[SC Blueprint Finder 品质计算器](https://scblueprintfinder.duckdns.org/) 与 [RSI 官方 Crafting Gameplay Guide](https://robertsspaceindustries.com/en/comm-link/transmission/19652-Crafting-Gameplay-Guide)。这些是社区/官方说明，不是 CIG 对玩家工具的公式授权；实际结果以游戏内制造机为准。

## License / Credits

- 代码与原创内容：本项目原创代码、文档与其他原创内容采用 [Creative Commons Attribution-NonCommercial 4.0 International（CC BY-NC 4.0）](../LICENSE) 许可；可在署名、注明修改、非商业用途的前提下分享与改编。完整法律文本见 [`LICENSE`](../LICENSE)。
- 数据与素材：erkul.games 公共目录、Star Citizen Wiki API、UEX Corp、Roberts Space Industries 官网头图与媒体、Star Citizen Wiki 节日活动图（`Luminalia_Celebration_Logo.jpg`、`LNY_Envelopes_012021.jpg`、`Ilw-2953-logo.png`、`Foundation_Festival_-_Fleet_with_FF_Skins_flying_fast.jpg`）；维克洛兑换清单来自 [SeekND/Wikelo](https://github.com/SeekND/Wikelo)（游戏数据引用，上游 README 未附独立许可证文件）；Star Citizen 相关名称、舰船、图片、视频版权归 Cloud Imperium Games / RSI 所有；中文游戏名称/描述映射来自用户提供的 42Kit 双语 `global.ini`（<https://ini.42kit.com/both/global.ini>），非官方社区汉化数据。
- 字体：Chakra Petch（Cadson Demak，SIL OFL 1.1）。
- 繁简转换：OpenCC / opencc-js（MIT，许可证全文见 [`docs/THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)）；日本語/English 界面的翻译初稿由 MyMemory Translation API 生成，并经开发期术语覆盖与人工校对；中文游戏专有名词按 42Kit 社区译名显示，English / 日本語保留官方英文名。
- 本项目为非官方粉丝项目，不代表 CIG / RSI。
