import json
import os
import re
import time
import urllib.parse
import urllib.request

from pathlib import Path
ROOT = str(Path(__file__).resolve().parents[1])
SOURCE = os.path.join(ROOT, "_research", "i18n-source.json")
CACHE = os.path.join(ROOT, "_research", "i18n-cache.json")
LOCALES = os.path.join(ROOT, "src", "i18n", "locales")
API = "https://api.mymemory.translated.net/get"
DELIM = "\n@@@\n"
PLACEHOLDER = re.compile(r"\{\d+\}")
HAN = re.compile(r"[\u4e00-\u9fff]")
PUNCT = "，。：；！？、「」『』（）【】《》—…·"

# Curated terms that generic machine translation gets wrong in this app's
# domain. Keys are Simplified Chinese source strings.
OVERRIDES = {
    "en": {
        "星港": "Starport",
        "星港 STARPORT": "Starport",
        "首页": "Home",
        "舰船": "Ships",
        "配装": "Loadout",
        "图鉴": "Codex",
        "我的": "Me",
        "配装台": "Loadout Lab",
        "DPS 配装": "DPS Loadout",
        "DPS 配装台": "DPS Loadout Lab",
        "外观与设置": "Appearance & Settings",
        "我的机库": "My Hangar",
        "本地舰长档案": "Local Captain Profile",
        "本地档案": "Local Profile",
        "舰长档案": "Captain Profile",
        "舰长名": "Captain name",
        "界面语言": "Interface language",
        "繁体中文": "Traditional Chinese",
        "简体中文": "Simplified Chinese",
        "软件版本": "Software version",
        "GitHub 地址": "GitHub address",
        "编辑舰长档案": "Edit captain profile",
        "编辑档案": "Edit profile",
        "编辑头像": "Edit avatar",
        "头像": "Avatar",
        "默认头像": "Default avatar",
        "上传本机图片": "Upload local image",
        "恢复默认头像": "Reset avatar",
        "输入舰长名": "Enter a captain name",
        "保存": "Save",
        "取消": "Cancel",
        "快捷入口": "Shortcuts",
        "收藏舰船": "Favorite ships",
        "配装方案": "Saved loadouts",
        "在库舰船": "Ships in library",
        "最新情报": "Latest news",
        "今日舰船": "Today's ship",
        "活动日程": "Event calendar",
        "服务器状态": "Server status",
        "桌面端能力": "Desktop features",
        "数据概览": "Data overview",
        "收录舰船": "Ships",
        "制造蓝图": "Blueprints",
        "交易商品": "Commodities",
        "今日 UEX 物品图鉴": "Today's UEX item codex",
        "进入": "Enter",
        "打开": "Open",
        "查看": "View",
        "收藏": "Favorite",
        "取消收藏": "Unfavorite",
        "换一艘": "Shuffle",
        "完整规格": "Full specs",
        "DPS 配装台": "DPS Loadout Lab",
        "数据更新": "Data updates",
        "关于": "About",
        "数据与关于": "Data & About",
        "数据快照": "Data snapshot",
        "后台自动更新": "Background auto-update",
        "立即检查更新": "Check for updates",
        "恢复内置数据": "Restore built-in data",
        "恢复默认外观": "Reset appearance",
        "自定义": "Custom",
        "自定义图片": "Custom image",
        "浅色 · 白昼甲板": "Light · Day deck",
        "深色 · 夜航舰桥": "Dark · Night bridge",
        "毛玻璃模糊与透明度": "Glass blur & opacity",
        "磨砂强度": "Glass blur",
        "主题色": "Accent color",
        "背景图": "Wallpaper",
        "首页与动效": "Home & motion",
        "首页官网头图视频": "Home official hero video",
        "减少动效": "Reduce motion",
        "还没有保存的配装": "No saved loadouts yet",
        "打开 DPS 配装台": "Open DPS Loadout Lab",
        "机库还是空的": "Your hangar is empty",
        "去挑选舰船": "Pick a ship",
        "加载中": "Loading",
        "正在检查…": "Checking…",
        "当前已是最新数据": "Already up to date",
        "UEX 物品图鉴": "UEX Item Codex",
        "在 UEX 图鉴查看": "View in UEX Codex",
        "返回物品图鉴": "Back to Item Codex",
        "条与「": "results for 「",
        "」相关的内容": "」",
        "个": "",
        "人": "crew",
        "件": "items",
        "条": "entries",
        "种": "types",
        "段": "segments",
        "分": "min",
        "分钟": "min",
        "艘": "ships",
        "艘舰船": "ships",
        "级": "Grade",
        "个挂位": "hardpoints",
        "个槽位": "slots",
        "个终端": "terminals",
        "个分类": "categories",
        "种商品": "commodities",
        "种材料": "materials",
        "项事件": "events",
        "SCU / 件": "SCU / item",
        "加载更多 · 还有": "Load more ·",
        "· 制造": "· Crafted in",
        "更新于": "Updated",
        "弹舱挂架": "Missile bay rack",
        "HND · 高机动飞行叶片": "HND · High-Mobility Flight Blade",
        "SPD · 高速飞行叶片": "SPD · High-Speed Flight Blade",
        "M60 · 官网头图": "M60 · Official Hero",
        "星港 · 星际公民辅助终端": "Starport · Star Citizen Companion",
        "实弹": "Ballistic",
        "物理": "Physical",
        "能量": "Energy",
        "畸变": "Distortion",
        "起源浅蓝": "Origin Blue",
        "深空钴蓝": "Deep Cobalt",
        "星云紫": "Nebula Violet",
        "极光青": "Aurora Teal",
        "日冕橙": "Corona Amber",
        "翡翠绿": "Emerald",
        # v0.6 loadout manager
        "我的方案": "My loadouts",
        "分享 / 导入": "Share / Import",
        "分享 / 导入方案": "Share / Import loadout",
        "购物清单": "Shopping list",
        "舰船百科": "Ship encyclopedia",
        "方案名称": "Loadout name",
        "方案名称（如：满配 PVP）": "Loadout name (e.g., PvP)",
        "保存方案": "Save loadout",
        "还原原厂": "Restore stock",
        "方案工具": "Loadout tools",
        "方案已删除": "Loadout deleted",
        "该方案对应的舰船当前不可用": "The ship for this loadout is unavailable",
        "分享码对应的舰船当前不可用": "The ship for this share code is unavailable",
        "分享码已复制": "Share code copied",
        "分享码无效或已损坏": "Invalid or corrupted share code",
        "已导入分享方案": "Share loadout imported",
        "复制失败，请长按选择文本": "Copy failed - long-press to select text",
        "购物清单已复制": "Shopping list copied",
        "复制材料与品质清单": "Copy material list",
        "材料与品质清单已复制": "Material list copied",
        "分享当前方案": "Share loadout",
        "导入分享码": "Import share code",
        "导入方案": "Import",
        "复制分享码": "Copy code",
        "在此粘贴分享码": "Paste share code",
        "当前方案的分享码": "Share code for the current loadout",
        "还没有保存方案。在上方输入名字，点「保存方案」即可留档。": "No saved loadouts yet. Enter a name above and select Save loadout.",
        "方案只保存在这台设备上。载入方案会替换当前配装；如果方案属于其他舰船，会自动切换舰船。": "Loadouts are stored on this device only. Loading one replaces the current loadout; if it belongs to another ship, that ship is selected automatically.",
        "分享码，只记录与原厂不同的部分；导入时会按目标舰船的兼容挂点重新校验。": "The code only includes changes from stock and is re-validated against the target ship's mounts when imported.",
        "分享码后导入；需要切换到其他舰船时会自动切换。": "Paste the code to import it; the matching ship is selected automatically if needed.",
        "分享码只记录与原厂不同的部分；导入时会按目标舰船的兼容挂点重新校验。": "Share codes only include changes from stock and are re-validated against the target ship's compatible mounts when imported.",
        "粘贴分享码后导入；需要切换到其他舰船时会自动切换。": "Paste a share code to import; the matching ship is selected automatically if needed.",
        "Q500 中性": "Q500 neutral",
        "配装方案已保存到「我的机库」": "Loadout saved to My Hangar",
        "换装枪炮、导弹、护盾、电源、冷却、量子引擎、雷达与飞控，命名保存、分享方案、生成购物清单，并逐段分配 SCM 电力，实时模拟供电、制冷、回盾与雷达辅助瞄准。": "Swap guns, missiles, shields, power, cooling, quantum drives, radar and flight blades. Name and share loadouts, build a shopping list and allocate SCM power to simulate supply, cooling, shields and radar aim assist.",
        # v0.6 blueprint fabricator
        "蓝图制造台": "Blueprint Fabricator",
        "打开制造模拟": "Open fabricator",
        "更换蓝图": "Change blueprint",
        "选择蓝图": "Choose blueprint",
        "选择一张蓝图开始模拟": "Choose a blueprint to begin",
        "没有找到这张蓝图": "Blueprint not found",
        "从资料库选择一张蓝图，设置每个槽位的材料品质，查看品质会怎样改变成品属性。": "Pick a blueprint, set each slot's material quality and see how quality changes the finished stats.",
        "调整蓝图每个槽位的原材料品质，查看成品综合品质与属性加成；批量制造会同步汇总材料用量与耗时。": "Set each material slot's quality to preview the finished quality and stat bonuses; batches also scale material totals and craft time.",
        "品质与批量": "Quality & batch",
        "成品综合品质（估算）": "Overall quality (est.)",
        "批量数量": "Batch quantity",
        "总耗时": "Total time",
        "统一品质": "Set all qualities",
        "最高门槛": "Max threshold",
        "最低门槛 Q": "Min quality Q",
        "槽位品质 Q": "Slot quality Q",
        "槽 · 批量 ×": " slots · batch ×",
        "属性预览": "Stat preview",
        "品质加成对比": "Quality bonus comparison",
        "原料与品质": "Materials & quality",
        "基准未映射": "Base n/a",
        "区间": "Range",
        "段位": "Tier",
        "衍生 DPS": "Derived DPS",
        "资源": "Resource",
        "物品": "Item",
        "全部类别": "All types",
        "个人武器": "Personal weapons",
        "护甲": "Armor",
        "舰船武器": "Ship weapons",
        "舰船组件": "Ship components",
        "其他": "Other",
        "伤害减免": "Damage mitigation",
        "最高温度": "Max temperature",
        "最低温度": "Min temperature",
        "辐射散热": "Radiation dissipation",
        "武器伤害": "Weapon damage",
        "射速": "Rate of fire",
        "后坐力平滑度": "Recoil smoothness",
        "后坐力控制": "Recoil control",
        "枪口上跳": "Muzzle climb",
        "耐久": "Durability",
        "冷却速率": "Cooling rate",
        "电力输出段数": "Power output pips",
        "护盾上限": "Shield capacity",
        "最小辅助瞄准距离": "Min aim-assist distance",
        "最大辅助瞄准距离": "Max aim-assist distance",
        "量子速度": "Quantum speed",
        "量子燃料消耗": "Quantum fuel consumption",
        "牵引满力距离": "Tractor full-force distance",
        "牵引最大距离": "Tractor max distance",
        "牵引力": "Tractor force",
        "最大牵引体积": "Max tractor volume",
        "船体刮削半径": "Hull scraping radius",
        "船体刮削速度": "Hull scraping speed",
        "船体刮削效率": "Hull scraping efficiency",
        "该属性按品质段位增减；当前数据源未提供具体增减量，因此未计入模拟。": "This stat changes by quality tier; the data source does not expose the additive amounts, so they are not simulated.",
        "这张蓝图没有受原材料品质影响的属性。": "No stats on this blueprint are affected by material quality.",
        "这张蓝图还没有可用的品质数据，暂时只能查看基础材料。": "This blueprint has no quality data yet; only its base materials are shown.",
        "组合槽位暂不支持品质模拟": "Grouped slots are not supported yet",
        "这张蓝图包含可选的组合槽位（ASPECTS）。当前数据源把它拆成多个可选子槽，无法可靠映射成单一品质曲线；基础材料清单仍可查看，品质模拟将在后续版本补齐。": "This blueprint contains optional grouped slots (ASPECTS). The current source splits them into selectable sub-slots, which cannot be mapped reliably to a single quality curve; the base material list is still available, and quality simulation will follow in a later version.",
        "综合品质按各槽位的材料消耗量加权平均；某项属性受多个槽位影响时，各槽位倍率相乘。同一槽位混合不同品质的材料时，先按用量加权平均： Σ(数量 × 品质) ÷ Σ数量。500 为中性，低于门槛的槽位会被抬到最低门槛。": "Overall quality is the material-use-weighted average across slots. When several slots affect one stat, their factors multiply. When mixing qualities of the same material, weight them by amount first: sum(amount × quality) / sum(amount). Q500 is neutral, and slots below their minimum are raised to that minimum.",
        "每个槽位对应一组属性曲线。拖动原料品质时，成品只看对应属性的变化；批量数量按": "Each slot drives its own stat curves. Changing a slot's quality only changes the stats that slot affects; batch",
        "汇总材料用量与制造耗时，不会改变品质曲线。": " scales material totals and craft time without changing quality.",
        "品质数据来自 Star Citizen Wiki API（": "Quality data: Star Citizen Wiki API (",
        "）；规则为社区对游戏数据的拆解：Q500 中性、属性倍率相乘、同槽混装按用量加权。综合品质是规划估算，实际结果以游戏内制造机为准。": "). Rules are community-derived from game data: Q500 is neutral, slot factors multiply and mixed stacks are weighted by amount. Overall quality is a planning estimate; the in-game fabricator is authoritative.",
        "在 Wiki 查看蓝图": "View blueprint on Wiki",
        # v0.6.1 Wikelo Emporium codex
        "全部舰船": "All ships",
        "维克洛": "Wikelo",
        "维克洛图鉴": "Wikelo Codex",
        "维克洛兑换详情": "Wikelo exchange details",
        "飞船": "Ship",
        "地面载具": "Ground vehicle",
        "武器": "Weapon",
        "护甲": "Armor",
        "装备": "Gear",
        "恩惠 / 货币": "Favors / Currency",
        "载具详情": "Vehicle details",
        "基础载具详情": "Base vehicle details",
        "兑换详情": "Exchange details",
        "多项奖励": "Multiple rewards",
        "声望": "Reputation",
        "声望 +": "Reputation +",
        "需要声望": "Reputation required",
        "声望奖励": "Reputation reward",
        "可兑换奖励": "Available rewards",
        "所需材料": "Required materials",
        "奖励数据未列出。": "Reward data is not listed.",
        "材料清单未列出": "Materials not listed",
        "材料清单未列出。": "Materials are not listed.",
        "需要：": "Requires: ",
        "项兑换": "exchanges",
        "搜索奖励、任务或交换材料": "Search rewards, missions or materials",
        "搜索维克洛兑换": "Search Wikelo exchanges",
        "按兑换类型筛选": "Filter by exchange type",
        "没有找到匹配的兑换": "No matching exchanges",
        "试试奖励名、任务名或材料名，例如 Sabre、Kopion、Carinite。": "Try a reward, mission or material name, such as Sabre, Kopion or Carinite.",
        "舰船图鉴模式": "Ship codex mode",
        "Wikelo 原话": "Wikelo's message",
        "从起源跃动到圣盾动力，查规格、硬点、价格与购买地点；维克洛特别版已移入上方「维克洛」图鉴。": "From Origin to Aegis, browse specs, hardpoints, prices and purchase locations. Wikelo Specials are now in the Wikelo tab above.",
        "用材料与恩惠在 Wikelo Emporium 兑换飞船、装备与恩惠；收录 76 项在售兑换，载具可直达详情。": "Trade materials and favors at the Wikelo Emporium for ships, gear and favors. 76 active exchanges, with direct links to vehicle details.",
        "数据来源：": "Source: ",
        "· 版本": "· patch",
        "。只列出当前在售兑换，已退役或下架条目未列入；部分新版特别版暂无独立舰船资料，载具详情会指向基础型号。": ". Only active exchanges are listed; retired or delisted entries are excluded. Some newer specials do not have independent ship records yet, so vehicle details point to the base model.",
        "该维克洛特别版暂无独立舰船资料，载具详情会打开基础型号：": "This Wikelo Special has no independent ship record yet; vehicle details open the base model:",
        # v0.6.2 loadout power: SCM/NAV, switches and empty slots
        "SCM 模式": "SCM mode",
        "护盾离线": "Shields offline",
        "飞行模式": "Flight mode",
        "动力源": "Power sources",
        "未安装动力装置": "No power plant installed",
        "全部关闭 · 0 段供电": "All off · 0 segments",
        "无供电：动力装置已全部关闭或空置。": "No power: all power plants are off or removed.",
        "仅 NAV": "NAV only",
        "仅 SCM": "SCM only",
        "仅 NAV 模式可用": "Available only in NAV mode",
        "仅 SCM 模式可用": "Available only in SCM mode",
        "已关闭": "Off",
        "点击关闭": "Click to turn off",
        "点击开启": "Click to turn on",
        "武器 / 护盾在线": "Weapons / shields online",
        "量子引擎在线 · 武器 / 护盾离线": "Quantum drive online · weapons / shields offline",
        "已切换到 NAV 模式并重新分配电力": "Switched to NAV mode and reallocated power",
        "已切换到 SCM 模式并重新分配电力": "Switched to SCM mode and reallocated power",
        "空置": "Empty",
        "空": "—",
        "槽位留空": "Slot empty",
        "拆除当前部件，槽位留空": "Remove this component and leave the slot empty",
        "不占用电力和冷却": "Uses no power or cooling",
        "SCM 模式武器 / 护盾在线、量子待机；NAV 模式量子在线、武器 / 护盾离线。关闭系统或拆除组件后会重新自动分配电力、冷却与信号； EM/IR 按 erkul 的供电信号贡献近似计算，CS 为车体截面 × 装甲倍率；冷却需求同样是电力与热负载模型的估算值。": "SCM: weapons / shields online and quantum standby; NAV: quantum online and weapons / shields offline. Switching systems or removing components automatically reallocates power, cooling and signatures. EM/IR are approximations based on erkul's power-aware signature contributions; CS is hull cross-section × armor multiplier. Cooling demand is likewise an estimate from the power and thermal load model.",
        "），行情来自 UEX。电力与冷却是对游戏模型的近似：手动分配不会超出供电预算，武器供电不足时 DPS 按比例缩放；支持 SCM / NAV 模式、系统开关与空置组件；未计入炮塔 / 队友武器、距离衰减、目标抗性、完整热容与接线 / 损伤。配装结果仅供规划参考。": "), market data comes from UEX. Power and cooling are approximations of the game model: manual allocation cannot exceed the power budget, and DPS scales with weapon power. SCM / NAV mode, system switches and empty components are supported; turrets / crew weapons, distance falloff, target resistances, full thermal capacity and wiring / damage are not modelled. Results are for planning only.",
    },
    "ja": {
        "星港": "Starport",
        "星港 STARPORT": "Starport",
        "首页": "ホーム",
        "舰船": "艦船",
        "配装": "ロードアウト",
        "图鉴": "図鑑",
        "我的": "マイ",
        "配装台": "ロードアウト",
        "DPS 配装": "DPS ロードアウト",
        "DPS 配装台": "DPS ロードアウト",
        "外观与设置": "外観と設定",
        "我的机库": "マイハンガー",
        "本地舰长档案": "ローカル艦長プロフィール",
        "本地档案": "ローカルプロフィール",
        "舰长档案": "艦長プロフィール",
        "舰长名": "艦長名",
        "界面语言": "表示言語",
        "软件版本": "ソフトウェアバージョン",
        "GitHub 地址": "GitHub アドレス",
        "编辑舰长档案": "艦長プロフィールを編集",
        "编辑档案": "プロフィールを編集",
        "编辑头像": "アバターを編集",
        "头像": "アバター",
        "默认头像": "デフォルトアバター",
        "上传本机图片": "ローカル画像をアップロード",
        "恢复默认头像": "デフォルトアバターに戻す",
        "输入舰长名": "艦長名を入力",
        "保存": "保存",
        "取消": "キャンセル",
        "快捷入口": "ショートカット",
        "收藏舰船": "お気に入り艦船",
        "配装方案": "保存したロードアウト",
        "在库舰船": "収録艦船",
        "最新情报": "最新情報",
        "今日舰船": "今日の艦船",
        "活动日程": "イベントカレンダー",
        "服务器状态": "サーバー状態",
        "桌面端能力": "デスクトップ機能",
        "数据概览": "データ概要",
        "收录舰船": "収録艦船",
        "制造蓝图": "設計図",
        "交易商品": "取引商品",
        "今日 UEX 物品图鉴": "今日の UEX アイテム図鑑",
        "进入": "開く",
        "打开": "開く",
        "查看": "表示",
        "收藏": "お気に入り",
        "取消收藏": "お気に入り解除",
        "换一艘": "シャッフル",
        "完整规格": "詳細仕様",
        "DPS 配装台": "DPS ロードアウト",
        "数据更新": "データ更新",
        "关于": "このアプリについて",
        "数据与关于": "データとこのアプリ",
        "数据快照": "データスナップショット",
        "后台自动更新": "バックグラウンド自動更新",
        "立即检查更新": "今すぐ更新を確認",
        "恢复内置数据": "内蔵データに戻す",
        "恢复默认外观": "外観をリセット",
        "自定义": "カスタム",
        "自定义图片": "カスタム画像",
        "浅色 · 白昼甲板": "ライト · 昼のデッキ",
        "深色 · 夜航舰桥": "ダーク · 夜のブリッジ",
        "毛玻璃模糊与透明度": "ガラスのぼかしと透明度",
        "磨砂强度": "ガラスぼかし",
        "主题色": "テーマカラー",
        "背景图": "背景画像",
        "首页与动效": "ホームとアニメーション",
        "首页官网头图视频": "ホームの公式ヒーロー動画",
        "减少动效": "アニメーションを減らす",
        "还没有保存的配装": "保存されたロードアウトはまだありません",
        "打开 DPS 配装台": "DPS ロードアウトを開く",
        "机库还是空的": "ハンガーは空です",
        "去挑选舰船": "艦船を選ぶ",
        "加载中": "読み込み中",
        "正在检查…": "確認中…",
        "当前已是最新数据": "すでに最新です",
        "找到": "",
        "条与「": "件の検索結果：「",
        "」相关的内容": "」",
        "护甲": "アーマー",
        "加载更多 · 还有": "さらに読み込む · 残り",
        "更新于": "更新:",
        "弹舱挂架": "ミサイルベイラック",
        "种商品": "商品",
        "种材料": "素材",
        "制造时间": "製造時間",
        "制造材料": "製造素材",
        "制造配方": "製造レシピ",
        "制造信息": "製造情報",
        "个分类": "分類",
        "个终端": "端末",
        "种材料": "素材",
        "星港 · 星际公民辅助终端": "Starport · Star Citizen コンパニオン",
        "星际公民辅助终端 · Android": "Star Citizen コンパニオン · Android",
        "实弹": "弾道",
        "物理": "物理",
        "能量": "エネルギー",
        "畸变": "歪曲",
        "起源浅蓝": "オリジン・ブルー",
        "深空钴蓝": "ディープ・コバルト",
        "星云紫": "ネビュラ・ヴァイオレット",
        "极光青": "オーロラ・ティール",
        "日冕橙": "コロナ・アンバー",
        "翡翠绿": "エメラルド",
        # v0.6 loadout manager
        "我的方案": "マイロードアウト",
        "分享 / 导入": "共有 / インポート",
        "分享 / 导入方案": "ロードアウトを共有 / インポート",
        "购物清单": "買い物リスト",
        "舰船百科": "艦船図鑑",
        "方案名称": "ロードアウト名",
        "方案名称（如：满配 PVP）": "ロードアウト名（例：フル装備 PVP）",
        "保存方案": "ロードアウトを保存",
        "还原原厂": "純正装備に戻す",
        "方案工具": "ロードアウトツール",
        "方案已删除": "ロードアウトを削除しました",
        "该方案对应的舰船当前不可用": "このロードアウトの艦船は現在利用できません",
        "分享码对应的舰船当前不可用": "共有コードの艦船は現在利用できません",
        "分享码已复制": "共有コードをコピーしました",
        "分享码无效或已损坏": "共有コードが無効か破損しています",
        "已导入分享方案": "共有ロードアウトをインポートしました",
        "复制失败，请长按选择文本": "コピーに失敗しました。長押しでテキストを選択してください",
        "购物清单已复制": "買い物リストをコピーしました",
        "复制材料与品质清单": "素材と品質のリストをコピー",
        "材料与品质清单已复制": "素材と品質のリストをコピーしました",
        "分享当前方案": "現在のロードアウトを共有",
        "导入分享码": "共有コードをインポート",
        "导入方案": "インポート",
        "复制分享码": "コードをコピー",
        "在此粘贴分享码": "ここに共有コードを貼り付け",
        "当前方案的分享码": "現在のロードアウトの共有コード",
        "还没有保存方案。在上方输入名字，点「保存方案」即可留档。": "保存されたロードアウトはありません。上で名前を入力し、「ロードアウトを保存」を押してください。",
        "方案只保存在这台设备上。载入方案会替换当前配装；如果方案属于其他舰船，会自动切换舰船。": "ロードアウトはこの端末にのみ保存されます。読み込むと現在の装備が置き換わり、別の艦船の場合は自動的に切り替わります。",
        "分享码，只记录与原厂不同的部分；导入时会按目标舰船的兼容挂点重新校验。": "共有コードには純正装備からの変更点だけが含まれ、インポート時に対象艦船の対応マウントで再検証されます。",
        "分享码后导入；需要切换到其他舰船时会自动切换。": "コードを貼り付けてインポートすると、別の艦船の場合は自動的に切り替わります。",
        "分享码只记录与原厂不同的部分；导入时会按目标舰船的兼容挂点重新校验。": "共有コードには純正装備からの変更点だけが含まれ、インポート時に対象艦船の対応マウントで再検証されます。",
        "粘贴分享码后导入；需要切换到其他舰船时会自动切换。": "共有コードを貼り付けてインポートすると、別の艦船の場合は自動的に切り替わります。",
        "Q500 中性": "Q500 中立",
        "配装方案已保存到「我的机库」": "ロードアウトをマイハンガーに保存しました",
        "换装枪炮、导弹、护盾、电源、冷却、量子引擎、雷达与飞控，命名保存、分享方案、生成购物清单，并逐段分配 SCM 电力，实时模拟供电、制冷、回盾与雷达辅助瞄准。": "兵器・ミサイル・シールド・電源・冷却・量子ドライブ・レーダー・フライトブレードを換装し、名前付き保存・共有・買い物リスト作成ができます。SCM 電力も割り当てて供給・冷却・シールド・照準支援をシミュレーションします。",
        # v0.6 blueprint fabricator
        "蓝图制造台": "設計図製作台",
        "打开制造模拟": "製作シミュレーションを開く",
        "更换蓝图": "設計図を変更",
        "选择蓝图": "設計図を選択",
        "选择一张蓝图开始模拟": "設計図を選んでシミュレーションを開始",
        "没有找到这张蓝图": "設計図が見つかりません",
        "从资料库选择一张蓝图，设置每个槽位的材料品质，查看品质会怎样改变成品属性。": "設計図を選び、各スロットの素材品質を設定して、完成品ステータスがどう変わるか確認します。",
        "调整蓝图每个槽位的原材料品质，查看成品综合品质与属性加成；批量制造会同步汇总材料用量与耗时。": "各スロットの素材品質を調整して完成品の総合品質とステータス補正を確認します。バッチ製作では素材量と所要時間も集計します。",
        "品质与批量": "品質とバッチ",
        "成品综合品质（估算）": "完成品の総合品質（推定）",
        "批量数量": "バッチ数量",
        "总耗时": "所要時間",
        "统一品质": "品質を一括設定",
        "最高门槛": "最大しきい値",
        "最低门槛 Q": "最低品質 Q",
        "槽位品质 Q": "スロット品質 Q",
        "槽 · 批量 ×": "スロット · バッチ ×",
        "属性预览": "ステータスプレビュー",
        "品质加成对比": "品質ボーナス比較",
        "原料与品质": "素材と品質",
        "基准未映射": "基準値なし",
        "区间": "範囲",
        "段位": "段階",
        "衍生 DPS": "派生DPS",
        "资源": "資源",
        "物品": "アイテム",
        "全部类别": "すべてのカテゴリ",
        "个人武器": "個人用武器",
        "护甲": "アーマー",
        "舰船武器": "艦載武器",
        "舰船组件": "艦船コンポーネント",
        "其他": "その他",
        "伤害减免": "ダメージ軽減",
        "最高温度": "最高温度",
        "最低温度": "最低温度",
        "辐射散热": "放射熱放散",
        "武器伤害": "武器ダメージ",
        "射速": "発射速度",
        "后坐力平滑度": "反動の滑らかさ",
        "后坐力控制": "反動制御",
        "枪口上跳": "銃口の跳ね上がり",
        "耐久": "耐久値",
        "冷却速率": "冷却速度",
        "电力输出段数": "出力電力段数",
        "护盾上限": "シールド上限",
        "最小辅助瞄准距离": "最小照準支援距離",
        "最大辅助瞄准距离": "最大照準支援距離",
        "量子速度": "量子速度",
        "量子燃料消耗": "量子燃料消費",
        "牵引满力距离": "トラクター最大出力距離",
        "牵引最大距离": "トラクター最大距離",
        "牵引力": "トラクター力",
        "最大牵引体积": "最大トラクター容積",
        "船体刮削半径": "船体スクレイピング半径",
        "船体刮削速度": "船体スクレイピング速度",
        "船体刮削效率": "船体スクレイピング効率",
        "该属性按品质段位增减；当前数据源未提供具体增减量，因此未计入模拟。": "このステータスは品質段階で増減します。現在のデータソースには具体的な増減量がないため、シミュレーションには反映していません。",
        "这张蓝图没有受原材料品质影响的属性。": "この設計図に、素材品質で変化するステータスはありません。",
        "这张蓝图还没有可用的品质数据，暂时只能查看基础材料。": "この設計図にはまだ品質データがありません。現在は基本素材のみ表示できます。",
        "组合槽位暂不支持品质模拟": "複合スロットは品質シミュレーションに未対応です",
        "这张蓝图包含可选的组合槽位（ASPECTS）。当前数据源把它拆成多个可选子槽，无法可靠映射成单一品质曲线；基础材料清单仍可查看，品质模拟将在后续版本补齐。": "この設計図には選択式の複合スロット（ASPECTS）が含まれています。現在のデータソースでは複数の選択式サブスロットに分かれているため、単一の品質曲線に確実にマッピングできません。基本素材リストは引き続き確認できますが、品質シミュレーションは今後のバージョンで対応します。",
        "综合品质按各槽位的材料消耗量加权平均；某项属性受多个槽位影响时，各槽位倍率相乘。同一槽位混合不同品质的材料时，先按用量加权平均： Σ(数量 × 品质) ÷ Σ数量。500 为中性，低于门槛的槽位会被抬到最低门槛。": "総合品質は各スロットの素材消費量による加重平均です。1つのステータスに複数スロットが影響する場合、各スロットの倍率を乗算します。同じスロットで品質の異なる素材を混ぜる場合は、使用量で加重平均します：Σ(数量 × 品質) ÷ Σ数量。Q500 が中立で、最低品質を下回るスロットは最低品質まで引き上げられます。",
        "每个槽位对应一组属性曲线。拖动原料品质时，成品只看对应属性的变化；批量数量按": "各スロットは対応するステータス曲線を持ちます。素材品質を変えると、そのスロットが影響するステータスだけが変化します。バッチ",
        "汇总材料用量与制造耗时，不会改变品质曲线。": " は素材の合計量と製造時間を増やしますが、品質曲線は変わりません。",
        "品质数据来自 Star Citizen Wiki API（": "品質データは Star Citizen Wiki API（",
        "）；规则为社区对游戏数据的拆解：Q500 中性、属性倍率相乘、同槽混装按用量加权。综合品质是规划估算，实际结果以游戏内制造机为准。": "）。ルールはコミュニティによるゲームデータ解析に基づきます：Q500 が中立、属性倍率は乗算、同スロットの混載は使用量で加重平均。総合品質は計画用の推定値で、実際の結果はゲーム内の製作機に従います。",
        "在 Wiki 查看蓝图": "Wiki で設計図を表示",
        # v0.6.1 Wikelo Emporium codex
        "全部舰船": "すべての艦船",
        "维克洛": "Wikelo",
        "维克洛图鉴": "Wikelo 図鑑",
        "维克洛兑换详情": "Wikelo 交換詳細",
        "飞船": "艦船",
        "地面载具": "地上ビークル",
        "武器": "武器",
        "护甲": "アーマー",
        "装备": "装備",
        "恩惠 / 货币": "恩恵 / 通貨",
        "载具详情": "ビークル詳細",
        "基础载具详情": "ベースビークル詳細",
        "兑换详情": "交換詳細",
        "多项奖励": "複数報酬",
        "声望": "評判",
        "声望 +": "評判 +",
        "需要声望": "評判が必要",
        "声望奖励": "評判報酬",
        "可兑换奖励": "交換できる報酬",
        "所需材料": "必要な素材",
        "奖励数据未列出。": "報酬データは未掲載です。",
        "材料清单未列出": "素材リストは未掲載",
        "材料清单未列出。": "素材リストは未掲載です。",
        "需要：": "必要：",
        "项兑换": "件の交換",
        "搜索奖励、任务或交换材料": "報酬・ミッション・素材を検索",
        "搜索维克洛兑换": "Wikelo の交換を検索",
        "按兑换类型筛选": "交換タイプで絞り込み",
        "没有找到匹配的兑换": "一致する交換がありません",
        "试试奖励名、任务名或材料名，例如 Sabre、Kopion、Carinite。": "報酬名・ミッション名・素材名で試してください（例：Sabre、Kopion、Carinite）。",
        "舰船图鉴模式": "艦船図鑑モード",
        "Wikelo 原话": "Wikelo の言葉",
        "从起源跃动到圣盾动力，查规格、硬点、价格与购买地点；维克洛特别版已移入上方「维克洛」图鉴。": "Origin から Aegis まで、スペック・ハードポイント・価格・購入場所を確認できます。Wikelo 特別版は上の「Wikelo」図鑑に移動しました。",
        "用材料与恩惠在 Wikelo Emporium 兑换飞船、装备与恩惠；收录 76 项在售兑换，载具可直达详情。": "Wikelo Emporium で素材と恩恵を交換して艦船・装備・恩恵を入手。現在販売中の 76 件を掲載し、ビークルは詳細へ直接移動できます。",
        "数据来源：": "データ提供：",
        "· 版本": "· バージョン",
        "。只列出当前在售兑换，已退役或下架条目未列入；部分新版特别版暂无独立舰船资料，载具详情会指向基础型号。": "。販売中の交換のみ掲載し、退役・取扱終了は含みません。一部の新しい特別版は独立した艦船資料がないため、ビークル詳細はベースモデルを開きます。",
        "该维克洛特别版暂无独立舰船资料，载具详情会打开基础型号：": "この Wikelo 特別版には独立した艦船資料がないため、ビークル詳細はベースモデルを開きます：",
        # v0.6.2 loadout power: SCM/NAV, switches and empty slots
        "SCM 模式": "SCM モード",
        "护盾离线": "シールドオフライン",
        "飞行模式": "飛行モード",
        "动力源": "電源",
        "未安装动力装置": "電源装置がありません",
        "全部关闭 · 0 段供电": "すべてオフ · 0 セグメント",
        "无供电：动力装置已全部关闭或空置。": "電力なし：電源装置がすべてオフまたは取り外されています。",
        "仅 NAV": "NAV のみ",
        "仅 SCM": "SCM のみ",
        "仅 NAV 模式可用": "NAV モードでのみ使用可能",
        "仅 SCM 模式可用": "SCM モードでのみ使用可能",
        "已关闭": "オフ",
        "点击关闭": "クリックでオフ",
        "点击开启": "クリックでオン",
        "武器 / 护盾在线": "武器 / シールドオンライン",
        "量子引擎在线 · 武器 / 护盾离线": "クォンタムドライブオンライン · 武器 / シールドオフライン",
        "已切换到 NAV 模式并重新分配电力": "NAV モードに切り替え、電力を再配分しました",
        "已切换到 SCM 模式并重新分配电力": "SCM モードに切り替え、電力を再配分しました",
        "空置": "空き",
        "空": "—",
        "槽位留空": "スロット空き",
        "拆除当前部件，槽位留空": "現在の部品を外してスロットを空にします",
        "不占用电力和冷却": "電力と冷却を使用しません",
        "SCM 模式武器 / 护盾在线、量子待机；NAV 模式量子在线、武器 / 护盾离线。关闭系统或拆除组件后会重新自动分配电力、冷却与信号； EM/IR 按 erkul 的供电信号贡献近似计算，CS 为车体截面 × 装甲倍率；冷却需求同样是电力与热负载模型的估算值。": "SCM：武器 / シールドオンライン、クォンタム待機。NAV：クォンタムオンライン、武器 / シールドオフライン。システムを切替えたり部品を外したりすると、電力・冷却・シグネチャが自動再配分されます。EM/IR は erkul の電力連動シグネチャ寄与に基づく近似値、CS は船体断面 × 装甲倍率です。冷却需要も電力・熱負荷モデルからの推定値です。",
        "），行情来自 UEX。电力与冷却是对游戏模型的近似：手动分配不会超出供电预算，武器供电不足时 DPS 按比例缩放；支持 SCM / NAV 模式、系统开关与空置组件；未计入炮塔 / 队友武器、距离衰减、目标抗性、完整热容与接线 / 损伤。配装结果仅供规划参考。": "）、相場データは UEX から取得しています。電力と冷却はゲームモデルの近似です。手動配分は供給能力を超えず、武器への電力が不足すると DPS は比例して減少します。SCM / NAV モード、システムスイッチ、空の部品に対応しています。有人砲塔 / クルー武器、距離減衰、ターゲット耐性、完全な熱容量、配線 / 損傷は考慮していません。結果は計画用の参考値です。",
    },
}

PATTERN_OVERRIDES = {
    "en": {
        "· {0} 级": "· Grade {0}",
        "距今 {0} 天": "{0} days from now",
        "{0} 套保存在本机的方案": "{0} loadouts saved on this device",
        "{0} 张蓝图 · {1} 张支持品质模拟": "{0} blueprints · {1} with quality simulation",
        "共 {0} 张蓝图，显示前 60 张": "Showing first 60 of {0} blueprints",
        "找到 {0} 张蓝图{1}": "Found {0} blueprints{1}",
        "删除方案 {0}": "Delete loadout {0}",
        "{0} 件与原厂不同的装备": "{0} items differ from stock",
        "{0} 分享方案": "{0} (shared loadout)",
        "综合品质 Q{0} · 总耗时 {1}": "Overall quality Q{0} · total time {1}",
        "查看 {0} 的兑换详情": "View exchange details for {0}",
        "{0} 台并联 ×{1} · 合计 {2} 段": "{0} plants in parallel ×{1} · {2} segments total",
        "单台动力 · 合计 {0} 段": "Single power plant · {0} segments total",
        "{0} 系统开关": "{0} system switch",
        "已按当前配置自动分配 {0} 电力": "Power auto-allocated for the current {0} configuration",
        "自动分配 · 参照 erkul 的 {0} 策略": "Auto allocation · follows erkul's {0} strategy",
    },
    "ja": {
        "距今 {0} 天": "開始まで{0}日",
        "{0} 套保存在本机的方案": "{0} 件のロードアウトがこの端末に保存されています",
        "{0} 张蓝图 · {1} 张支持品质模拟": "{0} 枚の設計図 · {1} 枚が品質シミュレーション対応",
        "共 {0} 张蓝图，显示前 60 张": "全 {0} 枚の設計図のうち先頭 60 枚を表示",
        "找到 {0} 张蓝图{1}": "{0} 枚の設計図が見つかりました{1}",
        "删除方案 {0}": "ロードアウトを削除 {0}",
        "{0} 件与原厂不同的装备": "純正品と異なる装備 {0} 点",
        "{0} 分享方案": "{0}（共有ロードアウト）",
        "综合品质 Q{0} · 总耗时 {1}": "総合品質 Q{0} · 所要時間 {1}",
        "查看 {0} 的兑换详情": "{0} の交換詳細を見る",
        "{0} 台并联 ×{1} · 合计 {2} 段": "{0} 基並列 ×{1} · 合計 {2} セグメント",
        "单台动力 · 合计 {0} 段": "単一電源 · 合計 {0} セグメント",
        "{0} 系统开关": "{0} システムスイッチ",
        "已按当前配置自动分配 {0} 电力": "現在の {0} 構成で電力を自動配分しました",
        "自动分配 · 参照 erkul 的 {0} 策略": "自動配分 · erkul の {0} 戦略",
    },
}

OVERRIDES["en"].update({
    "Active 模块只在短时内生效": "Active modules only apply for a short duration",
    "SCU、当前库存/需求估算；未计燃料、等待与风险": "SCU based on current stock/demand; fuel, waiting and risk excluded",
    "UEX 快照 ·": "UEX snapshot ·",
    "UEX 航线数据说明": "UEX route API docs",
    "· 主动": "· Active",
    "· 回环": "· Round trip",
    "不使用装置": "No gadget",
    "不稳定性": "Instability",
    "不足": "Not enough",
    "不限": "Unlimited",
    "个终端）；利润为按货舱/预算的规划估算，不是游戏内保证。安全区以排除 Pyro 定义。": "terminals); profit is a planning estimate for cargo/budget, not a guarantee in game. Safe zone excludes Pyro.",
    "仅安全区": "Safe zones only",
    "仅自动装货": "Auto-load only",
    "件装备": "items",
    "任意起点": "any start",
    "修正后不稳定性": "Adjusted instability",
    "修正后抗性": "Adjusted resistance",
    "允许主动消耗模块": "Allow active modules",
    "允许采矿装置": "Allow mining gadgets",
    "全宇宙": "All systems",
    "利润": "Profit",
    "利润最高": "Top profit",
    "制造蓝图、任务报酬、全量物品，以及贸易航线与采矿求解工具。": "Blueprints, mission rewards, all items, plus trade routes and a mining solver.",
    "原始": "Base",
    "只看价差与货舱": "Price spread and cargo only",
    "可破岩": "Breakable",
    "可破质量 kg": "Breakable mass kg",
    "可破质量曲线": "Breakability chart",
    "可破质量随岩石抗性变化的曲线": "Breakable mass versus rock resistance",
    "回环": "Round trip",
    "回环路线": "Round-trip route",
    "回环路线（返回起点循环）": "Round-trip route (return to start)",
    "在当前的岩石目标下，遍历单激光头、可用模块槽与可选采矿装置；主动模块按其短时生效值计入。": "For the current rock, enumerates one laser head, its available module slots and optional gadgets; active modules are counted at their short-duration values.",
    "复制失败，请检查系统剪贴板权限": "Copy failed. Check clipboard permission.",
    "复制路线": "Copy route",
    "复制这条航线": "Copy this route",
    "岩石抗性 (%)": "Rock resistance (%)",
    "岩石质量 (kg)": "Rock mass (kg)",
    "当前配装": "Current loadout",
    "忽略库存": "Ignore stock",
    "忽略库存与需求": "Ignore stock & demand",
    "总造价参考": "Estimated build cost",
    "手动激光与模块配装": "Manual laser & module fit",
    "抗性": "Resistance",
    "按": "Using",
    "按 UEX 的买卖价、库存、需求与终端距离，搜索最多 3 站的多站 / 回环航线；每个航段独立按当前货舱与预算计算利润。": "Search up to 3-stop multi-stop / round-trip routes using UEX buy/sell prices, stock, demand and terminal distances; each leg's profit is calculated for the current cargo and budget.",
    "排序": "Sort",
    "排除 Pyro": "Excludes Pyro",
    "推荐 #1": "Recommended #1",
    "数据来源：Star Citizen Wiki API / UEX": "Data: Star Citizen Wiki API / UEX",
    "数据来自 UEX Corp 公共 API（": "Data from the public UEX Corp API (",
    "无候选": "No candidates",
    "无模块": "No modules",
    "无法破岩": "Cannot break",
    "最低造价": "Lowest cost",
    "最多": "Max",
    "最多站点": "Max stops",
    "最大可破质量": "Max breakable mass",
    "有效功率 / 阈值": "Effective power / threshold",
    "条 UEX 航线 · 多站 / 回环 / 货舱利润": "UEX routes · multi-stop / round trip / cargo profit",
    "条常见单程航线、": "common one-way routes,",
    "槽": "slots",
    "模块 / 装置修正": "Module / gadget modifiers",
    "模块 ·": "modules ·",
    "模块槽": "Module slot",
    "每个方案最多 1 个": "At most 1 per plan",
    "求解排序": "Solver sort",
    "没有符合条件的航线": "No routes match the filters",
    "激光 ·": "lasers ·",
    "激光头": "Laser head",
    "目标岩石": "Target rock",
    "目标岩石参数": "Target rock",
    "破岩采用社区线性模型：P_eff = P_base × (1 − R_eff)，最大可破质量 = 5 × P_eff；模块、激光头与装置的抗性/功率/不稳定性和绿区修正分别按乘数叠加。它不是 CIG 官方公式，窄余量结果请以游戏内为准。": "The fracture model is a community linear model: P_eff = P_base × (1 − R_eff), max breakable mass = 5 × P_eff; resistance, power, instability and green-zone modifiers from the laser, modules and gadget are multiplied. It is not an official CIG formula; treat narrow margins in-game as uncertain.",
    "站": "stops",
    "综合均衡": "Balanced",
    "绿区窗口倍率": "Green-zone window multiplier",
    "自动求解最优配装": "Auto-solve best loadout",
    "自定义货舱容量": "Custom cargo capacity",
    "航线已复制": "Route copied",
    "航线条件": "Route options",
    "装置 · 破岩曲线": "gadgets · breakability chart",
    "装载": "Load",
    "试着放宽安全区、自动装货、回环或库存限制，或增加最多站点。": "Try relaxing safe-zone, auto-load, round-trip or stock limits, or increase max stops.",
    "货舱": "Cargo",
    "货舱容量 SCU": "Cargo capacity SCU",
    "货舱容量必须大于 0。": "Cargo capacity must be greater than 0.",
    "贸易航线": "Trade routes",
    "贸易航线参数": "Trade route options",
    "起点": "Start",
    "起点星系": "Starting system",
    "起降两端都需自动装货": "Both endpoints need auto-load",
    "超出射程": "Out of range",
    "超出最大射程": "Out of max range",
    "距离 (m)": "Distance (m)",
    "跨星系": "Cross-system",
    "载具货舱": "Ship cargo",
    "输入目标岩石，手动配装激光头、模块与采矿装置，或让求解器在 17 款激光、29 款模块和 6 款装置中找最优组合。": "Input a target rock and fit a laser head, modules and a gadget manually, or let the solver search 17 lasers, 29 modules and 6 gadgets.",
    "返回起点循环": "Return to start",
    "这款激光头没有模块槽位；请直接调整模块或更换激光头。": "This laser head has no module slots; adjust the laser or its modules.",
    "采矿激光求解": "Mining laser solver",
    "采矿装置": "Mining gadget",
    "阈值": "Threshold",
    "预算": "Budget",
    "预算 aUEC": "Budget aUEC",
})
OVERRIDES["ja"].update({
    "Active 模块只在短时内生效": "アクティブモジュールは短時間のみ有効です",
    "SCU、当前库存/需求估算；未计燃料、等待与风险": "SCU、現在の在庫/需要からの推定。燃料・待機・リスクは含みません",
    "UEX 快照 ·": "UEX スナップショット ·",
    "UEX 航线数据说明": "UEX ルート API の説明",
    "· 主动": "· アクティブ",
    "· 回环": "· 往復",
    "不使用装置": "ガジェットなし",
    "不稳定性": "不安定性",
    "不足": "不足",
    "不限": "無制限",
    "个终端）；利润为按货舱/预算的规划估算，不是游戏内保证。安全区以排除 Pyro 定义。": "端末）；利益は貨物容量/予算に基づく計画値で、ゲーム内の保証ではありません。安全区域は Pyro を除く定義です。",
    "仅安全区": "安全区域のみ",
    "仅自动装货": "自動積載のみ",
    "件装备": "点の装備",
    "任意起点": "任意の出発地",
    "修正后不稳定性": "補正後の不安定性",
    "修正后抗性": "補正後の耐性",
    "允许主动消耗模块": "アクティブモジュールを許可",
    "允许采矿装置": "採掘ガジェットを許可",
    "全宇宙": "全宇宙",
    "利润": "利益",
    "利润最高": "利益トップ",
    "制造蓝图、任务报酬、全量物品，以及贸易航线与采矿求解工具。": "設計図、ミッション報酬、全アイテムに加え、貿易ルートと採掘ソルバーを提供。",
    "原始": "元の値",
    "只看价差与货舱": "価格差と貨物容量のみ",
    "可破岩": "破砕可能",
    "可破质量 kg": "破砕可能質量 kg",
    "可破质量曲线": "破砕可能質量チャート",
    "可破质量随岩石抗性变化的曲线": "破砕可能質量と岩石耐性のグラフ",
    "回环": "往復",
    "回环路线": "往復ルート",
    "回环路线（返回起点循环）": "往復ルート（出発地に戻る）",
    "在当前的岩石目标下，遍历单激光头、可用模块槽与可选采矿装置；主动模块按其短时生效值计入。": "現在の岩石目標に対し、1 本のレーザーヘッド、利用可能なモジュールスロット、任意のガジェットを列挙します。アクティブモジュールは短時間の効果値で計算します。",
    "复制失败，请检查系统剪贴板权限": "コピーに失敗しました。クリップボードの権限を確認してください",
    "复制路线": "ルートをコピー",
    "复制这条航线": "このルートをコピー",
    "岩石抗性 (%)": "岩石耐性 (%)",
    "岩石质量 (kg)": "岩石質量 (kg)",
    "当前配装": "現在の構成",
    "忽略库存": "在庫を無視",
    "忽略库存与需求": "在庫と需要を無視",
    "总造价参考": "構成コストの目安",
    "手动激光与模块配装": "手動レーザー・モジュール構成",
    "抗性": "耐性",
    "按": "使用",
    "按 UEX 的买卖价、库存、需求与终端距离，搜索最多 3 站的多站 / 回环航线；每个航段独立按当前货舱与预算计算利润。": "UEX の売買価格、在庫、需要、端末間距離から最大 3 ストップの多地点 / 往復ルートを検索します。各区間の利益は現在の貨物容量と予算で計算します。",
    "排序": "並び替え",
    "排除 Pyro": "Pyro を除外",
    "推荐 #1": "おすすめ #1",
    "数据来源：Star Citizen Wiki API / UEX": "データ：Star Citizen Wiki API / UEX",
    "数据来自 UEX Corp 公共 API（": "UEX Corp 公開 API（",
    "无候选": "候補なし",
    "无模块": "モジュールなし",
    "无法破岩": "破砕不可",
    "最低造价": "最低コスト",
    "最多": "最大",
    "最多站点": "最大ストップ数",
    "最大可破质量": "最大破砕可能質量",
    "有效功率 / 阈值": "有効出力 / しきい値",
    "条 UEX 航线 · 多站 / 回环 / 货舱利润": "件の UEX ルート · 多地点 / 往復 / 貨物利益",
    "条常见单程航线、": "件の一般的な片道ルート、",
    "槽": "スロット",
    "模块 / 装置修正": "モジュール / ガジェット補正",
    "模块 ·": "モジュール ·",
    "模块槽": "モジュールスロット",
    "每个方案最多 1 个": "各構成につき最大 1 個",
    "求解排序": "ソルバー並び替え",
    "没有符合条件的航线": "条件に合うルートがありません",
    "激光 ·": "レーザー ·",
    "激光头": "レーザーヘッド",
    "目标岩石": "目標岩石",
    "目标岩石参数": "目標岩石パラメータ",
    "破岩采用社区线性模型：P_eff = P_base × (1 − R_eff)，最大可破质量 = 5 × P_eff；模块、激光头与装置的抗性/功率/不稳定性和绿区修正分别按乘数叠加。它不是 CIG 官方公式，窄余量结果请以游戏内为准。": "破砕はコミュニティの線形モデル P_eff = P_base × (1 − R_eff)、最大破砕可能質量 = 5 × P_eff を用います。レーザー・モジュール・ガジェットの耐性/出力/不安定性/グリーンゾーン補正はそれぞれ乗算されます。CIG 公式ではなく、余裕が小さい場合はゲーム内で確認してください。",
    "站": "ストップ",
    "综合均衡": "バランス",
    "绿区窗口倍率": "グリーンゾーン窓倍率",
    "自动求解最优配装": "最適構成を自動求解",
    "自定义货舱容量": "貨物容量をカスタム",
    "航线已复制": "ルートをコピーしました",
    "航线条件": "ルート条件",
    "装置 · 破岩曲线": "ガジェット · 破砕チャート",
    "装载": "積載",
    "试着放宽安全区、自动装货、回环或库存限制，或增加最多站点。": "安全区域、自動積載、往復、在庫の制限を緩めるか、最大ストップ数を増やしてください。",
    "货舱": "貨物",
    "货舱容量 SCU": "貨物容量 SCU",
    "货舱容量必须大于 0。": "貨物容量は 0 より大きくする必要があります。",
    "贸易航线": "貿易ルート",
    "贸易航线参数": "貿易ルート条件",
    "起点": "出発地",
    "起点星系": "出発星系",
    "起降两端都需自动装货": "両端で自動積載が必要",
    "超出射程": "射程外",
    "超出最大射程": "最大射程外",
    "距离 (m)": "距離 (m)",
    "跨星系": "星系間",
    "载具货舱": "艦船の貨物",
    "输入目标岩石，手动配装激光头、模块与采矿装置，或让求解器在 17 款激光、29 款模块和 6 款装置中找最优组合。": "目標岩石を入力し、レーザーヘッド・モジュール・採掘ガジェットを手動で構成するか、17 レーザー・29 モジュール・6 ガジェットから最適な組み合わせをソルバーに探索させます。",
    "返回起点循环": "出発地に戻る",
    "这款激光头没有模块槽位；请直接调整模块或更换激光头。": "このレーザーヘッドにはモジュールスロットがありません。モジュールまたはレーザーを変更してください。",
    "采矿激光求解": "採掘レーザーソルバー",
    "采矿装置": "採掘ガジェット",
    "阈值": "しきい値",
    "预算": "予算",
    "预算 aUEC": "予算 aUEC",
})
OVERRIDES["en"].update({
    "切换后立即生效并保存在本机；界面文字与常用数据标签会跟随语言；简体 / 繁體中文使用 42Kit global.ini 的名称与描述汉化，English / 日本語 保留游戏数据原文。": "Switching takes effect immediately and is saved on this device. UI text and common data labels follow the language; Simplified/Traditional Chinese use 42Kit global.ini names and descriptions, while English/Japanese keep the original game data.",
})
OVERRIDES["ja"].update({
    "切换后立即生效并保存在本机；界面文字与常用数据标签会跟随语言；简体 / 繁體中文使用 42Kit global.ini 的名称与描述汉化，English / 日本語 保留游戏数据原文。": "切り替えは即時反映され、この端末に保存されます。UI テキストと一般的なデータラベルは言語に追従し、簡体字/繁体字中国語では 42Kit global.ini の名称・説明を使用し、English / 日本語ではゲームデータの原文を保持します。",
})
OVERRIDES["en"].update({
    '下一版本': 'Next release',
    '下一里程碑': 'Next milestone',
    '众筹与支持者数据由 Star Citizen Wiki API 汇总，来自 RSI 官方众筹统计；里程碑按下一整数亿美元计算。': "Crowdfunding and backer data comes from the Star Citizen Wiki API and RSI's official crowdfunding stats; milestones use the next whole $100M increment.",
    '众筹统计加载失败': 'Failed to load crowdfunding stats',
    '众筹统计数据格式异常': 'Unexpected crowdfunding data format',
    '众筹统计暂时无法读取': 'Crowdfunding stats are unavailable',
    '众筹统计请求超时': 'Crowdfunding stats request timed out',
    '众筹里程碑': 'Crowdfunding Milestones',
    '刷新众筹统计': 'Refresh crowdfunding stats',
    '刷新失败，显示上次统计': 'Refresh failed; showing the previous snapshot',
    '刷新失败，显示上次路线图': 'Refresh failed; showing the previous roadmap',
    '刷新官方路线图': 'Refresh official roadmap',
    '历史对比暂不可用': 'Previous comparison unavailable',
    '官方 Release View': 'Official Release View',
    '官方 Release View 与实际开发节奏可能调整；下一版本和计划特性会随 RSI 更新变化。': 'The official Release View and development timing may change; the next release and planned features follow RSI updates.',
    '官方 Release View 暂未列出后续版本。': 'The official Release View has no upcoming releases yet.',
    '官方众筹页': 'Official funding page',
    '官方路线图加载失败': 'Failed to load the official roadmap',
    '官方路线图数据格式异常': 'Unexpected official roadmap data format',
    '官方路线图暂时无法读取': 'Official roadmap is unavailable',
    '官方路线图没有版本数据': 'The official roadmap has no release data',
    '已发布': 'Released',
    '已承诺': 'Committed',
    '开发中': 'In development',
    '开发路线图': 'Development Roadmap',
    '支持者': 'Backers',
    '数据来自 Star Citizen Wiki API': 'Data from the Star Citizen Wiki API',
    '暂定': 'Tentative',
    '检查网络后重试，或直接打开官方 Release View。': 'Check your connection and retry, or open the official Release View.',
    '检查网络后重试，或直接打开官方众筹页。': 'Check your connection and retry, or open the official funding page.',
    '正在读取众筹统计…': 'Loading crowdfunding stats…',
    '正在读取官方路线图…': 'Loading the official roadmap…',
    '累计众筹 · 统计于': 'Total raised · as of',
    '距离下一众筹里程碑': 'Progress to the next crowdfunding milestone',
    '较上次人数': 'Change in backers',
    '较上次金额': 'Change in funds',
    '还差': 'Remaining',
    '还有': 'More',
    '非官方粉丝工具，与 Cloud Imperium Games 无关联。舰船与任务数据来自 Star Citizen Wiki API，物价来自 UEX Corp，路线图、头图与服务器状态来自 RSI 官网，众筹统计来自 Star Citizen Wiki API，活动图标来自 Star Citizen Wiki。': 'Unofficial fan tool, not affiliated with Cloud Imperium Games. Ship and mission data comes from the Star Citizen Wiki API, prices from UEX Corp, roadmap, hero media and server status from RSI, crowdfunding stats from the Star Citizen Wiki API, and event icons from Star Citizen Wiki.',
    '项计划特性': 'planned features',
})
OVERRIDES["ja"].update({
    '下一版本': '次のバージョン',
    '下一里程碑': '次のマイルストーン',
    '众筹与支持者数据由 Star Citizen Wiki API 汇总，来自 RSI 官方众筹统计；里程碑按下一整数亿美元计算。': 'クラウドファンディングと支援者データは Star Citizen Wiki API と RSI 公式のクラウドファンディング統計から取得しています。マイルストーンは次の 1 億米ドル単位です。',
    '众筹统计加载失败': 'クラウドファンディング統計の読み込みに失敗しました',
    '众筹统计数据格式异常': 'クラウドファンディング統計のデータ形式が異常です',
    '众筹统计暂时无法读取': 'クラウドファンディング統計を読み込めません',
    '众筹统计请求超时': 'クラウドファンディング統計のリクエストがタイムアウトしました',
    '众筹里程碑': 'クラウドファンディングのマイルストーン',
    '刷新众筹统计': 'クラウドファンディング統計を更新',
    '刷新失败，显示上次统计': '更新に失敗しました。前回の統計を表示しています',
    '刷新失败，显示上次路线图': '更新に失敗しました。前回のロードマップを表示しています',
    '刷新官方路线图': '公式ロードマップを更新',
    '历史对比暂不可用': '過去との比較は利用できません',
    '官方 Release View': '公式 Release View',
    '官方 Release View 与实际开发节奏可能调整；下一版本和计划特性会随 RSI 更新变化。': '公式 Release View と開発時期は変更されることがあります。次のバージョンと予定機能は RSI の更新に従います。',
    '官方 Release View 暂未列出后续版本。': '公式 Release View には今後のバージョンがまだありません。',
    '官方众筹页': '公式クラウドファンディングページ',
    '官方路线图加载失败': '公式ロードマップの読み込みに失敗しました',
    '官方路线图数据格式异常': '公式ロードマップのデータ形式が異常です',
    '官方路线图暂时无法读取': '公式ロードマップを読み込めません',
    '官方路线图没有版本数据': '公式ロードマップにバージョンデータがありません',
    '已发布': 'リリース済み',
    '已承诺': 'コミット済み',
    '开发中': '開発中',
    '开发路线图': '開発ロードマップ',
    '支持者': '支援者',
    '数据来自 Star Citizen Wiki API': 'データは Star Citizen Wiki API から',
    '暂定': '暫定',
    '检查网络后重试，或直接打开官方 Release View。': '接続を確認して再試行するか、公式 Release View を開いてください。',
    '检查网络后重试，或直接打开官方众筹页。': '接続を確認して再試行するか、公式クラウドファンディングページを開いてください。',
    '正在读取众筹统计…': 'クラウドファンディング統計を読み込み中…',
    '正在读取官方路线图…': '公式ロードマップを読み込み中…',
    '累计众筹 · 统计于': '累計調達額 · 集計日',
    '距离下一众筹里程碑': '次のクラウドファンディング目標までの進捗',
    '较上次人数': '前回比の支援者数',
    '较上次金额': '前回比の金額',
    '还差': '残り',
    '还有': 'ほか',
    '非官方粉丝工具，与 Cloud Imperium Games 无关联。舰船与任务数据来自 Star Citizen Wiki API，物价来自 UEX Corp，路线图、头图与服务器状态来自 RSI 官网，众筹统计来自 Star Citizen Wiki API，活动图标来自 Star Citizen Wiki。': '非公式ファンツール。Cloud Imperium Games とは無関係です。艦船とミッションデータは Star Citizen Wiki API、価格は UEX Corp、ロードマップ・ヒーロー映像・サーバー状態は RSI 公式、クラウドファンディング統計は Star Citizen Wiki API、イベントアイコンは Star Citizen Wiki から取得しています。',
    '项计划特性': '予定機能',
})
PATTERN_OVERRIDES["en"].update({"还有 {0} 项计划特性": "{0} more planned features"})
PATTERN_OVERRIDES["ja"].update({"还有 {0} 项计划特性": "さらに {0} 件の予定機能"})
PATTERN_OVERRIDES["en"].update({
    '{0} 项计划特性': '{0} planned features',
    '上次统计 {0}': 'Previous snapshot {0}',
    '路线图更新于 {0}': 'Roadmap updated {0}',
})
PATTERN_OVERRIDES["ja"].update({
    '{0} 项计划特性': '{0} 件の予定機能',
    '上次统计 {0}': '前回の集計 {0}',
    '路线图更新于 {0}': 'ロードマップ更新 {0}',
})
PATTERN_OVERRIDES["en"].update({
    "#{0} {1} → {2} · {3} · {4} SCU · {5} → {6} · +{7} aUEC": "#{0} {1} → {2} · {3} · {4} SCU · {5} → {6} · +{7} aUEC",
    "{0} 条候选": "{0} candidates",
    "{0} 站{1} · {2}": "{0} stops{1} · {2}",
    "功率余量 +{0}%": "Power margin +{0}%",
    "功率余量 {0}%": "Power margin {0}%",
    "应用方案：{0}": "Apply loadout: {0}",
    "总利润 +{0} aUEC · {1} Gm · {2} / Gm": "Total profit +{0} aUEC · {1} Gm · {2} / Gm",
    "有效功率 / 破岩阈值 {0} / {1} W": "Effective power / fracture threshold {0} / {1} W",
    "模块槽 {0}": "Module slot {0}",
    "目标距离 {0} m 超过激光最大射程 {1} m": "Target distance {0} m exceeds the laser's maximum range {1} m",
})
PATTERN_OVERRIDES["ja"].update({
    "{0} 条候选": "{0} 件の候補",
    "{0} 站{1} · {2}": "{0} ストップ{1} · {2}",
    "功率余量 +{0}%": "出力余裕 +{0}%",
    "功率余量 {0}%": "出力余裕 {0}%",
    "应用方案：{0}": "構成を適用：{0}",
    "总利润 +{0} aUEC · {1} Gm · {2} / Gm": "総利益 +{0} aUEC · {1} Gm · {2} / Gm",
    "有效功率 / 破岩阈值 {0} / {1} W": "有効出力 / 破砕しきい値 {0} / {1} W",
    "模块槽 {0}": "モジュールスロット {0}",
    "目标距离 {0} m 超过激光最大射程 {1} m": "目標距離 {0} m はレーザーの最大射程 {1} m を超えています",
})

TERM_FIXES = {
    "en": [
        ("outfitting station", "loadout station"),
        ("Outfitting Station", "Loadout station"),
        ("UEX Item Gallery", "UEX Item Codex"),
        ("Starship", "Ship"),
        ("starships", "ships"),
        ("starship", "ship"),
        ("Bomb bay pylon", "Missile bay rack"),
        ("Bomb bay rack", "Missile bay rack"),
        ("Bomb bay", "Missile bay"),
        ("Rotor Blade", "Flight Blade"),
        ("rotor blade", "flight blade"),
    ],
    "ja": [
        ("おまかせ装備", "ロードアウト"),
        ("装備方案", "ロードアウト"),
        ("お着替え", "ロードアウト"),
        ("アウトフィット", "ロードアウト"),
        ("タスク", "ミッション"),
        ("スターシップ", "艦船"),
        ("爆弾倉", "ミサイルベイ"),
        ("ローター", "フライト"),
    ],
}

source = json.load(open(SOURCE, encoding="utf-8"))
cache = json.load(open(CACHE, encoding="utf-8")) if os.path.exists(CACHE) else {}
static_keys = source["static"]
templates = source["templates"]
label_en = source["labelEn"]
manual_en = source["manualStringsEn"]
label_sources = source["labelSources"]
label_keys = set(label_en)


def cache_key(source_lang, target, text):
    return f"{source_lang}>{target}\u0001{text}"


def save_cache():
    with open(CACHE, "w", encoding="utf-8") as handle:
        json.dump(cache, handle, ensure_ascii=False, indent=0)


def request_batch(texts, source_lang, target):
    joined = DELIM.join(texts)
    params = urllib.parse.urlencode(
        {
            "q": joined,
            "langpair": f"{source_lang}|{target}",
            "de": "starport-dev@example.com",
        }
    )
    req = urllib.request.Request(
        API + "?" + params,
        headers={"User-Agent": "StarportCompanion-i18n/0.5"},
    )
    with urllib.request.urlopen(req, timeout=90) as response:
        data = json.loads(response.read().decode("utf-8"))
    if data.get("quotaFinished"):
        raise RuntimeError("MyMemory quota finished")
    if data.get("responseStatus") not in (200, "200"):
        raise RuntimeError(f"translate error: {data.get('responseStatus')} {data.get('responseDetails')}")
    translated = data["responseData"]["translatedText"]
    return translated


def translate_texts(texts, source_lang, target):
    pending = [text for text in texts if cache_key(source_lang, target, text) not in cache]
    # Deduplicate while preserving order.
    pending = list(dict.fromkeys(pending))
    batches = []
    current = []
    current_len = 0
    for text in pending:
        # Keep batches comfortably below the public endpoint's per-query limit.
        if current and current_len + len(text) + len(DELIM) > 520:
            batches.append(current)
            current = []
            current_len = 0
        current.append(text)
        current_len += len(text) + len(DELIM)
    if current:
        batches.append(current)

    for batch_index, batch in enumerate(batches, 1):
        print(f"  translate {source_lang}->{target}: batch {batch_index}/{len(batches)} ({len(batch)} strings)", flush=True)
        result = None
        for attempt in range(3):
            try:
                result = request_batch(batch, source_lang, target)
                segments = result.split("@@@")
                if len(segments) == len(batch):
                    break
                result = None
                print("    delimiter mismatch, falling back per string", flush=True)
                break
            except Exception as error:
                print(f"    attempt {attempt + 1} failed: {error}", flush=True)
                time.sleep(2.5 * (attempt + 1))
        if result is not None:
            segments = [re.sub(r"\s+", " ", segment).strip() for segment in result.split("@@@")]
            if len(segments) == len(batch):
                for source_text, translated_text in zip(batch, segments):
                    cache[cache_key(source_lang, target, source_text)] = translated_text
                save_cache()
                time.sleep(0.3)
                continue
        # Fall back to one-by-one translation for this batch.
        for text in batch:
            key = cache_key(source_lang, target, text)
            if key in cache:
                continue
            translated = None
            for attempt in range(3):
                try:
                    translated = request_batch([text], source_lang, target)
                    break
                except Exception as error:
                    print(f"    single retry {attempt + 1} for {text[:24]!r}: {error}", flush=True)
                    time.sleep(2.5 * (attempt + 1))
            if translated is not None:
                cache[key] = re.sub(r"\s+", " ", translated).strip()
            else:
                cache[key] = ""
            save_cache()
            time.sleep(0.3)


def placeholders(text):
    return sorted(set(PLACEHOLDER.findall(text)))


def choose_label_targets(target):
    """Return {zh_key: translated_label} for data labels in the target language."""
    if target == "en":
        return dict(label_en)
    # Use the known English game term as the pivot for Japanese labels; this is
    # much more reliable for role/category names and proper nouns than direct
    # Chinese machine translation.
    label_pairs = []
    for key, en_value in label_en.items():
        if not en_value or not HAN.search(key):
            continue
        label_pairs.append((key, en_value))
    translate_texts([en for _, en in label_pairs], "en", "ja")
    return {
        key: cache.get(cache_key("en", "ja", en_value), en_value)
        for key, en_value in label_pairs
    }


def build_locale(target):
    print(f"=== {target} ===", flush=True)
    locale_strings = {}
    label_targets = choose_label_targets(target)

    # UI strings are translated from the Chinese source.
    ui_sources = [
        key
        for key in static_keys
        if key not in OVERRIDES[target] and key not in label_targets
    ]
    translate_texts(ui_sources, "zh-CN", target)
    for key in static_keys:
        if key in OVERRIDES[target]:
            continue
        if key in label_targets:
            continue
        value = cache.get(cache_key("zh-CN", target, key), "")
        if value:
            locale_strings[key] = value

    # Data labels use known English terms (or Japanese terms derived from them).
    for key, value in label_targets.items():
        if value:
            locale_strings[key] = value

    # Explicit manual strings are part of the UI and do not need machine translation.
    for key, value in manual_en.items():
        if target == "en":
            locale_strings[key] = value
        elif key in label_targets:
            locale_strings[key] = label_targets[key]

    for key, value in OVERRIDES[target].items():
        locale_strings[key] = value

    # Dynamic templates are translated with {n} placeholders preserved.
    pattern_sources = templates
    translate_texts(pattern_sources, "zh-CN", target)
    patterns = []
    for source_pattern in pattern_sources:
        translated = PATTERN_OVERRIDES.get(target, {}).get(
            source_pattern,
            cache.get(cache_key("zh-CN", target, source_pattern), ""),
        )
        if not translated:
            continue
        if not set(placeholders(source_pattern)).issubset(set(placeholders(translated))):
            print("  placeholder mismatch, skipped:", source_pattern, "=>", translated, flush=True)
            continue
        patterns.append({"source": source_pattern, "translation": translated})

    return {"strings": locale_strings, "patterns": patterns}


def apply_term_fixes(value, target):
    for wrong, right in TERM_FIXES[target]:
        value = value.replace(wrong, right)
    return value


for target in ("en", "ja"):
    result = build_locale(target)
    result["strings"] = {
        key: apply_term_fixes(value, target) for key, value in result["strings"].items()
    }
    result["patterns"] = [
        {
            "source": pattern["source"],
            "translation": apply_term_fixes(pattern["translation"], target),
        }
        for pattern in result["patterns"]
    ]
    path = os.path.join(LOCALES, target + ".json")
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=1)
    print("wrote", path, "strings", len(result["strings"]), "patterns", len(result["patterns"]), flush=True)

save_cache()
print("done", flush=True)
