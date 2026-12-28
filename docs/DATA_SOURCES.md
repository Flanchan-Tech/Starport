# 数据来源与刷新说明

内置数据生成日：2026-12-21（erkul 目录生成时间）；运行时自动更新以 erkul 当前 LIVE 清单为准。

v0.3 起，App 的「舰船 / 枪炮 / 导弹 / 挂架 / 舰船组件 / 飞控叶片 / 生命维持」来自 **erkul.games 公共目录**；蓝图、任务、情报与旧版特殊舰船元数据仍来自 **Star Citizen Wiki API**；UEX 物品与行情来自 **UEX API 2.0**。构建时数据输出到 `src/datasets/`，通过 Vite 的 `?raw` 导入同步打包；运行时自动更新从 erkul CDN 直接构建同一结构，保存在本机 IndexedDB。

v0.4 在首页新增三类运行时数据：RSI 官网首页 Slideshow 的标题/视频/海报、RSI 官方 Status 的服务器状态、以及本地计算的四个 UEE 节日倒计时。v0.4.1 恢复主图下沿的统计条，并为统计条增加独立自动刷新：UEX 物品总量（UEX 网站）、交易商品数量（UEX API）、制造蓝图数量（Wiki API）；舰船数继续跟随 erkul 数据更新。节日图标与 2027 年预估日期见下方「首页动态数据 / 服务器状态 / 节日（v0.4）」。RSI 两个官方接口和 UEX 物品页不返回（或只允许同源）CORS，App 根据运行环境分别走 Capacitor 原生 HTTP、Vite 开发代理或公共中转，详见第 5 节。

v0.6.1 新增维克洛 Emporium 专用图鉴，数据来自社区维护的 SeekND/Wikelo（当前 5.0，更新于 2026-12-21），为随包快照、不参与 erkul 自动更新；该来源不含授权声明，按游戏数据引用，详见第 8 节。

## 1. 来源总表

| 数据 | 来源 | 接口 / 页面 | 当前内置 |
| --- | --- | --- | --- |
| 舰船（5.0） | erkul.games 公共目录 | `https://cdn.erkul.games/LIVE/catalog.bin` → `groups` → `ships/groundvehicles` blobs | 230 条（201 艘舰船 + 29 辆地面载具） |
| 旧版特殊舰船 | Star Citizen Wiki API | `GET https://api.star-citizen.wiki/api/vehicles?limit=50&page=N` | 61 条（`isStale`，不参与 5.0 配装）；其中 41 条维克洛特别版移入维克洛图鉴，普通百科展示其余 20 条 |
| 维克洛 Emporium 兑换 | SeekND/Wikelo 社区数据 | `GET https://raw.githubusercontent.com/SeekND/Wikelo/main/data/wikelo_data.json` | 当前 5.0、2026-12-21：76 项在售（47 载具、24 装备、5 恩惠/货币）；17 条退役/下架装备不列入 |
| 舰载枪炮 | erkul.games 公共目录 | `families.weapons` | 140（`WeaponGun/Gun`） |
| 导弹 | erkul.games 公共目录 | `families.missiles` | 61（Missile / Torpedo / GroundVehicleMissile） |
| 导弹挂架 | erkul.games 公共目录 | `families.missileracks` | 123（`MissileRack`） |
| 舰船组件 | erkul.games 公共目录 | `families.shields` / `powerplants` / `coolers` / `quantumdrives` / `radars` / `blades`；生命维持从舰船槽位采集 | 65 护盾 + 81 动力 + 76 冷却 + 57 量子 + 63 雷达 + 95 飞控 + 7 生命维持 = 444 |
| 制造商 | erkul.games 公共目录 | `families.manufacturers` | 154 条（用于物品/舰船名称、中文映射） |
| 蓝图 | Star Citizen Wiki API | `GET /api/blueprints?limit=50&page=N` | 1,634 |
| 任务 | Star Citizen Wiki API | `GET /api/missions?limit=50&page=N` | 1,829 → 过滤开发期占位文本后 717 |
| 情报 | Star Citizen Wiki API | `GET /api/comm-links?limit=4` | 4 条（首页展示） |
| UEX 分类 | UEX API 2.0 | `GET https://uexcorp.space/api/2.0/categories` | 66 个物品分类 |
| UEX 物品 | UEX API 2.0 | `GET /api/2.0/items?id_category={id}`（逐分类） | 7,813 件 |
| 商品 | UEX API 2.0 | `GET /api/2.0/commodities` | 209 种 |
| 物品终端价（实时） | UEX API 2.0 | `GET /api/2.0/items_prices?id_item={id}` | 运行时请求 |
| 商品终端行情（实时） | UEX API 2.0 | `GET /api/2.0/commodities_prices?id_commodity={id}` | 运行时请求 |
| 游戏版本（实时） | UEX API 2.0 | `GET /api/2.0/game_versions` | 首页显示 Live 版本 |
| 首页头图标题/视频/海报 | RSI 官网 | `GET https://robertsspaceindustries.com/en/` → 解析 `data-platform-client-props` 的 `routerParams.props.content.htmlUrl` → 解析其 `g-platform-client-component` 中 `Slideshow` 首屏 `heading` / `video` / `image` | 运行时自动跟随；兜底为 Origin M60（`ru4dv2toy97au/mp4_1280.mp4` + 本地 `/wallpapers/m60.jpg`） |
| 官方服务器状态 | RSI Status | `GET https://status.robertsspaceindustries.com/index.json` | 运行时每 5 分钟刷新；`summaryStatus` + `Platform` / `Persistent Universe` / `Arena Commander` 三系统 |
| 首页统计：UEX 物品总量 | UEX 网站 | `GET https://uexcorp.space/items/home` → 解析页面中的 `Listing N items` | 运行时每 4 小时刷新；当前源总量 7,938（内置明细 7,813） |
| 首页统计：交易商品 | UEX API 2.0 | `GET https://uexcorp.space/api/2.0/commodities` → `data.length` | 运行时；当前 209 |
| 首页统计：制造蓝图 | Star Citizen Wiki API | `GET https://api.star-citizen.wiki/api/blueprints?limit=1` → `meta.total` | 运行时；当前 1,634 |
| 节日日期 | RSI Community Hub / 社区活动日历 | 光灯节 2956：RSI Community Hub 活动页「December 11 to January 12」；2027 火红节/舰队周/奠基节为社区日历预估 | 静态记录于 `src/lib/events.ts`（按月/日循环），界面标注预估 |
| 节日图标 | Star Citizen Wiki 媒体 | `Luminalia_Celebration_Logo.jpg`、`LNY_Envelopes_012021.jpg`、`Ilw-2953-logo.png`、`Foundation_Festival_-_Fleet_with_FF_Skins_flying_fast.jpg` | 下载为 `public/events/luminalia.webp` / `red-festival.webp` / `invictus.webp` / `foundation.webp` |
| 舰船缩略图 | Star Citizen Wiki / Star Citizen Tools 图片 CDN | 由 Wiki API 的 `images[].thumbnail_url` 给出 | 既有舰船内置到 `public/ships/{uuid}.webp`；5.0 新船无图时用占位图 |
| 官方情报链接 | RSI | 由 Wiki API `comm-links.rsi_url` 给出 | 首页外链 |
| RSI 开发路线图（v0.7.2） | RSI 官网 | `GET https://robertsspaceindustries.com/api/roadmap/v1/boards/1` | 首页 LIVE / 下一版本 / 特性摘要；6 小时本地缓存，约 866 KB 原始看板 |
| 众筹里程碑（v0.7.2） | Star Citizen Wiki API | `GET https://api.star-citizen.wiki/api/stats?limit=2` | 首页累计众筹 / 支持者 / 较上次变化；6 小时本地缓存 |
| 中文游戏数据（v0.7.1） | 42Kit 社区汉化 | <https://ini.42kit.com/both/global.ini>（用户提供的 `global.ini`，对照 `/orginal/global.ini`） | 8,653 个英文→中文条目；仅中文界面使用，详见第 12 节 |

> 所有公共接口均为只读 GET；UEX API 文档：<https://uexcorp.space/api/documentation>；Star Citizen Wiki API 文档：<https://api.star-citizen.wiki/developers>；erkul 公共目录：<https://erkul.games>。
> RSI 官网头图、服务器状态与媒体版权归 Cloud Imperium Games / RSI；节日活动图来自 Star Citizen Wiki 媒体库。本应用仅作非商业粉丝展示，并保留来源/官方链接。

## 2. 字段口径

### 舰船
- **身份**：`id` 取 erkul `ref`；`name` 优先沿用旧百科中的显示名，新船使用 `i18n.name` 去掉厂商前缀后的名字。旧 Wiki 中 61 条未在 erkul 5.0 出现的变体保留原记录并标记 `isStale`。
- **百科元数据**：`manufacturerZh` / `careerZh` / `roleZh` 优先沿用旧舰船的中文映射；新出现且没有映射的值退回英文/源数据。`description`/`descriptionEn` 新船取 erkul `i18n.description`，旧船保留原简介。`msrp`/`pricesBuy`/`pricesRent`/`image`/`gallery` 等旧百科字段也保留。
- **飞行与规格**：`precomputed.flight` 给出 SCM/极速/俯仰/偏航/滚转；有可换飞控时再用飞控叶片的 `flight` 覆盖飞行性能。`precomputed.hp.total`、`precomputed.cargo`、`vehicle.totalMass`、`precomputed.fuel.quantumCapacity` 分别映射为船体 HP、货舱、质量、量子燃料。
- **枪炮挂点**：读取舰船顶层槽位与 `vehicle.hardpoints`。驾驶位判定近似 erkul 操作位逻辑：
  - 排除 `TurretBase` / `MannedTurret`（人工炮塔），排除 `PDCTurret`（M2C Swarm 点防御）、`MissileTurret`、`Utility`；
  - `control.pilot === true` 的挂点计入（即使挂有驾驶座位）；
  - 没有 `control.seats` 的挂点默认算驾驶位（如 A1 Spirit 的 `weapon_controller_pilot` 挂点）；
  - 有非驾驶座位且 `pilot !== true` 的遥控炮塔不计入。
  - 一个挂点若在当前炮塔下带多个子枪（如 F7A Hornet Mk II 的 Canard/Ball Turret、A1 的球型炮塔、Freelancer 的双联炮座），每个子枪单独生成一行，原厂 DPS 才能与 erkul 一致。
  - 每个硬点记录 `minSize/maxSize`（直接挂载 `WeaponGun` 的硬点范围 + 当前炮座的枪口范围 + 原厂枪尺寸），并记录挂点/炮座/原厂枪的 `availableTags`，用于兼容过滤。这样既保留了 S1–S2、S3–S4 这类多尺寸挂点，也保留了“S4 炮座装 S3 原厂枪”（如 Avenger Titan Renegade）的原厂合法性。
  - 原厂 `stockGunId` 来自炮塔子项；枪名、枪座名取 erkul `i18n.name`。
- **导弹挂架**：顶层 `MissileLauncher/MissileRack`。按挂架子槽位生成 `slots`，记录原厂导弹；挂点 `availableTags` 含挂点标签与挂架 `requiredTags`。若 erkul 的挂架子槽位缺失，按“当前舰船原厂导弹平均伤害最接近”的规则补一个同尺寸导弹，避免初始总伤失真。
- **可换组件槽位**：顶层 `Shield` / `PowerPlant` / `Cooler` / `QuantumDrive` / `Radar` / `FlightController` / `LifeSupportGenerator`。`FlightController` 只保留可换且带叶片标签的槽位；飞控候选按端口 `requiredTags/portTags` 匹配叶片 `tags[]`，避免跨舰船叶片混入。`editable` 由顶层槽位 `kind === "swappable"` 决定；生命维持不开放更换。
- **护盾供电上限**：`vehicle.powerPools` 中 `Dynamic/Shield` 的 `maxItemCount` 映射为 `shieldMaxItemCount`；配装台的电力模拟只会让前 N 个护盾发生器参与供电（未安装/未供电的槽位显示 `0/x 电`）。舰船的百科 `shieldHp`/`shieldRegen` 仍是全部原厂护盾的静态合计。
- **供电池**：`Fixed/WeaponGun` 的 `poolSize` 映射为 `weaponPoolSize`。
- **装甲信号倍率与截面**：从舰船槽位中 `category === "Armor"` 的装甲物品读取 `signalElectromagnetic` / `signalInfrared` / `signalCrossSection`，存入 `armorSignals`；`vehicle.crossSection.x/y/z` 存入 `crossSection`（未乘装甲）。配装台的信号近似计算见下方「信号特征计算」。
- **原厂 DPS 参考**：`weaponry.pilotDps` 是原厂驾驶位枪炮的爆发 DPS 之和；用于配装台「对比原厂」。在 5.0 数据上已与 erkul `precomputed.dps.pilotBurst` 对全部 230 艘舰船逐项核对一致。

### 枪炮
- 武器行为来自 `weapon.fireActions` 与 `weapon.ammo` / `weapon.regen` / `weapon.connection.heat`。
- `alpha`：单次齐射总伤害（ammo.damage 合计 × pelletCount × damageMultiplier × charged 的 maxChargeDamageMultiplier）。
- `burstDps`：alpha × 有效射速。射速按 **erkul 的 qn/Kn 逻辑**处理多 fireAction：当存在多个带 delay 的动作时，用 `动作数 / max(Σ(60/delay), max(60/fireRate))`；单发/连发为 `fireRate/60`；burst/charged 按各自公式。
- `sustainedDps`：
  - 能量武器（有 `weapon.regen`）：`maxAmmoLoad × alpha / (regenerationCooldown + maxAmmoLoad/maxRegenPerSec + maxAmmoLoad/fireRateHz)`。
  - 弹道/charged：用 `connection.heat` 的过热/冷却模型，模拟从可承受基线到过热、然后进入冷却循环，计算长时平均。
  - 光束：暂用 fireAction 的 `damagePerSecond` 合计作为 burst/sustained（未实现 beam 的完整热/电容持续模型）。
- `powerUnits`：从 Online 流的 Power 消耗读取（用于武器电力池）；`weaponPoolSize` 来自舰船。
- `emNominal` / `irNominal`：从 Online 状态的 `signature.em.nominal` / `signature.ir.nominal` 读取，用于配装台的 EM 近似与武器信号贡献。
- 武器会按 `requiredTags` / 端口标签过滤；当前 5.0 共 140 把枪炮。

### 导弹
- 单发总伤 = `missile.damage` 各伤害分量之和；伤害向量保留。
- 锁定时间 `targeting.lockTime`、锁定距离 `targeting.lockRangeMax`、速度 `gcs.linearSpeed`、射程 = 速度 × `maxLifetime`。
- `subType` 以 erkul 为准（Missile / Torpedo / GroundVehicleMissile）；地面载具导弹在普通舰船的选择器里隐藏。

### 挂架
- 仅 `subType === "MissileRack"`；`slots` 取 accepts 包含 Missile/Bomb 的端口 `maxSize`；`requiredTags` 保留。当前 123 个挂架。

### 舰船组件
- 组件 `powerUnits` / `powerMinFraction` / `powerFloor` / `powerRanges` / `powerUnitKind` / `powerDraw` / `powerOutput` / `coolantDraw` / `coolantOutput` 均来自 item `resource.states[Online].flows`。
  - `powerUnits` = Power 消耗 flow 的 units；
  - `powerFloor` = `round(units × (minimumFraction > 0 ? minimumFraction : 1/units))`；
  - `powerRanges` 保留 Online 流中的 `start`/`modifier`/`band`，包括相同 start 的低/中/高档；
  - 动力装置的 `powerOutput` 取 generate 流的 Power 产量；冷却器的 `coolantOutput` 取 convert 流的 Coolant 产量；`coolantDraw` 为 Coolant 消耗合计。
  - `emNominal` / `irNominal` 取 Online signature；配装台据此计算供电相关的 EM 与 IR 近似值。
- `Shield`：`shield.maxShieldHealth`、`maxShieldRegen`、`damagedRegenDelay`、`downedRegenDelay`。
- `QuantumDrive`：`qdrive.params.driveSpeed`（m/s）、`quantumFuelRequirement`（每 Gm 油耗）、`spoolUpTime`、`cooldownTime`；航程由“船量子燃料 / 每 Gm 油耗”得到 Gm 数。
- `Radar`：`radar.aimAssist.distanceMinAssignment` / `distanceMaxAssignment`；`signatureDetection` 的 IR/EM/CS/属性灵敏度写入 `sensitivity*`。界面同时展示辅助瞄准（逐段供电）与换算成百分比的探测灵敏度（IR/EM/CS）。
- `FlightController`：`params.flavor === "flight"` 的叶片；飞行参数从 `params` 读取，包含普通角速度与 afterburner 倍率换算后的 boost 值。
- `LifeSupportGenerator` 没有独立 family：从舰船槽位收集唯一 ref 生成生命维持组件，仅参与电力与冷却模拟，不可更换。
- 组件图像/描述优先沿用旧数据中的同 ref；新组件使用源数据或空值。

### 信号特征计算（配装台近似）
- 依据 erkul `chunk-DJN7MA44.js` 中的 `vn` / `Ir` / `xr` 思路做简化，数据字段为组件/武器的 `emNominal`、`irNominal`、`powerRanges` 与舰船 `armorSignals`、`crossSection`。
- **EM**：
  - 动力装置按总供电负载比例（非武器已分配 pips + min(武器 pips, 武器原始功耗)）/ 总供电段计入 `emNominal × 负载比例`；
  - 每把已安装武器的 `emNominal × 武器供电比例`；
  - 其余已安装组件（护盾/冷却器/雷达/飞控/生命维持/量子引擎等）按 `pips / units × 功率带(pips)` 计入 `emNominal`；量子引擎在 SCM 模式下 pips 为 0。
  - 合计后乘装甲 `signalElectromagnetic`。
- **IR**：对装有 IR signature 的组件（主要是冷却器）按 `pips / units × 功率带` 求和，再乘当前冷却比例（`cooling.ratio`）× 装甲 `signalInfrared`。
- **CS**：`vehicle.crossSection.{x,y,z} × armor.signalCrossSection`；界面直接显示相乘后的数值（单位沿用 erkul 源字段，不做物理单位换算）。
- 该模型用于配装比较；没有实现完整的热衰减、敌方雷达探测判定、干扰/隐匿、目标信号或组件功率来源的完整分布。雷达探测灵敏度为 erkul 静态字段，不随供电变化；辅助瞄准距离按 `min + (max-min) × pips/units × 功率带(pips)` 随供电计算。

### 蓝图 / 任务
- 蓝图：`craft_time_seconds`、`ingredients[].quantity_scu`（资源）或 `quantity`（物品）直接映射。
- 任务过滤：标题或简报中仍含 `[A|B]` 形式开发期本地化键的条目会被剔除（原始 1,829 → 717 条）；HTML 标签会被清理。任务标题、发布者与简报保留原始英文（Wiki 数据没有可靠的中文任务文本），App 界面字段为中文。
- 任务报酬 `reward_min` / `reward_max`、星系、人数、时长、合法性等字段来自 Wiki。

### UEX
- UEX `items` 接口必须带过滤条件（`id_category` / `id_company` / `uuid` / `size` 之一），否则返回 400；脚本按 66 个物品分类逐个抓取。
- 实时价格接口的 `price_buy` 表示玩家从终端买入的参考价，`price_sell` 表示玩家卖给终端的参考价；商品行情同理。`price_buy_avg` / `price_sell_avg` 可作周/月参考，本 App 展示实时最新价。
- 列表按买入价升序、空值排后；「最低买入价」= 所有 `price_buy > 0` 的最小值，「最高卖出价」= 所有 `price_sell > 0` 的最大值。
- 商品列表的「价差」只对同时存在买入价和卖出价的商品计算，否则显示 `—`。

### 首页动态数据 / 服务器状态 / 节日（v0.4）
- **首页头图**：先取官网首页壳，再解析 `data-platform-client-props` 里的 `routerParams.props.content.htmlUrl`；打开该内容 URL 后，取第一个带视频的 `Slideshow` 首屏。标题使用 `heading`，视频优先 `video.tablet.mp4`（否则 desktop/source），海报使用 `image.heapImage.source`。标题、视频、海报、内容 URL 与原始动作链接写入 localStorage（`starport.rsi.hero.v2`）。首页每次挂载都会重新获取小体积壳；`htmlUrl` 与缓存一致时不再下载约 318 KB 的内容片段，从而做到“官网标题/视频变了才换”。
- **服务器状态**：读取 `summaryStatus` 与 `systems[]`；界面固定显示 `Persistent Universe`（持续性宇宙）、`Platform`（官网）、`Arena Commander`（战斗竞技场）。状态值映射：`operational` → 运行正常（绿）；`disrupted` / `degraded*` / `partial_outage` → 服务受扰（橙）；`down` / `major_outage` → 服务中断（红）；`maintenance` → 维护中（蓝）；未知 → 状态未知。成功响应与获取时间写入 `starport.rsi.status.v2`；失败时用上次缓存并在界面标注「缓存数据」。未解决事件数显示为「N 项事件」。
- **节日倒计时**：`src/lib/events.ts` 按本地日期寻找每个事件当前/下一次发生区间；活动期内显示「进行中」与距结束天数，未开始显示距开始天数。光灯节跨年（12 月 11 日—次年 1 月 12 日）。四个事件为光灯节、火红节、舰队周、奠基节；日期来自 RSI 社区活动页与社区日历，2027 年非光灯节日期为预估，界面注明「以官网公告为准」。
- **兜底**：官网不可达时首页保留 Origin M60 视频（`HomePage.tsx` 的 `RSI_HERO_FALLBACK`）与本地海报，不阻塞页面；状态显示错误卡片与重试，若有缓存则展示缓存。

### 首页统计自动刷新（v0.4.1）
- `HomePage` 的统计条位于主图之后、最新情报之前；舰船数用当前 `data.ships.length`（erkul 运行时更新后立即变化），其余三项由 `src/lib/liveCounts.ts` 独立刷新。
- 三个来源并行抓取：UEX 物品页面的 `Listing N items`（例如 7,938，页面只允许同源，因此 Android 走 `CapacitorHttp`、开发时走 `/uex-proxy`、静态 Web 走 AllOrigins）、UEX `/commodities` 数组长度、Wiki `/blueprints?limit=1` 的 `meta.total`。每项独立容错；来源失败时保留上次缓存或内置明细数量。
- 结果写入 localStorage `starport.liveCounts.v1`（`uexItems` / `blueprints` / `commodities` / `fetchedAt`）。进入首页时若全部计数齐全且未超过 4 小时则直接显示缓存，否则后台刷新；页面保持打开时每 4 小时再刷新一次。
- 统计条数字是**来源当前总量**，不是对随包快照的精确计数：UEX 物品当前 7,938 大于内置 7,813，交易商品 209、蓝图 1,634 目前与内置一致。UEX 物品与蓝图完整明细的自动增量下载不在本次范围；胶囊提示（title）分别标明来源。

## 3. 运行时自动更新（v0.3 新增）

### 3.1 流程

1. ```fetch GET https://cdn.erkul.games/LIVE/catalog.bin```（raw-deflate JSON）。
2. 比较 `manifest.dataVersion` 的构建号（最后一段数字）与当前 `meta.dataVersion`；只有远端更新时才继续。
3. 从 `manifest.families` 下载本 App 需要的族：`weapons`、`missiles`、`missileracks`、`shields`、`powerplants`、`coolers`、`quantumdrives`、`radars`、`blades`、`manufacturers`。路径是 `https://cdn.erkul.games/LIVE/<family.path>`。
4. 从 `manifest.groups` 下载 `ships` 与 `groundvehicles` 的索引 `indexPath`，再按 `blobs[].path` 并发下载 201 + 29 个舰船 blob（每 blob raw-deflate JSON，`bytes`/`sha256` 在索引中可查）。
5. 在 `src/lib/erkul.ts` 中复用与构建脚本相同的映射与公式，重建 `ships`、`guns`、`missiles`、`racks`、`components` 与 `meta`；旧元数据按 ref / 规范化舰船名匹配继承；未在 erkul 出现的旧船转为 `isStale`。
6. 完整更新对象写入 IndexedDB（数据库 `starport-data`，store `runtime`，key `erkul`）；下次启动读取合并到内置数据之上。
7. `DataProvider` 更新 `datasets` 并让所有页面（含量子/蓝图/UEX 之外的数据消费者）重新渲染；蓝图、任务、UEX、新闻保留内置值。  
8. 更新状态在「设置 → 数据更新」中展示，提供自动更新开关、立即检查、恢复内置数据。

### 3.2 触发与版本

- 默认后台自动更新开启；启动后约 1.6 秒执行第一次检查。距离上次成功检查（`starport.data.lastCheck.v1`）不足 4 小时时自动检查跳过；手动点击不受限制。
- 拉取/构建失败不推进上次检查时间，下次启动会重试；状态显示错误原因。旧数据始终可用。
- 手动/自动检查均先读 manifest，不直接下载大包；远端版本不高于当前时只显示“当前已是最新数据”。
- 版本号示例：`5.0.0-LIVE.13468618` → 构建号 13468618。

### 3.3 限制

- 运行时更新只覆盖 erkul 的目录；蓝图、任务、UEX 物品/行情不会自动刷新（UEX 行情本身是实时的）。
- 直接依赖 `DecompressionStream("deflate-raw")`；桌面 Edge/Chromium 和 Android 13 WebView（Xiaomi 13）已验证。较旧 WebView 若不支持，会在状态中提示失败，内置数据仍可用。
- 更新后的新舰船/新物品没有内置图时会显示占位图；旧元数据/价格/描述只要 ref 或名称能匹配就继续沿用。
- 远端清单结构若变化，更新会以错误结束，不会破坏本地数据；当前只读取 LIVE 分支。

## 4. 原始数据与刷新

构建时的原始数据保存在 `_research/`，自动更新所用的运行时数据则直接写入 IndexedDB（仅在开发/测试时可从 DevTools 检查）。

```
_research/
├─ datasets-before-erkul/          # v0.2 结束时的 Wiki 基准（build-erkul-5.py 用于保留旧元数据）
├─ erkul5/
│  ├─ manifest.json
│  ├─ weapons.json / missiles.json / missileracks.json / ...
│  ├─ ships-index.json / groundvehicles-index.json
│  ├─ ships/*.json                 # 201 艘
│  └─ groundvehicles/*.json        # 29 艘
├─ erkul/                          # erkul 前端 JS chunk 缓存（模型逆向参考）
├─ vehicles/page-1..7.json         # 旧 Wiki 舰船
├─ wiki-items-*.json               # 旧 Wiki 物品
├─ blueprints/page-*.json
├─ missions/page-*.json
├─ wiki-commlinks.json
├─ uex-categories.json
├─ uex-items/{categoryId}.json
├─ uex-commodities.json
├─ hero-poster.jpg / hero-m60-thumb.jpg
└─ rsi-home-content2.html
```

刷新步骤：

1. 如需更新 Wiki / UEX 快照，按上表重新抓取并保存到 `_research/`（文档旧版说明仍适用；UEX 逐分类抓取要留间隔）。
2. 重新抓取 erkul 目录并覆盖 `_research/erkul5/`（当前用 `catalog.bin` + families + ships/groundvehicles blobs；可以参考 `src/lib/erkul.ts` 的下载流程）。
3. 运行构建：
   ```powershell
   python tools/build-data.py          # Wiki 基准数据
   python tools/build-erkul-5.py       # erkul 5.0/5.x 覆盖（使用 _research/erkul5）
   ```
   输出到 `src/datasets/`。`build-data.py` 还会打印数量与数据质量统计。
4. 若舰船列表或图片变化，重新下载/更新缩略图到 `public/ships/{uuid}.webp`；新船无图可暂用占位图。
5. 重新构建并同步：
   ```powershell
   npm run build
   npx cap sync android
   ```
6. 首页头图在 v0.4 起由运行时自动跟随 RSI 官网，无需每次手工替换；兜底素材仍为 `HomePage.tsx` 的 `RSI_HERO_FALLBACK` 与 `/wallpapers/m60.jpg`（当前兜底识别于 2026-12-21，Origin M60）。`_research/rsi-home-content2.html` 是 2026-12-21 的官网首页组件快照，保留作解析结构参考；若官方结构改版，需更新 `src/lib/rsi.ts` 的选择器并用同样方法验证。

> 运行时自动更新不需要用户安装 Python；构建脚本只是生成随 APK 发布的初始快照。若希望 APK 内置某个版本，请按上面步骤重新构建。

## 5. 运行时网络请求

- `uexcorp.space/api/2.0/items_prices`（UEX 物品详情）
- `uexcorp.space/api/2.0/commodities_prices`（UEX 商品行情）
- `uexcorp.space/api/2.0/game_versions`（首页版本号；失败时退回内置版本）
- `uexcorp.space/items/home`（首页 UEX 物品总量，约 104 KB；开发时经 `/uex-proxy`，Android 走 CapacitorHttp，静态 Web 走公共中转）
- `uexcorp.space/api/2.0/commodities`（首页交易商品数量；请求返回约 140 KB 的完整列表后计数，不保存列表）
- `api.star-citizen.wiki/api/blueprints?limit=1`（首页蓝图总量，`meta.total`，约 4.7 KB）
- `robertsspaceindustries.com/en/`（首页壳，约 18 KB）→ 官网返回的 `htmlUrl`（首页 Slideshow 片段，约 319 KB，仅在内容 URL 变化时重下）
- `status.robertsspaceindustries.com/index.json`（服务器状态，约 1.5 KB；首页每 5 分钟刷新，可手动刷新）
- `media.robertsspaceindustries.com/...`（首页头图视频与海报，可关闭）
- `cdn.erkul.games/LIVE/catalog.bin` 及 manifest 指向的装备族/舰船 blob（后台自动更新或手动检查；数据量：清单约 2.8 KB，装备族合计约 0.5 MB，舰船/地面载具 blob 合计约 3.9 MB，均为 raw-deflate 压缩数）
- 外部链接（Wiki、UEX、RSI、erkul）由用户点击后打开系统浏览器。

已实测 UEX 的 JSON 接口、Wiki API 与 erkul CDN 允许跨域（浏览器/Android WebView 直接请求成功）。**RSI 的首页与 Status 接口不返回 CORS 头，UEX 的 `/items/home` 页面只允许同源**：Android App 内通过 Capacitor 内置的 `CapacitorHttp` 原生插件直连官方（Xiaomi 13 真机实测 `CapacitorHttp` 读取 status 与 UEX 页面成功，首页头图、状态与计数均实时拉取）；`npm run dev` 下浏览器通过 Vite 同源代理 `/rsi-proxy`、`/rsi-status-proxy` 与 `/uex-proxy`；静态 Web 生产构建会尝试 `api.allorigins.win` 公共中转，若网络不可达则首页保留兜底视频、状态显示错误或上次缓存、计数保留缓存或内置数量。自动更新在 Android 13 真机上可通过 `https://localhost`（Capacitor `androidScheme: https`）访问 CDN；网络受限时状态会显示错误，不影响内置数据。

## 6. 界面语言、本地档案与关于（v0.5）

- 界面语言字典位于 `src/i18n/locales/en.json` / `ja.json`，随 APK 离线打包；繁體中文使用 `opencc-js` 在浏览器/WebView 内做 s2twp 转换，不请求在线翻译服务。界面语言选择与 `starport.language.v1` 保存在本机。
- 渲染时以中文源文为键，DOM 文本节点/属性在运行时替换；舰船数据的长描述在 English / 日本語 界面回退为游戏原始英文文本，数据标签（舰船角色、制造商、UEX 分类、部件标签等）也在翻译字典内。
- 本地舰长档案（名字、预设或上传头像）保存在 `starport.profile.v1`；上传头像裁为 256×256 后以 JPEG data URL 保存。该档案不上传、不参与任何数据请求。
- 软件版本与 GitHub 地址来自 `src/lib/about.ts`；当前 GitHub 条目指向项目仓库 `https://github.com/Flanchan-Tech/Starport`。
- 翻译字典的生成脚本与原始字符串抽取脚本是开发工具，不参与运行时请求；它们只在维护 UI 文案时使用。

## 7. 蓝图制造台与品质模型（v0.6）

### 数据来源

- 蓝图品质：Star Citizen Wiki API 的蓝图详情 `requirement_groups`（每个槽位的材料、最低品质、品质区间/分段曲线）、`summary_properties` 与输出物品记录。当前蓝图/物品快照为 `4.10.3-LIVE.13165946`（与资料库蓝图数据一致）。
- 基础数值：同一 API 的输出物品记录（`personal_weapon`、`vehicle_weapon`、`durability`、`shield`、`cooler`、`radar`、`temperature_resistance`、`radiation_resistance`、`quantum_drive` 等）；舰船枪炮优先与随包 erkul 枪炮数据按名称匹配。
- 开发缓存和脚本：`_research/blueprint-details/`、`_research/item-details/`、`tools/fetch_blueprint_crafting.py`（抓取/缓存）、`tools/build_blueprint_crafting.py`（生成随包数据集）。构建输出为 `src/datasets/blueprintCrafting.json`（约 2.4 MB，1,634 张蓝图；1,631 张可模拟品质）。
- 规则参考：Fleetyards 的 `sc-data-crafting-and-contracts` 数据拆解（[文档](https://github.com/fleetyards/fleetyards/blob/ef681e8767955a6787c659f4cd0fc40bb6b66721/docs/findings/sc-data-crafting-and-contracts.md)）、SC Blueprint Finder 品质计算说明与 RSI 官方 Crafting Gameplay Guide。规则为社区拆解，不是 CIG 官方公式声明。

### 计算口径

1. **基准品质 Q500**：游戏物品目录的数值视为 Q500 数值。少量 API 曲线在 500 不严格等于 1.0（5,134 条中有 30 条），本 App 对每条因子曲线按 `raw(Q) / raw(500)` 归一化，使 0–1000 的品质刻度以 500 为中性。
2. **槽位品质**：每个需求组（`requirement_groups`）是一个材料槽位，允许品质为 0–1000，并受该槽位 `min_quality` 限制。同一槽位混合不同品质的同一材料时，先按用量加权平均：`Σ(数量 × 品质) ÷ Σ数量`；当前界面用一个滑块代表混合后的槽位品质。
3. **属性因子**：对某个属性，取出所有槽位中作用于该属性的品质曲线，用槽位品质代入（支持分段线性曲线），再**相乘**。即同一属性被多个槽位影响时，各槽位因子是乘数；`linear_integer_additive` 类型的电源段数（pips）不按乘数处理，API 当前未提供增减量，界面会明确标注“未计入模拟”。
4. **属性数值**：`基础值 × 属性因子`。基础值仅对能可靠映射的属性显示（武器伤害、射速、衍生 DPS、后坐力归一化、耐久、护盾上限、冷却、雷达辅助瞄准距离、护甲高低温/辐射、量子速度等）；无法可靠映射的属性只显示 `×因子`，不伪造基础值。
5. **衍生 DPS**：武器伤害因子 × 射速因子，再乘基础 DPS。P4-AR：Q500 为 162.0 DPS，Q1000 为 195.0 DPS（伤害 12.0 → 12.9、射速 810 → 907 RPM），与社区参考一致。
6. **成品综合品质**：按各槽位材料消耗量加权平均，仅作为规划用的估算展示；游戏没有保证一个统一的“成品 Q 值”能替代逐属性曲线，最终以游戏内制造机为准（见窗口内提示与 QA 说明）。

### 已知缺口

- 3 张 Aztalan 护腿含可选择组合槽（`ASPECTS`，2/3 选项子组），数据被拆成嵌套可选子槽，无法可靠映射为单品质曲线，当前只显示基础材料并明确说明。
- 电源段数（power pips）是 `linear_integer_additive` 型；API 分段里没有增减量，当前仅提示未建模。
- 护甲减伤与量子燃料消耗暂无可靠基础值映射；后坐力以 100% 归一化展示。伤害构成/武器电容等更细的制造属性不在本次范围。
- 品质快照不会随 erkul 自动更新；游戏后续版本若改曲线/物品数值，需要重新抓取并重建数据集。
- 制造台不包含采矿/精炼链、矿点与价格；这些数据（UEX 行情、矿点分布）与当前蓝图品质数据不由同一来源提供。

## 8. 维克洛 Emporium 图鉴（v0.6.1）

### 数据来源

- 社区项目 [SeekND/Wikelo](https://github.com/SeekND/Wikelo) 的 `data/wikelo_data.json`；抓取脚本 `tools/fetch_wikelo.py`，构建脚本 `tools/build_wikelo.py`，输出 `src/datasets/wikelo.json`（约 54 KB）。
- 快照元信息：补丁 5.0、数据更新 2026-12-21；当前在售 **76 项**。SeekND 的 `ships`（47 条活跃：42 飞船 + 5 地面载具）、`items`（24 条活跃：11 武器 + 10 护甲 + 3 装备）与 `currency_exchanges`（5 条恩惠/货币）相加正好 76；17 条 `retired-loot` / `retired-store` 装备未进入 App。
- 该清单是社区根据游戏内合同/商店整理的资料，不是 CIG 官方数据；项目 README 并未提供授权文件，App 仅作非商业粉丝引用，并在图鉴底部保留来源链接。游戏版本/商店更新后需要重新运行抓取与构建脚本。

### 纳入规则与详情映射

- **只列 active 条目**：`ships[].status === "active"`、`items[].status === "active"`，再加全部 `currency_exchanges`。当前得到 76 条。
- **载具映射**：把每条 ship/vehicle 的奖励名与随包 `ships.json` 的 `name/gameName/slug` 匹配。39 条匹配到独立的维克洛变体记录（`detailMode="special"`）；8 条较新的特别版在随包舰船数据中尚无独立记录（Pulse、Zeus Mk II CL、Polaris、Pitbull、Ironclad、Ironclad Assault、Tiburon、Starlite 的 Wikelo 版本），回退到基础型号（`detailMode="base"`），界面显示“基础载具详情”，详情弹层明确说明。
- **普通百科移除**：`isWikeloShip()` 匹配名称含 `Wikelo`、含 `IKTI` 或名字为 `ATLS Cool Metal Color` / `ATLS Snowland Color` / `ATLS Orange Line` 的舰船。当前命中 41 条：39 条在售维克洛载具记录 + 2 条不在当前 76 项清单内的旧 IKTI 变体（`Argo ATLS IKTI Akuma`、`Argo ATLS IKTI Rad`）。普通图鉴展示 250 条；维克洛图鉴的 47 个载具入口中，8 个指向基础型号。
- **本地缩略图**：构建脚本只为实际存在文件的 `imageLocal` 写入 `imageUrl`，Wikelo 卡片不依赖可能 404 的占位路径；其余条目显示类型图标。同时清理了 `ships.json` 中 47 条指向不存在文件的 `imageLocal` 引用（35 条维克洛 + 12 条其他旧版），避免 WebView 的 404 资源日志。
- **文本语言**：奖励、任务、配方与描述为 SeekND 数据的英文原文；App 只本地化界面标签，不翻译游戏数据名称。物品 `reward` 为空的条目（`item_042` “Very Hungry”）在构建时回退到 `name`/`mission_name`，保证标题非空且可检索。

### 已知缺口

- 8 条新版特别版没有独立舰船属性/图片记录，详情链接回退基础型号；不伪造其专属装备或性能数据。
- 2 条旧 IKTI 变体不在当前 76 项在售清单内，普通百科也不展示；属于旧 Wiki 变体的清理结果，未额外加入维基清单。
- 维克洛清单、退役状态与配方不随 erkul 自动更新；没有多语言翻译，也没有从材料到矿点/精炼/价格的采购链。
- SeekND 数据为社区维护，若上游条目命名/结构变化，需要先更新抓取/构建脚本并检查载具映射；当前 QA 断言 76/47/8/39 等口径。

## 9. 电力网络、SCM/NAV 与组件开关（v0.6.2）

### 来源与核对

- 舰船/组件的 Power 与 Coolant 字段沿用 erkul `5.0.0-LIVE.13468618`：Online 流中的 `powerUnits`（Power 消耗段数）、`powerFloor`（最低供电段）、`powerRanges`（低/中/高档功率带）、`coolantOutput`、`emNominal`、`irNominal`，以及武器 `powerUnits` 与舰船 `weaponPoolSize`。
- 多台动力装置：`game-ships` 只列出动力装置输出；实际并联系数用 Star Citizen Wiki API v2 的 `power.generation_segments` 对照。已核对 Asgard 2×20→24（×0.6/台）、Perseus 2 台→30、Starlancer MAX 2×20→24、Paladin 3×20→33（×0.55/台）；单台输出全额。App 对 2/3/4+ 台用 0.6/0.55/0.5 的近似系数，少数舰船（Scorpius Antares，3×16→API 21）与通用曲线不一致，未做特例。
- **游戏文件**：本机 `E:\Roberts Space Industries\StarCitizen` LIVE 为 4.10.0 Build 13220821；仅读取 `build_manifest.id`、`Data.p4k` 元信息和 `Game.log` 开头，未做写入。当前 App 数值是 erkul 5.0 快照，因此数值/公式核对以 5.0 数据与 Star Citizen Wiki API 为准，不能把本机 4.10 文件和 App 5.0 数据混为同一版本。
- 参考：[Fleetyards Loadout Stat Formulas](https://github.com/fleetyards/fleetyards/blob/ef681e8767955a6787c659f4cd0fc40bb6b66721/docs/findings/loadout-stat-formulas.md)、[Star Citizen Wiki Master Modes Guide](https://star-citizen.wiki/Comm-Link:20053/en)。详细记录见 [`docs/findings/power-network.md`](findings/power-network.md)。

### 模拟口径

1. **系统与单件开关**：`loadout.disabled` 用家族 key（`weapon`、`shield`、`cooler`、`radar`、`engine`、`lifeSupport`、`quantum`）或组件槽位 id 标记断电。断电组件不进入供电族、冷却需求、信号贡献，也不提供护盾/冷却/雷达/飞控/量子输出；组件仍然保留，可随时重新开启。
2. **空置**：`components[slotId] === ""` 表示未安装；与“安装但关闭”不同，空置根本没有可恢复的组件属性。可换槽位才提供空置，固定槽位（如许多舰船的生命维持）仍只读。
3. **SCM**：武器、护盾、冷却器、雷达、引擎/飞控、生命维持参与供电；量子引擎待机。**NAV**：量子引擎参与供电与自动分配，武器与护盾离线（DPS/护盾指标为 0，显示「仅 SCM」），冷却器、雷达、引擎、生命维持仍可用。切换模式或开关后自动重新分配；手动分配仍受预算约束。
4. **并联与自动分配**：动力总段数 = Σ(启用动力装置输出) × 并联系数。自动分配先满足各启用族的 floors，再按原 SCM（武器→冷却→护盾/雷达/引擎）或 NAV（量子→冷却→雷达/引擎）策略补足；关闭系统或空置会立即重算。手动加电不能超过供电总段。
5. **信号**：EM/IR 沿用 erkul 近似并对断电/空置组件不计数；IR 仍乘当前冷却比例。多台动力装置时使用的总供电分母为并联后的总段数；这是规划近似，不是逐帧资源网络仿真。

### 已知缺口

- 不模拟组件损伤/耐久/失效、继电器与保险丝、电力节流、NAV 下的真实速度曲线、武器电容逐发充能、距离衰减与目标抗性；因此本页是配装规划器而非游戏内 MFD 的逐项等价实现。
- 3 台以上并联效率是观测拟合（Paladin 等）而非通用游戏公式；Scorpius Antares 等舰船的实际 generation 可能与系数不符。
- 系统与单件开关不会改变“原厂”定义：分享码、存档与「还原原厂」按当前状态计算差集；v0.6.1 及更早的方案没有 `disabled` / `shipMode`，载入时默认为全部开启、SCM。

## 10. 贸易航线（v0.7.0）

### 数据来源

- UEX Corp API 2.0：`commodities_routes`、`terminals`、`commodities`、`star_systems`，2026-12-24 抓取。
- 抓取脚本：`tools/fetch_trade.py`（按 209 个商品分别请求 `commodities_routes?id_commodity=`，合计 8,937 条原始常见单程航线；缓存 `_research/uex-trade/`）；构建脚本 `tools/build_trade.py`，输出 `src/datasets/trade.json`（约 0.5 MB）。
- 入库过滤：买卖价 > 0、卖价 > 买价、起始库存 > 0、目的需求 > 0、终端和商品均存在、排除同终端自环；合计 7,730 条，112 个终端、77 个商品、3 个星系（Stanton 78 / Pyro 27 / Nyx 7）。

### 计算口径

1. 每个航段使用 UEX 的 `price_origin` / `price_destination`、`scu_origin` / `scu_destination`、`distance`。
2. 每段利润 = `units × (sell − buy)`；`units` 受货舱容量、起始库存、目的需求、当前现金预算限制。预算为 0 表示不限；预算有限时，上一段卖出所得计入下一段现金。
3. 最多 2–3 段；回环要求最后一段回到起点；同一路线中起点只允许在结尾再次出现，中间终端不重复。
4. 搜索使用有限束：起点 16 条高分边、中间 12 条、第三段 10 条；回程边按 `from→to` 单独索引。按总利润排序，同时显示总距离和每 Gm 利润。
5. `仅安全区` = 排除 Pyro（Stanton、Nyx 视为安全）；`仅自动装货` = 起降两端 `is_auto_load` 都为真；`忽略库存与需求` = 数量仅受货舱与预算限制。
6. 起点星系只限制第一段起点，允许后续跨星系。

### 已知缺口

- UEX 航线是社区上报的常见路线，不是全部可行买卖；库存/需求/价格会变化。没有燃料、量子燃料、时间、风险、货柜尺寸限制、任务货和玩家间交易；未扣装备/维修/保险。
- 非法商品会在卡片上标记，但未额外过滤；`仅安全区` 不是逐终端势力/监控状态。
- 数据是构建时快照，不随 erkul 自动更新，也不是 UEX 实时价格；要刷新需重新抓取/构建。详见 [`docs/findings/trade-routes.md`](findings/trade-routes.md)。

## 11. 采矿装备与求解器（v0.7.0）

### 数据来源

- 装备清单与价格：UEX API 2.0 `items` / `items_prices`（2026-12-24 快照）；数值字段：Star Citizen Wiki API `items` 的 `mining_laser` / `mining_modifier` / `weapon_modifier`。
- 数量：17 款采矿激光头（含 4 款 S0）、29 款采矿模块（排除 `Mining Modules` 与 `ROC Module`）、6 款采矿装置（BoreMax / Okunis / OptiMax / Sabir / Stalwart / Waveshift）。与参考截图的 17 / 29 / 6 一致。
- 抓取脚本：`tools/fetch_mining.py`；构建脚本：`tools/build_mining.py`；输出 `src/datasets/mining.json`（约 15 KB）。
- 价格取 UEX 对应装备各终端 `price_buy` 的最小值；Pitman 激光头与 Clearcut / Deluge / Overrun 三个模块当前没有可查购买价，界面以 `≥` 表示参考造价不完整。

### 模型与求解

1. `R_eff = clamp(R × Π(1 + resistanceMod/100), 0, 0.99)`；激光头、模块、装置的有效抗性修正按乘数叠加。
2. `P_base = laser.power × Π(1 + power_modifier)`；`P_eff = P_base × (1 − R_eff)`；`P_threshold = 0.2 × mass`，等价于 `maxMass = 5 × P_eff`。
3. 可破条件：`P_eff >= P_threshold` 且目标距离 ≤ 激光最大射程；射程内不做距离衰减。
4. `instability_eff = target.instability × Π(1 + instabilityMod/100)`；`window = Π(1 + optimal_charge_window_size/100)`。
5. 求解器遍历单激光头、槽位内可重复的非空模块组合（最多 3 槽）与 0/1 个装置；`允许主动消耗模块` 默认关闭，开启后 Active 模块按短时效果计入；`允许采矿装置` 默认开启。
6. 排序：综合均衡 / 最大可破质量 / 最低造价；可破优先。参考造价为所选装备最低买入价之和，缺失价格显示 `≥`。

### 已知缺口

- 单激光头，不支持多激光头 / 多船员 / ROC / ROC-DS / ATLS GEO / 手采等尺度；主动模块同时叠加是求解器简化。
- 不模拟充能/绿区/不稳定性随时间的演化、超载、热量、模块消耗顺序、矿物收取、精炼/出售利润；没有 RS 信号对照、矿点/岩种分布与精炼厂。
- 破岩是社区线性模型，不是 CIG 官方公式；窄余量结果以游戏内为准。详见 [`docs/findings/mining.md`](findings/mining.md)。

## 12. 中文游戏数据（v0.7.1）

### 数据来源与构建

- 用户提供的 42Kit 双语 `global.ini`（`https://ini.42kit.com/both/global.ini`）与英文原文 `global.ini`（`https://ini.42kit.com/orginal/global.ini`）。
- 构建脚本：`tools/build_game_loc.py`；输出 `src/i18n/game-zh.json`（约 0.48 MB，8,653 个英文→中文条目）和 `_research/game-zh-report.json`。
- 按 key 对齐英文原文与中文文件，支持“English\n中文”与“English [中文]”格式；只收录应用中实际出现或用作地点别名的英文名称/描述。
- 覆盖：任务标题 437 / 717、任务描述 129 / 717、任务发布者 590、阵营 647、蓝图名称 1,610 / 1,634、材料名全部、商品 190 / 209、UEX 物品 6,823 / 7,813、舰船名称 180 / 291、组件 423 / 444、贸易终端标签 112 / 112（含 117 条短标签别名）。精确口径见构建报告。

### 应用方式

- 简中 / 繁中界面通过 `src/i18n/gameZh.ts` + `LanguageDomBridge` 替换文本节点与属性；English / 日本語保持英文游戏数据。
- 组合字符串按 `→`、`·`、`、`、` + `、` / `、`|` 分段匹配；繁體中文先取简体映射再转繁體。中文搜索额外匹配汉化别名，繁體查询经 OpenCC 转简体后匹配。
- 少量数据源占位记录（`<= PLACEHOLDER =>`）在中文界面显示为“未命名条目”；蓝图/物品类别补充了 14 个常用标签。
- 仅用于显示与搜索，不改变英文数据快照；地图不随 erkul 自动更新，需重新运行构建脚本并打包。

### 已知缺口

- 42Kit 不是官方完整汉化：部分任务标题/描述、商品、UEX 物品、舰船名称与组件名仍为英文；剩余内容不回退机器翻译。
- 同名英文在不同上下文可能对应同一个中文结果；未针对每个页面单独切词。
- 部分 UEX 商店名、组合地点与未收录名称仍可能保持英文；繁简/大小写/空白外的变体不做模糊匹配。
- 详见 [`docs/findings/chinese-localization.md`](findings/chinese-localization.md) 与用户提供的原始 `global.ini`。

## 13. 首页路线图与众筹（v0.7.2）

### 数据来源

- **RSI Release View**：`GET https://robertsspaceindustries.com/api/roadmap/v1/boards/1`；官方接口，无 CORS，复用 `src/lib/rsi.ts` 的代理/CapacitorHttp 路径。看板约 866 KB。
- **众筹统计**：`GET https://api.star-citizen.wiki/api/stats?limit=2`；Star Citizen Wiki API 汇总的 RSI 众筹日级快照（`funds` / `fans` / `fleet` / `timestamp`），允许浏览器 CORS。
- 调研但本次未启用的端点：Star Citizen Wiki `starsystems`、`celestial-objects`、`locations`（矿产/任务数/描述）、`galactapedia`、`shipmatrix/vehicles`、`comm-link-images/random`、`game-versions`；UEX 全量行情、精炼厂等。详见 [`docs/findings/home-feeds.md`](findings/home-feeds.md)。

### 采集与口径

- 路线图解析：`description` 中提取 `Live Version`、`PTU Version` 与 Latest Roadmap Roundup；以 live 版本为锚点，取后续两个有卡片的版本（当前 5.1、Star Citizen 1.0），每个版本保留 3 个 feature 名称与总数；摘要缓存到 `starport.rsi.roadmap.v1`（6 小时）。
- 众筹：解析最近两条每日 stats，计算 `fundsDelta` / `supportersDelta`；缓存到 `starport.campaign.v1`（6 小时）。
- 里程碑：`nextMilestone = floor(funds / 1e8) * 1e8 + 1e8`，进度从下一整数 1 亿美元下沿计算；这是 UI 展示口径，不是 CIG/RSI 的官方 stretch goal。
- 多数官方路线图 feature 名称保持英文；命中 42Kit 游戏译名的条目会随中文界面翻译。状态（暂定 / 已承诺 / 已发布 / 开发中）由 UI 翻译。众筹数据为 Wiki API 日级更新，不是实时到账。
- 无缓存且网络失败时显示可重试占位；失败时保留旧缓存。路线图不参与 erkul 自动更新，需按缓存 TTL 或在首页手动刷新。
