# -*- coding: utf-8 -*-
"""Build the bundled, offline-first datasets used by Starport.

Raw data lives in ./_research (downloaded from the public Star Citizen Wiki API,
UEX Corp API and RSI). Output goes to ./src/data/generated.
"""
import collections
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "_research")
OUT = os.path.join(ROOT, "src", "datasets")

MANUF_ZH = {
    "Aegis Dynamics": "圣盾动力",
    "Anvil Aerospace": "铁砧航天",
    "Aopoa": "奥波亚",
    "Argo Astronautics": "阿尔戈宇航",
    "Banu Souli": "巴努·苏利",
    "Consolidated Outland": "联合外域",
    "Crusader Industries": "十字军工业",
    "Drake Interplanetary": "德雷克星际",
    "Esperia": "埃斯佩里亚",
    "Gatac Manufacture": "加塔克制造",
    "Greycat Industrial": "灰猫工业",
    "Grey's Market": "格雷市场",
    "Kruger Intergalactic": "克鲁格星际",
    "Mirai": "未来",
    "Musashi Industrial and Starflight Concern": "武藏工业与星际航行",
    "Origin Jumpworks": "起源跃动",
    "Roberts Space Industries": "罗伯茨航天",
    "Tumbril Land Systems": "通布里尔地面系统",
    "Unknown": "未知",
    "Vanduul Clans": "梵鹘氏族",
}

CAREER_ZH = {
    "Combat": "战斗",
    "Transporter": "运输",
    "Transport": "运输",
    "Exploration": "探索",
    "Industrial": "工业",
    "Competition": "竞速",
    "Multi-Role": "多用途",
    "Support": "支援",
    "Ground": "地面",
    "Starter": "入门",
    "Destroyer": "驱逐舰",
    "Gunship": "炮艇",
    "Snub Fighter": "舰载机",
    "Generalist": "全能",
}

ROLE_ZH = {
    "Light Fighter": "轻型战斗机", "Medium Fighter": "中型战斗机", "Heavy Fighter": "重型战斗机",
    "Stealth Fighter": "隐身战斗机", "Stealth Bomber": "隐身轰炸机", "Bomber": "轰炸机",
    "Heavy Bomber": "重型轰炸机", "Heavy Fighter / Bomber": "重型战斗机 / 轰炸机",
    "Anti-Air": "防空", "Interceptor": "截击机", "Gunship": "炮艇", "Heavy Gunship": "重型炮艇",
    "Dropship": "登陆艇", "Heavy Dropship": "重型登陆艇", "Snub Fighter": "舰载战斗机",
    "Snub Carrier": "舰载机母舰", "Light Carrier": "轻型航母", "Corvette": "护卫舰", "Frigate": "护卫舰",
    "Destroyer": "驱逐舰", "Racing": "竞速", "Light Freight": "轻型货运", "Medium Freight": "中型货运",
    "Heavy Freight": "重型货运", "Cargo": "货运", "Transport": "运输", "Passenger": "客运",
    "Light Freight / Medium Fighter": "轻型货运 / 中型战斗机", "Starter / Light Freight": "入门 / 轻型货运",
    "Starter / Pathfinder": "入门 / 探路者", "Starter / Light Mining": "入门 / 轻型采矿",
    "Starter / Light Fighter": "入门 / 轻型战斗机", "Starter / Light Salvage": "入门 / 轻型打捞",
    "Expedition": "远征探索", "Pathfinder": "探路者", "Luxury Touring": "豪华观光", "Touring": "观光",
    "Medical": "医疗", "Search & Rescue": "搜救", "Interdiction": "拦截", "Light Mining": "轻型采矿",
    "Medium Mining": "中型采矿", "Heavy Mining": "重型采矿", "Mining": "采矿", "Light Salvage": "轻型打捞",
    "Medium Salvage": "中型打捞", "Heavy Salvage": "重型打捞", "Salvage": "打捞",
    "Light Refueling": "轻型加油", "Heavy Refueling": "重型加油", "Light Science": "轻型科研",
    "Science": "科研", "Modular": "模块化", "Recovery": "回收", "Reporting": "侦察", "Medium Data": "中型数据",
    "Light Tank": "轻型坦克", "Heavy Tank": "重型坦克", "Anti-Vehicle": "反载具", "Combat": "战斗",
    "Generalist": "全能", "Medium Freight / Gun Ship": "中型货运 / 炮艇", "Vehicle Transport": "载具运输",
}

GUN_TYPE_ZH = {
    "Laser Repeater": "激光连发", "Laser Cannon": "激光炮", "Laser Beam": "激光光束",
    "Ballistic Cannon": "实弹炮", "Ballistic Gatling": "实弹加特林", "Ballistic Scattergun": "实弹霰射炮",
    "Distortion Repeater": "畸变连发", "Distortion Cannon": "畸变炮", "Distortion Scattergun": "畸变霰射炮",
    "Suckerpunch Cannon": "吸能炮", "Tachyon Cannon": "快子炮", "Mass Driver Cannon": "质量加速炮",
    "Neutron Cannon": "中子炮", "Plasma Cannon": "等离子炮", "Scattergun": "霰射炮",
    "Rocket Pod": "火箭巢", "Rocket Launcher": "火箭发射器", "Mining Laser": "采矿激光",
    "Salvage Beam": "打捞光束", "Tractor Beam": "牵引光束", "Sniper": "狙击炮", "Beam": "光束",
}

SECTION_ZH = {
    "Armor": "护甲", "Vehicle Weapons": "舰载武器", "Systems": "舰船系统", "Personal Weapons": "单兵武器",
    "Clothing": "服装", "Consumables": "消耗品", "Consumable": "消耗品", "Utility": "工具与实用",
    "Data": "数据与存储", "Commodities": "商品与采集物", "Miscellaneous": "杂项", "Technology": "科技",
    "Module": "模块", "Propulsion": "推进器", "Avionics": "航电", "Liveries": "涂装", "Vehicles": "载具",
    "Flair": "装饰", "Decorations": "装饰", "Other": "其他", "Undersuits": "内衬", "General": "通用",
}

CATEGORY_ZH = {
    "Arms": "手臂护甲", "Backpacks": "背包", "Helmets": "头盔", "Legs": "腿部护甲", "Torso": "躯干护甲",
    "Full Set": "全套", "Footwear": "鞋履", "Gloves": "手套", "Hats": "帽子", "Jackets": "夹克",
    "Jumpsuits": "连体服", "Legwear": "裤装", "Shirts": "衬衫", "Consumables": "消耗品", "Attachments": "配件",
    "Personal Weapons": "单兵武器", "Coolers": "冷却器", "Liveries": "涂装", "Power Plants": "电源",
    "Quantum Drives": "量子引擎", "Shield Generators": "护盾发生器", "Undersuits": "内衬服",
    "Docking Collars": "对接环", "External Fuel Tanks": "外挂油箱", "Fuel Nozzle": "加油喷嘴",
    "Gadgets": "小工具", "Mining Laser Heads": "采矿激光头", "Mining Modules": "采矿模块",
    "Scraper Beams": "刮削光束", "Guns": "舰载枪炮", "Missile Racks": "导弹挂架", "Missiles": "导弹",
    "Turrets": "炮塔", "Commodities": "商品", "Points of Interest": "兴趣点", "Other": "其他",
    "Miscellaneous": "杂项", "Drinks": "饮品", "Foods": "食物", "Container": "容器",
    "Tractor Beams": "牵引光束", "Eyeware": "眼镜", "Bombs": "炸弹", "Dresses": "连衣裙",
    "Mobiglas": "莫比玻璃", "Module": "模块", "Decorations": "装饰", "Point Defense Cannon": "点防御炮",
    "Torpedo Tube": "鱼雷发射管", "Torpedo Tubes": "鱼雷发射管", "Batteries": "电池", "Flight Blade": "飞行叶片",
    "Radar": "雷达", "Gravity Generator": "重力发生器", "Jump Modules": "跃迁模块", "Harvestables": "采集物",
    "Bomb Racks": "炸弹挂架", "Vehicles": "载具", "Surface": "表面装饰", "Fabricator": "制造机",
    "Salvage Beams": "打捞光束", "Cards": "数据卡", "Storage": "存储", "Consumable": "消耗品",
}


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write_json(name, data):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def r1(x):
    try:
        return round(float(x), 1)
    except (TypeError, ValueError):
        return 0


def clean_text(s, limit=None):
    if not s:
        return ""
    s = re.sub(r"\s+", " ", str(s)).strip()
    if limit and len(s) > limit:
        s = s[:limit].rstrip() + "…"
    return s


def walk_ports(ports):
    for p in ports or []:
        yield p
        yield from walk_ports(p.get("ports"))


def load_ships_raw():
    ships = []
    for f in sorted(glob.glob(os.path.join(RAW, "vehicles", "page-*.json"))):
        ships.extend(read_json(f)["data"])
    return ships


# ---------------------------------------------------------------- guns
def build_guns():
    items = []
    for name in ("wiki-items-weapongun.json", "wiki-items-weapongun-2.json"):
        items.extend(read_json(os.path.join(RAW, name))["data"])
    seen, out = set(), []
    for it in items:
        if it["uuid"] in seen:
            continue
        vw = it.get("vehicle_weapon") or {}
        dmg = vw.get("damage") or {}
        if not dmg:
            continue
        seen.add(it["uuid"])
        vec = dmg.get("dps") or {}
        damage = {k: r1(vec.get(k, 0)) for k in ("physical", "energy", "distortion", "thermal", "biochemical", "stun")}
        alpha = r1(dmg.get("alpha_total") or vw.get("damage_per_shot") or 0)
        burst = r1(sum(damage.values()) or vw.get("rpm", 0))
        if burst == 0:
            burst = r1((vw.get("modes") or [{}])[0].get("damage_per_second") or 0)
        sustained = r1(dmg.get("sustained_60s") or burst)
        images = it.get("images") or []
        out.append({
            "id": it["uuid"],
            "name": it["name"],
            "size": it.get("size") or 1,
            "className": it.get("class_name") or "",
            "weaponClass": vw.get("class") or "",
            "type": vw.get("type") or "Gun",
            "typeZh": GUN_TYPE_ZH.get(vw.get("type"), vw.get("type") or "武器"),
            "rpm": vw.get("rpm") or 0,
            "range": vw.get("range") or 0,
            "capacity": vw.get("capacity") or 0,
            "burstDps": burst,
            "sustainedDps": sustained,
            "alpha": alpha,
            "damage": damage,
            "manufacturer": (it.get("manufacturer") or {}).get("name") or "",
            "image": images[0].get("thumbnail_url") if images else "",
            "requiredTags": [str(t).lstrip("$") for t in (it.get("required_tags") or [])],
        })
    out.sort(key=lambda g: (g["size"], -g["burstDps"], g["name"]))
    return out


# ---------------------------------------------------------------- missiles / racks
def build_missiles():
    items = read_json(os.path.join(RAW, "wiki-items-missile.json"))["data"]
    out = []
    for it in items:
        m = it.get("missile") or {}
        total = r1(m.get("damage_total") or 0)
        vec = {"physical": 0, "energy": 0, "distortion": 0, "thermal": 0, "biochemical": 0, "stun": 0}
        for part in m.get("damages") or []:
            nm = str(part.get("name") or "").lower()
            key = "physical" if nm == "physical" else nm if nm in vec else None
            if key:
                vec[key] += float(part.get("damage") or 0)
        if not total:
            total = sum(vec.values())
        flight = m.get("flight") or {}
        lock = m.get("target_lock") or {}
        images = it.get("images") or []
        out.append({
            "id": it["uuid"],
            "name": it["name"],
            "size": it.get("size") or 1,
            "subType": it.get("sub_type") or "Missile",
            "className": it.get("class_name") or "",
            "damageTotal": r1(total),
            "damage": {k: r1(v) for k, v in vec.items()},
            "lockTime": m.get("lock_time") or 0,
            "lockRange": m.get("lock_range_max") or lock.get("range_max") or 0,
            "speed": m.get("speed") or flight.get("speed") or 0,
            "range": flight.get("range") or 0,
            "manufacturer": (it.get("manufacturer") or {}).get("name") or "",
            "image": images[0].get("thumbnail_url") if images else "",
        })
    out.sort(key=lambda m: (m["size"], -m["damageTotal"], m["name"]))
    return out


def build_racks():
    items = []
    for name in ("wiki-items-missilelauncher.json", "wiki-items-missilelauncher-2.json"):
        items.extend(read_json(os.path.join(RAW, name))["data"])
    seen, out = set(), []
    for it in items:
        if it["uuid"] in seen:
            continue
        seen.add(it["uuid"])
        slots = [p.get("size") or 1 for p in (it.get("ports") or [])]
        out.append({
            "id": it["uuid"],
            "name": it["name"],
            "size": it.get("size") or 1,
            "className": it.get("class_name") or "",
            "slots": slots,
            "maxMissiles": it.get("max_missiles") or len(slots),
            "manufacturer": (it.get("manufacturer") or {}).get("name") or "",
            "requiredTags": [str(t).lstrip("$") for t in (it.get("required_tags") or [])],
        })
    out.sort(key=lambda r: (r["size"], r["name"]))
    return out


# ---------------------------------------------------------------- ship components
COMPONENT_TYPE_TO_KIND = {
    "Shield": "shield",
    "PowerPlant": "power",
    "Cooler": "cooler",
    "QuantumDrive": "quantum",
    "Radar": "radar",
    "FlightController": "flight",
}

COMPONENT_LABEL = {
    "shield": "护盾发生器",
    "power": "动力装置",
    "cooler": "冷却器",
    "quantum": "量子引擎",
    "radar": "雷达",
    "flight": "飞控",
}


def load_wiki_items(prefix):
    """Load and dedupe a multi-page Wiki item dump (supports both naming styles)."""
    items = []
    for f in sorted(glob.glob(os.path.join(RAW, prefix))):
        try:
            payload = read_json(f)
        except Exception:
            continue
        items.extend(payload.get("data") or [])
    seen, out = set(), []
    for it in items:
        if it.get("uuid") in seen:
            continue
        seen.add(it.get("uuid"))
        out.append(it)
    return out


def online_resource_stats(it):
    """Extract nominal power/coolant flows from the Online state of an item."""
    rn = it.get("resource_network") or {}
    states = rn.get("states") or []
    online = next((s for s in states if (s.get("name") or "").lower() == "online"), states[0] if states else {})
    power_draw = power_out = cool_draw = cool_out = 0.0
    for d in online.get("deltas") or []:
        typ, res = d.get("type"), d.get("resource")
        rate = float(d.get("rate") or 0)
        gen_res = d.get("generated_resource")
        gen_rate = float(d.get("generated_rate") or 0)
        if typ == "Generation" and res == "Power":
            power_out += rate
        elif typ in ("Consumption", "Conversion") and res == "Power":
            power_draw += rate
        if typ == "Conversion" and gen_res == "Coolant":
            cool_out += gen_rate
        elif typ in ("Consumption", "Conversion") and res == "Coolant":
            cool_draw += rate
    return power_draw, power_out, cool_draw, cool_out


def build_components():
    items = []
    for wiki_type in COMPONENT_TYPE_TO_KIND:
        items.extend(load_wiki_items("wiki-items-%s-*.json" % wiki_type.lower()))
    out, seen = [], set()
    for it in items:
        kind = COMPONENT_TYPE_TO_KIND.get(it.get("type"))
        if not kind or it.get("uuid") in seen:
            continue
        seen.add(it.get("uuid"))
        power_draw, power_out, cool_draw, cool_out = online_resource_stats(it)
        base = {
            "id": it["uuid"],
            "kind": kind,
            "name": it.get("name") or "",
            "size": it.get("size") or 0,
            "grade": it.get("grade") or "",
            "itemClass": it.get("class") or "",
            "className": it.get("class_name") or "",
            "subType": it.get("sub_type") or "",
            "manufacturer": (it.get("manufacturer") or {}).get("name") or "",
            "powerDraw": round(power_draw, 2),
            "powerOutput": round(power_out, 2),
            "coolantDraw": round(cool_draw, 2),
            "coolantOutput": round(cool_out, 2),
            "shieldHp": 0,
            "shieldRegen": 0,
            "shieldRegenDelay": 0,
            "shieldDownDelay": 0,
            "quantumSpeed": 0,
            "fuelPerGm": 0,
            "spoolTime": 0,
            "cooldownTime": 0,
            "aimMin": 0,
            "aimMax": 0,
            "sensitivityIr": 0,
            "sensitivityEm": 0,
            "sensitivityCs": 0,
            "sensitivityResource": 0,
            "flight": None,
            "tags": [str(t).lstrip("$") for t in (it.get("tags") or [])],
            "requiredTags": [str(t).lstrip("$") for t in (it.get("required_tags") or [])],
            "image": (it.get("images") or [{}])[0].get("thumbnail_url") or "",
            "description": clean_text((it.get("description") or {}).get("en_EN") or "", 240),
        }
        if kind == "shield":
            sh = it.get("shield") or {}
            rd = sh.get("regen_delay") or {}
            base.update({
                "shieldHp": r1(sh.get("max_health") or 0),
                "shieldRegen": r1(sh.get("regen_rate") or 0),
                "shieldRegenDelay": r1(rd.get("damage") or 0),
                "shieldDownDelay": r1(rd.get("downed") or 0),
            })
        elif kind == "power":
            pp = it.get("power_plant") or {}
            base["powerOutput"] = r1(pp.get("power_segment_generation") or power_out)
        elif kind == "cooler":
            cl = it.get("cooler") or {}
            base["coolantOutput"] = r1(cl.get("coolant_segment_generation") or cool_out)
        elif kind == "quantum":
            qd = it.get("quantum_drive") or {}
            sj = qd.get("standard_jump") or {}
            base.update({
                "quantumSpeed": qd.get("standard_jump", {}).get("drive_speed") or sj.get("drive_speed") or 0,
                "fuelPerGm": float(qd.get("quantum_fuel_requirement") or 0),
                "spoolTime": r1(sj.get("spool_up_time") or 0),
                "cooldownTime": r1(sj.get("cooldown_time") or 0),
            })
        elif kind == "radar":
            rd = it.get("radar") or {}
            aim = rd.get("aim_assist") or {}
            sens = rd.get("sensitivity") or {}
            base.update({
                "aimMin": r1(aim.get("distance_min_assignment") or 0),
                "aimMax": r1(aim.get("distance_max_assignment") or 0),
                "sensitivityIr": sens.get("infrared") or 0,
                "sensitivityEm": sens.get("electromagnetic") or 0,
                "sensitivityCs": sens.get("cross_section") or 0,
                "sensitivityResource": sens.get("resource") or 0,
            })
        elif kind == "flight":
            fc = it.get("flight_controller") or {}
            if fc:
                base["flight"] = {
                    "scmSpeed": r1(fc.get("scm_speed") or 0),
                    "maxSpeed": r1(fc.get("max_speed") or 0),
                    "boostForward": r1(fc.get("boost_speed_forward") or 0),
                    "boostBackward": r1(fc.get("boost_speed_backward") or 0),
                    "pitch": r1(fc.get("pitch") or 0),
                    "yaw": r1(fc.get("yaw") or 0),
                    "roll": r1(fc.get("roll") or 0),
                    "pitchBoosted": r1(fc.get("pitch_boosted") or 0),
                    "yawBoosted": r1(fc.get("yaw_boosted") or 0),
                    "rollBoosted": r1(fc.get("roll_boosted") or 0),
                }
        out.append(base)
    order = {"shield": 0, "power": 1, "cooler": 2, "quantum": 3, "radar": 4, "flight": 5}
    out.sort(key=lambda c: (order.get(c["kind"], 9), c["size"], c["name"]))
    return out


def component_label(port_name, kind, index, count):
    base = COMPONENT_LABEL.get(kind, "部件")
    n = (port_name or "").lower()
    parts = []
    if "left" in n:
        parts.append("左")
    elif "right" in n:
        parts.append("右")
    if "top" in n:
        parts.append("顶部")
    if "bottom" in n:
        parts.append("底部")
    if "front" in n:
        parts.append("前部")
    if "rear" in n or "back" in n:
        parts.append("后部")
    if parts:
        return "".join(parts) + base
    if count > 1:
        return "%s %d" % (base, index + 1)
    return base


def size_range(port, fallback):
    sz = (port or {}).get("sizes") or {}
    mn = sz.get("min")
    mx = sz.get("max")
    if mx is None:
        mx = fallback or 1
    if mn is None or mn <= 0:
        mn = mx
    if mn > mx:
        mn, mx = mx, mn
    return int(mn), int(mx), int(mx)


def port_available_tags(ship, port):
    """Tags a bespoke item may require: ship-level + port-level port/required tags."""
    tags = {}
    sources = [
        (ship or {}).get("port_tags") or [],
        (port or {}).get("port_tags") or [],
        (port or {}).get("required_tags") or [],
        (port or {}).get("tags") or [],
    ]
    for source in sources:
        for t in source:
            if t:
                clean = str(t).lstrip("$")
                tags[clean.lower()] = clean
    return sorted(tags.values(), key=lambda x: x.lower())


# ---------------------------------------------------------------- ships
def slug_penalty(slug):
    s = (slug or "").lower()
    bad = ["bis", "display", "wikelo", "pyam", "exec", "special", "war"]
    return sum(1 for b in bad if b in s)


def preferred_ship(records):
    def score(s):
        images = s.get("images") or []
        has_wiki_img = any(i.get("source") == "star-citizen.wiki" for i in images)
        w = s.get("weaponry") or {}
        return (
            -slug_penalty(s.get("slug")),
            1 if s.get("msrp") else 0,
            1 if images else 0,
            1 if has_wiki_img else 0,
            len(((w.get("fixed_weapons") or {}).get("weapons")) or []),
            len(s.get("ports") or []),
            len(s.get("description") or ""),
        )
    return max(records, key=score)


def port_label(port_name, kind, index):
    n = (port_name or "").lower()
    parts = []
    if "left" in n:
        parts.append("左")
    elif "right" in n:
        parts.append("右")
    if "nose" in n:
        parts.append("机首")
    if "wing" in n:
        parts.append("翼")
    if "body" in n or "fuselage" in n:
        parts.append("机身")
    if "top" in n:
        parts.append("顶部")
    if "bottom" in n:
        parts.append("底部")
    if "center" in n or "centre" in n or "mid" in n:
        parts.append("中部")
    if "outer" in n:
        parts.append("外侧")
    if "inner" in n:
        parts.append("内侧")
    if "bay" in n or "door" in n:
        parts.append("弹舱")
    if parts:
        base = "".join(parts)
        suffix = "挂架" if kind == "rack" else "挂点"
        if ("挂架" in base) or ("挂点" in base):
            return base
        return base + suffix
    m = re.search(r"(\d+)$", n)
    if m:
        return ("%s 号挂架" if kind == "rack" else "%s 号挂点") % m.group(1)
    return ("导弹挂架 %d" if kind == "rack" else "武器挂点 %d") % (index + 1)


def parse_gun_size(gun, fallback):
    if gun and gun.get("size"):
        return gun["size"]
    m = re.search(r"_S(\d+)", (gun or {}).get("className") or "")
    return int(m.group(1)) if m else fallback


def build_ships(guns, racks, missiles, components):
    raw = load_ships_raw()
    gun_by_id = {g["id"]: g for g in guns}
    gun_by_class = {g["className"]: g for g in guns if g.get("className")}
    rack_by_id = {r["id"]: r for r in racks}
    missile_by_id = {m["id"]: m for m in missiles}
    component_by_id = {c["id"]: c for c in components}

    groups = {}
    for s in raw:
        groups.setdefault(s["name"], []).append(s)
    chosen = [preferred_ship(recs) for recs in groups.values()]

    out = []
    stats = {"gun_mismatch": 0, "rack_slot_mismatch": [], "missile_slots": 0, "matched_stock_guns": 0, "total_stock_guns": 0,
             "component_slots": 0, "component_missing_stock": 0, "ships_with_components": 0}
    for s in chosen:
        uuid = s["uuid"]
        w = s.get("weaponry") or {}
        fixed = w.get("fixed_weapons") or {}
        stock_guns = fixed.get("weapons") or []
        stock_missile_count = (w.get("missiles") or {}).get("count") or 0
        stock_missile_damage = (w.get("missiles") or {}).get("damage", {}).get("total") or w.get("total_missile_damage") or 0

        # candidate gun mounts: wing/nose gun turrets and direct WeaponGun ports
        gun_ports = []
        rack_ports = []
        for p in walk_ports(s.get("ports")):
            ptype, stype = p.get("type"), p.get("sub_type")
            comps = p.get("compatible_types") or []
            if ptype == "WeaponGun" and stype == "Gun":
                gun_ports.append(p)
            elif ptype == "Turret" and stype == "GunTurret" and any(c.get("type") == "WeaponGun" for c in comps):
                gun_ports.append(p)
            elif ptype == "MissileLauncher":
                rack_ports.append(p)

        # pair stock guns with ports of matching size, synthesize missing mounts
        used_ports = set()
        hardpoints = []
        for i, sw in enumerate(stock_guns):
            stats["total_stock_guns"] += 1
            gun = gun_by_id.get(sw.get("uuid")) or gun_by_class.get(sw.get("class_name"))
            if gun:
                stats["matched_stock_guns"] += 1
            gsize = parse_gun_size(gun, None)
            if gsize is None:
                m = re.search(r"_S(\d+)", sw.get("class_name") or sw.get("class_name") or "")
                gsize = int(m.group(1)) if m else 1
            match_idx = None
            for j, p in enumerate(gun_ports):
                if j in used_ports:
                    continue
                psize = (p.get("sizes") or {}).get("max")
                if psize == gsize:
                    match_idx = j
                    break
            if match_idx is None:
                for j, p in enumerate(gun_ports):
                    if j not in used_ports:
                        match_idx = j
                        break
            if match_idx is not None:
                used_ports.add(match_idx)
                p = gun_ports[match_idx]
                pmin, pmax, psize = size_range(p, gsize)
                equipped = p.get("equipped_item") or {}
                mount_name = equipped.get("name") if equipped.get("type") == "Turret" else ""
                tags = port_available_tags(s, p)
                hardpoints.append({
                    "id": "%s-gun-%d" % (uuid, len(hardpoints)),
                    "label": port_label(p.get("name"), "gun", len(hardpoints)),
                    "portName": p.get("name") or "",
                    "size": psize,
                    "minSize": pmin,
                    "maxSize": pmax,
                    "stockMountName": mount_name or "固定挂点",
                    "stockGunId": gun["id"] if gun else None,
                    "stockGunName": sw.get("name") or (gun or {}).get("name") or "未知武器",
                    "editable": bool(p.get("editable")),
                    "availableTags": tags,
                })
            else:
                hardpoints.append({
                    "id": "%s-gun-%d" % (uuid, len(hardpoints)),
                    "label": "挂点 %d" % (len(hardpoints) + 1),
                    "portName": "",
                    "size": gsize,
                    "minSize": gsize,
                    "maxSize": gsize,
                    "stockMountName": "固定挂点",
                    "stockGunId": gun["id"] if gun else None,
                    "stockGunName": sw.get("name") or (gun or {}).get("name") or "未知武器",
                    "editable": True,
                    "availableTags": port_available_tags(s, {}),
                })
        if len(hardpoints) != len(gun_ports) and stock_guns:
            stats["gun_mismatch"] += 1

        # missile racks
        rack_objs = []
        if stock_missile_count > 0:
            avg = stock_missile_damage / stock_missile_count if stock_missile_count else 0
            for p in rack_ports:
                rack = rack_by_id.get(p.get("equipped_item_uuid"))
                if not rack or not rack["slots"]:
                    continue
                # never include more missiles than the reference count
                remaining = stock_missile_count - stats["missile_slots"] if False else None
                slots = []
                for sl in rack["slots"]:
                    pool = [m for m in missiles if m["size"] == sl and m["subType"] not in ("GroundVehicleMissile",)]
                    if not pool:
                        pool = [m for m in missiles if m["size"] == sl]
                    if not pool:
                        pool = missiles
                    pick = min(pool, key=lambda m: abs(m["damageTotal"] - avg) if avg else m["damageTotal"])
                    slots.append({"size": sl, "stockMissileId": pick["id"]})
                rmin, rmax, _ = size_range(p, rack["size"])
                rack_objs.append({
                    "id": "%s-rack-%d" % (uuid, len(rack_objs)),
                    "label": port_label(p.get("name"), "rack", len(rack_objs)),
                    "portName": p.get("name") or "",
                    "size": rack["size"],
                    "minSize": rmin,
                    "maxSize": rmax,
                    "stockRackId": rack["id"],
                    "stockRackName": rack["name"],
                    "editable": bool(p.get("editable")),
                    "availableTags": port_available_tags(s, p),
                    "slots": slots,
                })
            got_slots = sum(len(r["slots"]) for r in rack_objs)
            stats["missile_slots"] += got_slots
            if got_slots != stock_missile_count:
                stats["rack_slot_mismatch"].append((s["name"], got_slots, stock_missile_count))

        # swappable / read-only ship components: shields, power plants, coolers,
        # quantum drives, radars and flight controllers (flight blades).
        comp_ports = []
        for p in walk_ports(s.get("ports")):
            kind = COMPONENT_TYPE_TO_KIND.get(p.get("type"))
            if not kind:
                continue
            equipped = p.get("equipped_item") or {}
            stock_id = p.get("equipped_item_uuid")
            editable = bool(p.get("editable"))
            pmin, pmax, psize = size_range(p, equipped.get("size") or 1)
            if pmax <= 0:
                continue
            available_tags = port_available_tags(s, p)
            blade_tags = []
            if kind == "flight":
                # Flight blades are ship-family specific. Wiki's raw blade items sometimes have
                # empty required_tags but their tags[] still carry the blade-family id, so match
                # the port's blade tag against item.tags for flight controllers.
                blade_tags = [str(t).lstrip("$") for t in (p.get("required_tags") or p.get("port_tags") or [])]
                if not editable or not blade_tags:
                    continue
                req_lower = {t.lower() for t in blade_tags}
                candidates = [
                    c for c in components
                    if c["kind"] == "flight" and pmin <= c["size"] <= pmax
                    and req_lower.issubset({str(t).lstrip("$").lower() for t in (c.get("tags") or [])})
                ]
                if not candidates and stock_id not in component_by_id:
                    continue
            if not stock_id and not editable:
                continue
            comp_ports.append({
                "kind": kind,
                "portName": p.get("name") or "",
                "minSize": pmin,
                "maxSize": pmax,
                "size": psize,
                "stockItemId": stock_id,
                "stockItemName": equipped.get("name") or "",
                "stockItemClass": equipped.get("class_name") or "",
                "editable": editable,
                "availableTags": available_tags,
                "bladeTags": blade_tags,
            })
        kind_counts = collections.Counter(c["kind"] for c in comp_ports)
        kind_seen = collections.Counter()
        comp_objs = []
        for cp in comp_ports:
            idx = kind_seen[cp["kind"]]
            kind_seen[cp["kind"]] += 1
            if cp["stockItemId"] and cp["stockItemId"] not in component_by_id:
                stats["component_missing_stock"] += 1
            comp_objs.append({
                "id": "%s-comp-%s-%d" % (uuid, cp["kind"], idx),
                "kind": cp["kind"],
                "label": component_label(cp["portName"], cp["kind"], idx, kind_counts[cp["kind"]]),
                "portName": cp["portName"],
                "minSize": cp["minSize"],
                "maxSize": cp["maxSize"],
                "size": cp["size"],
                "stockItemId": cp["stockItemId"],
                "stockItemName": cp["stockItemName"] or "未安装",
                "stockItemClass": cp["stockItemClass"],
                "editable": cp["editable"],
                "availableTags": cp["availableTags"],
                "bladeTags": cp["bladeTags"],
            })
            stats["component_slots"] += 1
        if comp_objs:
            stats["ships_with_components"] += 1

        images = s.get("images") or []
        image_urls = []
        for im in images:
            u = im.get("thumbnail_url") or im.get("original_url")
            if u and u not in [x["thumb"] for x in image_urls]:
                image_urls.append({"thumb": im.get("thumbnail_url") or im.get("original_url"), "full": im.get("original_url") or im.get("thumbnail_url")})
        # rent/purchase prices
        uex = s.get("uex_prices") or {}
        buy, rent = [], []
        for p in uex.get("purchase") or []:
            loc = (p.get("starmap_location") or {})
            buy.append({
                "price": p.get("price_buy"),
                "terminal": p.get("terminal_name") or "",
                "location": loc.get("name") or "",
                "system": loc.get("star_system_name") or "",
            })
        for p in uex.get("rental") or []:
            loc = (p.get("starmap_location") or {})
            rent.append({
                "price": p.get("price_rent"),
                "terminal": p.get("terminal_name") or "",
                "location": loc.get("name") or "",
                "system": loc.get("star_system_name") or "",
            })
        buy.sort(key=lambda x: (x["price"] is None, x["price"] or 0))
        rent.sort(key=lambda x: (x["price"] is None, x["price"] or 0))

        dim = s.get("dimension") or s.get("sizes") or {}
        gallery = [x["full"] for x in image_urls[:4]]
        raw_gd = s.get("game_description") or {}
        desc_zh = clean_text((raw_gd.get("zh_CN") or ""))
        # The localized blurb starts with a manufacturer/role header; the UI shows those separately.
        if desc_zh.startswith("制造商"):
            paragraphs = [p.strip() for p in re.split(r"\n\s*\n", raw_gd.get("zh_CN") or "") if p.strip()]
            desc_zh = clean_text(" ".join(paragraphs[1:]))
        desc_en = clean_text(raw_gd.get("en_EN") or s.get("description") or "")
        ship = {
            "id": uuid,
            "name": s["name"],
            "gameName": s.get("game_name") or s["name"],
            "slug": s.get("slug") or "",
            "manufacturer": (s.get("manufacturer") or {}).get("name") or "Unknown",
            "manufacturerZh": MANUF_ZH.get((s.get("manufacturer") or {}).get("name"), (s.get("manufacturer") or {}).get("name") or "未知"),
            "career": s.get("career") or "",
            "careerZh": CAREER_ZH.get(s.get("career"), s.get("career") or "未分类"),
            "role": s.get("role") or "",
            "roleZh": ROLE_ZH.get(s.get("role"), s.get("role") or "未分类"),
            "sizeClass": s.get("size_class") or 0,
            "sizeLabel": "S%s" % (s.get("size_class") or "?"),
            "description": desc_zh or desc_en,
            "descriptionEn": desc_en,
            "status": (s.get("production_status") or {}).get("zh_CN") or (s.get("production_status") or {}).get("en_EN") or "未知",
            "crewMin": (s.get("crew") or {}).get("min"),
            "crewMax": (s.get("crew") or {}).get("max"),
            "cargo": s.get("cargo_capacity") or 0,
            "mass": s.get("mass_total") or s.get("mass") or 0,
            "health": s.get("health") or 0,
            "shieldHp": (s.get("shield") or {}).get("hp") or s.get("shield_hp") or 0,
            "shieldRegen": (s.get("shield") or {}).get("regeneration") or 0,
            "speedScm": (s.get("speed") or {}).get("scm") or 0,
            "speedMax": (s.get("speed") or {}).get("max") or 0,
            "agility": {
                "pitch": (s.get("agility") or {}).get("pitch") or 0,
                "yaw": (s.get("agility") or {}).get("yaw") or 0,
                "roll": (s.get("agility") or {}).get("roll") or 0,
            },
            "quantumSpeed": (s.get("quantum") or {}).get("quantum_speed") or 0,
            "quantumRange": (s.get("quantum") or {}).get("quantum_range") or 0,
            "quantumFuel": (s.get("quantum") or {}).get("quantum_fuel_capacity") or 0,
            "dimensions": {
                "length": dim.get("length") or 0,
                "width": dim.get("width") or dim.get("beam") or 0,
                "height": dim.get("height") or 0,
            },
            "msrp": s.get("msrp"),
            "pledgeUrl": s.get("pledge_url") or "",
            "webUrl": s.get("web_url") or "",
            "addedIn": (s.get("curated_data") or {}).get("added_in_version") or "",
            "loaner": [l.get("name") for l in (s.get("loaner") or []) if l.get("name")],
            "image": image_urls[0]["thumb"] if image_urls else "",
            "imageFull": image_urls[0]["full"] if image_urls else "",
            "imageLocal": "/ships/%s.webp" % uuid,
            "gallery": gallery,
            "weaponry": {
                "pilotDps": w.get("pilot_dps") or 0,
                "pilotAlpha": w.get("pilot_alpha") or 0,
                "pilotSustainedDps": w.get("pilot_sustained_dps") or 0,
                "turretDps": w.get("turret_dps") or 0,
                "missileCount": stock_missile_count,
                "missileDamage": stock_missile_damage,
                "fixedWeapons": [{"name": g.get("name") or "", "dps": g.get("dps") or 0, "sustainedDps": g.get("sustained_dps") or 0, "alpha": g.get("alpha") or 0, "uuid": g.get("uuid") or ""} for g in stock_guns],
            },
            "hardpoints": hardpoints,
            "racks": rack_objs,
            "components": comp_objs,
            "pricesBuy": buy[:8],
            "pricesRent": rent[:6],
            "version": s.get("version") or "",
            "updatedAt": s.get("updated_at") or "",
        }
        out.append(ship)

    out.sort(key=lambda x: x["name"].lower())
    return out, stats


# ---------------------------------------------------------------- blueprints / missions
def load_pages(kind):
    out = []
    for f in sorted(glob.glob(os.path.join(RAW, kind, "page-*.json")), key=lambda p: int(re.search(r"page-(\d+)", p).group(1))):
        out.extend(read_json(f)["data"])
    return out


def build_blueprints():
    raw = load_pages("blueprints")
    seen, out = set(), []
    for b in raw:
        if b["uuid"] in seen:
            continue
        seen.add(b["uuid"])
        output = b.get("output") or {}
        ings = []
        for ing in b.get("ingredients") or []:
            ings.append({
                "name": ing.get("name") or "",
                "kind": ing.get("kind") or "item",
                "scu": ing.get("quantity_scu"),
                "qty": ing.get("quantity"),
            })
        out.append({
            "id": b["uuid"],
            "name": b.get("output_name") or (output.get("name") or "未命名蓝图"),
            "key": b.get("key") or "",
            "type": output.get("type") or "",
            "typeLabel": output.get("type_label") or "",
            "subType": output.get("sub_type") or "",
            "craftSeconds": b.get("craft_time_seconds") or 0,
            "craftLabel": b.get("craft_time_label") or "",
            "ingredientCount": b.get("ingredient_count") or len(ings),
            "missionCount": b.get("unlocking_missions_count") or 0,
            "defaultAvailable": bool(b.get("is_available_by_default")),
            "ingredients": ings,
            "webUrl": b.get("web_url") or "",
            "version": b.get("game_version") or "",
        })
    out.sort(key=lambda x: x["name"].lower())
    return out


def build_missions():
    raw = load_pages("missions")
    seen, out = set(), []
    for m in raw:
        if m["uuid"] in seen:
            continue
        seen.add(m["uuid"])
        title = clean_text(m.get("title") or "")
        desc = re.sub(r"<[^>]+>", " ", m.get("description") or "")
        desc = clean_text(desc)
        # Skip entries whose title or body still contains raw localization keys such as
        # "[Contractor|BountyTitleVeryHard]" or "[Location|Address]". They are not useful
        # to players and make the list look broken.
        if not title or re.search(r"\[[^\]]*\|[^\]]*\]", title) or re.search(r"\[[^\]]*\|[^\]]*\]", desc):
            continue
        if re.fullmatch(r"[-_\s]+", desc or ""):
            desc = ""
        systems = []
        for sy in m.get("star_systems") or []:
            systems.append(sy.get("name") if isinstance(sy, dict) else str(sy))
        out.append({
            "id": m["uuid"],
            "title": title,
            "description": clean_text(desc, 700),
            "giver": m.get("mission_giver") or "",
            "faction": (m.get("faction") or {}).get("name") or m.get("mission_giver") or "",
            "illegal": bool(m.get("illegal")),
            "legality": m.get("legality_label") or "",
            "rewardMin": m.get("reward_min") or 0,
            "rewardMax": m.get("reward_max") or 0,
            "currency": m.get("reward_currency") or "aUEC",
            "timeMinutes": m.get("time_to_complete_minutes"),
            "systems": systems,
            "hasCombat": bool(m.get("has_combat")),
            "hasHauling": bool(m.get("has_hauling")),
            "hasBlueprints": bool(m.get("has_blueprints")),
            "shareable": bool(m.get("shareable")),
            "onceOnly": bool(m.get("once_only")),
            "released": bool(m.get("released")),
            "maxPlayers": m.get("max_players_per_instance") or 0,
            "rewardScope": m.get("reward_scope") or "",
            "rank": m.get("rank_index") or 0,
            "version": m.get("game_version") or "",
            "webUrl": m.get("web_url") or "",
        })
    out.sort(key=lambda x: (-(x["rewardMin"] or 0), x["title"].lower()))
    return out


# ---------------------------------------------------------------- UEX
def build_uex():
    cats_raw = read_json(os.path.join(RAW, "uex-categories.json"))["data"]
    cats = []
    for c in cats_raw:
        if c.get("type") != "item":
            continue
        cats.append({
            "id": c["id"],
            "name": c.get("name") or "",
            "nameZh": CATEGORY_ZH.get(c.get("name"), c.get("name") or ""),
            "section": c.get("section") or "Other",
            "sectionZh": SECTION_ZH.get(c.get("section"), c.get("section") or "其他"),
        })
    cat_by_id = {c["id"]: c for c in cats}
    items = []
    seen = set()
    for c in cats:
        p = os.path.join(RAW, "uex-items", "%s.json" % c["id"])
        if not os.path.exists(p):
            continue
        data = read_json(p).get("data") or []
        c["count"] = len(data)
        for it in data:
            if it["id"] in seen:
                continue
            seen.add(it["id"])
            items.append({
                "id": it["id"],
                "name": it.get("name") or "",
                "categoryId": c["id"],
                "category": c["name"],
                "categoryZh": c["nameZh"],
                "section": c["section"],
                "sectionZh": c["sectionZh"],
                "company": it.get("company_name") or "",
                "size": it.get("size") or "",
                "slug": it.get("slug") or "",
                "uuid": it.get("uuid") or "",
                "color": it.get("color") or "",
                "gameVersion": it.get("game_version") or "",
            })
    items.sort(key=lambda x: x["name"].lower())
    cats.sort(key=lambda x: (x["section"], -x.get("count", 0), x["name"]))
    # commodities
    commodities = []
    for c in read_json(os.path.join(RAW, "uex-commodities.json"))["data"]:
        commodities.append({
            "id": c["id"],
            "name": c.get("name") or "",
            "code": c.get("code") or "",
            "slug": c.get("slug") or "",
            "kind": c.get("kind") or "",
            "priceBuy": c.get("price_buy") or 0,
            "priceSell": c.get("price_sell") or 0,
            "weightScu": c.get("weight_scu") or 0,
            "isIllegal": bool(c.get("is_illegal")),
            "isRefined": bool(c.get("is_refined")),
            "isRaw": bool(c.get("is_raw")),
            "wiki": c.get("wiki") or "",
        })
    commodities.sort(key=lambda x: -(x["priceSell"] - x["priceBuy"]))
    return cats, items, commodities


def build_news():
    news = read_json(os.path.join(RAW, "wiki-commlinks.json"))["data"]
    out = []
    for n in news[:6]:
        out.append({
            "id": n.get("id"),
            "title": n.get("title") or "",
            "channel": n.get("channel") or "",
            "series": n.get("series") or "",
            "date": n.get("created_at") or "",
            "url": n.get("rsi_url") or "",
        })
    return out


def main():
    guns = build_guns()
    missiles = build_missiles()
    racks = build_racks()
    components = build_components()
    ships, stats = build_ships(guns, racks, missiles, components)
    blueprints = build_blueprints()
    missions = build_missions()
    uex_cats, uex_items, commodities = build_uex()
    news = build_news()

    write_json("ships.json", ships)
    write_json("guns.json", guns)
    write_json("missiles.json", missiles)
    write_json("racks.json", racks)
    write_json("components.json", components)
    write_json("blueprints.json", blueprints)
    write_json("missions.json", missions)
    write_json("uex-categories.json", uex_cats)
    write_json("uex-items.json", uex_items)
    write_json("commodities.json", commodities)
    write_json("news.json", news)
    meta = {
        "generatedAt": "2026-12-21",
        "wikiVersion": ships[0]["version"] if ships else "",
        "gameVersionLive": "5.0.0",
        "counts": {
            "ships": len(ships), "guns": len(guns), "missiles": len(missiles), "racks": len(racks),
            "components": len(components), "blueprints": len(blueprints), "missions": len(missions), "uexItems": len(uex_items),
            "uexCategories": len(uex_cats), "commodities": len(commodities),
        },
        "sources": [
            {"name": "Star Citizen Wiki API", "url": "https://api.star-citizen.wiki", "data": "舰船、武器、导弹、挂架、组件、蓝图、任务、情报"},
            {"name": "UEX Corp API 2.0", "url": "https://uexcorp.space", "data": "物品图鉴、商品行情、物价"},
            {"name": "Roberts Space Industries", "url": "https://robertsspaceindustries.com", "data": "官网头图视频与海报"},
        ],
    }
    write_json("meta.json", meta)
    print(json.dumps(meta["counts"], ensure_ascii=False, indent=2))
    print("build stats:", stats)


if __name__ == "__main__":
    sys.exit(main())
