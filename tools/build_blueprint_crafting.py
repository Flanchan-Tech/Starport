"""Build the compact bundled blueprint-quality dataset.

Data source: Star Citizen Wiki API blueprint detail (requirement_groups, tiers,
summary_properties) plus item detail for FPS/ship guns. The Wiki API exposes the
same per-slot quality ramps used by the game's fabricator.

The app models the community-documented rules:
- The base figure is the quality-500 figure.
- A slot's quality is the amount-weighted average of the materials used in it
  (the simulator currently exposes one quality per slot).
- Factor modifiers multiply for the same property; additive pip ramps are kept
  but flagged because the Wiki API currently exposes no additive amounts.
"""
from __future__ import annotations

import glob
import json
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DETAIL_DIR = ROOT / "_research" / "blueprint-details"
ITEM_DIR = ROOT / "_research" / "item-details"
OUT = ROOT / "src" / "datasets" / "blueprintCrafting.json"


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def trim_modifier(mod: dict) -> dict | None:
    value_type = mod.get("value_range_type")
    modifier_range = mod.get("modifier_range") or {}
    segments = mod.get("value_segments") or []
    if not segments and modifier_range.get("at_min_quality") is None and modifier_range.get("at_max_quality") is None:
        return None
    if value_type is None:
        value_type = "linear"
    if segments and value_type != "linear_integer_additive":
        seg_rows = [
            [
                seg.get("quality_min"),
                seg.get("quality_max"),
                seg.get("modifier_at_start"),
                seg.get("modifier_at_end"),
            ]
            for seg in segments
        ]
    else:
        seg_rows = []
    quality_range = mod.get("quality_range") or {}
    return {
        "key": mod.get("property_key"),
        "label": mod.get("label") or mod.get("property_key"),
        "better": mod.get("better_when") or "higher",
        "type": value_type,
        "qualityRange": [quality_range.get("min") or 0, quality_range.get("max") or 1000],
        "atMin": modifier_range.get("at_min_quality"),
        "atMax": modifier_range.get("at_max_quality"),
        "segments": seg_rows,
        "unitFormat": mod.get("unit_format"),
    }


def number(value) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    return None


def base_stats_for(blueprint: dict, detail: dict, gun_by_name: dict) -> dict:
    base: dict[str, float] = {}
    name = blueprint.get("name") or ""
    item_path = ITEM_DIR / f"{detail.get('output_item_uuid')}.json"
    item = load(item_path).get("data", {}) if item_path.exists() else {}

    if blueprint.get("typeLabel") == "FPS Weapon":
        weapon = item.get("personal_weapon") or {}
        damage = weapon.get("damage") or {}
        alpha = damage.get("alpha_total")
        if alpha is None:
            alpha = weapon.get("damage_per_shot")
        dps = damage.get("dps_total")
        rpm = weapon.get("rpm")
        if number(alpha) is not None:
            base["weapon_damage"] = number(alpha)
        if number(rpm) is not None:
            base["weapon_firerate"] = number(rpm)
        if number(dps) is not None:
            base["weapon_dps"] = number(dps)
        # Recoil ramps are relative percentages around the normalised 100% figure.
        for key in ("weapon_recoil_smoothness", "weapon_recoil_handling", "weapon_recoil_kick"):
            base.setdefault(key, 1.0)
    elif blueprint.get("typeLabel") == "Weapon Gun":
        gun = gun_by_name.get(name)
        if gun:
            base["weapon_damage"] = float(gun.get("alpha", 0))
            base["weapon_firerate"] = float(gun.get("rpm", 0))
            base["weapon_dps"] = float(gun.get("burstDps", 0))
        else:
            weapon = item.get("vehicle_weapon") or {}
            rpm = number(weapon.get("rpm"))
            shot = number(weapon.get("damage_per_shot"))
            if shot is not None:
                base["weapon_damage"] = shot
            if rpm is not None:
                base["weapon_firerate"] = rpm
            if shot is not None and rpm is not None:
                base["weapon_dps"] = shot * rpm / 60.0
        for key in ("weapon_recoil_smoothness", "weapon_recoil_handling", "weapon_recoil_kick"):
            base.setdefault(key, 1.0)

    # Item durability / component / armor figures are the quality-500 values.
    durability = item.get("durability") or {}
    if number(durability.get("health")) is not None:
        base.setdefault("health_maxhealth", number(durability.get("health")))
    shield = item.get("shield") or {}
    if number(shield.get("max_health")) is not None:
        base.setdefault("shield_maxhealth", number(shield.get("max_health")))
    cooler = item.get("cooler") or {}
    coolant = number(cooler.get("coolant_segment_generation"))
    if coolant is None:
        coolant = number(cooler.get("cooling_rate"))
    if coolant is not None:
        base.setdefault("itemresource_coolantgeneration", coolant)
    radar = item.get("radar") or {}
    aim_assist = radar.get("aim_assist") or {}
    if number(aim_assist.get("distance_min_assignment")) is not None:
        base.setdefault("radar_minaimassistdistance", number(aim_assist.get("distance_min_assignment")))
    if number(aim_assist.get("distance_max_assignment")) is not None:
        base.setdefault("radar_maxaimassistdistance", number(aim_assist.get("distance_max_assignment")))
    temps = item.get("temperature_resistance") or {}
    if number(temps.get("max")) is not None:
        base.setdefault("armor_temperaturemax", number(temps.get("max")))
    if number(temps.get("min")) is not None:
        base.setdefault("armor_temperaturemin", number(temps.get("min")))
    radiation = item.get("radiation_resistance") or {}
    if number(radiation.get("radiation_dissipation_rate")) is not None:
        base.setdefault("armor_radiationdissipation", number(radiation.get("radiation_dissipation_rate")))
    quantum = item.get("quantum_drive") or {}
    drive_speed = (quantum.get("standard_jump") or {}).get("drive_speed")
    speed = number(drive_speed)
    if speed is not None:
        # Mm/s is the unit the item card displays; keep the underlying precision.
        base.setdefault("quantum_speed", speed / 1_000_000.0)
    return base


def main() -> None:
    blueprints = load(ROOT / "src" / "datasets" / "blueprints.json")
    guns = load(ROOT / "src" / "datasets" / "guns.json")
    gun_by_name = {gun["name"]: gun for gun in guns}
    recipes: dict[str, dict] = {}
    property_keys: Counter[str] = Counter()
    complex_ids: list[str] = []
    supported = 0
    base_count = 0
    game_versions: Counter[str] = Counter()

    for blueprint in blueprints:
        blue_id = blueprint["id"]
        path = DETAIL_DIR / f"{blue_id}.json"
        if not path.exists():
            continue
        detail = load(path).get("data", {})
        game_versions[str(detail.get("game_version"))] += 1
        raw_groups = detail.get("requirement_groups") or []
        complex_recipe = any(
            any(child.get("kind") == "group" for child in (group.get("children") or []))
            or (group.get("required_count") or 1) != 1
            or len(group.get("children") or []) != 1
            for group in raw_groups
        )
        if complex_recipe:
            complex_ids.append(blue_id)
            recipes[blue_id] = {"complex": True}
            continue

        groups = []
        property_order: list[str] = []
        property_meta: dict[str, dict] = {}
        for raw_group in raw_groups:
            children = raw_group.get("children") or []
            if len(children) != 1:
                continue
            child = children[0]
            modifiers = []
            for raw_modifier in raw_group.get("modifiers") or []:
                trimmed = trim_modifier(raw_modifier)
                if trimmed is None:
                    continue
                modifiers.append(trimmed)
                key = trimmed["key"]
                property_keys[key] += 1
                if key not in property_meta:
                    property_meta[key] = {
                        "key": key,
                        "label": trimmed["label"],
                        "better": trimmed["better"],
                    }
                    property_order.append(key)
            groups.append(
                {
                    "key": raw_group.get("key"),
                    "name": raw_group.get("name") or raw_group.get("key"),
                    "required": raw_group.get("required_count") or 1,
                    "material": {
                        "name": child.get("name"),
                        "kind": child.get("kind"),
                        "uuid": child.get("uuid"),
                        "scu": child.get("quantity_scu"),
                        "qty": child.get("quantity"),
                        "minQuality": child.get("min_quality") or 0,
                    },
                    "modifiers": modifiers,
                }
            )
        # Keep only properties that actually have at least one quality ramp.
        properties = [property_meta[key] for key in property_order]
        base = base_stats_for(blueprint, detail, gun_by_name)
        if base:
            base_count += 1
        supported += 1
        recipes[blue_id] = {
            "complex": False,
            "properties": properties,
            "groups": groups,
            "base": base,
        }

    data = {
        "meta": {
            "source": "Star Citizen Wiki API blueprint requirement_groups / item records",
            "formula": "slot quality weighted by amount; factors multiply; 500 neutral",
            "generatedAt": date.today().isoformat(),
            "gameVersion": game_versions.most_common(1)[0][0] if game_versions else None,
            "recipeCount": len(recipes),
            "supportedCount": supported,
            "complexCount": len(complex_ids),
            "gameVersions": dict(game_versions),
        },
        "recipes": recipes,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"recipes={len(recipes)} supported={supported} complex={len(complex_ids)} baseStats={base_count}")
    print(f"size={OUT.stat().st_size:,} bytes")
    print(f"gameVersions={dict(game_versions)}")
    print(f"properties={len(property_keys)} distinct")
    print("complex:", ", ".join(blueprint["name"] for blueprint in blueprints if blueprint["id"] in complex_ids))


if __name__ == "__main__":
    main()
