#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Overlay current Live game data from the erkul.games catalog onto the app datasets.

The encyclopedia's blueprints / missions / UEX data keep coming from the existing
Wiki + UEX snapshots. Ships, weapons, missiles, racks, ship components and flight
blades are rebuilt here from the public erkul catalog (dataVersion is taken from its
manifest) so the DPS / loadout simulator matches the current game much more closely.

Usage:
    python tools/build-erkul-5.py

Prerequisites: `_research/erkul5/` must contain the downloaded manifest, item
families and ships / groundvehicles blobs. `tools/fetch-erkul.py` refreshes them.
"""
import collections
import importlib.util
import json
import math
import os
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "_research" / "erkul5"
OUT = ROOT / "src" / "datasets"
BACKUP = ROOT / "_research" / "datasets-before-erkul"

# Reuse the Chinese label maps and helper functions from the Wiki builder.
spec = importlib.util.spec_from_file_location("starport_build_data", str(ROOT / "tools" / "build-data.py"))
bd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bd)

DAMAGE_KEYS = ("physical", "energy", "distortion", "thermal", "biochemical", "stun")
KIND_MAP = {
    "Shield": "shield",
    "PowerPlant": "power",
    "Cooler": "cooler",
    "QuantumDrive": "quantum",
    "Radar": "radar",
    "FlightController": "flight",
    "LifeSupportGenerator": "life",
}
KIND_ORDER = {"shield": 0, "power": 1, "cooler": 2, "quantum": 3, "radar": 4, "flight": 5, "life": 6}
FAMILY_FOR_KIND = {
    "shield": "shields",
    "power": "powerplants",
    "cooler": "coolers",
    "quantum": "quantumdrives",
    "radar": "radars",
    "flight": "blades",
}
COMP_LABEL_EXTRA = {"life": "生命维持"}
bd.COMPONENT_LABEL.update(COMP_LABEL_EXTRA)

CLASS_ZH = {
    "Ballistic": "实弹",
    "Laser": "激光",
    "Distortion": "畸变",
    "Tachyon": "快子",
    "Plasma": "等离子",
    "Neutron": "中子",
    "Mass Driver": "质量加速",
    "Suckerpunch": "吸能",
    "Mining": "采矿",
    "Tractor": "牵引",
    "Salvage": "打捞",
    "Rocket": "火箭",
    "Railgun": "磁轨炮",
}
FORM_ZH = {
    "Cannon": "炮",
    "Repeater": "连发",
    "Gatling": "加特林",
    "Scattergun": "霰射炮",
    "Beam": "光束",
    "Sniper": "狙击炮",
    "Launcher": "发射器",
    "Pod": "巢",
}


def read_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))


def clean(value, limit=None):
    return bd.clean_text(value, limit)


def num(value, digits=1):
    try:
        return round(float(value), digits)
    except (TypeError, ValueError):
        return 0


def strip_tags(values):
    return [str(v).lstrip("$") for v in (values or []) if v]


def item_manufacturer(item, manu_by_uuid, manu_by_class):
    m = item.get("manufacturer") or {}
    return manu_by_uuid.get(m.get("uuid")) or manu_by_class.get(m.get("className")) or m.get("className") or "Unknown"


# --------------------------------------------------------------------------
# Power / cooling / signature extraction
# --------------------------------------------------------------------------
def power_profile(item):
    """Mirror the power-pip semantics used by erkul's loadout engine."""
    resource = item.get("resource") or {}
    states = resource.get("states") or []
    online = next((s for s in states if s.get("name") == "Online"), states[0] if states else {})
    units = 0.0
    minimum_fraction = 0.0
    unit_kind = ""
    power_output = 0.0
    coolant_output = 0.0
    coolant_draw = 0.0
    flows = online.get("flows") or []
    for flow in flows:
        consumes = flow.get("consumes") or []
        produces = flow.get("produces") or []
        power_consume = next(
            (c for c in consumes if c.get("resource") == "Power" and isinstance(c.get("units"), (int, float))),
            None,
        )
        if power_consume and not units:
            units = float(power_consume.get("units") or 0)
            minimum_fraction = float(flow.get("minimumFraction") or 0)
            unit_kind = power_consume.get("unitKind") or ""
        if flow.get("kind") == "generate":
            power_generate = next(
                (p for p in produces if p.get("resource") == "Power" and isinstance(p.get("units"), (int, float))),
                None,
            )
            if power_generate:
                power_output += float(power_generate.get("units") or 0)
        coolant_produce = next(
            (p for p in produces if p.get("resource") == "Coolant" and isinstance(p.get("units"), (int, float))),
            None,
        )
        if coolant_produce:
            coolant_output += float(coolant_produce.get("units") or 0)
        for c in consumes:
            if c.get("resource") == "Coolant":
                coolant_draw += float(c.get("units") or 0)
    if units > 0:
        fraction = minimum_fraction if minimum_fraction > 0 else 1.0 / units
        floor = int(round(units * fraction))
    else:
        floor = 0
    ranges = []
    for r in online.get("powerRanges") or []:
        if isinstance(r, dict):
            ranges.append({"start": num(r.get("start"), 3), "modifier": num(r.get("modifier"), 3), "band": r.get("band") or ""})
    signature = online.get("signature") or {}
    return {
        "powerUnits": round(units, 3),
        "powerMinFraction": round(minimum_fraction, 4),
        "powerFloor": floor,
        "powerRanges": ranges,
        "powerUnitKind": unit_kind,
        "powerDraw": round(units, 2),
        "powerOutput": round(power_output, 2),
        "coolantDraw": round(coolant_draw, 2),
        "coolantOutput": round(coolant_output, 2),
        "emNominal": num((signature.get("em") or {}).get("nominal"), 2),
        "irNominal": num((signature.get("ir") or {}).get("nominal"), 2),
    }


def flight_stats(item):
    params = item.get("params") or {}
    if params.get("flavor") != "flight":
        return None
    ang = params.get("maxAngularVelocity") or {}
    mults = ((params.get("afterburner") or {}).get("angVelocityMultiplier") or {})
    pitch = float(ang.get("x") or 0)
    roll = float(ang.get("y") or 0)
    yaw = float(ang.get("z") or 0)
    return {
        "scmSpeed": num(params.get("scmSpeed")),
        "maxSpeed": num(params.get("maxSpeed")),
        "boostForward": num(params.get("boostSpeedForward")),
        "boostBackward": num(params.get("boostSpeedBackward")),
        "pitch": num(pitch),
        "yaw": num(yaw),
        "roll": num(roll),
        "pitchBoosted": num(pitch * float(mults.get("x") or 1)),
        "yawBoosted": num(yaw * float(mults.get("z") or 1)),
        "rollBoosted": num(roll * float(mults.get("y") or 1)),
    }


def component_from_erkul(item, kind, old_by_id, manu_by_uuid, manu_by_class):
    ref = item.get("ref") or item.get("uuid")
    old = old_by_id.get(ref) or {}
    i18n = item.get("i18n") or {}
    profile = power_profile(item)
    out = {
        "id": ref,
        "kind": kind,
        "name": i18n.get("name") or old.get("name") or item.get("className") or "未知",
        "size": item.get("size") or 0,
        "grade": item.get("grade") or old.get("grade") or "",
        "itemClass": i18n.get("class") or old.get("itemClass") or "",
        "className": item.get("className") or "",
        "subType": item.get("subType") or "",
        "manufacturer": item_manufacturer(item, manu_by_uuid, manu_by_class),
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
        "tags": strip_tags(item.get("tags")),
        "requiredTags": strip_tags(item.get("requiredTags") or item.get("required_tags")),
        "image": old.get("image") or "",
        "description": clean(i18n.get("description") or old.get("description") or "", 500),
    }
    out.update(profile)

    if kind == "shield":
        sh = item.get("shield") or {}
        rd = sh.get("regen_delay") or {}
        out.update({
            "shieldHp": num(sh.get("maxShieldHealth") or sh.get("max_health")),
            "shieldRegen": num(sh.get("maxShieldRegen") or sh.get("regen_rate")),
            "shieldRegenDelay": num(sh.get("damagedRegenDelay") or rd.get("damage")),
            "shieldDownDelay": num(sh.get("downedRegenDelay") or rd.get("downed")),
        })
    elif kind == "power":
        # power_output already extracted from the Online flow
        pass
    elif kind == "cooler":
        # coolant_output already extracted from the convert flow
        pass
    elif kind == "quantum":
        qd = item.get("qdrive") or {}
        params = qd.get("params") or {}
        out.update({
            "quantumSpeed": num(params.get("driveSpeed"), 2),
            "fuelPerGm": float(qd.get("quantumFuelRequirement") or 0),
            "spoolTime": num(params.get("spoolUpTime")),
            "cooldownTime": num(params.get("cooldownTime")),
        })
    elif kind == "radar":
        radar = item.get("radar") or {}
        aim = radar.get("aimAssist") or {}
        det = radar.get("signatureDetection") or []
        def sens(index):
            return num(det[index].get("sensitivity")) if len(det) > index else 0
        out.update({
            "aimMin": num(aim.get("distanceMinAssignment")),
            "aimMax": num(aim.get("distanceMaxAssignment")),
            "sensitivityIr": sens(0),
            "sensitivityEm": sens(1),
            "sensitivityCs": sens(2),
            "sensitivityResource": sens(4),
        })
    elif kind == "flight":
        out["flight"] = flight_stats(item)
    return out


# --------------------------------------------------------------------------
# Weapon / missile / rack mapping
# --------------------------------------------------------------------------
def action_fire_rate_hz(action):
    if not action:
        return 0.0
    kind = action.get("kind")
    rpm = float(action.get("fireRate") or 0)
    if kind in ("single", "rapid"):
        return rpm / 60.0
    if kind == "burst":
        shots = float(action.get("shotCount") or 0)
        cooldown = float(action.get("cooldownTime") or 0)
        denom = 60.0 + cooldown * shots
        return shots * rpm / denom if denom > 0 else 0.0
    if kind == "charged":
        interval = 60.0 / rpm if rpm > 0 else 0.0
        cooldown = max(float(action.get("cooldownTime") or 0), interval)
        total = float(action.get("chargeTime") or 0) + cooldown
        return 1.0 / total if total > 0 else 0.0
    if kind == "beam":
        return math.inf
    return 0.0


def effective_fire_rate_hz(actions):
    """Mirror erkul's qn()/Kn() sequence handling.

    Several weapons expose duplicate fire actions (one per barrel/group) with a
    `delay` in RPM; the effective rate is then based on those delays, not on
    fireActions[0].fireRate. This is what makes the SW16 repeater 750 RPM in game
    even though its first action says 500 RPM.
    """
    if not actions:
        return 0.0
    first = actions[0]
    sequence = (first.get("mode") not in (None, "Looping")) or (
        len(actions) >= 2 and any(a.get("delay") for a in actions)
    )
    if sequence:
        total = 0.0
        slowest = 0.0
        for action in actions:
            if action.get("delay"):
                total += 60.0 / float(action["delay"])
            if action.get("kind") != "beam":
                rpm = float(action.get("fireRate") or 0)
                if rpm > 0:
                    slowest = max(slowest, 60.0 / rpm)
        if total > 0:
            return len(actions) / max(total, slowest)
    return action_fire_rate_hz(first)


def heat_sustain(heat, heat_per_shot, alpha, fire_rate_hz, heat_reduce):
    if not heat or alpha <= 0 or fire_rate_hz <= 0 or not heat_per_shot:
        return alpha * fire_rate_hz if math.isfinite(fire_rate_hz) else alpha
    overheat = float(heat.get("overheatTemperature") or 0)
    min_temp = float(heat.get("minTemperature") or 0)
    temp_after_fix = float(heat.get("temperatureAfterOverheatFix") or 0)
    cooling = float(heat.get("coolingPerSecond") or 0)
    delay = float(heat.get("timeTillCoolingStarts") or 0)
    fix_time = float(heat.get("overheatFixTime") or 0)
    burst = alpha * fire_rate_hz
    interval = 1.0 / fire_rate_hz
    cooled = max(0.0, interval - delay) * cooling
    net_heat_per_sec = float(heat_per_shot) * fire_rate_hz - cooled * fire_rate_hz
    if net_heat_per_sec <= 0:
        return burst
    baseline = max(min_temp, overheat - float(heat_reduce)) if heat_reduce is not None else temp_after_fix
    to_overheat = overheat - baseline
    if to_overheat <= 0:
        return burst
    overheat_time = to_overheat / net_heat_per_sec
    shots = math.ceil(overheat_time * fire_rate_hz)
    cycle = overheat_time + fix_time
    if cycle <= 0:
        return burst
    return shots * alpha / cycle


def weapon_stats(item, old):
    weapon = item.get("weapon") or {}
    actions = weapon.get("fireActions") or []
    ammo = weapon.get("ammo") or {}
    first = actions[0] if actions else {}
    kind = first.get("kind") or ""
    alpha = 0.0
    burst = 0.0
    sustained = 0.0
    dps_vec = {k: 0.0 for k in DAMAGE_KEYS}
    rate_hz = effective_fire_rate_hz(actions)
    if kind == "beam":
        dps_src = first.get("damagePerSecond") or ammo.get("damage") or {}
        for k in DAMAGE_KEYS:
            dps_vec[k] = float(dps_src.get(k) or 0)
        burst = sum(dps_vec.values())
        sustained = burst
        rate_hz = 0.0
        alpha = 0.0
        rpm = 0.0
        rng = float(first.get("fullDamageRange") or first.get("zeroDamageRange") or 0)
        capacity = float(ammo.get("maxAmmoCount") or 0)
    else:
        dmg_src = ammo.get("damage") or {}
        dmgs = {k: float(dmg_src.get(k) or 0) for k in DAMAGE_KEYS}
        pellets = float(first.get("pelletCount") or 1)
        mult = float(first.get("damageMultiplier") or 1)
        charge_mult = float(first.get("maxChargeDamageMultiplier") or 1) if kind == "charged" else 1.0
        total_mult = pellets * mult * charge_mult
        alpha = sum(dmgs.values()) * total_mult
        for k in DAMAGE_KEYS:
            dps_vec[k] = dmgs[k] * total_mult * (rate_hz if math.isfinite(rate_hz) else 0)
        burst = alpha * rate_hz if math.isfinite(rate_hz) else 0.0
        regen = weapon.get("regen")
        connection = weapon.get("connection") or {}
        heat = connection.get("heat")
        if kind == "charged":
            sustained = heat_sustain(heat, first.get("heatPerShot"), alpha, rate_hz, connection.get("heatReduceWhenOverheatIsFixed"))
        elif regen:
            max_load = float(regen.get("maxAmmoLoad") or 0)
            regen_rate = float(regen.get("maxRegenPerSec") or 0)
            regen_cd = float(regen.get("regenerationCooldown") or 0)
            if max_load > 0 and regen_rate > 0 and rate_hz > 0 and alpha > 0:
                denom = regen_cd + max_load / regen_rate + max_load / rate_hz
                sustained = max_load * alpha / denom if denom > 0 else burst
            else:
                sustained = burst
        elif kind in ("single", "rapid", "burst") and rate_hz > 0:
            sustained = heat_sustain(
                heat,
                first.get("heatPerShot"),
                alpha,
                rate_hz,
                connection.get("heatReduceWhenOverheatIsFixed"),
            )
        else:
            sustained = burst
        rpm = rate_hz * 60.0 if math.isfinite(rate_hz) else 0.0
        speed = float(ammo.get("speed") or 0)
        lifetime = float(ammo.get("lifetime") or 0)
        rng = speed * lifetime if speed and lifetime else 0.0
        capacity = float(ammo.get("maxAmmoCount") or 0) or float((regen or {}).get("maxAmmoLoad") or 0)
    damage = {k: num(dps_vec[k]) for k in DAMAGE_KEYS}
    profile = power_profile(item)
    return {
        "burstDps": num(burst),
        "sustainedDps": num(sustained),
        "alpha": num(alpha),
        "damage": damage,
        "rpm": num(rpm),
        "range": num(rng),
        "capacity": num(capacity),
        "powerUnits": profile["powerUnits"],
        "emNominal": profile["emNominal"],
        "irNominal": profile["irNominal"],
    }


def weapon_type_zh(item, display_type):
    if display_type in bd.GUN_TYPE_ZH:
        return bd.GUN_TYPE_ZH[display_type]
    wt = item.get("weaponType") or {}
    cls = CLASS_ZH.get(wt.get("class"), wt.get("class") or "")
    form = FORM_ZH.get(wt.get("form"), wt.get("form") or "")
    if cls or form:
        return cls + form
    return display_type or "武器"


def gun_manufacturer_name(item, manu_by_uuid, manu_by_class):
    return item_manufacturer(item, manu_by_uuid, manu_by_class)


def build_guns(weapons, old_guns, manu_by_uuid, manu_by_class):
    old_by_id = {g["id"]: g for g in old_guns}
    out = []
    for item in weapons:
        if item.get("type") != "WeaponGun" or item.get("subType") != "Gun":
            continue
        ref = item.get("ref")
        old = old_by_id.get(ref) or {}
        i18n = item.get("i18n") or {}
        display_type = i18n.get("displayType") or ""
        stats = weapon_stats(item, old)
        out.append({
            "id": ref,
            "name": i18n.get("name") or old.get("name") or item.get("className") or "未知武器",
            "size": item.get("size") or 1,
            "className": item.get("className") or "",
            "weaponClass": "Gun",
            "type": display_type,
            "typeZh": weapon_type_zh(item, display_type),
            "rpm": stats["rpm"],
            "range": stats["range"],
            "capacity": stats["capacity"],
            "burstDps": stats["burstDps"],
            "sustainedDps": stats["sustainedDps"],
            "alpha": stats["alpha"],
            "damage": stats["damage"],
            "manufacturer": gun_manufacturer_name(item, manu_by_uuid, manu_by_class),
            "image": old.get("image") or "",
            "requiredTags": strip_tags(item.get("requiredTags") or item.get("required_tags")),
            "powerUnits": stats["powerUnits"],
            "emNominal": stats["emNominal"],
            "irNominal": stats["irNominal"],
        })
    out.sort(key=lambda g: (g["size"], -g["burstDps"], g["name"]))
    return out


def build_missiles(missiles, old_missiles, manu_by_uuid, manu_by_class):
    old_by_id = {m["id"]: m for m in old_missiles}
    out = []
    for item in missiles:
        ref = item.get("ref")
        old = old_by_id.get(ref) or {}
        i18n = item.get("i18n") or {}
        missile = item.get("missile") or {}
        dmg_src = missile.get("damage") or {}
        vec = {k: num(dmg_src.get(k) or 0) for k in DAMAGE_KEYS}
        total = sum(vec.values())
        targeting = missile.get("targeting") or {}
        gcs = missile.get("gcs") or {}
        speed = num(gcs.get("linearSpeed"))
        lifetime = float(missile.get("maxLifetime") or 0)
        out.append({
            "id": ref,
            "name": i18n.get("name") or old.get("name") or item.get("className") or "未知导弹",
            "size": item.get("size") or 1,
            "subType": item.get("subType") or "Missile",
            "className": item.get("className") or "",
            "damageTotal": num(total),
            "damage": vec,
            "lockTime": num(targeting.get("lockTime"), 2),
            "lockRange": num(targeting.get("lockRangeMax")),
            "speed": speed,
            "range": num(speed * lifetime),
            "manufacturer": item_manufacturer(item, manu_by_uuid, manu_by_class),
            "image": old.get("image") or "",
        })
    out.sort(key=lambda m: (m["size"], -m["damageTotal"], m["name"]))
    return out


def build_rack_items(racks, old_racks, manu_by_uuid, manu_by_class):
    old_by_id = {r["id"]: r for r in old_racks}
    out = []
    for item in racks:
        if item.get("subType") != "MissileRack":
            continue
        ref = item.get("ref")
        old = old_by_id.get(ref) or {}
        i18n = item.get("i18n") or {}
        slots = []
        for port in item.get("ports") or []:
            accepts = port.get("accepts") or []
            if any((a.get("type") or "") in ("Missile", "Bomb") for a in accepts):
                slots.append(int(port.get("maxSize") or port.get("minSize") or 1))
        if not slots:
            continue
        out.append({
            "id": ref,
            "name": i18n.get("name") or old.get("name") or item.get("className") or "未知挂架",
            "size": item.get("size") or 1,
            "className": item.get("className") or "",
            "slots": slots,
            "maxMissiles": len(slots),
            "manufacturer": item_manufacturer(item, manu_by_uuid, manu_by_class),
            "requiredTags": strip_tags(item.get("requiredTags") or item.get("required_tags")),
        })
    out.sort(key=lambda r: (r["size"], r["name"]))
    return out


# --------------------------------------------------------------------------
# Ships
# --------------------------------------------------------------------------
def load_erkul_ships():
    ships = []
    for folder in ("ships", "groundvehicles"):
        path = RAW / folder
        if not path.is_dir():
            continue
        for f in sorted(path.glob("*.json")):
            ships.append(read_json(f))
    return ships


def top_slots(ship):
    return ship.get("slots") or []


def hardpoint_map(ship):
    return {h.get("name"): h for h in (ship.get("vehicle") or {}).get("hardpoints") or []}


def all_tags(*sources):
    found = {}
    for source in sources:
        for t in source or []:
            if t:
                clean_tag = str(t).lstrip("$")
                found[clean_tag.lower()] = clean_tag
    return sorted(found.values(), key=lambda x: x.lower())


def ship_tags(ship, hp=None, extra=None):
    sources = [(ship.get("vehicle") or {}).get("itemPortTags") or []]
    if hp:
        sources.extend([hp.get("portTags") or [], hp.get("requiredTags") or []])
    if extra is not None:
        sources.append(extra)
    return all_tags(*sources)


def child_items(slot):
    return [ch for ch in (slot.get("children") or []) if isinstance(ch, dict)]


def weapon_descendants(slot):
    """All WeaponGun items beneath a hardpoint tree (canard / ball / nose turrets etc.)."""
    out = []
    for child in child_items(slot):
        item = child.get("item") or {}
        if item.get("type") == "WeaponGun":
            out.append(item)
        out.extend(weapon_descendants(child))
    return out


def is_pilot_weapon_hardpoint(hp):
    """Approximate erkul's operator assignment for stock pilot weapons.

    - Manned turrets (TurretBase / MannedTurret) are separate weapon stations and are
      never counted in the pilot burst.
    - A mount with pilot=true is a pilot weapon even if it has pilot seats attached.
    - A mount without remote seats defaults to the pilot (e.g. A1 Spirit's
      weapon_controller_pilot mounts).
    - A remote mount with non-pilot seats is not a pilot weapon.
    """
    if not hp:
        return False
    control = hp.get("control") or {}
    if control.get("pilot") is True:
        return True
    return not (control.get("seats") or [])


def build_hardpoints(ship, guns_by_id, labels=True):
    hp_map = hardpoint_map(ship)
    out = []
    counters = collections.Counter()
    for slot in top_slots(ship):
        item = slot.get("item") or {}
        slot_name = slot.get("portName") or ""
        if item.get("type") == "WeaponGun":
            hp = hp_map.get(slot_name)
            if is_pilot_weapon_hardpoint(hp) and item.get("ref") in guns_by_id:
                min_size, max_size = hardpoint_gun_sizes(hp, item, None, item)
                out.extend(make_hardpoint(ship, slot, item, hp, item, guns_by_id, out, min_size, max_size, 1, 1))
            continue
        if item.get("type") not in ("Turret", "TurretBase"):
            continue
        if item.get("type") == "TurretBase" or item.get("subType") == "MannedTurret":
            continue
        # Point-defence turrets (M2C Swarm) and missile / utility turrets are automated
        # or operator stations, not part of the pilot's fixed loadout.
        if item.get("subType") in ("PDCTurret", "MissileTurret", "Utility"):
            continue
        hp = hp_map.get(slot_name) or hp_map.get((slot.get("portPath") or [None])[0])
        if not is_pilot_weapon_hardpoint(hp):
            continue
        weapon_children = []
        for child_slot in child_items(slot):
            for child_gun in weapon_descendants({"children": [child_slot]}):
                if child_gun.get("ref") in guns_by_id:
                    weapon_children.append((child_slot, child_gun))
        if not weapon_children:
            continue
        # A mount normally carries exactly one gun. For the rare dual-gun pilot mount
        # (canard / ball / nose mounts), expose each gun as its own row so the stock DPS
        # and swap list stay complete. Allowed gun sizes come from the mount child port
        # plus the hardpoint's direct-WeaponGun range (when it accepts direct guns).
        for child_index, (child_slot, child_gun) in enumerate(weapon_children):
            min_size, max_size = hardpoint_gun_sizes(hp, item, child_slot, child_gun)
            out.extend(
                make_hardpoint(
                    ship,
                    slot,
                    item,
                    hp,
                    child_gun,
                    guns_by_id,
                    out,
                    min_size,
                    max_size,
                    child_index,
                    len(weapon_children),
                )
            )
    return out


def hardpoint_gun_sizes(hp, mount_item, child_slot, stock_gun):
    """Gun sizes allowed on this row: direct hardpoint range + current mount's gun port."""
    ranges = []
    accepts = (hp or {}).get("accepts") or []
    if any((a.get("type") or "") == "WeaponGun" for a in accepts):
        ranges.append((int((hp or {}).get("minSize") or 1), int((hp or {}).get("maxSize") or 1)))
    child_size = int((stock_gun or {}).get("size") or 1)
    if mount_item.get("type") != "WeaponGun":
        port_name = (child_slot or {}).get("portName")
        ports = {p.get("name"): p for p in (mount_item.get("ports") or [])}
        p = ports.get(port_name)
        if p:
            ranges.append((int(p.get("minSize") or child_size), int(p.get("maxSize") or child_size)))
        else:
            ranges.append((child_size, child_size))
        # Stock guns may be undersized for their mount (e.g. S3 Broadsword on a
        # VariPuck S4 gimbal); the game allows that stock item, so its size must stay
        # selectable even when the itemport window says S4 only.
        ranges.append((child_size, child_size))
    else:
        ranges.append((child_size, child_size))
    if not ranges:
        ranges.append((child_size, child_size))
    lo = min(r[0] for r in ranges)
    hi = max(r[1] for r in ranges)
    if lo > hi:
        lo, hi = hi, lo
    return lo, hi


def make_hardpoint(ship, slot, mount_item, hp, gun, guns_by_id, current, min_size, max_size, child_index, child_total):
    rows = []
    gun_ref = gun.get("ref") if gun else None
    stock_gun = guns_by_id.get(gun_ref) if gun_ref else None
    mount_tags = strip_tags(mount_item.get("tags")) + strip_tags(mount_item.get("requiredTags"))
    stock_required = strip_tags((stock_gun or {}).get("requiredTags") or (stock_gun or {}).get("required_tags"))
    tags = ship_tags(ship, hp, mount_tags + stock_required)
    port = slot.get("portName") or ""
    base_label = bd.port_label(port, "gun", len(current))
    size = max(int(min_size), int(max_size))
    idx = len(current)
    label = base_label
    if child_total > 1:
        label = "%s · %d" % (base_label, child_index + 1)
    rows.append({
        "id": "%s-gun-%d" % (ship.get("ref"), idx),
        "label": label,
        "portName": port,
        "size": size,
        "minSize": int(min_size),
        "maxSize": int(max_size),
        "stockMountName": (mount_item.get("i18n") or {}).get("name") or ("固定挂点" if mount_item.get("type") == "WeaponGun" else "枪座"),
        "stockGunId": gun_ref,
        "stockGunName": ((gun or {}).get("i18n") or {}).get("name") or (stock_gun or {}).get("name") or "未安装",
        "editable": True,
        "availableTags": tags,
    })
    return rows


def build_racks(ship, racks_by_id, missiles_by_id):
    hp_map = hardpoint_map(ship)
    out = []
    for slot in top_slots(ship):
        item = slot.get("item") or {}
        if item.get("type") != "MissileLauncher" or item.get("subType") != "MissileRack":
            continue
        rack = racks_by_id.get(item.get("ref"))
        if not rack:
            continue
        hp = hp_map.get(slot.get("portName")) or hp_map.get((slot.get("portPath") or [None])[0])
        size = int(item.get("size") or rack.get("size") or 1)
        min_size = int((hp or {}).get("minSize") or size)
        max_size = int((hp or {}).get("maxSize") or size)
        if min_size > max_size:
            min_size, max_size = max_size, min_size
        # Actual stock missiles from erkul's child slots; fill any gap from the rack's size slots.
        stock_slots = []
        children = [ch for ch in child_items(slot)]
        child_missiles = []
        for ch in children:
            citem = ch.get("item") or {}
            if citem.get("type") == "Missile":
                child_missiles.append((int(citem.get("size") or 1), citem.get("ref")))
        sizes = rack.get("slots") or [s for s, _ in child_missiles]
        for i, slot_size in enumerate(sizes):
            if i < len(child_missiles) and child_missiles[i][0] == slot_size:
                stock_slots.append({"size": slot_size, "stockMissileId": child_missiles[i][1]})
            else:
                stock_slots.append({"size": slot_size, "stockMissileId": None})
        out.append({
            "id": "%s-rack-%d" % (ship.get("ref"), len(out)),
            "label": bd.port_label(slot.get("portName"), "rack", len(out)),
            "portName": slot.get("portName") or "",
            "size": size,
            "minSize": min_size,
            "maxSize": max_size,
            "stockRackId": rack["id"],
            "stockRackName": rack["name"],
            "editable": bool(slot.get("kind") == "swappable"),
            "availableTags": ship_tags(ship, hp, strip_tags(rack.get("requiredTags"))),
            "slots": stock_slots,
        })
    return out


def build_components(ship, components_by_id, slot_items_by_kind=None):
    hp_map = hardpoint_map(ship)
    raw = []
    for slot in top_slots(ship):
        item = slot.get("item") or {}
        kind = KIND_MAP.get(item.get("type"))
        if not kind:
            continue
        if kind == "flight" and slot.get("kind") != "swappable":
            continue
        if not item.get("ref"):
            continue
        hp = hp_map.get(slot.get("portName")) or hp_map.get((slot.get("portPath") or [None])[0])
        if kind == "flight" and not ((hp or {}).get("requiredTags") or (hp or {}).get("portTags")):
            # Only allow blade swaps when the hardpoint carries a blade-family tag.
            continue
        raw.append((kind, slot, item, hp))
    counts = collections.Counter(k for k, _, _, _ in raw)
    seen = collections.Counter()
    out = []
    for kind, slot, item, hp in raw:
        ref = item.get("ref")
        idx = seen[kind]
        seen[kind] += 1
        stock_item = components_by_id.get(ref)
        size = int(item.get("size") or 1)
        min_size = int((hp or {}).get("minSize") or size)
        max_size = int((hp or {}).get("maxSize") or size)
        if min_size > max_size:
            min_size, max_size = max_size, min_size
        tags = ship_tags(ship, hp)
        blade_tags = strip_tags((hp or {}).get("requiredTags") or (hp or {}).get("portTags")) if kind == "flight" else []
        if kind == "flight" and not blade_tags:
            blade_tags = strip_tags((stock_item or {}).get("requiredTags") or [])
        out.append({
            "id": "%s-comp-%s-%d" % (ship.get("ref"), kind, idx),
            "kind": kind,
            "label": bd.component_label(slot.get("portName"), kind, idx, counts[kind]),
            "portName": slot.get("portName") or "",
            "minSize": min_size,
            "maxSize": max_size,
            "size": max_size,
            "stockItemId": ref,
            "stockItemName": ((item.get("i18n") or {}).get("name")) or "",
            "stockItemClass": item.get("className") or "",
            "editable": bool(slot.get("kind") == "swappable") and kind != "life",
            "availableTags": tags,
            "bladeTags": blade_tags,
        })
    return out


def component_stock_values(ship, components, components_by_id):
    shield_hp = shield_regen = 0.0
    qd = None
    fc = None
    for comp in components:
        item = components_by_id.get(comp.get("stockItemId"))
        if not item:
            continue
        kind = comp.get("kind")
        if kind == "shield":
            # Only powered shields contribute; all stock shields are assumed powered.
            shield_hp += item.get("shieldHp") or 0
            shield_regen += item.get("shieldRegen") or 0
        elif kind == "quantum" and qd is None:
            qd = item
        elif kind == "flight" and fc is None:
            fc = item
    return shield_hp, shield_regen, qd, fc


def strip_name_prefix(name, prefixes):
    """Remove a leading manufacturer prefix while preserving the original casing."""
    raw = str(name or "").strip()
    low = raw.lower()
    for prefix in prefixes:
        if low.startswith(prefix + " "):
            return raw[len(prefix) + 1 :].strip()
    return raw


def normalize_ship_name(name, prefixes):
    """Normalize ship display names for merging old Wiki metadata with new erkul rows."""
    value = re.sub(r"[^a-z0-9\u4e00-\u9fff]+", " ", str(name or "").lower()).strip()
    for prefix in prefixes:
        if value.startswith(prefix + " "):
            value = value[len(prefix) + 1 :].strip()
            break
    return value


def name_prefixes(manufacturers):
    names = set()
    for m in manufacturers:
        for value in ((m.get("i18n") or {}).get("name"), m.get("code"), m.get("className")):
            if value:
                names.add(re.sub(r"[^a-z0-9\u4e00-\u9fff]+", " ", str(value).lower()).strip())
    names.update({"rsi", "aegis", "anvil", "origin", "misc", "drake", "crusader", "argo", "greycat", "esperia", "mirai", "gatac", "banu", "vanduul", "tumbril"})
    return sorted((n for n in names if n), key=len, reverse=True)


def ship_armor_signals(ship):
    for slot in top_slots(ship):
        item = slot.get("item") or {}
        if item.get("category") == "Armor":
            armor = item.get("armor") or {}
            return {
                "em": float(armor.get("signalElectromagnetic") or 1),
                "ir": float(armor.get("signalInfrared") or 1),
                "cs": float(armor.get("signalCrossSection") or 1),
            }
    return {"em": 1.0, "ir": 1.0, "cs": 1.0}


def ship_power_pools(ship):
    pools = ((ship.get("vehicle") or {}).get("powerPools") or {}).get("pools") or []
    weapon_pool = 0
    shield_max = None
    for pool in pools:
        if pool.get("kind") == "Fixed" and pool.get("itemType") == "WeaponGun":
            weapon_pool = int(pool.get("poolSize") or 0)
        if pool.get("kind") == "Dynamic" and pool.get("itemType") == "Shield":
            max_count = pool.get("maxItemCount")
            shield_max = 2 if max_count is None or int(max_count) < 0 else int(max_count)
    return weapon_pool, (2 if shield_max is None else shield_max)


def default_missile_for_size(size, missiles, avg_damage):
    pool = [m for m in missiles if m.get("size") == size and m.get("subType") != "GroundVehicleMissile"]
    if not pool:
        pool = [m for m in missiles if m.get("size") == size]
    if not pool:
        pool = missiles
    if not pool:
        return None
    if avg_damage:
        return min(pool, key=lambda m: abs((m.get("damageTotal") or 0) - avg_damage)).get("id")
    return pool[0].get("id")


def build_weaponry(hardpoints, racks, guns_by_id, missiles_by_id):
    guns = [guns_by_id.get(h.get("stockGunId")) for h in hardpoints]
    guns = [g for g in guns if g]
    pilot_dps = num(sum(g.get("burstDps") or 0 for g in guns))
    pilot_sustain = num(sum(g.get("sustainedDps") or 0 for g in guns))
    pilot_alpha = num(sum(g.get("alpha") or 0 for g in guns))
    missile_count = 0
    missile_damage = 0.0
    for rack in racks:
        for slot in rack.get("slots") or []:
            missile_count += 1
            missile = missiles_by_id.get(slot.get("stockMissileId"))
            if missile:
                missile_damage += missile.get("damageTotal") or 0
    return {
        "pilotDps": pilot_dps,
        "pilotAlpha": pilot_alpha,
        "pilotSustainedDps": pilot_sustain,
        "turretDps": 0,
        "missileCount": missile_count,
        "missileDamage": num(missile_damage),
        "fixedWeapons": [
            {
                "name": g.get("name") or "",
                "dps": g.get("burstDps") or 0,
                "sustainedDps": g.get("sustainedDps") or 0,
                "alpha": g.get("alpha") or 0,
                "uuid": g.get("id") or "",
            }
            for g in guns
        ],
    }


def ship_crew(value):
    if isinstance(value, dict):
        return value.get("min") or value.get("max"), value.get("max") or value.get("min")
    if isinstance(value, (int, float)):
        return int(value), int(value)
    return None, None


def clean_shell(ship, old, new):
    """Copy old encyclopedia metadata and overlay fields; build a fresh record for new ships."""
    if old:
        out = dict(old)
    else:
        i18n = ship.get("i18n") or {}
        vehicle = ship.get("vehicle") or {}
        dims = vehicle.get("dimensions") or {}
        out = {
            "id": ship.get("ref"),
            "name": i18n.get("shortName") or vehicle.get("vehicleDisplayName") or i18n.get("name") or ship.get("className"),
            "gameName": i18n.get("name") or vehicle.get("vehicleDisplayName") or ship.get("className"),
            "slug": (ship.get("className") or "").replace("_", "-"),
            "manufacturer": "Unknown",
            "manufacturerZh": "未知",
            "career": vehicle.get("career") or "",
            "careerZh": bd.CAREER_ZH.get(vehicle.get("career"), vehicle.get("career") or "未分类"),
            "role": vehicle.get("role") or "",
            "roleZh": bd.ROLE_ZH.get(vehicle.get("role"), vehicle.get("role") or "未分类"),
            "sizeClass": ship.get("size") or 0,
            "sizeLabel": "S%s" % (ship.get("size") or "?"),
            "description": clean(i18n.get("description") or "", 1600),
            "descriptionEn": clean(i18n.get("description") or "", 1600),
            "status": "可飞行",
            "crewMin": None,
            "crewMax": None,
            "cargo": 0,
            "mass": 0,
            "health": 0,
            "shieldHp": 0,
            "shieldRegen": 0,
            "speedScm": 0,
            "speedMax": 0,
            "agility": {"pitch": 0, "yaw": 0, "roll": 0},
            "quantumSpeed": 0,
            "quantumRange": 0,
            "quantumFuel": 0,
            "dimensions": {"length": dims.get("x") or 0, "width": dims.get("z") or 0, "height": dims.get("y") or 0},
            "msrp": None,
            "pledgeUrl": "",
            "webUrl": "",
            "addedIn": "",
            "loaner": [],
            "image": "",
            "imageFull": "",
            "imageLocal": "",
            "gallery": [],
            "weaponry": {},
            "hardpoints": [],
            "racks": [],
            "components": [],
            "pricesBuy": [],
            "pricesRent": [],
            "version": "",
            "updatedAt": "",
        }
    return out


def build_ship_record(ship, old, ctx, data_version, generated_at):
    guns_by_id = ctx["guns_by_id"]
    missiles_by_id = ctx["missiles_by_id"]
    racks_by_id = ctx["racks_by_id"]
    components_by_id = ctx["components_by_id"]
    manu_by_uuid = ctx["manu_by_uuid"]
    manu_by_class = ctx["manu_by_class"]

    out = clean_shell(ship, old, ctx)
    ref = ship.get("ref")
    vehicle = ship.get("vehicle") or {}
    pre = ship.get("precomputed") or {}
    i18n = ship.get("i18n") or {}
    manufacturer = item_manufacturer(ship, manu_by_uuid, manu_by_class)
    if not old:
        out["manufacturer"] = manufacturer
        out["manufacturerZh"] = bd.MANUF_ZH.get(manufacturer, manufacturer)
        full_name = i18n.get("name") or vehicle.get("vehicleDisplayName") or ship.get("className")
        out["name"] = strip_name_prefix(full_name, ctx.get("prefixes") or []) or i18n.get("shortName") or full_name
        out["gameName"] = i18n.get("name") or vehicle.get("vehicleDisplayName") or ship.get("className")
        out["slug"] = (ship.get("className") or "").replace("_", "-")
        out["description"] = clean(i18n.get("description") or "", 1600)
        out["descriptionEn"] = clean(i18n.get("description") or "", 1600)
        out["addedIn"] = ""
        out["status"] = "可飞行"
    out["dataVersion"] = data_version
    out["isStale"] = False
    out["version"] = data_version
    out["updatedAt"] = generated_at
    size = int(ship.get("size") or old.get("sizeClass") if old else ship.get("size") or 0)
    out["sizeClass"] = size
    out["sizeLabel"] = "S%s" % (size or "?")
    out["career"] = vehicle.get("career") or out.get("career") or ""
    out["careerZh"] = bd.CAREER_ZH.get(vehicle.get("career"), out.get("careerZh") or out["career"] or "未分类")
    out["role"] = vehicle.get("role") or out.get("role") or ""
    out["roleZh"] = bd.ROLE_ZH.get(vehicle.get("role"), out.get("roleZh") or out["role"] or "未分类")
    crew_min, crew_max = ship_crew(vehicle.get("crewSize"))
    if crew_min is not None:
        out["crewMin"], out["crewMax"] = crew_min, crew_max
    flight = pre.get("flight") or {}
    if flight:
        out["speedScm"] = num(flight.get("scmSpeed"))
        out["speedMax"] = num(flight.get("maxSpeed"))
        out["agility"] = {
            "pitch": num(flight.get("pitch")),
            "yaw": num(flight.get("yaw")),
            "roll": num(flight.get("roll")),
        }
    hp = pre.get("hp") or {}
    if hp:
        out["health"] = num(hp.get("total"))
    if pre.get("cargo") is not None:
        out["cargo"] = num(pre.get("cargo"))
    if vehicle.get("totalMass"):
        out["mass"] = num(vehicle.get("totalMass"))
    fuel = pre.get("fuel") or {}
    quantum = pre.get("quantum") or {}
    if fuel.get("quantumCapacity") is not None:
        out["quantumFuel"] = num(fuel.get("quantumCapacity"), 4)

    hardpoints = build_hardpoints(ship, guns_by_id)
    racks = build_racks(ship, racks_by_id, missiles_by_id)
    components = build_components(ship, components_by_id)
    shield_hp, shield_regen, qd, fc = component_stock_values(ship, components, components_by_id)
    out["shieldHp"] = num(shield_hp)
    out["shieldRegen"] = num(shield_regen)
    if qd:
        out["quantumSpeed"] = qd.get("quantumSpeed") or 0
        if qd.get("fuelPerGm") and out.get("quantumFuel"):
            out["quantumRange"] = num(float(out["quantumFuel"]) / float(qd["fuelPerGm"]) * 1e9, 0)
    elif quantum.get("rangeGm"):
        out["quantumRange"] = num(float(quantum["rangeGm"]) * 1e9, 0)
    if fc and fc.get("flight"):
        f = fc["flight"]
        out["speedScm"] = f.get("scmSpeed") or out.get("speedScm") or 0
        out["speedMax"] = f.get("maxSpeed") or out.get("speedMax") or 0
        out["agility"] = {"pitch": f.get("pitch") or 0, "yaw": f.get("yaw") or 0, "roll": f.get("roll") or 0}
    weapon_pool, shield_max = ship_power_pools(ship)
    out["weaponPoolSize"] = weapon_pool
    out["shieldMaxItemCount"] = shield_max
    out["armorSignals"] = ship_armor_signals(ship)
    cross_section = vehicle.get("crossSection") or {}
    out["crossSection"] = {
        "x": num(cross_section.get("x"), 0),
        "y": num(cross_section.get("y"), 0),
        "z": num(cross_section.get("z"), 0),
    }
    out["hardpoints"] = hardpoints
    out["racks"] = racks
    out["components"] = components
    # Some erkul rack snapshots have empty child slots. Fill only those gaps with a
    # size-appropriate default close to the average damage of the present stock missiles.
    present = []
    for rack in racks:
        for slot in rack.get("slots") or []:
            missile = missiles_by_id.get(slot.get("stockMissileId"))
            if missile:
                present.append(missile.get("damageTotal") or 0)
    avg_damage = (sum(present) / len(present)) if present else 0.0
    for rack in racks:
        for slot in rack.get("slots") or []:
            if not slot.get("stockMissileId") or slot["stockMissileId"] not in missiles_by_id:
                slot["stockMissileId"] = default_missile_for_size(slot.get("size") or 1, ctx["missiles"], avg_damage)
    out["weaponry"] = build_weaponry(hardpoints, racks, guns_by_id, missiles_by_id)
    out["components"] = components
    return out


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main():
    manifest = read_json(RAW / "manifest.json")
    data_version = manifest.get("dataVersion") or "5.0.0-LIVE"
    generated_at = manifest.get("generatedAt") or ""
    # Keep a copy of the pre-overlay datasets for debugging / rollback in research.
    if not BACKUP.exists() and OUT.exists():
        BACKUP.mkdir(parents=True, exist_ok=True)
        for name in ("ships.json", "guns.json", "missiles.json", "racks.json", "components.json", "meta.json"):
            src = OUT / name
            if src.exists():
                shutil.copy2(src, BACKUP / name)

    # Use the preserved pre-overlay (Wiki) datasets as the encyclopedia metadata base.
    # This keeps the overlay idempotent across repeated 5.0/5.1 builds and avoids duplicate
    # ships when erkul changes an item ref or short name.
    old_root = BACKUP if BACKUP.exists() else OUT
    old_ships = read_json(old_root / "ships.json")
    old_guns = read_json(old_root / "guns.json")
    old_missiles = read_json(old_root / "missiles.json")
    old_racks = read_json(old_root / "racks.json")
    old_components = read_json(old_root / "components.json")
    old_meta = read_json(old_root / "meta.json")
    old_components_by_id = {c["id"]: c for c in old_components}

    def fam(name):
        return read_json(RAW / (name + ".json"))

    manufacturers = fam("manufacturers")
    manu_by_uuid = {m.get("ref") or m.get("uuid"): ((m.get("i18n") or {}).get("name") or m.get("className") or "Unknown") for m in manufacturers}
    manu_by_class = {m.get("className"): ((m.get("i18n") or {}).get("name") or m.get("className") or "Unknown") for m in manufacturers if m.get("className")}
    prefixes = name_prefixes(manufacturers)

    weapons_raw = fam("weapons")
    missiles_raw = fam("missiles")
    racks_raw = fam("missileracks")
    ships_raw = load_erkul_ships()

    guns = build_guns(weapons_raw, old_guns, manu_by_uuid, manu_by_class)
    missiles = build_missiles(missiles_raw, old_missiles, manu_by_uuid, manu_by_class)
    racks = build_rack_items(racks_raw, old_racks, manu_by_uuid, manu_by_class)

    components = []
    for kind, family in FAMILY_FOR_KIND.items():
        for item in fam(family):
            if kind == "flight" and not ((item.get("params") or {}).get("flavor") == "flight"):
                continue
            components.append(component_from_erkul(item, kind, old_components_by_id, manu_by_uuid, manu_by_class))
    # Life support items are not published as a standalone family; harvest the unique
    # stock items from every ship's slots so power / signature simulation can include them.
    life_items = {}
    life_ref_to_ship = {}
    for ship in ships_raw:
        for slot in top_slots(ship):
            item = slot.get("item") or {}
            if item.get("type") == "LifeSupportGenerator" and item.get("ref"):
                life_items[item.get("ref")] = item
    for item in life_items.values():
        components.append(component_from_erkul(item, "life", old_components_by_id, manu_by_uuid, manu_by_class))
    components.sort(key=lambda c: (KIND_ORDER.get(c["kind"], 99), c.get("size") or 0, c.get("name") or ""))
    guns_by_id = {g["id"]: g for g in guns}
    missiles_by_id = {m["id"]: m for m in missiles}
    racks_by_id = {r["id"]: r for r in racks}
    components_by_id = {c["id"]: c for c in components}

    ctx = {
        "guns_by_id": guns_by_id,
        "missiles_by_id": missiles_by_id,
        "missiles": missiles,
        "racks_by_id": racks_by_id,
        "components_by_id": components_by_id,
        "manu_by_uuid": manu_by_uuid,
        "manu_by_class": manu_by_class,
        "prefixes": prefixes,
    }

    old_by_id = {s["id"]: s for s in old_ships}
    erkul_refs = {s.get("ref") for s in ships_raw}
    # Match old Wiki rows by ref first, then by normalized display name (e.g. old
    # "Polaris" / new "RSI Polaris", old "Galaxy" / new "RSI Galaxy"). This transfers
    # descriptions, images and prices to the new 5.0 rows and avoids duplicate ships.
    matched_refs = {s["id"] for s in old_ships if s["id"] in erkul_refs}
    old_by_name = collections.defaultdict(list)
    for old in old_ships:
        if old["id"] not in matched_refs:
            old_by_name[normalize_ship_name(old.get("name"), prefixes)].append(old)
    name_matched_old = {}
    for ship in ships_raw:
        ref = ship.get("ref")
        if ref in old_by_id:
            continue
        candidate_names = [
            (ship.get("i18n") or {}).get("shortName"),
            (ship.get("i18n") or {}).get("name"),
            (ship.get("vehicle") or {}).get("vehicleDisplayName"),
        ]
        for candidate in candidate_names:
            key = normalize_ship_name(candidate, prefixes)
            pool = old_by_name.get(key)
            if pool:
                old = pool.pop(0)
                name_matched_old[ref] = old
                matched_refs.add(old["id"])
                break
    new_ships = []
    for ship in ships_raw:
        ref = ship.get("ref")
        old = old_by_id.get(ref) or name_matched_old.get(ref)
        record = build_ship_record(ship, old, ctx, data_version, generated_at)
        new_ships.append(record)
        matched_refs.add(ref)

    # Keep unmatched Wiki ships (mostly cosmetic/variant editions) so the encyclopedia
    # doesn't lose them; flag them as stale instead of mixing old stats into the 5.0 picker.
    stale = []
    for old in old_ships:
        if old["id"] in matched_refs:
            continue
        rec = dict(old)
        rec["isStale"] = True
        rec["dataVersion"] = old.get("dataVersion") or old_meta.get("wikiVersion") or "4.10.3-LIVE"
        rec.setdefault("weaponPoolSize", 0)
        rec.setdefault("shieldMaxItemCount", 2)
        rec.setdefault("armorSignals", {"em": 1.0, "ir": 1.0, "cs": 1.0})
        rec.setdefault("crossSection", {"x": 0, "y": 0, "z": 0})
        stale.append(rec)

    # Old order first (matched updated + stale), then newly added erkul ships.
    old_order = [s["id"] for s in old_ships]
    by_id = {s["id"]: s for s in new_ships}
    stale_by_id = {s["id"]: s for s in stale}
    ships_out = []
    for old_id in old_order:
        if old_id in by_id:
            ships_out.append(by_id[old_id])
        elif old_id in stale_by_id:
            ships_out.append(stale_by_id[old_id])
    for s in new_ships:
        if s["id"] not in old_by_id:
            ships_out.append(s)

    # If a previously overlaid ship is no longer in erkul, its old record is marked stale above.
    meta = dict(old_meta)
    meta["generatedAt"] = generated_at[:10] if generated_at else old_meta.get("generatedAt")
    meta["dataVersion"] = data_version
    meta["erkulVersion"] = data_version
    meta["wikiVersion"] = old_meta.get("wikiVersion")
    meta["gameVersionLive"] = ".".join(data_version.split("-")[0].split(".")[:3])
    meta["counts"] = {
        "ships": len(ships_out),
        "ships5": len([s for s in ships_out if not s.get("isStale")]),
        "guns": len(guns),
        "missiles": len(missiles),
        "racks": len(racks),
        "components": len(components),
        "blueprints": old_meta["counts"].get("blueprints"),
        "missions": old_meta["counts"].get("missions"),
        "uexItems": old_meta["counts"].get("uexItems"),
        "uexCategories": old_meta["counts"].get("uexCategories"),
        "commodities": old_meta["counts"].get("commodities"),
    }
    meta["sources"] = [
        {"name": "erkul.games public catalog", "url": "https://erkul.games", "data": "5.0 舰船、枪炮、导弹、挂架、组件、飞控叶片、电力/冷却/信号数据"},
        {"name": "Star Citizen Wiki API", "url": "https://api.star-citizen.wiki", "data": "蓝图、任务、情报；未在 erkul 5.0 收录的旧版特殊变体"},
        {"name": "UEX Corp API 2.0", "url": "https://uexcorp.space", "data": "物品图鉴、商品行情、物价"},
        {"name": "Roberts Space Industries", "url": "https://robertsspaceindustries.com", "data": "官网头图视频与海报"},
    ]

    # Validation summary
    stats = {
        "ships": len(ships_out),
        "ships5": meta["counts"]["ships5"],
        "staleShips": len(stale),
        "newShips": len([s for s in new_ships if s["id"] not in old_by_id]),
        "guns": len(guns),
        "missiles": len(missiles),
        "racks": len(racks),
        "components": len(components),
        "lifeSupportItems": len(life_items),
        "missingStockGuns": 0,
        "missingStockRacks": 0,
        "missingStockRacksSlots": 0,
        "missingStockComponents": 0,
        "hardpoints": 0,
        "rackslots": 0,
        "componentslots": 0,
        "dpsMismatch": [],
    }
    for s in ships_out:
        if s.get("isStale"):
            continue
        for hp in s.get("hardpoints") or []:
            stats["hardpoints"] += 1
            if hp.get("stockGunId") and hp["stockGunId"] not in guns_by_id:
                stats["missingStockGuns"] += 1
        for rack in s.get("racks") or []:
            if rack.get("stockRackId") and rack["stockRackId"] not in racks_by_id:
                stats["missingStockRacks"] += 1
            for slot in rack.get("slots") or []:
                stats["rackslots"] += 1
                if slot.get("stockMissileId") and slot["stockMissileId"] not in missiles_by_id:
                    stats["missingStockRacksSlots"] += 1
        for comp in s.get("components") or []:
            stats["componentslots"] += 1
            if comp.get("stockItemId") and comp["stockItemId"] not in components_by_id:
                stats["missingStockComponents"] += 1
        # Compare our computed stock pilot burst against erkul's precomputed value.
        erk = next((x for x in ships_raw if x.get("ref") == s["id"]), None)
        if erk:
            expected = ((erk.get("precomputed") or {}).get("dps") or {}).get("pilotBurst")
            got = (s.get("weaponry") or {}).get("pilotDps")
            if expected is not None and abs(float(expected) - float(got or 0)) > max(2.0, 0.02 * float(expected)):
                stats["dpsMismatch"].append((s["name"], got, expected))
    stats["dpsMismatch"] = stats["dpsMismatch"][:20]

    write_json(OUT / "ships.json", ships_out)
    write_json(OUT / "guns.json", guns)
    write_json(OUT / "missiles.json", missiles)
    write_json(OUT / "racks.json", racks)
    write_json(OUT / "components.json", components)
    write_json(OUT / "meta.json", meta)
    print(json.dumps({"dataVersion": data_version, "stats": stats}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
