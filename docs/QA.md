# 质量验证记录

日期：2026-12-25（Asia/Shanghai）

版本：**v0.7.2**（配装方案管理 / 分享 / 购物清单 + 蓝图制造台 + 维克洛专用图鉴 + SCM/NAV、系统开关、空置组件与动力并联 + UEX 多站/回环贸易航线 + 采矿激光求解 + 42Kit 中文游戏数据映射 + 首页开发路线图与众筹里程碑）。

## 1. 设计工作台自动检查

工具：`check_design`（真实无头浏览器按 390×844、375×667、430×932 三档尺寸测量，含跳转检查）。本轮检查结果：

| 屏 | 尺寸数 | 结果 |
| --- | --- | --- |
| 首页 `/` | 3 | 通过：无溢出、遮挡、截断、固定栏压内容或跳转错误 |
| 资料库（图鉴 tab）`/codex` | 3 | 通过 |
| UEX 物品图鉴 `/uex` | 3 | 通过 |
| DPS 配装台 `/calculator` | 3 | 无布局/遮挡/跳转问题；仍提示 8 处既有 `loadout-row-main small/em`、`loadout-row-side small` 的 10px 微型说明字 |
| 外观与设置 `/settings` | 3 | 通过：新增语言四选项与关于条目无溢出/遮挡；仍提示 8 处既有色卡小字、滑杆说明小字（10px） |
| 我的机库 `/me` | 3 | 通过：新增档案编辑入口与本地档案卡片无溢出/遮挡；仍提示既有 10px 标签与顶栏间距（7px） |

`look_design` 目视检查了首页首屏（390×844，恢复数据概览条后）、设置页语言区（`settings-language-v05.png`）、英文版语言区（`settings-language-en-v05.png`）以及 `profile-editor-v05.png`；数据概览条恢复主图下沿后以 `home-hero → home-stats glass → page-pad home-body` 的顺序压住主图过渡，四格计数（291 / 7,938 / 1,634 / 209）与最新情报之间不再突兀。此前同轮已目视首页全页、今日舰船操作、四张节日卡与服务器状态面板，未见排版异常；服务器状态的 degraded/down 变体由自动化断言验证，未做人工目视。

**说明**：v0.4 触及的首页、资料库、UEX 页的 10px 计数/标签已提升至 12px；配装行与设置页仍有一批未在本次改动的微型说明字。v0.5 的语言区/关于条目与档案编辑入口均在 390/TW/EN/JA 文案下验证过不产生横向溢出；`profile-editor-v05.png` 为实际 BottomSheet 编辑态。v0.6 新增的配装工具条/方案弹层与 `/craft` 未重新跑工作台整套检查，改用无头 Edge 在 390×844 / 375×667 / 430×932、EN/JA/繁中下做页面宽度扫描（无横向溢出）和自动化专项 QA；v0.6.1 的 `/ships` 普通模式与维克洛模式、v0.6.2 的电力分配/组件空置面板、v0.7.0 的贸易航线/采矿激光求解、v0.7.1 的中文游戏数据、v0.7.2 的首页路线图/众筹里程碑同样做了三档宽度扫描与专项 QA；工作台旧结论继续适用于未改动的页面。v0.3 遗留说明保留在下方记录中。

## 2. 浏览器端到端冒烟测试

脚本：`tests/smoke.mjs`（Playwright Core + 本机 Edge，390×844），结果保存于 `docs/qa/smoke-results.json`。共 18 个业务步骤（另加 1 条错误汇总记录），**0 个页面/控制台错误**。

本轮关键输出：

- 首页：标题与 H1「以起源之名 驶向群星。」；官网视频元素存在；页面约 2816px 高；数据概览条压在主图下沿；旧的 `.feature-tile` 航行终端入口为 0（已移除）。
- 搜索 `Gladius` → 21 条结果，分组「舰船 / UEX 物品」。
- 舰船列表：搜索 Gladius 得到 18 艘；收藏写入 `starport.favorites.v1`。
- 舰船详情：`Gladius`，4 个关键指标、4 个标签。
- 配装台：从舰船详情进入 Gladius 原厂 DPS `4,035`；换 Predator Scattergun 后 `4,755`（+17.8%）；保存方案成功。
- 我的机库：收藏 1、配装 1；载入保存的配装后仍为 Predator Scattergun / 4,755。
- 舰船选择器：搜索 Cutlass 得到 4 个候选；切换 Cutlass Black 后 4 个枪炮行、6 个组件行、原厂 DPS 5,130。
- UEX 图鉴（现为 `/uex`）：66 个分类；搜索「头盔」40 条；首件物品实时拉取 13 个终端报价。
- 资料库（`/database`）：任务 24 条/页，首条 `Gather Kopion Horns`；蓝图 24 条/页，首条 `10-Series Greatsword Cannon`，材料 3 项。
- 贸易行情：26 行/页；打开后实时拉取终端行情。
- 设置：切换主题、刷新持久化、恢复默认、自定义色、上传并压缩壁纸；404 页正常。
- 页面错误：0。

### 2.1 v0.3 配装/船况专项 QA（`tests/qa-calculator.mjs`，v0.6 回归）

视口 390×844；共 **52 项断言，52/52 通过，0 个控制台错误**；原始结果见 [`calculator-results.json`](qa/calculator-results.json)。Screenshots：`docs/screenshots/calculator.png`、`calculator-power.png`、`calculator-signatures.png`、`calculator-parts.png`、`calculator-gun-sizes.png`、`calculator-rack-sizes.png`、`settings-data-update.png`。

> v0.7.2 最终回归说明：本机到 erkul 的外部数据更新在超时内未完成，`qa-calculator` 的最后一检查（设置页真实检查更新）等待 60 秒超时；此前 51 项均 PASS、0 次控制台错误。结果文件仍保留较早一轮完整 52/52 记录。该检查依赖第三方网络，不属于本次功能代码改动。

关键结果：

- **Avenger Stalker 原厂（5.0）**：护盾 5,250 / 回盾 1,108、供电 14/14、冷却生成 27.2 / 需求 19.1（余量 +8.1）、雷达 1,001 m（3/5 电，额定 1,105 m）、量子航程 61.2 Gm、SCM 262 / 极速 1,425 m/s；爆发 4,593、持续 2,750、Alpha 1,167、导弹 15,386。
- **船况面板**：预算条、武器/护盾/冷却器/雷达/引擎/生命维持/量子各行；雷达逐段阶梯 2 电 949 m、3 电 1,001 m、4 电 1,053 m、5 电 1,105 m。
- **信号与探测**：EM 10,468、IR 6,389、CS 6,515 × 2,231 × 8,925（装甲 ×1.10）；雷达探测灵敏度 IR/EM/CS 各 80%；`calculator-signatures.png`。
- **手动电力**：雷达 3→2 电总览变 949 m / 2/5 电；武器 4→3 电爆发 DPS 变 3,445（75%）并提示武器供电不足；「自动分配」恢复。
- **部件换装**：护盾、动力、冷却、量子、雷达、飞控依次更换后自动重算；最终 17/17 段、冷却 29.5/25.1、雷达 1,230 m。
- **兼容性**：Avenger S1 护盾 22 款；Herald S1–S2 枪炮 47 款；F7A Hornet Mk II S3–S4 挂架 11 款并换 MSD-414/Assailant IV；Avenger 挂架可换 MSD-313。
- **保存与恢复**：保存含 `power`/`powerAuto`；重新载入恢复总览、护盾、飞控、电力；还原原厂正常。
- **边界**：Hull B 仅前 2 个护盾供电且无超载；Idris-M 可打开；旧版 Javelin 回退提示。
- **数据更新卡与手动检查**：显示 erkul `5.0.0-LIVE.13468618`；点击真实 CDN 检查返回「当前已是最新数据」。

### 2.2 v0.6 首页 / 资料库 / UEX 入口专项 QA（`tests/qa-home-v04.mjs`）

视口 390×844；共 **35 项断言，35/35 通过，0 个控制台错误**；结果见 [`home-v04-results.json`](qa/home-v04-results.json)。Screenshots：`home-v04-news-ship.png`、`home-v04-ship.png`、`home-v04-events.png`、`home-v04-status.png`、`home-roadmap-v072.png`、`home-campaign-v072.png`、`database-v04.png`、`uex-v04.png`。

通过项与关键输出：

- **数据概览条**：直接位于 `.home-hero` 之后、`.home-body`（最新情报）之前，`heroBottom=607.67`、`statsTop=561.67`、`statsBottom=631.45`、`newsTop=657.45`（压住主图下沿 46px，新闻在其下方 26px）；labels 为 收录舰船 / UEX 物品 / 制造蓝图 / 交易商品，值为 291 / 7,938 / 1,634 / 209。
- **自动计数模拟**：拦截 `uex-proxy/items/home`、Wiki blueprints API 与 UEX commodities API，返回 54,321 / 4,321 / 321；首页统计条自动更新为这四个值并写入 `starport.liveCounts.v1`。其余检查使用新鲜缓存避免外部源波动干扰；真实源读取在 Android 真机/模拟器上验证。
- 首页内容顺序为：**最新情报 → 今日舰船 → 活动日程 → 服务器状态 → 开发路线图 → 众筹里程碑**；`home-desktop` 已从首页移除，「我的」页仍保留桌面端预告；旧「航行终端」卡片数量与文字均为 0。
- v0.7.2 首页实测：官方路线图显示 LIVE 5.0、下一版本 5.1（Q1 2027 / 8 项计划特性）、后续 Star Citizen 1.0 与 Roadmap Roundup；众筹显示 $1,099,141,069、下一整数 1 亿美元里程碑 $1.1B、还差 $858,931、进度 99.1%、支持者 6,803,201 与较上次变化。
- 首页统计条在 390×844、375×667、430×932 三档尺寸下均通过 `check_design`。
- 官网头图：通过 Vite 同源代理真实读取当前官网首页，标题显示「RSI 官网头图 · Origin M60」，视频为 `media.robertsspaceindustries.com/ru4dv2toy97au/mp4_1280.mp4`，缓存中记录了官方内容 URL；每次挂载检查首页壳。
- **自动跟随模拟**：Playwright 拦截官网首页壳与内容片段，把首屏换为 `QA Hero 2957`；页面标题与视频 src 随之切换，缓存 `contentUrl`/`hero.title` 同步。证明当官方内容 URL 改变时，首页标题与视频会自动更新。
- 今日舰船：展示 MISC Prospector（按当天日期稳定选出）；存在「DPS 配装」「完整规格」「换一艘」操作；「换一艘」切换为 MISC Reliant Kore；收藏按钮写入 `starport.favorites.v1`；配装按钮带上对应 `ship` id。
- 活动日程：4 张 2 列卡片（光灯节、火红节、舰队周、奠基节）；四张本地图标均加载成功；本次运行（2026-12-23）光灯节显示「进行中」和「还剩 20 天」，其余未开始的节日显示「距今 45/141/190 天」（不再使用「还剩」）；每张显示日期区间；说明「其余日期按历年节奏预计，以官网公告为准」。
- 服务器状态：真实读取官方接口，显示「全部系统运行正常」、持续性宇宙/官网/战斗竞技场三行，更新时间与官方 Status 链接；官方状态变更模拟（`disrupted`/`down`）下正确显示「部分服务受影响」、官网「服务受扰 · 1 项事件」、战斗竞技场「服务中断」，持续宇宙保持「运行正常」。
- 入口链路：点击底部「图鉴」进入 `/codex`，页面标题「资料库」并显示蓝图/任务/物品三档；顶部「今日 UEX 物品图鉴」按钮（7,813 件物品 · 66 个分类）进入 `/uex`，标题「UEX 物品图鉴」，66 个分类；
- 「图鉴」在 UEX 页面保持底部高亮；搜索页的 UEX 分组链接指向 `/uex`，物品详情仍从 `/codex/item/:id` 打开并返回 UEX。

### 2.3 v0.6 语言 / 本地舰长档案 / 关于专项 QA（`tests/qa-profile-i18n.mjs`）

视口 390×844；共 **33 项断言，33/33 通过，0 个控制台错误**；结果见 [`profile-i18n-results.json`](qa/profile-i18n-results.json)。Screenshots：`settings-language-v05.png`、`settings-language-en-v05.png`、`settings-language-ja-v05.png`、`settings-language-tw-v05.png`、`profile-editor-v05.png`。

通过项与关键输出：

- 设置页顶部有四个语言选项（简体中文 / 繁體中文 / English / 日本語）；语言按钮名称始终保持母语原文，不随界面语言翻译。
- English 切换后：底栏 `Home / Ships / Loadout / Codex / Me`，页面标题 `Starport · Star Citizen Companion`，`<html lang="en">`；刷新后保持；`starport.language.v1 === "en"`。
- English 下 `/ships`、`/calculator?ship=…`、`/me` 的正文与 `placeholder`/`aria-label`/`title`/`alt` 属性均无未翻译中文；设置页属性也无残留。繁體中文切换后底栏为 `首頁 / 艦船 / 配裝 / 圖鑑 / 我的`，设置页为「外觀與設定」；日本語为 `ホーム / 艦船 / ロードアウト / 図鑑 / マイ`、`外観と設定`、`Starport · Star Citizen コンパニオン`。
- 关于区：简体显示「软件版本 v0.7.2」「GitHub 地址 github.com/Flanchan-Tech/Starport」，链接指向 `https://github.com/Flanchan-Tech/Starport` 且 `target=_blank`；English/日本語下对应标签本地化。2026-12-28 仓库公开后测试断言同步改为仓库地址（`tests/qa-profile-i18n.mjs`、`tests/webview-cdp-profile.mjs`）。
- 本地舰长档案：默认名「舰长」；点击「编辑档案」打开 BottomSheet；名字改为「星港测试舰长」并选择火箭预设头像后保存到 `starport.profile.v1`；刷新后恢复。
- 头像上传：选择一张本机 JPG，预览为 256×256 裁剪图，保存后以 JPEG data URL 存在 `starport.profile.v1`，刷新后仍显示；结果文件记录了 17,871 字节的压缩头像。
- 用户自定义名字在切到 English 后保持「星港测试舰长」，不被界面翻译；English 下档案编辑器的标题/字段/按钮均已本地化。
- 语言、档案与关于全部通过 Capacitor WebView 原生验证；详见 4.3。
- 另用同一无头 Edge 在 375×667 / 390×844 / 430×932 三种尺寸、English / 日本語 / 繁體中文 下扫描 `/settings`、`/me` 和 11 个主路由（`/`、`/ships`、舰船详情、`/calculator`、`/codex`、`/uex`、`/market`、`/me`、`/settings`、搜索、UEX 物品详情），无横向页面溢出。期间发现并修正了翻译后主题色卡 3 列、配装台右侧 DPS 标签在英文/日文下因 `nowrap`/固定宽度造成的溢出（改为可换行），以及部分属性 `aria-label` 中的残留中文（模板捕获与短语回退）。

### 2.4 v0.6 配装管理 / 分享 / 购物清单专项 QA（`tests/qa-loadout-v06.mjs`）

视口 390×844；共 **17 项断言，17/17 通过，0 个控制台错误**；结果见 [`loadout-v06-results.json`](qa/loadout-v06-results.json)。Screenshots：`loadout-toolbar-v06.png`、`loadout-manager-v06.png`、`loadout-shopping-v06.png`。

- 工具栏出现方案名输入框、保存/我的方案/分享导入/购物清单/还原原厂/舰船百科；更换护盾后购物清单徽章显示 1，清单按「部件」列出该护盾，可复制文本。
- 输入「满配 PVP 测试」保存到 `starport.loadouts.v1`；「我的方案」显示条目（舰船、DPS、日期）；载入后方案名与配置恢复；还原原厂后重新载入也能恢复。
- 分享码以 `SP1:` 开头，共 252 字符；无效码提示「分享码无效或已损坏」且不关闭弹层。
- 从 Gladius 切换到另一舰船后导入 Avenger 的分享码，页面自动切回 Avenger，方案名与改装的护盾恢复；删除方案后 localStorage 为空。
- English 下两个 `<textarea>` 的 `aria-label`/`placeholder` 全部翻译（共享码 `Share code for the current loadout`、导入 `Import share code` / `Paste share code`）。该项同时验证了 v0.6 对 textarea 属性翻译的修复，输入内容本身仍保持原文。
- 配装工具条在 390×844 下操作时无横向页面溢出；工具条在 375/390/430 三档、EN/JA/繁中下扫描，页面宽度均不超过视口。

### 2.5 v0.6 蓝图制造台专项 QA（`tests/qa-craft-v06.mjs`）

视口 390×844；共 **21 项断言，21/21 通过，0 个控制台错误**；结果见 [`craft-v06-results.json`](qa/craft-v06-results.json)。Screenshots：`craft-p4ar-v06.png`（制造台首屏 Q1000）、`craft-p4ar-stats-v06.png`（属性预览局部）。

- P4-AR Rifle 默认 Q500：伤害 12.0、射速 810 RPM、衍生 DPS 162.0；统一品质 1000 后伤害 12.9、射速 907 RPM、衍生 DPS 195.0，两个后坐力槽位因子相乘为 64.0%（与社区参考的 P4-AR 数值一致）。
- 只把 Iron 槽位调到 Q1000（其余 500）时，衍生 DPS 仍为 195.0，后坐力保持 100.0%，成品综合品质按材料用量加权为 **Q625**；批量 ×3 时 Aluminum 用量变为 0.04 × 3 = 0.12 SCU，综合品质仍为 Q625。
- 对称曲线（P4-AR）在 Q500 为 0%；API 中 30 条在 Q500 略离 1.0 的曲线已归一化为 0.0%（如 Corbel Core Crush 伤害减免），避免默认出现非零修正。
- 带最低品质门槛的 Clearcut Module（门槛 Q800）点击 500 预设后两个槽位都被抬到 Q800，不能低于门槛。
- 护甲 Corbel Core Crush 的最高温度显示物品基础值 `100.0 °C`（不是“基准未映射”）；舰船枪炮 10-Series Greatsword Cannon 显示耐久 850 HP、伤害 157.7、衍生 656.9 DPS。
- Bolide 的电力输出段数标注“段位 / 数据源未提供具体增减量，未计入模拟”；Aztalan 护腿显示组合槽位不支持品质模拟；1,631 张蓝图可模拟品质，1,634 张全部可选。
- 蓝图选择器自动打开并显示前 60 张；搜索 `P4-AR` 命中 7 条，选中后 URL 查询参数与页面标题同步；English 下制造台页面正文无未翻译中文。
- 制造台在 375×667 / 390×844 / 430×932、EN/JA/繁中下扫描无横向溢出。

### 2.6 v0.6.1 维克洛图鉴专项 QA（`tests/qa-wikelo-v061.mjs`）

视口 390×844；共 **21 项断言，21/21 通过，0 个控制台错误**；结果见 [`wikelo-v061-results.json`](qa/wikelo-v061-results.json)。Screenshots：`wikelo-catalog-v061.png`（维克洛图鉴首屏）、`wikelo-detail-v061.png`（兑换详情弹层）、`ships-codex-v061.png`（普通舰船图鉴与双模式切换）。

- 普通舰船图鉴：标题与计数显示 250 艘；模式切换为「全部舰船 250 / 维克洛 76」；普通搜索输入 `Wikelo` 得到空结果，确认 41 条维克洛特别版已不在普通图鉴出现。普通百科的用途/厂商计数同步改为 250 条口径。
- 维克洛图鉴：切到「维克洛」后 URL 变为 `/ships?view=wikelo`，标题为「维克洛图鉴」；76 张兑换卡全部渲染；分类计数为全部 76、载具 47、武器 11、护甲 10、装备 3、恩惠/货币 5；47 个载具入口均有详情链接，其中 8 个新版特别版显示「基础载具详情」，其余 39 个为独立维克洛变体记录。
- 搜索与直达：搜索 `Mirai Pulse` 命中基础型号回退条目，点击后打开 `/ships/<Pulse id>` 并显示 `Pulse`；搜索 `MISC Fortune` 点击后打开独立的 `MISC Fortune Wikelo Special` 详情；搜索 `Kopion` 命中 2 条含该材料的兑换，证明检索覆盖奖励名、任务名与配方。
- 兑换详情：弹层显示「可兑换奖励 / 所需材料 / 声望」；基础回退条目补充说明“暂无独立舰船资料，详情打开基础型号”。分类筛选「恩惠 / 货币」为 5 条、载具为 47 条、全部恢复 76 条；不存在的关键词显示空态并可“清除全部筛选”恢复 76 条。
- 数据：`SeekND/Wikelo` 社区数据（2026-12-21，版本 5.0）当前在售 76 条；17 条退役/下架装备兑换不列入；数据文件名/奖励名/任务名/配方保留英文原文，UI 外框在 English / 日本語 / 繁體中文下本地化；English 下正文和 `placeholder/aria-label/title/alt` 无未翻译中文。
- 页面在 375×667 / 390×844 / 430×932、EN/JA/繁中下扫描无横向溢出。普通百科的 47 条缺失本地缩略图引用已清空，避免无意义的 404 图片请求。

### 2.7 v0.6.2 配装电力 / 空置组件专项 QA（`tests/qa-loadout-v062.mjs`）

视口 390×844；共 **26 项断言，26/26 通过，0 个控制台错误**；结果见 [`loadout-v062-results.json`](qa/loadout-v062-results.json)。Screenshots：`loadout-power-scm-v062.png`（SCM 电力分配与双动力 ×0.6）、`loadout-power-nav-v062.png`（NAV 模式）、`loadout-empty-v062.png`（组件空置选项）。

- **动力装置并联**：Asgard 初始显示「2 台并联 ×0.6 · 合计 24 段」（2 × 20 × 0.6，和 5.0/Star Citizen Wiki API 的 `generation_segments=24` 一致）；关掉一台后显示「单台动力 · 合计 20 段」；两台都关时显示「全部关闭 · 0 段供电」和「无供电：动力装置已全部关闭或空置。」；再打开恢复 24 段。
- **武器 / 护盾 / 冷却器 / 维生**：Avenger Stalker 武器总开关关闭后 DPS / 持续 / Alpha / 导弹总伤均为 0；护盾关闭显示「护盾离线」且 5,250 HP 消失；双护盾中的左发生器单件关闭后为 2,625 HP / 回盾 554，主开关仍视为开启；主开关关闭会让两台发生器都离线，再开恢复 5,250 / 1,108；冷却器关闭显示「冷却器 已关闭」且有效制冷 0.0；生命维持关闭标记「已关闭」。
- **SCM / NAV**：NAV 模式下武器与护盾行显示「仅 SCM」，量子引擎变为「在线」并占用供电；DPS = 0、护盾离线，且不再错误显示「武器供电不足」；切回 SCM 恢复 4,593 DPS / 5,250 HP。
- **空置组件**：护盾槽位面板有「空置」选项；左护盾发生器空置后该行显示「空置 / 槽位留空」，右侧护盾仍工作（2,625 HP / 554 回盾）；之后可以把新护盾装回空槽。
- **保存 / 分享往返**：在 NAV + 冷却器关闭 + 一个护盾空置的状态保存，`starport.loadouts.v1` 中 `shipMode=NAV`、`disabled` 含冷却器槽位、`components` 包含空字符串；从 `SP1:` 分享码重置后再导入，模式、冷却器开关和空盾槽全部恢复。
- 页面在 375×667 / 390×844 / 430×932、EN/JA/繁中下扫描无横向溢出；新电力开关的按钮均满足 44px 点击区；English 下正文与 `placeholder/aria-label/title/alt` 无未翻译中文。

### 2.8 v0.7.0 贸易航线与采矿求解专项 QA（`tests/qa-trade-mining-v070.mjs`）

视口 390×844；共 **35 项断言，35/35 通过，0 个控制台错误**；结果见 [`trade-mining-v070-results.json`](qa/trade-mining-v070-results.json)。Screenshots：`trade-routes-v070.png`、`trade-route-v070.png`、`mining-solver-v070.png`、`mining-solver-chart-v070.png`（见下文“截图”）。

- **贸易默认**：24 条候选；首条为 `Rayari Cantwell → Shubin SMCa-8 → Terra Gateway → Rayari Cantwell`，3 个航段、回环、利润最高；摘要显示全宇宙任意起点 / 696 SCU / 预算不限 / 回环 / 仅安全区。
- **过滤与切换**：关闭仅安全区得到 Pyro 航线 `Jackson's Swap → Seer's Canyon → Terra Gateway → Jackson's Swap`；仅安全区下选 Pyro 起点为空态，选 Stanton 恢复；关闭回环后无回环标签；最多 2 站后所有候选均为 2 段；复制路线出现「航线已复制」。
- **采矿默认**：17 款激光 / 29 款模块 / 6 款装置口径；默认目标 15,000 kg / 35% / 30 m 可破岩；默认 Helix I + Rieger-C3 + Focus III 显示 **152,100 aUEC**、修正抗性 **24.5%**、绿区 **×0.83**、最大可破质量 **17,483 kg**；曲线有 2 条配装线和目标点。
- **求解器**：默认推荐含采矿装置；28,000 kg / 50% 目标先显示无法破岩，应用求解器首条（Impact II + 3× Vaux-C3 + Sabir）后可破岩；允许主动模块后推荐 Surge 组合；最大可破质量排序首位为 Helix II + 3× Surge + Sabir；关闭装置后无装置；Helix II 显示 3 个模块槽。
- **距离与本地化**：默认目标距离改为 50 m 时显示「超出最大射程」；English 下两页正文与 `placeholder/aria-label/title/alt` 无未翻译中文；375 px / 430 px 无横向溢出。另做了 375 / 390 / 430 × 简中 / 繁中 / English / 日本語 × 两页的 24 组宽度扫描，无横向溢出；English 页面无未翻译中文。

### 2.9 v0.7.1 中文游戏数据专项 QA（`tests/qa-game-zh-v071.mjs`）

视口 390×844；共 **29 项断言，29/29 通过**、0 个控制台错误；结果见 [`game-zh-v071-results.json`](qa/game-zh-v071-results.json)。

覆盖映射覆盖率（8,653 条；任务标题 437 / 描述 129 / 蓝图 1,610 / 商品 190 / UEX 物品 6,823 / 贸易终端 112）、关键名称、默认贸易航线与起点星系、蓝图名称/类别/占位记录、任务标题/简报/地点、中文矿石与舰船搜索、市场商品名、舰船购买地点、繁體中文搜索（大劍）与繁简地点转换、English / 日本語保持英文游戏数据、设置页动态切换语言，以及 375 / 430 宽度无横向溢出。详见 [`docs/findings/chinese-localization.md`](findings/chinese-localization.md)。

### 2.10 v0.7.2 首页路线图 / 众筹里程碑专项 QA（`tests/qa-home-feeds-v072.mjs`）

视口 390×844；共 **11 项断言，11/11 通过**、0 个 JavaScript 错误；结果见 [`home-feeds-v072-results.json`](qa/home-feeds-v072-results.json)。

用固定 RSI roadmap / Star Citizen Wiki stats fixture 验证：六个首页区块且首页不再出现桌面端卡片、路线图 LIVE / 下一版本 / 4 项特性 / 后续版本 / 更新日期 / Roundup 链接、众筹总额 / 下一 $1.1B 里程碑 / 还差金额 / 99.1% / 支持者 / +$567K 与 +1,102、`starport.rsi.roadmap.v1` 与 `starport.campaign.v1` 缓存、「我的」页仍保留桌面端预告、English / 日本語 对新卡片文案的翻译、API 返回 500 时的可重试占位。详见 [`docs/findings/home-feeds.md`](findings/home-feeds.md)。

## 3. 自动数据更新机制验证

- **运行时构建器一致性**：在浏览器中实际执行 `src/lib/erkul.ts` 的完整链路（下载 manifest + 枪/导弹/挂架/组件等族 + 201 艘舰船 + 29 辆地面载具 blob，解压、重建）约 20–40 秒（桌面无头 Edge，视网络波动）。输出：291 条舰船（230 条 5.0 + 61 条旧版）、140 枪、61 导弹、123 挂架、444 组件；230 艘 5.0 舰船的原厂驾驶位 DPS 与内置数据逐艘一致（0 差异），Avenger 的 EM/IR/CS 与 `crossSection` 样例均与构建时输出一致（EM 10,468.2 / IR 6,388.8 / CS 6,515.3 × 2,230.8 × 8,925.4）。
- **本机保存/恢复链路**：把运行时构建结果写入 IndexedDB 后刷新，DataProvider 能读取更新后的版本和「本地自动更新」来源；「恢复内置数据」后回到内置版本与「内置快照」。测试使用独立浏览器上下文。
- **版本检查**：设置页「立即检查更新」真实访问 erkul CDN；当前与远端同为 `5.0.0-LIVE.13468618` 时返回「当前已是最新数据」。v0.6.2 浏览器回归中该步骤仍通过；v0.7.2 的最终一次 qa-calculator 重跑中，设置页手动更新需要下载 erkul 目录并在 60 秒内未完成，最后一步等待超时（前 51 项通过），属于第三方数据源速度/网络环境而非代码失败。
- **Android 真机**：Xiaomi 13 安装 v0.3.0 后，WebView 内访问 erkul CDN 成功；启动自动检查后设置页显示已是最新、自动检查状态落盘，`starport-data` IndexedDB 已创建。v0.7.0 / v0.7.1 / v0.7.2 未改动自动更新模块代码。
- **未模拟真实新版本**：当前在线版本等于内置版本，未把远端伪装成更高版本走完整下载；需要在后续 5.0.x/5.1 发布时做一次真实增量验收。

## 4. Android 构建、签名与原生 WebView 验证

- 构建：`gradlew.bat assembleRelease --no-daemon`（JDK 25，Android SDK Platform 37 / Build-Tools 37，AGP 9.4.1，Gradle 9.8.2）；中文路径工程已配置 `android.overridePathCheck=true`。
- 产物：`release/starport-0.7.2-android.apk`，26,968,986 字节（约 26.9 MB）；`applicationId=com.starport.companion`，`versionName=0.7.2`，`versionCode=13`，`minSdk=26`，`targetSdk=37`，`application-label=星港`。
- 签名：`apksigner verify --verbose --print-certs` 通过（APK Signature Scheme v2，debug 证书 `C=US, O=Android, CN=Android Debug`，证书 SHA-256 `2d094f9518592578faddfb4d9fd3113190bfe5baa31ffe18b7fdfe7a008e9b61`）。APK SHA-256：`79e7b6a17a89eb89b6401b07ddf47dc62ba631de2dc944bec950ce6228d5d30e`。
- 两台设备：Android 16（API 36）x86_64 模拟器（无硬件 GPU，视口 540×1100 / density 210）与 **Xiaomi 13（M2102K1G，Android 13，1080×2400，density 396）** 真机；真机由 v0.5.1 通过 `adb install -r` 覆盖升级，v0.7.2 安装在两台设备上。
- 2026-12-28 仓库整理后，Android 工程移到 `platforms/android/` 并从这里重新执行 `npm run build`、`npx cap sync android` 与 `gradlew assembleRelease`；随后为接入 GitHub 仓库链接（`src/lib/about.ts`）再次构建，产物刷新为上述哈希。下方原生 QA 结果来自同一 v0.7.2 应用代码在目录迁移前的签名包；迁移后已重新执行浏览器首页/路线图/中文映射专项与构建验证，并将 GitHub 链接相关测试断言更新为 `https://github.com/Flanchan-Tech/Starport`。
- 2026-12-29 按维护者要求把 release buildType 改为 Android debug 签名（`signingConfigs.debug`）并重新构建 APK，大小、SHA-256 与证书以上述为准；应用代码与 Web 资源未变，APK 随 GitHub Release `v0.7.2` 发布。

### 4.1 原生首页 / 图鉴 QA（`tests/webview-cdp-home.mjs`）

| 设备 | 断言 | JS 异常 | 网络错误日志 | 结果文件 |
| --- | --- | --- | --- | --- |
| Android 16 模拟器 | 29/29 通过 | 0 | 0 | `docs/qa/native-home-results.json` |
| Xiaomi 13（Android 13） | 29/29 通过 | 0 | 0 | `docs/qa/native-home-results-phone.json` |

设备上实测通过：

- 原生 HTTP 直连：通过 `window.Capacitor.Plugins.CapacitorHttp.get` 读取官方 status（HTTP 200，包含 Persistent Universe）；**清除 RSI/计数缓存并重载后**，首页标题仍为「RSI 官网头图 · Origin M60」，视频为官方 URL，`starport.rsi.hero.v2` 缓存重新写入，状态三行实时出现。这说明首页与状态不是只依赖首次安装或浏览器数据。
- **自动计数**：清除 `starport.liveCounts.v1` 后，UEX 物品页（CapacitorHttp）、Wiki 蓝图计数与 UEX 商品计数重新拉取，首页四格显示 291 / 7,938 / 1,634 / 209；`starport.liveCounts.v1` 写入完整缓存。两台设备结果一致。
- 统计条位置与过渡：`home-hero → home-stats glass → page-pad home-body`，手机 `heroBottom=640.00`、`statsTop=594.00`、`newsTop=689.39`，压住主图下沿并在新闻上方留出间距。
- 路线图 / 众筹：清空 `starport.rsi.roadmap.v1` 与 `starport.campaign.v1` 后重载，首页显示官方 Release View 的 LIVE 版本、下一版本与计划特性；众筹显示累计金额、下一里程碑、支持者和进度，并重新写入缓存。
- 真机视频播放抽查：页面加载后视频 `readyState=4`、`paused=false`、`currentTime` 正在推进（1280×720，官方 1280 mp4）。
- 内容顺序与航行终端移除；今日舰船操作（换一艘 → MISC Reliant Kore；收藏 → localStorage；DPS/完整规格入口）；四张节日卡与图标、倒计时（进行中显示剩余天数、未开始显示距今天数）、2×2 网格；三行官方状态和总览。
- 「图鉴」进入资料库（蓝图 1,634 / 任务 717 / 物品 7,813），点击「今日 UEX 物品图鉴」进入 `/uex`（66 个分类），「图鉴」保持高亮。
- 测试前快照 WebView localStorage，测试后恢复并返回首页，不留下测试收藏或设置。

截图：真机 `android-home-v04-top-phone.png`（已包含恢复后的数据概览条）、`android-home-v04-ship-phone.png`、`android-home-v04-events-phone.png`、`android-home-v04-status-phone.png`、`android-database-v04-phone.png`、`android-uex-v04-phone.png`；模拟器同名无 `-phone` 后缀文件。资料库真机截图改用系统截屏（`adb shell screencap`），避免 CDP 截屏在页面切换瞬间出现旧合成层残影；实际 DOM 几何与检查工具均显示无重叠。

### 4.2 原生配装回归（`tests/webview-cdp-calculator.mjs`，v0.7.2）

| 设备 | 断言 | JS 异常 | 网络错误日志 | 结果文件 |
| --- | --- | --- | --- | --- |
| Android 16 模拟器 | 18/18 通过 | 0 | 0 | `docs/qa/native-calculator-results.json` |
| Xiaomi 13（Android 13） | 18/18 通过 | 0 | 0 | `docs/qa/native-calculator-results-phone.json` |

两台设备上实测通过：

- Avenger Stalker 原厂总览：护盾 5,250 / 回盾 1,108、供电 14/14、冷却 27.2/19.1、雷达 1,001 m（3/5 电）、量子 61.2 Gm、SCM 262 / 极速 1,425。
- 船况面板与雷达逐段供电、探测灵敏度、EM/IR/CS 信号；手动 2 电雷达、自动恢复、部件/挂架换装、保存/重载、Hull B 供电上限、Idris-M、旧版 Javelin 回退。
- 模拟器在 v0.3.0 曾记录 1 条外部资源 `ERR_TIMED_OUT`；v0.7.2 本次运行网络错误为 0。

### 4.3 原生语言 / 档案 / 关于 QA（`tests/webview-cdp-profile.mjs`）

| 设备 | 断言 | JS 异常 | 结果文件 |
| --- | --- | --- | --- |
| Android 16 模拟器 | 18/18 通过 | 0 | `docs/qa/native-profile-results.json` |
| Xiaomi 13（Android 13） | 18/18 通过 | 0 | `docs/qa/native-profile-results-phone.json` |

设备上实测通过（测试结束把 WebView localStorage 恢复到进入前状态）：

- 设置页四个语言选项完整；简体默认选中；关于区显示「软件版本 v0.7.2」「GitHub 地址 github.com/Flanchan-Tech」（该轮原生测试包所用链接；2026-12-28 后关于页已改为 `github.com/Flanchan-Tech/Starport`，浏览器断言与 APK 同步更新），GitHub 链接 `href` 正确。
- English 切换后底栏 `Home / Ships / Loadout / Codex / Me`、设置页标题与关于条目变为英文；写入 localStorage 并在重载后保持；繁體中文、日本語切换与对应底栏/设置文本均正确；返回简体后自定义档案名不被翻译。
- `/me` 在 English 下默认名为 `Captain`；BottomSheet 标题为 `Edit captain profile`；改名为 `Captain Vega`、点选火箭预设头像并保存到 `starport.profile.v1`；重载后头像与名字保持。
- 语言切换不改动用户自己填写的名字；原生 `<html lang>`、页面标题与 DOM 文本在 Android WebView 中同步；没有 JS 异常。
- 同轮回归：首页 29/29（含路线图/众筹）、配装 18/18、语言/档案 18/18、配装/制造/维克洛专项 19/19、配装电力专项 12/12 —— 两台设备均 0 JS 异常、0 条网络错误日志（模拟器第一次运行因 UEX 商品源短暂超时导致缓存不完整，重试后通过）。

### 4.4 原生配装管理 / 蓝图制造 / 维克洛 QA（`tests/webview-cdp-v06.mjs`）

| 设备 | 断言 | JS 异常 | 网络错误日志 | 结果文件 |
| --- | --- | --- | --- | --- |
| Android 16 模拟器 | 19/19 通过 | 0 | 0 | `docs/qa/native-v06-results.json` |
| Xiaomi 13（Android 13） | 19/19 通过 | 0 | 0 | `docs/qa/native-v06-results-phone.json` |

设备上实测通过（测试结束把 WebView localStorage 恢复到进入前状态并返回首页）：

- 配装台默认舰船：工具栏出现；更换第一个护盾后购物清单出现该部件；输入「原生方案测试」保存成功，「我的方案」显示方案名与 DPS；生成 `SP1:` 分享码；还原原厂后导入分享码能恢复方案名与被改装的护盾。
- 蓝图制造台（P4-AR）：默认 Q500、衍生 DPS 162.0；统一品质 1000 后 Q1000、195.0 DPS、后坐力 64.0%；仅把 Iron 调到 Q1000 后成品综合品质为 Q625。
- 从 `/craft` 进入时蓝图选择器自动打开并列出 60 项；`/craft?blueprint=…` 直接加载。
- 舰船百科：普通模式显示 250 艘 / 维克洛 76 项；普通搜索输入 `Wikelo` 为空；切到维克洛后列出 76 条、47 个载具链接；搜索 `Mirai Pulse` 命中“基础载具详情”，点击后打开基础型号 `Pulse` 详情；兑换详情弹层显示奖励、材料与声望。
- WebView 中无 JS 异常、无网络错误日志；新增页面在 Android WebView 正常渲染。

### 4.5 原生配装电力 / 空置 QA（`tests/webview-cdp-loadout-v062.mjs`）

| 设备 | 断言 | JS 异常 | 网络错误日志 | 结果文件 |
| --- | --- | --- | --- | --- |
| Android 16 模拟器 | 12/12 通过 | 0 | 0 | `docs/qa/native-loadout-v062-results.json` |
| Xiaomi 13（Android 13） | 12/12 通过 | 0 | 0 | `docs/qa/native-loadout-v062-results-phone.json` |

- Asgard：2 台供电并联 ×0.6 = 24 段；关一台变 20 段；再开恢复 24 段。
- Avenger：武器总开关关闭后 DPS 0，再开恢复 4,593；护盾总开关关闭显示「护盾离线」，再开恢复 5,250 HP / 1,108 回盾；组件面板含 1 个「空置」选项，空置左护盾后只余右护盾（2,625 HP），重置后恢复。
- NAV 模式：`SCM / NAV` 切换后量子引擎在线、武器与护盾显示「仅 SCM」并离线，DPS 0、护盾离线；不再出现武器欠压警告。
- 两台设备均 0 JS 异常、0 条网络错误日志。

### 4.6 原生贸易航线 / 采矿求解 QA（`tests/webview-cdp-trade-mining-v070.mjs`）

| 设备 | 断言 | JS 异常 | 网络错误日志 | 结果文件 |
| --- | --- | --- | --- | --- |
| Android 16 模拟器 | 12/12 通过 | 0 | 0 | `docs/qa/native-trade-mining-v070-results.json` |
| Xiaomi 13（Android 13） | 12/12 通过 | 0 | 0 | `docs/qa/native-trade-mining-v070-results-phone.json` |

- 原生 `/trade`：24 条候选；默认摘要与首条 3 段回环航线；关闭仅安全区后首条转为 Pyro 的 Jackson's Swap / Seer's Canyon；最多 2 站后样本为 2 段。
- 原生 `/mining`：默认 152,100 aUEC / 24.5% / ×0.83；28k 目标无法破岩，应用首选解法后激光 ID 113 且可破岩；允许主动模块后推荐 Surge；切回 Helix I 并将距离改为 50 m 后显示超出最大射程。
- 两台设备均 0 JS 异常、0 条网络错误日志。

### 4.7 原生中文游戏数据 QA（`tests/webview-cdp-game-zh-v071.mjs`）

| 设备 | 断言 | JS 异常 | 网络错误日志 | 结果文件 |
| --- | --- | --- | --- | --- |
| Android 16 模拟器 | 7/7 通过 | 0 | 0 | `docs/qa/native-game-zh-v071-results.json` |
| Xiaomi 13（Android 13） | 7/7 通过 | 0 | 0 | `docs/qa/native-game-zh-v071-results-phone.json` |

覆盖中文蓝图名称/类别与占位记录、中文任务简报、中文贸易路径、舰船购买地点、中文矿石搜索，以及动态切换 English 后恢复英文游戏名。两台设备均 0 JS 异常、0 条网络错误日志。

### 4.8 已知限制

- **模拟器 Wi-Fi**：模拟器启动后 `wlan0` 初始为无载波/未连接，需执行 `adb shell cmd wifi connect-network AndroidWifi open`；未连接时首页统计无法刷新且会出现外部请求错误。连接并重启 App 后，最终首页 29/29、配装 18/18、语言/档案 18/18、v0.6 专项 19/19 + 电源专项 12/12 + 贸易/采矿专项 12/12 + 中文数据专项 7/7 且均 0 JS 异常。这是模拟器环境问题，与 App 无关；Android 13 真机无此问题。
- 模拟器没有硬件 GPU、无视频硬解，首页视频可能需要额外缓冲或点击播放；Xiaomi 13 真机已验证视频 `readyState=4` 且正在播放。
- RSI 官网首页/Status/Release View 接口不提供 CORS，UEX `/items/home` 只允许同源：Android 走 CapacitorHttp（已验证），浏览器开发走 Vite 代理（`/rsi-proxy`、`/rsi-status-proxy`、`/uex-proxy`）；静态 Web 生产构建依赖 AllOrigins 兜底，若该中转不可用，首页保留 M60、状态显示错误或缓存、计数保留缓存或内置数量，路线图显示上次缓存或重试占位。若 RSI 首页结构改版，需要更新 `src/lib/rsi.ts` 的解析选择器。
- **统计条的数字口径**：舰船数随 erkul 数据更新；UEX 物品数当前来自 UEX 网站 `Listing N items`（7,938），交易商品数来自 UEX commodities API（209），蓝图数来自 Wiki API `meta.total`（1,634）。它们可能大于随包明细（UEX 明细仍 7,813）。UEX 物品完整清单与蓝图清单的自动增量更新不在本次范围；若来源失败，统计条保留上次缓存或内置明细数。
- 活动日期：光灯节 2956 为 RSI 社区活动页日期；2027 火红节/舰队周/奠基节日期为社区预估，界面已有「以官网公告为准」提示，后续需要跟随官方公告维护。
- 自动更新只更新 erkul 数据，蓝图/任务/UEX 快照不更新（首页统计条是独立的来源总量刷新，见上条）；Android 8–12 未测试；当前测试设备为 Android 13（Xiaomi 13）与 Android 16 模拟器。正式上架前建议将 `capacitor.config.ts` 的 `webContentsDebuggingEnabled` 设为 `false` 并重新构建。
- **多语言范围**：英文/日文 UI、按钮、提示、数据标签随语言切换；日本語下游戏数据保持英文原文，不逐句日译；繁體中文对整段中文内容做 OpenCC 转换。v0.7.1 起，简体 / 繁體中文使用 42Kit global.ini 映射显示游戏名称、任务、蓝图、矿石与地点（覆盖见 `docs/findings/chinese-localization.md`）；English / 日本語 仍保持英文游戏数据。语言选项的母语名称不翻译。翻译字典是离线随包的，不依赖在线翻译服务。
- **本地舰长档案**：名字和头像只存本机 `starport.profile.v1`；头像上传会裁为 256×256，清除应用数据/卸载会丢失；名字上限 24 个字符。默认名随界面语言（舰长/Captain/艦長），自行填写的名字不会被翻译。
- **GitHub 地址**：设置条目指向项目仓库 `https://github.com/Flanchan-Tech/Starport`（`src/lib/about.ts` 的 `APP_GITHUB_URL`）；2026-12-28 替换地址后已重新构建 APK 并刷新本记录中的哈希。软件版本从同一文件读取。
- **配装管理 / 分享 / 购物清单**：方案只在本机 `starport.loadouts.v1`（最多 30 套，按配置去重）；`SP1:` 是未加密的 Base64URL JSON，只含与原厂不同的挂点、部件、手动供电、SCM/NAV 模式、系统开关与空槽；导入时不兼容项回退原厂。购物清单是逐项差集，不含价格、库存或采购路线（当前 UEX 行情数据未接入该弹层）。输入名称为空时保存为「舰船名 · 爆发 DPS」。
- **电力模拟（v0.6.2）**：支持 SCM/NAV、系统与单件断电、空槽和 2–3 台动力并联；不模拟组件损伤/耐久、继电器/保险丝、电力节流、完整热容/热传导与武器电容曲线；3 台以上并联效率用近似系数（3 台 ×0.55、4 台及以上 ×0.5），少数舰船（如 Scorpius Antares）与通用曲线的差异未做特例；本机 LIVE 4.10.0 文件仅作只读版本核对，规则核对主要基于 5.0 数据与公开 API，详见 `docs/findings/power-network.md`。
- **贸易航线（v0.7.0）**：UEX 2026-12-24 常见单程航线的离线快照（7,730 条）；搜索为束搜索而非全量穷举；不含燃料、时间、风险、货柜限制，且不参与自动更新。仅安全区按排除 Pyro 定义。
- **采矿求解（v0.7.0）**：单激光头、最多 3 个模块槽、最多 1 个装置；破岩为社区线性模型（非 CIG 官方）；没有 RS 信号表、矿点分布、精炼厂、多激光头/多船员、充能与热过程；参考造价缺失时显示 `≥`。详见 `docs/findings/mining.md`。
- **首页路线图与众筹数据（v0.7.2）**：路线图首次无缓存需下载约 866 KB 官方看板，之后 6 小时本地缓存；多数 feature 名称保持英文，状态标签翻译；命中 42Kit 译名的条目会跟随中文。众筹统计来自 Star Citizen Wiki API 日级快照，非 RSI 实时到账；下一里程碑按下一整数 1 亿美元计算，是展示口径而非官方 stretch goal。无缓存且网络失败时显示可重试占位，不编造数据。
- **蓝图制造台**：品质快照 `4.10.3-LIVE.13165946`；3 张 Aztalan 护腿含组合槽（ASPECTS）不支持模拟；电源段数（additive pips）因 API 没有增减量只显示说明；护甲减伤、量子燃料消耗与部分属性暂无基础值映射，仅显示倍率；武器后坐力基础值以 100% 归一化。Q500 归一、跨槽位因子相乘、混装加权平均与“成品综合品质”为社区拆解/规划估算（见 `docs/DATA_SOURCES.md` 第 7 节），最终以游戏内制造机为准；制造台数据不参与 erkul 自动更新。
- 旧版 `tests/webview-cdp-test.mjs`（首页/舰船/详情/配装/资料库/UEX 基线巡检）已同步改为点击「图鉴」进入资料库，再点击 UEX 入口进入分类卡；v0.7.2 的功能验收以 `tests/qa-game-zh-v071.mjs`、`tests/webview-cdp-game-zh-v071.mjs`、`tests/qa-craft-v06.mjs`、`tests/qa-loadout-v06.mjs`、`tests/qa-wikelo-v061.mjs`、`tests/qa-loadout-v062.mjs`、`tests/qa-trade-mining-v070.mjs`、`tests/webview-cdp-v06.mjs`、`tests/webview-cdp-loadout-v062.mjs`、`tests/webview-cdp-trade-mining-v070.mjs`、`tests/qa-profile-i18n.mjs`、`tests/webview-cdp-profile.mjs`、`tests/qa-home-v04.mjs`、`tests/qa-home-feeds-v072.mjs`、`tests/webview-cdp-home.mjs`、`tests/qa-calculator.mjs`、`tests/webview-cdp-calculator.mjs`、`tests/qa-desktop-layout.mjs`、`tests/qa-windows-game-tools.mjs` 和 `tests/smoke.mjs` 为准。

## 5. Windows 桌面版验证（Tauri 2 + WebView2，2026-12-29）

### 5.1 构建

- 工具链：Rust `1.101.0`（stable-x86_64-pc-windows-msvc）、Tauri CLI `2.13.1`、WebView2 Runtime `159.0.4402.78`、Node 24；Rust 依赖通过 sparse 镜像下载（`rsproxy.cn`），只影响本机构建环境，不写入仓库。
- `cargo check` 通过；`platforms/windows` 下 `npm run build`（即 `tauri build`）成功，Rust release 编译约 6 分钟（首次），NSIS 打包成功。
- 产物：
  - `platforms/windows/src-tauri/target/release/starport.exe`（38,789,120 字节）
  - `platforms/windows/src-tauri/target/release/bundle/nsis/Starport_0.7.2_x64-setup.exe`（27,427,796 字节，约 26.2 MiB）
- 本地发布副本（不提交）：
  - `release/starport-0.7.2-windows-x64-setup.exe`，SHA-256 `c2fc34206c9d27249a1148f6323636aaf5d82a9262b824fb6e768a057096d47e`
  - `release/starport-0.7.2-windows-x64-portable.zip`（28,590,982 字节），SHA-256 `6738b85f42c823f387395a3082aca33f16e67b80960729c5a375b83ceff765b9`

### 5.2 Web 端桌面布局回归（`tests/qa-desktop-layout.mjs`）

结果文件：`docs/qa/desktop-layout-results.json`，**25/25 通过，0 JS 错误**。

| 视口 | 检查 |
| --- | --- |
| 1440×900 | 固定侧边栏（240px）出现、底部标签栏隐藏、主导航/工具/设置入口齐全；顶部级页面移除手机样式工具条；首页 12 列重排为 `ship → news+campaign → events+roadmap → status`；舰船 3 列**纵向图片卡片**（媒体宽度占卡片 99%）；舰船模式切换 + 搜索同一行且边缘对齐内容区；行情搜索 + 排序 chips 同一行；资料库 tabs + 搜索同一行；行情/资料库 2 列等宽卡片；筛选底部弹层变为 820px 居中对话框；配装台 `360px` 侧栏 + 主栏；设置/机库双栏；无横向溢出 |
| 1100×720（最小窗口） | `/`、`/ships`、`/calculator`、`/codex`、`/uex`、`/market`、`/craft`、`/trade`、`/mining`、`/me`、`/settings`、`/search`、`/ships?view=wikelo` 全部无横向溢出；侧边栏无需内部滚动即可完整显示 |
| 390×844（移动端回归） | 侧边栏不渲染、`tabbar` 仍为 5 项、移动布局无横向溢出 |

### 5.3 实际 WebView2 运行时（CDP 验证）

验证使用 **debug QA 构建**：通过 `tauri build --debug --no-bundle --config <QA 配置>` 临时在窗口配置中加入 `additionalBrowserArgs: "--remote-debugging-port=9222"`，然后以 Playwright `connectOverCDP` 连接。该调试端口**不写入**正式 `tauri.conf.json` / 发布包。

- 应用实际窗口标题为「星港 · 星际公民辅助终端」，WebView2 视口为 1284×781（测试机屏幕 1280×800，窗口被系统约束）；侧边栏可见、底部标签栏不存在，侧边栏底部显示「Windows 桌面版」。
- 首页实时数据：RSI 官网头图（Alpha 5.0: New Horizons）加载；服务器状态「全部系统运行正常」（3 系统）；Release View 下一版本 5.1；众筹 `$1,100,786,506`；首页计数更新为 UEX 物品 7,963 / 蓝图 1,721 / 商品 209（经 Rust 桥接，非内置 7,813 / 1,634）。
- 平台桥实测：`http_request` 返回 RSI 首页（200，24,024 字节 base64）、RSI Status（200，3 系统 JSON）、Wiki stats（200）、UEX `items_prices`（200）、UEX `commodities`（200）等；UEX/Cloudflare 偶发连接中断或 `decoding response body`，`appFetch` 会重试一次（350ms 后）。
- 端到端：`/#/ships` 经侧边栏点击进入，显示 18 张舰船卡片；`Ctrl+K` 打开 `/#/search`（搜索星港）；`/#/settings` 显示「星际公民辅助终端 · Windows」与「星港 Windows 桌面版…」文案；`/#/me` 显示「Windows 桌面版 · 完整功能已就绪」。
- erkul 自动更新：设置页显示「当前已是最新数据（erkul 5.0.0-LIVE.13486822）」，本地数据已从内置 `13468618` 升级到 `13486822`；说明二进制响应、base64 解码与 raw-deflate 解压在 WebView2 中工作正常。
- 行情端到端：`/#/market?q=Saldynium` 点击商品，居中弹层加载 1 条终端报价（弧光集团采矿站 045，34,000,000 aUEC/SCU）；无 JS 错误。
- **已知限制**：UEX 由 Cloudflare 保护，短时间快速连续请求会出现限流/断流；失败时保留缓存并显示可重试错误。测试机由 1280×800 桌面约束，无法显示 1360×860 完整默认窗口尺寸；布局在 1440×900、1100×720 浏览器视口中均验证通过。Windows 构建未做代码签名；Tauri 原生游戏能力见 5.4。

### 5.4 Windows 原生游戏工具（2027-01-01，`game.rs` / `localization.rs` + WebView2 实测）

**Rust 单元测试**：在 `platforms/windows/src-tauri` 下 `cargo test` **7/7** 通过，覆盖 `Game.log` 会话 / 路线 / 操作解析、载具名称归一、`user.cfg` 语言行替换与注释 / CRLF 保留、汉化文件键值校验、ISO 时间戳换算。

**真实 E 盘只读验证（WebView2 CDP）**：

- 目录检测：识别 `E:\Roberts Space Industries\StarCitizen\LIVE` 与 `PTU`；LIVE `Game.log` 2,014,770 字节；`global.ini` 11,167,371 字节、94,907 键；`user.cfg` 为 `g_language = chinese_(simplified)` / `g_languageAudio = english`。
- 日志解析：2 个 PU 会话（11:59:37→12:12:38 = 13 分 01 秒；12:48:46→13:34:21 = 45 分 36 秒），合计 58 分 37 秒；5 艘载具（HM6 Auxilia、Liberator、HM6 Centurion、MTC、MDC）；92 条事件：区域通知 4、登舰 16、离舰 16、驾驶控制释放 13、站内交通 7、载具出货 8、载具入库 18、配装调整 2、索赔 4、会话开始 / 结束各 2。两段会话的区域推断均为 `Area18`（只认城市名，不被 `TransportManager_Elevator_*` 干扰）。
- 当前状态识别：LIVE `global.ini` 的 SHA-256 `de005d55…` 匹配 42Kit 双语汉化（`match=hash`），`user.cfg` 已启用中文，游戏未运行；界面显示「双语汉化 · 已安装 · 已启用」。
- 测试前后 E 盘 `global.ini` / `user.cfg` / `Game.log` 的 SHA-256 与大小不变（只读）。

**沙盒注入 / 备份 / 恢复（`_qa/game-tools-sandbox/LIVE`：合成 `Game.log` 51 行、占位 `Data.p4k`、带注释与 CRLF 的自定义 `user.cfg`、837,783 字节旧 `global.ini`）**：

| 项目 | 结果 |
| --- | --- |
| 四档下载校验 | 完整 10,805,239 字节 SHA `cbc12009…`；双语 11,167,371 字节 SHA `de005d55…`；半汉化 10,778,331 字节 SHA `06b096f2…`；英文原版 11,304,293 字节 SHA `2f95fad1…`；均 94,907 键值、UTF-8 BOM |
| 缓存复用 | 二次注入半汉化 / 英文原版时 `usedCache=true`（HEAD `Content-Length` 相等）；首次下载 `usedCache=false` 并持续回传进度事件（0%→41%→100%） |
| `user.cfg` | 保留注释、`r_DisplayInfo`、`r_MotionBlur`、CRLF 与 `g_languageAudio = english`，仅 `g_language` 变为 `chinese_(simplified)` |
| 备份 | 注入前备份 `global.ini` + `user.cfg` 到应用数据目录 `game-tools\localization\backups\<rootHash>\<timestamp>`，manifest 记录原变体 / 大小 / 哈希 / 语言 |
| 恢复 | 恢复最近备份后 `global.ini` 与 `user.cfg` 的 SHA-256 与测试前完全一致；同时新增「恢复备份前」快照，可再次还原 |
| 运行保护 | 以同名测试进程模拟 `StarCitizen.exe` 运行中：`gameRunning=true`，安装与恢复均被拒绝；界面禁用按钮并显示警告 |
| 合成日志 UI | 2 个 PU 会话（第 2 个显示「日志结束时仍在进行」）、3 艘载具、22 条事件；无 JS 错误 |
| 最小窗口 | WebView2 模拟 1084×720 视口：侧边栏 `scrollHeight=720 / clientHeight=720`，无横向溢出 |

**浏览器 / 移动端降级（`tests/qa-windows-game-tools.mjs`，结果文件 `docs/qa/windows-game-tools-results.json`）**：**23/23** 通过，0 JS 错误。网页版侧边栏不显示 Windows「游戏」分组；`/logbook`、`/localization`、`/game-settings` 显示「仅 Windows 桌面版支持」且不渲染原生控件；`/overlay` 显示非桌面版提示且不渲染搜索面板；1440×900 与 390×844 均无横向溢出；移动端保留 5 项底部栏。

**已知限制（界面已明确告知）**：`Game.log` 不包含玩家世界坐标，航行日志只能基于通知 / 频道 / 控制令牌 / 交通 / 配装 / 索赔记录重建事件序列，不能还原连续 2D/3D 轨迹；没有写入日志的行为（如自由飞行、站内步行）不会出现在时间线。会话、区域与载具名称为推断结果；当前会话若日志仍在写入则标记为进行中。注入前必须关闭游戏；启动器校验文件后可能需要重新注入。42Kit 文件以服务器最新版本为准，上游换版后 `approxSize` 与已知哈希只用于提示，注入前始终重新校验。

### 5.5 Windows 游戏设置、全局热键、搜索悬浮窗与舰载娱乐系统（2027-01-01）

**Rust 单元测试**：`cargo test` **12/12** 通过。新增 5 项 `user.cfg` 白名单编辑测试：白名单更新 / 其余行（注释、`g_language`、`g_languageAudio`、未知 CVar、CRLF、BOM）保留；移除键与重复键合并；未知键 / 超范围 / 非步进 / 非法开关值拒绝；独占全屏与无边框窗口同时为 1 的警告；大小写不敏感的旧键名与缺失结尾换行处理。

**游戏设置端到端（`_qa/game-tools-sandbox/LIVE`，真实 WebView2 UI + Tauri API）**：

| 项目 | 结果 |
| --- | --- |
| 页面结构 | `/game-settings` 两标签（游戏配置 / 悬浮窗与快捷键）；11 个白名单设置项按「显示与性能 / 画面效果 / 显示模式 / 分辨率」分组；支持手动目录；当前值 / 未设置（游戏默认）标签正确 |
| 修改与预览 | UI 修改 5 项（`r_DisplayInfo` 1→3、新增 `r_VSync=1` / `sys_MaxFPS=120` / `r_Sharpening=0.25`、移除 `r_MotionBlur`）；「待修改 5 项设置」；预览显示 5 条 diff 与原始旧 / 新行；预览后文件 SHA-256 不变 |
| 应用 | 确认后写入前自动备份；结果「已应用 5 项设置」；文件保留注释、`g_language = english`、`g_languageAudio = english`、CRLF；`r_VSync` / `sys_MaxFPS` / `r_Sharpening` 新增，`r_MotionBlur` 行移除；状态刷新后当前值正确 |
| 恢复 | 点击「恢复最近备份」后 `user.cfg` 与测试前**字节级一致**（SHA-256 与文本完全相同）；同时生成「恢复设置前」快照，备份数 2 |
| 校验 | 未知键 `r_Evil`、`sys_MaxFPS=999`、`r_Sharpening=0.33`、`r_VSync=2` 均被拒绝并返回中文原因 |
| 运行保护 | 同名 `StarCitizen.exe` 测试进程运行中：`gameRunning=true`；`apply_game_settings` 被拒绝；界面刷新后显示「正在运行，修改设置已禁用」警告；结束后恢复 `false` |
| E 盘只读保护 | 测试前后 E 盘真实 `user.cfg` 哈希不变（测试仅操作 `_qa` 沙盒） |

**全局快捷键与搜索悬浮窗（真实 WebView2 + 系统级按键注入）**：

- 设置页录制自定义热键：点击录制后按下 `Ctrl+Shift+F9` / `Ctrl+Shift+F10` / `Ctrl+Shift+F11`，显示为 `Ctrl Shift F9` 等键帽；「保存并生效」后 `get_overlay_config` 返回新键值，`game-tools/overlay.json` 已持久化；重复组合、无修饰键（`F9`）、未知键（`Ctrl+Shift+Nope`）均被拒绝，失败后旧快捷键保持不变。
- 用系统级 `keybd_event` 实测默认热键 `Ctrl+Shift+Space`：`overlayVisible=true` 且 CDP 出现 `http://tauri.localhost/index.html#/overlay` 目标；`Ctrl+Shift+E` 打开娱乐系统（`entertainmentOpen=true`）；`Ctrl+Shift+L` 使 `entertainmentLocked` 在 `true/false` 间切换。
- 悬浮窗路由 `#/overlay`：`html.overlay-window` 透明背景；面板 `backdrop-filter: blur(28px) saturate(1.6)`、圆角 22px、半透明渐变；内尺寸 760×640；搜索框与建议词自动聚焦。
- 搜索覆盖：`Gladius` → 找到 21 条（舰船 + UEX 物品）；`量子` → 70 条（蓝图 + UEX 物品 + 商品行情 + 任务）；`Agricium` → 201 条（蓝图 + 物品 + 行情）；`货运` → 59 条（舰船 + 物品 + 任务）。与 `/search` 共用索引。
- 键盘操作：`ArrowDown` / `ArrowUp` 改变高亮，`Enter` 让主窗口跳转到 `#/ships/b6b59889-7226-458e-a6b0-1c9392128a3c`，悬浮窗自身仍保持 `#/overlay` 并被隐藏；`Escape` 隐藏；触发 `blur` 事件（点击其他窗口时）隐藏；已聚焦可见时再次按热键切换为隐藏。
- 窗口样式：系统枚举确认「星港 · 全局搜索」与「星港 · 舰载娱乐系统」均带 `WS_EX_TOPMOST`。
- 侧边栏：Tauri 窗口在 1084×720 视口下含 3 个「游戏」条目时 `scrollHeight=720 / clientHeight=720`；≤820px 高度时自动隐藏分组小标题并收紧行高，无内部滚动、无横向溢出。

**舰载娱乐系统端到端（真实双 WebView）**：

| 项目 | 结果 |
| --- | --- |
| 创建 | `open_entertainment` 创建 `entertainment-toolbar`（960×40）与 `entertainment-content`（960×580）两个 WebView；起始页 6 个入口磁贴；工具栏 8 个按钮 + 地址栏 |
| 导航 | 地址栏输入 `http://tauri.localhost/entertainment-start.html?via=bar` 后内容区 URL 更新、状态 `url` 同步；后退回到起始页；起始页按钮、刷新均正常 |
| 保留 Cookie 清缓存 | 先在内容页写入 Cookie `starport_keep=1`、localStorage `starport_keep=1`、CacheStorage `starport-test`；点击「清缓存」后 Cookie 与 localStorage 仍保留，`caches.keys()` 变为 `[]`（仅清 `DISK_CACHE | CACHE_STORAGE`） |
| 失焦隐藏顶部控件 | 聚焦主窗口后内容区高度由 580 → 620、`toolbarVisible=false`；重新聚焦娱乐窗口后恢复 580、`toolbarVisible=true`（工具栏 WebView 同步隐藏 / 显示并重排） |
| 自由缩放 | `MoveWindow` 将窗口改为 820×520 后内容区 804×472、工具栏 804×40；恢复后内容区同步变化，网页随窗口缩放 |
| 鼠标穿透锁 | 点击工具栏「穿透」后 `locked=true`、`toolbarVisible=false`、内容区恢复为整窗高度（612）；用系统级热键 `Ctrl+Shift+L` 解锁后 `locked=false`、`toolbarVisible=true`、内容区回到 572（扣除 40px 工具栏） |
| 关闭释放 | 点击 × 后两个娱乐 WebView 的 CDP 目标消失、`entertainmentOpen=false`；再次打开会创建全新 WebView（起始页、未锁定、960×580）；再次关闭后目标再次消失 |
| 进程 / 资源 | 娱乐窗口为独立原生窗口（`WindowBuilder` + 多 WebView）；关闭走 `window.destroy()`，两个 WebView2 实例一并销毁，无隐藏常驻 WebView |

**浏览器 / 移动端降级**：`tests/qa-windows-game-tools.mjs` **23/23** 通过，0 JS 错误。网页 / 移动端访问 `/game-settings` 显示「仅 Windows 桌面版支持」；访问 `/overlay` 显示「全局搜索悬浮窗仅在 Windows 桌面版提供」且不渲染结果列表；所有降级页无横向溢出，移动端保留 5 项底部栏。桌面布局回归 **25/25** 通过。

**验证边界与已知限制**：测试机性能不足以启动《星际公民》，**未在游戏全屏内实测悬浮显示**；全部悬浮窗 / 娱乐窗口测试在真实桌面窗口与 WebView2 上进行（系统级按键注入全局热键、真实焦点切换、Win32 缩放与置顶样式检查）。部分游戏的独占全屏会遮挡系统置顶窗口——若悬浮窗或娱乐系统未显示在游戏之上，请在游戏内使用「无边框窗口」或窗口化全屏。`user.cfg` 白名单字段属于社区常用 CVar，不同游戏版本可能忽略个别项（如 `r_SSDO`）或被游戏内设置界面覆盖；本页只修改 `user.cfg` 并明确提示，写入前备份、可恢复、运行中拒绝写入。娱乐系统内嵌真实浏览器，访问的网站遵循其自身条款与隐私政策；Cookie / 缓存保存在本机 WebView2 数据目录，「清缓存」保留 Cookie 与 localStorage。

### 5.6 Windows 游戏工具卡死修复（2027-01-01）

**问题现象**：在 Windows 发布版中打开「航行日志」后，页面停在「正在检测本机安装… / 正在解析 Game.log…」，窗口标题出现「（未响应）」；「游戏汉化」的状态读取也一直停在加载中。被卡住的进程 CPU 几乎不再增长，说明是在等待而不是计算。

**根因**：

- 航行日志挂载时调用同步（主线程）Tauri 命令 `detect_game_installations`；汉化 / 设置状态调用 `get_localization_state` / `get_game_settings`。三者都会先执行 `check_game_running()`。
- `check_game_running()` 使用 `std::process::Command::new("tasklist")…output()`，**没有超时**。`tasklist.exe` 依赖 WMI（导入 `framedynos.dll`），WMI 繁忙 / 异常时 `tasklist` 可能长时间不返回；本机也曾观察到一次 WMI 查询超过 30 秒。此时同步的日志检测占住 WebView2 UI 线程，整窗未响应；异步的汉化状态请求则卡在同一个 `tasklist` 上，永远等不到返回。
- 日志页的加载文案 `正在解析 Game.log…` 实际由 `installLoading` 触发，因此卡在目录检测时也会显示这句，容易误判为日志解析问题。
- 此外 `detect_game_installations` / `inspect_game_installation` / `analyze_game_log` 是同步 Tauri 命令，任何磁盘、目录扫描或日志解析变慢都会冻结 UI。

**修复**：

| 层 | 修改 |
| --- | --- |
| `util.rs` | 新增 `process_exists_by_name()`，用 `CreateToolhelp32Snapshot` / `Process32FirstW` / `Process32NextW` 枚举进程（不区分大小写匹配 `StarCitizen.exe`）；`check_game_running()` 在线程中执行并 `recv_timeout(3s)`；不再启动 `tasklist.exe`，不经过 WMI、不创建子进程和重定向管道。 |
| `game.rs` | `detect_game_installations` / `inspect_game_installation` / `analyze_game_log` 改为 `async` 命令，经 `tauri::async_runtime::spawn_blocking` 执行；目录扫描 / 日志解析不在 UI 线程运行。 |
| `game_settings.rs` / `localization.rs` | `get_game_settings`、`preview_game_settings`、`apply_game_settings`、`restore_game_settings_backup`、`get_localization_state` 的阻塞文件与进程工作移入 `spawn_blocking`。 |
| 前端 | `withTimeout`：目录检测 / 手动读取目录 15 秒，日志解析 / 汉化状态 / 游戏设置读取 20 秒；超时显示明确错误与重试（「重新检测」「刷新状态」「刷新配置」「重试」），不再无限转圈。 |

**验证**（2027-01-01，优化版 QA 构建 CDP 实机 + 生产包真实点击）：

| 项目 | 修复前 | 修复后 |
| --- | --- | --- |
| `detect_game_installations` 串行 30 次平均 / 最大 | 235 / 394 ms | **16 / 27 ms** |
| `get_localization_state` 12 次平均 / 最大 | 336 / 366 ms | **106 / 123 ms** |
| `get_game_settings` 12 次平均 / 最大 | 225 / 259 ms | **15 / 17 ms** |
| `analyze_game_log` 12 次平均 / 最大 | 137 / 154 ms | 139 / 179 ms |
| 调用期间 `tasklist.exe` 进程数 | 检测 / 状态读取会创建（约 150 ms / 次） | **始终为 0** |

- 优化版并发压力：20 轮 × 5 并发调用（100 次）、12 轮 × 7 高并发调用（84 次）全部成功，0 超时、0 错误，最大约 171 / 173 ms。
- 真实路由快速切换 30 轮（航行日志 / 游戏汉化 / 游戏设置 / 首页间重叠切换）：**42/42** 页面加载成功，0 超时，最终无 `.gt-loading` 残留，0 JS 错误。
- 运行保护：以改名 `ping.exe` 的假 `StarCitizen.exe` 运行时，`detect_game_installations.gameRunning` / `get_localization_state.gameRunning` / `get_game_settings.gameRunning` 均为 `true`；`install_localization` 被拒绝（提示先关闭游戏）；结束后三者恢复 `false`。
- 现有设置验证脚本（沙盒）：5 项设置预览 / 应用 / 恢复字节级一致、非法值拒绝、运行中拒绝写入、UI 警告显示，`ERRORS 0`；现有汉化沙盒脚本：四档下载缓存、沙盒注入 / 字节级恢复均成功，`ERRORS 0`。
- 生产包（无 CDP）：真实鼠标依次点击航行日志 / 游戏汉化 / 游戏设置，窗口 `Responding=True`、标题无「未响应」，三页均完整加载；期间 `tasklist=0`；截图见 `_qa/desktop-game/fix-logbook.png`、`fix-localization.png`、`fix-settings.png`（不提交）。
- 自动化：Rust `cargo test` **14/14**（新增原生进程枚举与有界检查 2 项）；`npm run typecheck` 通过；浏览器降级页 **23/23**、桌面布局 **25/25**、冒烟通过。
- 构建 / 发布：Windows release + NSIS 重新构建成功；安装包 27,427,796 字节、SHA-256 `c2fc34206c9d27249a1148f6323636aaf5d82a9262b824fb6e768a057096d47e`；便携包 28,590,982 字节、SHA-256 `6738b85f42c823f387395a3082aca33f16e67b80960729c5a375b83ceff765b9`；`starport.exe` 38,789,120 字节、SHA-256 `c3aa952bf2ba6b6c7231931d01a43d7385d9c164adc21aa65b68ed5f844d7282`。

**E 盘数据说明**：本次复测运行 `_qa/tools/verify-gametools-sandbox.mjs` 时，脚本的 `E_DRIVE_UNCHANGED` 输出为 `false`：E 盘 `global.ini` 与 `Game.log` 的 SHA-256 与当日上午 `_qa/tools/e-drive-before.json` 基线不同，但大小、mtime 相同；当前 `global.ini` 仍是 11,167,371 字节，只能按大小识别为「双语汉化」，键值数 90,950（42Kit 标准 `both.ini` 为 94,907），且文件头部不是 INI 起始内容。星港在 E 盘没有备份目录或写入记录，本次修复及所有写入测试均只使用 `_qa/game-tools-sandbox`，无法确认该差异的来源（可能为外部工具 / 启动器 / 备份替换）；未对 E 盘做任何写入或回滚。建议在启动器中校验文件，或在确认备份后通过「游戏汉化」重新注入标准 42Kit 文件。
