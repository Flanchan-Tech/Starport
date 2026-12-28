"""Build the bundled mining gear dataset.

Stats: Star Citizen Wiki API item records (mining_laser / mining_modifier /
weapon_modifier fields). Purchase prices: UEX items_prices, using the lowest
reported buy price. The 17 UEX laser heads, 29 modules (ROC Module excluded)
and 6 mining gadgets match the UEX item categories used by the app.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "_research" / "uex-mining" / "raw.json"
OUT = ROOT / "src" / "datasets" / "mining.json"


def num(value, default=0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def min_price(rows) -> int | None:
    prices = []
    if isinstance(rows, list):
        for row in rows:
            if not isinstance(row, dict):
                continue
            price = row.get("price_buy") or row.get("price_buy_min")
            if price:
                prices.append(int(price))
    return min(prices) if prices else None


def mods_of(record: dict) -> dict[str, float]:
    raw = record.get("modifier_map") or {}
    if not isinstance(raw, dict):
        return {}
    out = {}
    for key, value in raw.items():
        # Only the physical/mining modifier map is useful for the solver.
        if key in {
            "resistance",
            "laser_instability",
            "optimal_charge_window_size",
            "optimal_charge_rate",
            "overcharge_rate",
            "shatter_damage",
            "all_charge_rates",
            "inert_materials",
        }:
            out[key] = num(value)
    return out


def main() -> None:
    raw = json.loads(RAW.read_text(encoding="utf-8"))
    lasers = []
    for row in raw["lasers"]:
        item = row["uex"]
        wiki = row["wiki"] or {}
        data = wiki.get("mining_laser") or {}
        power = data.get("laser_power") or {}
        lasers.append(
            {
                "id": item["id"],
                "uuid": item.get("uuid") or wiki.get("uuid") or "",
                "name": item["name"],
                "manufacturer": item.get("company") or (wiki.get("manufacturer") or {}).get("name") or "",
                "size": int(num(item.get("size"), 0) or num(wiki.get("size"), 0) or 0),
                "slots": int(data.get("module_slots") or 0),
                "power": num(power.get("max") or data.get("power_transfer")),
                "powerMin": num(power.get("min")),
                "optimalRange": num(data.get("optimal_range")),
                "maxRange": num(data.get("maximum_range")),
                "price": min_price(row["prices"]),
                "mods": mods_of(data),
            }
        )

    modules = []
    for row in raw["modules"]:
        item = row["uex"]
        wiki = row["wiki"] or {}
        data = wiki.get("mining_modifier") or {}
        modules.append(
            {
                "id": item["id"],
                "uuid": item.get("uuid") or wiki.get("uuid") or "",
                "name": item["name"],
                "manufacturer": item.get("company") or (wiki.get("manufacturer") or {}).get("name") or "",
                "active": data.get("type") == "Active",
                "charges": data.get("charges"),
                "duration": data.get("duration"),
                "powerModifier": num(data.get("power_modifier")),
                "price": min_price(row["prices"]),
                "mods": mods_of(data),
            }
        )

    gadgets = []
    for row in raw["gadgets"]:
        item = row["uex"]
        wiki = row["wiki"] or {}
        data = wiki.get("mining_modifier") or {}
        gadgets.append(
            {
                "id": item["id"],
                "uuid": item.get("uuid") or wiki.get("uuid") or "",
                "name": item["name"],
                "manufacturer": item.get("company") or (wiki.get("manufacturer") or {}).get("name") or "",
                "powerModifier": num(data.get("power_modifier")),
                "price": min_price(row["prices"]),
                "mods": mods_of(data),
            }
        )

    payload = {
        "meta": {
            "source": "Star Citizen Wiki API item records + UEX Corp API 2.0 item prices",
            "sourceUrls": ["https://api.star-citizen.wiki/api/items", "https://uexcorp.space/api/2.0/items_prices"],
            "fetchedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "counts": {"lasers": len(lasers), "modules": len(modules), "gadgets": len(gadgets)},
            "formula": "Community fracture model: P_eff = P_base * (1 - R_eff); maxMass = 5 * P_eff; R_eff = R * product(1 + resistanceMod/100). Not an official CIG formula.",
            "note": "S0 hand/mining heads are kept for completeness; 17 heads / 29 modules / 6 gadgets match UEX categories.",
        },
        "lasers": lasers,
        "modules": modules,
        "gadgets": gadgets,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"lasers={len(lasers)} modules={len(modules)} gadgets={len(gadgets)} -> {OUT} ({OUT.stat().st_size} bytes)")
    print("unknown prices:", [x["name"] for x in lasers + modules + gadgets if x["price"] is None])


if __name__ == "__main__":
    main()
