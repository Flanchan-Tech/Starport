"""Build the Chinese game-data localization map from 42Kit global.ini.

Sources (downloaded into _research/42kit by tools/update_game_localization.py):
- global.ini      bilingual ("both") 42Kit Chinese patch
- global-en.ini   original English global.ini from 42kit (orginal/global.ini)
- global-half.ini optional half patch, used only where it has a Chinese value
  that the other two lack (currently not needed for names)

The app already displays Chinese for ships/UEZ categories and has its own UI
translations. This map is applied only to source-language (zh-CN/zh-TW) DOM
text so English/Japanese UIs keep their current English game names.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "_research" / "42kit"
DEFAULT_BOTH = CACHE / "global.ini"
DEFAULT_ORIGINAL = CACHE / "global-en.ini"
DEFAULT_HALF = CACHE / "global-half.ini"
OUT = ROOT / "src" / "i18n" / "game-zh.json"
REPORT = ROOT / "_research" / "game-zh-report.json"
HAN = re.compile(r"[\u4e00-\u9fff]")


def parse_ini(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8-sig", errors="replace").splitlines():
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.split(",")[0].strip()
        if key:
            out[key] = value
    return out


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def chinese_of(zh_value: str, en_value: str) -> str | None:
    if not zh_value:
        return None
    literal = "\\n"
    if literal in zh_value:
        parts = zh_value.split(literal)
        if norm(parts[0]) == norm(en_value) or not HAN.search(parts[0]):
            rest = "\n".join(parts[1:])
            if HAN.search(rest):
                return rest.strip()
        # A Chinese-only value may still contain literal \n paragraph breaks.
        if HAN.search(zh_value):
            return zh_value.replace(literal, "\n").strip()
    match = re.search(r"\[([^\[\]]*[\u4e00-\u9fff][^\[\]]*)\]\s*$", zh_value)
    if match:
        return match.group(1).strip()
    if HAN.search(zh_value):
        return zh_value.strip()
    return None


def name_priority(key: str) -> int:
    low = key.lower()
    if any(token in low for token in ("item_name", "items_commodities", "vehicle_name", "mission_location")):
        return 4
    if any(token in low for token in ("stan", "pyro", "nyx", "planet", "moon", "orbit", "city", "outpost", "station")):
        return 3
    if low.endswith("_short") or low.endswith("_name") or low.endswith("_title"):
        return 2
    if "desc" in low:
        return 1
    return 2


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the 42Kit Chinese game-data map")
    parser.add_argument("--both", default=str(DEFAULT_BOTH), help="42Kit bilingual global.ini")
    parser.add_argument("--original", default=str(DEFAULT_ORIGINAL), help="42Kit original English global.ini")
    parser.add_argument("--half", default=str(DEFAULT_HALF), help="optional half patch")
    parser.add_argument("--out", default=str(OUT))
    parser.add_argument("--report", default=str(REPORT))
    args = parser.parse_args()
    both_path = Path(args.both)
    original_path = Path(args.original)
    half_path = Path(args.half)
    out_path = Path(args.out)
    report_path = Path(args.report)
    en = parse_ini(original_path)
    zh = parse_ini(both_path)
    half = parse_ini(half_path) if half_path.exists() else {}
    print(f"global keys en={len(en)} zh={len(zh)} half={len(half)}")

    # English value -> best Chinese label derived from aligned keys.
    raw_map: dict[str, tuple[int, int, str]] = {}
    for key, en_value in en.items():
        zh_value = zh.get(key) or half.get(key)
        if not en_value or not zh_value:
            continue
        cv = chinese_of(zh_value, en_value)
        if not cv or not HAN.search(cv):
            continue
        eng = norm(en_value)
        if not eng or cv == eng:
            continue
        # Data placeholders ("<= PLACEHOLDER =>") are not user-facing names.
        if "PLACEHOLDER" in eng.upper() or "占位符" in cv:
            continue
        priority = name_priority(key)
        old = raw_map.get(eng)
        # Prefer name-like keys, then the shorter Chinese label.
        if old is None or priority > old[0] or (priority == old[0] and len(cv) < len(old[2])):
            raw_map[eng] = (priority, len(cv), cv)
    en_to_zh = {key: value[2] for key, value in raw_map.items()}

    datasets = ROOT / "src" / "datasets"
    load = lambda name: json.loads((datasets / name).read_text(encoding="utf-8"))
    ships = load("ships.json")
    components = load("components.json")
    guns = load("guns.json")
    missiles = load("missiles.json")
    racks = load("racks.json")
    commodities = load("commodities.json")
    missions = load("missions.json")
    blueprints = load("blueprints.json")
    uex_items = load("uex-items.json")
    trade = load("trade.json")
    mining = load("mining.json")
    wikelo = load("wikelo.json")

    corpus: set[str] = set()

    def add(*values) -> None:
        for value in values:
            if isinstance(value, str) and value.strip():
                corpus.add(norm(value))

    # Short labels that are not consistently present as standalone keys in the
    # 42Kit patch, but are standard Star Citizen category names.
    TYPE_LABELS = {
        "Helmet (Armor)": "头盔（护甲）",
        "Torso (Armor)": "躯干（护甲）",
        "Arms (Armor)": "手臂（护甲）",
        "Legs (Armor)": "腿部（护甲）",
        "Backpack (Armor)": "背包（护甲）",
        "Undersuit (Armor)": "基底服（护甲）",
        "FPS Weapon": "单兵武器",
        "Weapon Gun": "舰载枪炮",
        "Weapon Attachment": "武器附件",
        "Weapon Mining": "采矿激光",
        "Mining Modifier": "采矿模块",
        "Salvage Modifier": "打捞模块",
        "Salvage Head": "打捞头",
        "Misc": "其他",
        "Cargo": "货舱",
    }
    # Also keep the primary game category labels consistent in blueprint rows.
    TYPE_LABELS.update({
        "Power Plant": "发电机",
        "Cooler": "冷却器",
        "Shield": "护盾",
        "Radar": "雷达",
        "Quantum Drive": "量子驱动器",
        "Tractor Beam": "牵引光束",
        "Docking Collar": "对接口",
        "Container": "货柜",
    })

    for ship in ships:
        add(ship.get("name"), ship.get("gameName"), ship.get("manufacturer"), ship.get("role"), ship.get("career"))
        add(ship.get("descriptionEn"), ship.get("status"))
        for block in ("pricesBuy", "pricesRent"):
            for row in ship.get(block) or []:
                add(row.get("terminal"), row.get("location"), row.get("system"))
        add(*(ship.get("loaner") or []))
    for item in components:
        add(item.get("name"), item.get("manufacturer"), item.get("description"), item.get("subType"), item.get("className"))
    for item in guns:
        add(item.get("name"), item.get("manufacturer"), item.get("type"), item.get("typeZh"))
    for item in missiles:
        add(item.get("name"), item.get("manufacturer"), item.get("subType"))
    for item in racks:
        add(item.get("name"), item.get("manufacturer"))
    for item in commodities:
        add(item.get("name"), item.get("kind"), item.get("code"))
    for mission in missions:
        add(mission.get("title"), mission.get("description"), mission.get("giver"), mission.get("faction"), mission.get("rewardScope"), mission.get("legality"))
        add(*(mission.get("systems") or []))
    for blueprint in blueprints:
        add(blueprint.get("name"), blueprint.get("typeLabel"), blueprint.get("subType"), blueprint.get("key"))
        add(*(ing.get("name") for ing in blueprint.get("ingredients") or []))
    for item in uex_items:
        add(item.get("name"), item.get("company"), item.get("category"), item.get("section"))
    for terminal in trade["terminals"]:
        add(terminal.get("n"), terminal.get("l"), terminal.get("sys"))
    for commodity in trade["commodities"]:
        add(commodity.get("n"))
    for laser in mining["lasers"]:
        add(laser.get("name"), laser.get("manufacturer"))
    for module in mining["modules"]:
        add(module.get("name"), module.get("manufacturer"))
    for gadget in mining["gadgets"]:
        add(gadget.get("name"), gadget.get("manufacturer"))
    for entry in wikelo.get("entries", []):
        add(entry.get("displayName"), entry.get("reward"), entry.get("missionName"))

    # UEX live market locations (terminals, planets, moons, cities, outposts,
    # space stations, orbits, jump points) + systems.
    loc_dir = ROOT / "_research" / "uex-trade"
    for name in ("terminals.json", "systems.json", "commodities.json"):
        p = loc_dir / name
        if not p.exists():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        for row in data if isinstance(data, list) else []:
            add(*[row.get(field) for field in (
                "name", "displayname", "nickname", "fullname", "star_system_name",
                "planet_name", "orbit_name", "moon_name", "space_station_name",
                "outpost_name", "city_name", "star_system_origin_name",
                "star_system_destination_name", "orbit_origin_name",
                "orbit_destination_name", "commodity_name", "terminal_name",
            )])
    loc2 = ROOT / "_research" / "uex-locations"
    for p in loc2.glob("*.json"):
        data = json.loads(p.read_text(encoding="utf-8"))
        for row in data if isinstance(data, list) else []:
            add(*[row.get(field) for field in (
                "name", "nickname", "star_system_name", "planet_name", "orbit_name",
                "moon_name", "space_station_name", "outpost_name", "city_name",
                "star_system_origin_name", "star_system_destination_name",
                "orbit_origin_name", "orbit_destination_name",
            )])

    selected = {key: value for key, value in en_to_zh.items() if key in corpus}
    selected.update({norm(key): value for key, value in TYPE_LABELS.items()})
    # The Wiki snapshot contains a few source placeholder records; never show
    # the raw "<= PLACEHOLDER =>" marker in Chinese lists.
    selected["<= PLACEHOLDER =>"] = "未命名条目"

    # Mission descriptions: the app's Short descriptions are sometimes only a
    # prefix of the global description, or differ by paragraph line breaks. Add
    # a few more where the match is exact after normalization, or where the
    # app description is an unambiguous prefix of the matched global contract
    # description and contains no placeholder syntax.
    def clean_desc(value: str) -> str:
        return norm((value or "").replace("\\n", " "))

    desc_lookup: dict[str, str] = {}
    for key, en_value in en.items():
        if "desc" not in key.lower():
            continue
        zh_value = zh.get(key) or half.get(key)
        if not zh_value:
            continue
        cv = chinese_of(zh_value, en_value)
        if not cv or not HAN.search(cv) or "~mission(" in cv or "<EM4>" in cv:
            continue
        desc_lookup.setdefault(clean_desc(en_value), cv)
    title_keys: dict[str, list[str]] = {}
    for key, en_value in en.items():
        if re.search(r"(?i)(?:_title|_name)(?:_\d+)?$", key):
            title_keys.setdefault(norm(en_value), []).append(key)
    added_desc = 0
    for mission in missions:
        app_desc = mission.get("description") or ""
        if not app_desc or re.search(r"\[[A-Za-z][^\]]*\]|~mission\(", app_desc):
            continue
        key_desc = norm(app_desc)
        if key_desc in selected:
            continue
        cv = desc_lookup.get(clean_desc(app_desc))
        if not cv:
            for title_key in title_keys.get(norm(mission.get("title") or ""), []):
                candidates = []
                base = re.sub(r"(?i)(_title|_name)(?:_(\d+))?$", r"_desc\2", title_key)
                candidates.extend([base, base + "_shared", base + "_001"])
                for desc_key in candidates:
                    if desc_key not in en:
                        continue
                    g_en = clean_desc(en.get(desc_key, ""))
                    g_zh = chinese_of(zh.get(desc_key, ""), en.get(desc_key, ""))
                    app_prefix = clean_desc(app_desc).rstrip("…").rstrip()
                    if g_en.startswith(app_prefix) and g_zh and HAN.search(g_zh) and "~mission(" not in g_zh and "<EM4>" not in g_zh:
                        cv = g_zh
                        break
                if cv:
                    break
        if cv:
            selected[key_desc] = cv
            added_desc += 1

    # Add aliases for the shortened terminal labels used by the trade planner.
    raw_terminals = {}
    p = ROOT / "_research" / "uex-trade" / "terminals.json"
    if p.exists():
        for row in json.loads(p.read_text(encoding="utf-8")):
            raw_terminals[row["id"]] = row
    label_aliases = 0
    for terminal in trade["terminals"]:
        raw = raw_terminals.get(terminal["i"], {})
        chinese = None
        for field in ("displayname", "name", "space_station_name", "outpost_name", "city_name"):
            candidate = raw.get(field)
            if candidate and candidate in selected:
                chinese = selected[candidate]
                break
        if not chinese:
            chinese = selected.get(terminal.get("n")) or selected.get(terminal.get("l"))
        if chinese:
            for label in (terminal.get("l"), terminal.get("n")):
                if label and label not in selected:
                    selected[label] = chinese
                    label_aliases += 1

    selected = {norm(key): value for key, value in selected.items() if key and value}
    report = {
        "sources": {
            "zh": "42Kit global.ini (both)",
            "en": "42Kit global-en.ini (original)",
        },
        "mapCount": len(selected),
        "labelAliases": label_aliases,
        "missionDescriptionsFromPairs": added_desc,
        "corpusCount": len(corpus),
        "coverage": {
            "missions": {
                "total": len(missions),
                "title": sum(1 for m in missions if norm(m.get("title", "")) in selected),
                "description": sum(1 for m in missions if m.get("description") and norm(m["description"]) in selected),
                "giver": sum(1 for m in missions if m.get("giver") and norm(m["giver"]) in selected),
                "faction": sum(1 for m in missions if m.get("faction") and norm(m["faction"]) in selected),
                "systems": sum(1 for m in missions if any(norm(s) in selected for s in m.get("systems") or [])),
            },
            "blueprints": {
                "total": len(blueprints),
                "name": sum(1 for b in blueprints if norm(b.get("name", "")) in selected),
                "ingredients": sum(1 for b in blueprints if any(norm(i.get("name", "")) in selected for i in b.get("ingredients") or [])),
            },
            "commodities": {
                "total": len(commodities),
                "name": sum(1 for c in commodities if norm(c.get("name", "")) in selected),
            },
            "uexItems": {
                "total": len(uex_items),
                "name": sum(1 for i in uex_items if norm(i.get("name", "")) in selected),
            },
            "ships": {
                "total": len(ships),
                "name": sum(1 for s in ships if norm(s.get("name", "")) in selected),
                "gameName": sum(1 for s in ships if norm(s.get("gameName", "")) in selected),
            },
            "components": {
                "total": len(components),
                "name": sum(1 for c in components if norm(c.get("name", "")) in selected),
            },
            "tradeTerminals": {
                "total": len(trade["terminals"]),
                "label": sum(1 for t in trade["terminals"] if norm(t.get("l", "")) in selected),
                "name": sum(1 for t in trade["terminals"] if norm(t.get("n", "")) in selected),
            },
            "systems": {s: selected.get(norm(s), "") for s in trade["systems"]},
        },
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    out_path.write_text(json.dumps({
        "meta": {
            "source": "42Kit global.ini (both) + global-en.ini (original)",
            "sourceUrls": ["https://ini.42kit.com/both/global.ini", "https://ini.42kit.com/orginal/global.ini"],
            "fetchedAt": datetime.now(timezone.utc).date().isoformat(),
            "sourceHashes": {"both": sha256_file(both_path), "original": sha256_file(original_path)},
            "mapCount": len(selected),
            "note": "Applied only to Chinese UI DOM (zh-CN/zh-TW); English/Japanese pages keep English game names.",
        },
        "strings": selected,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"wrote {out_path} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
