import type {
  ComponentItem,
  ComponentKind,
  Datasets,
  DamageVector,
  FlightStats,
  Gun,
  MetaInfo,
  Missile,
  PowerRange,
  Rack,
  Ship,
  ShipComponentSlot,
  ShipHardpoint,
  ShipRack,
  ShipWeaponry,
} from "../types";
import { appFetch } from "./platform";

/**
 * Live data updater for ships and equipment.
 *
 * The erkul.games catalog is served as raw-deflate JSON blobs. This module fetches
 * the manifest, the item families and the ship blobs, then rebuilds the same
 * datasets the Python build pipeline produces. Blueprints / missions / UEX data are
 * not part of the erkul catalog and are preserved from the bundled snapshot.
 *
 * The builder intentionally keeps metadata (images, descriptions, prices) from the
 * current dataset for refs that already exist, so a runtime update only replaces the
 * game data, not the encyclopedia presentation.
 */
export const ERKUL_LIVE_BASE = "https://cdn.erkul.games/LIVE/";

export type ErkulProgressPhase = "manifest" | "families" | "ships" | "build" | "save";

export interface ErkulProgress {
  phase: ErkulProgressPhase;
  message: string;
  loaded?: number;
  total?: number;
}

export interface ErkulFeed {
  manifest: any;
  families: Record<string, any[]>;
  /** Ships followed by ground vehicles, matching the Python builder's load order. */
  ships: any[];
}

export interface ErkulUpdate {
  ships: Ship[];
  guns: Gun[];
  missiles: Missile[];
  racks: Rack[];
  components: ComponentItem[];
  meta: MetaInfo;
}

type AnyRecord = Record<string, any>;

const DAMAGE_KEYS: (keyof DamageVector)[] = ["physical", "energy", "distortion", "thermal", "biochemical", "stun"];
const KIND_MAP: Record<string, ComponentKind> = {
  Shield: "shield",
  PowerPlant: "power",
  Cooler: "cooler",
  QuantumDrive: "quantum",
  Radar: "radar",
  FlightController: "flight",
  LifeSupportGenerator: "life",
};
const KIND_ORDER: Record<ComponentKind, number> = {
  shield: 0,
  power: 1,
  cooler: 2,
  quantum: 3,
  radar: 4,
  flight: 5,
  life: 6,
};
const FAMILY_FOR_KIND: Record<string, string> = {
  shield: "shields",
  power: "powerplants",
  cooler: "coolers",
  quantum: "quantumdrives",
  radar: "radars",
  flight: "blades",
};
const COMPONENT_LABEL: Record<ComponentKind, string> = {
  shield: "护盾发生器",
  power: "动力装置",
  cooler: "冷却器",
  quantum: "量子引擎",
  radar: "雷达",
  flight: "飞控",
  life: "生命维持",
};
const REQUIRED_FAMILIES = [
  "blades",
  "coolers",
  "powerplants",
  "quantumdrives",
  "radars",
  "shields",
  "weapons",
  "missiles",
  "missileracks",
  "manufacturers",
];

// --------------------------------------------------------------------------
// Small helpers
// --------------------------------------------------------------------------
function cleanText(value: any, limit?: number): string {
  if (!value) return "";
  let text = String(value).replace(/\s+/g, " ").trim();
  if (limit && text.length > limit) text = text.slice(0, limit).trimEnd() + "…";
  return text;
}

function num(value: any, digits = 1): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

function stripTags(values: any): string[] {
  const out: string[] = [];
  for (const value of values ?? []) {
    if (value) out.push(String(value).replace(/^\$/, ""));
  }
  return out;
}

function allTags(...sources: any[]): string[] {
  const found = new Map<string, string>();
  for (const source of sources) {
    for (const raw of source ?? []) {
      if (!raw) continue;
      const clean = String(raw).replace(/^\$/, "");
      found.set(clean.toLowerCase(), clean);
    }
  }
  return [...found.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

function componentLabel(portName: string | undefined, kind: ComponentKind, index: number, count: number): string {
  const base = COMPONENT_LABEL[kind] ?? "部件";
  const n = (portName ?? "").toLowerCase();
  const parts: string[] = [];
  if (n.includes("left")) parts.push("左");
  else if (n.includes("right")) parts.push("右");
  if (n.includes("top")) parts.push("顶部");
  if (n.includes("bottom")) parts.push("底部");
  if (n.includes("front")) parts.push("前部");
  if (n.includes("rear") || n.includes("back")) parts.push("后部");
  if (parts.length > 0) return parts.join("") + base;
  if (count > 1) return `${base} ${index + 1}`;
  return base;
}

function portLabel(portName: string | undefined, kind: "gun" | "rack", index: number): string {
  const n = (portName ?? "").toLowerCase();
  const parts: string[] = [];
  if (n.includes("left")) parts.push("左");
  else if (n.includes("right")) parts.push("右");
  if (n.includes("nose")) parts.push("机首");
  if (n.includes("wing")) parts.push("翼");
  if (n.includes("body") || n.includes("fuselage")) parts.push("机身");
  if (n.includes("top")) parts.push("顶部");
  if (n.includes("bottom")) parts.push("底部");
  if (n.includes("center") || n.includes("centre") || n.includes("mid")) parts.push("中部");
  if (n.includes("outer")) parts.push("外侧");
  if (n.includes("inner")) parts.push("内侧");
  if (n.includes("bay") || n.includes("door")) parts.push("弹舱");
  if (parts.length > 0) {
    const base = parts.join("");
    const suffix = kind === "rack" ? "挂架" : "挂点";
    if (base.includes("挂架") || base.includes("挂点")) return base;
    return base + suffix;
  }
  const m = /(\d+)$/.exec(n);
  if (m) return `${m[1]} 号${kind === "rack" ? "挂架" : "挂点"}`;
  return `${kind === "rack" ? "导弹挂架" : "武器挂点"} ${index + 1}`;
}

function childItems(slot: AnyRecord): AnyRecord[] {
  return (slot.children ?? []).filter((child: AnyRecord) => child && typeof child === "object");
}

function topSlots(ship: AnyRecord): AnyRecord[] {
  return ship.slots ?? [];
}

function hardpointMap(ship: AnyRecord): Map<string, AnyRecord> {
  const map = new Map<string, AnyRecord>();
  for (const hp of (ship.vehicle ?? {}).hardpoints ?? []) {
    if (hp?.name) map.set(hp.name, hp);
  }
  return map;
}

function weaponDescendants(slot: AnyRecord): AnyRecord[] {
  const out: AnyRecord[] = [];
  for (const child of childItems(slot)) {
    const item = child.item ?? {};
    if (item.type === "WeaponGun") out.push(item);
    out.push(...weaponDescendants(child));
  }
  return out;
}

function isPilotWeaponHardpoint(hp: AnyRecord | undefined): boolean {
  if (!hp) return false;
  const control = hp.control ?? {};
  if (control.pilot === true) return true;
  return !(control.seats && control.seats.length > 0);
}

function shipTags(ship: AnyRecord, hp?: AnyRecord, extra?: any): string[] {
  const sources: any[] = [(ship.vehicle ?? {}).itemPortTags ?? []];
  if (hp) sources.push(hp.portTags ?? [], hp.requiredTags ?? []);
  if (extra !== undefined) sources.push(extra);
  return allTags(...sources);
}

function itemManufacturer(
  item: AnyRecord,
  manuByUuid: Map<string, string>,
  manuByClass: Map<string, string>,
): string {
  const m = item.manufacturer ?? {};
  return manuByUuid.get(m.uuid) || manuByClass.get(m.className) || m.className || "Unknown";
}

function namePrefixes(manufacturers: AnyRecord[]): string[] {
  const names = new Set<string>();
  for (const m of manufacturers) {
    for (const value of [m.i18n?.name, m.code, m.className]) {
      if (value) {
        const cleaned = String(value).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
        if (cleaned) names.add(cleaned);
      }
    }
  }
  for (const short of [
    "rsi",
    "aegis",
    "anvil",
    "origin",
    "misc",
    "drake",
    "crusader",
    "argo",
    "greycat",
    "esperia",
    "mirai",
    "gatac",
    "banu",
    "vanduul",
    "tumbril",
  ]) {
    names.add(short);
  }
  return [...names].sort((a, b) => b.length - a.length);
}

function normalizeShipName(name: any, prefixes: string[]): string {
  let value = String(name ?? "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
  for (const prefix of prefixes) {
    if (value.startsWith(prefix + " ")) {
      value = value.slice(prefix.length + 1).trim();
      break;
    }
  }
  return value;
}

function stripNamePrefix(name: any, prefixes: string[]): string {
  const raw = String(name ?? "").trim();
  const low = raw.toLowerCase();
  for (const prefix of prefixes) {
    if (low.startsWith(prefix + " ")) return raw.slice(prefix.length + 1).trim();
  }
  return raw;
}

// --------------------------------------------------------------------------
// Power / cooling / signatures
// --------------------------------------------------------------------------
function powerProfile(item: AnyRecord) {
  const resource = item.resource ?? {};
  const states: AnyRecord[] = resource.states ?? [];
  const online = states.find((state) => state.name === "Online") ?? states[0] ?? {};
  let units = 0;
  let minimumFraction = 0;
  let unitKind = "";
  let powerOutput = 0;
  let coolantOutput = 0;
  let coolantDraw = 0;
  for (const flow of online.flows ?? []) {
    const consumes: AnyRecord[] = flow.consumes ?? [];
    const produces: AnyRecord[] = flow.produces ?? [];
    if (units === 0) {
      const powerConsume = consumes.find(
        (c) => c.resource === "Power" && typeof c.units === "number",
      );
      if (powerConsume) {
        units = Number(powerConsume.units) || 0;
        minimumFraction = Number(flow.minimumFraction) || 0;
        unitKind = powerConsume.unitKind ?? "";
      }
    }
    if (flow.kind === "generate") {
      const gen = produces.find((p) => p.resource === "Power" && typeof p.units === "number");
      if (gen) powerOutput += Number(gen.units) || 0;
    }
    const coolantProduce = produces.find((p) => p.resource === "Coolant" && typeof p.units === "number");
    if (coolantProduce) coolantOutput += Number(coolantProduce.units) || 0;
    for (const c of consumes) {
      if (c.resource === "Coolant") coolantDraw += Number(c.units) || 0;
    }
  }
  let floor = 0;
  if (units > 0) {
    const fraction = minimumFraction > 0 ? minimumFraction : 1 / units;
    floor = Math.round(units * fraction);
  }
  const powerRanges: PowerRange[] = (online.powerRanges ?? [])
    .filter((r: AnyRecord) => r && typeof r === "object")
    .map((r: AnyRecord) => ({
      start: num(r.start, 3),
      modifier: num(r.modifier, 3),
      band: r.band ?? "",
    }));
  const signature = online.signature ?? {};
  return {
    powerUnits: num(units, 3),
    powerMinFraction: num(minimumFraction, 4),
    powerFloor: floor,
    powerRanges,
    powerUnitKind: unitKind,
    powerDraw: num(units, 2),
    powerOutput: num(powerOutput, 2),
    coolantDraw: num(coolantDraw, 2),
    coolantOutput: num(coolantOutput, 2),
    emNominal: num(signature.em?.nominal, 2),
    irNominal: num(signature.ir?.nominal, 2),
  };
}

function flightStats(item: AnyRecord): FlightStats | null {
  const params = item.params ?? {};
  if (params.flavor !== "flight") return null;
  const ang = params.maxAngularVelocity ?? {};
  const mults = params.afterburner?.angVelocityMultiplier ?? {};
  const pitch = Number(ang.x) || 0;
  const roll = Number(ang.y) || 0;
  const yaw = Number(ang.z) || 0;
  return {
    scmSpeed: num(params.scmSpeed),
    maxSpeed: num(params.maxSpeed),
    boostForward: num(params.boostSpeedForward),
    boostBackward: num(params.boostSpeedBackward),
    pitch: num(pitch),
    yaw: num(yaw),
    roll: num(roll),
    pitchBoosted: num(pitch * (Number(mults.x) || 1)),
    yawBoosted: num(yaw * (Number(mults.z) || 1)),
    rollBoosted: num(roll * (Number(mults.y) || 1)),
  };
}

function componentFromErkul(
  item: AnyRecord,
  kind: ComponentKind,
  oldById: Map<string, ComponentItem>,
  manuByUuid: Map<string, string>,
  manuByClass: Map<string, string>,
): ComponentItem {
  const ref = item.ref ?? item.uuid;
  const old: Partial<ComponentItem> = oldById.get(ref) ?? {};
  const i18n = item.i18n ?? {};
  const profile = powerProfile(item);
  const out: ComponentItem = {
    id: ref,
    kind,
    name: i18n.name || old.name || item.className || "未知",
    size: item.size || 0,
    grade: item.grade || old.grade || "",
    itemClass: i18n.class || old.itemClass || "",
    className: item.className || "",
    subType: item.subType || "",
    manufacturer: itemManufacturer(item, manuByUuid, manuByClass),
    shieldHp: 0,
    shieldRegen: 0,
    shieldRegenDelay: 0,
    shieldDownDelay: 0,
    quantumSpeed: 0,
    fuelPerGm: 0,
    spoolTime: 0,
    cooldownTime: 0,
    aimMin: 0,
    aimMax: 0,
    sensitivityIr: 0,
    sensitivityEm: 0,
    sensitivityCs: 0,
    sensitivityResource: 0,
    flight: null,
    tags: stripTags(item.tags),
    requiredTags: stripTags(item.requiredTags ?? item.required_tags),
    image: old.image || "",
    description: cleanText(i18n.description || old.description || "", 500),
    ...profile,
  };
  if (kind === "shield") {
    const sh = item.shield ?? {};
    const rd = sh.regen_delay ?? {};
    out.shieldHp = num(sh.maxShieldHealth ?? sh.max_health);
    out.shieldRegen = num(sh.maxShieldRegen ?? sh.regen_rate);
    out.shieldRegenDelay = num(sh.damagedRegenDelay ?? rd.damage);
    out.shieldDownDelay = num(sh.downedRegenDelay ?? rd.downed);
  } else if (kind === "quantum") {
    const qd = item.qdrive ?? {};
    const params = qd.params ?? {};
    out.quantumSpeed = num(params.driveSpeed, 2);
    out.fuelPerGm = Number(qd.quantumFuelRequirement) || 0;
    out.spoolTime = num(params.spoolUpTime);
    out.cooldownTime = num(params.cooldownTime);
  } else if (kind === "radar") {
    const radar = item.radar ?? {};
    const aim = radar.aimAssist ?? {};
    const det: AnyRecord[] = radar.signatureDetection ?? [];
    const sens = (index: number) => (det.length > index ? num(det[index].sensitivity) : 0);
    out.aimMin = num(aim.distanceMinAssignment);
    out.aimMax = num(aim.distanceMaxAssignment);
    out.sensitivityIr = sens(0);
    out.sensitivityEm = sens(1);
    out.sensitivityCs = sens(2);
    out.sensitivityResource = sens(4);
  } else if (kind === "flight") {
    out.flight = flightStats(item);
  }
  return out;
}

// --------------------------------------------------------------------------
// Weapons
// --------------------------------------------------------------------------
function actionFireRateHz(action: AnyRecord): number {
  if (!action) return 0;
  const kind = action.kind;
  const rpm = Number(action.fireRate) || 0;
  if (kind === "single" || kind === "rapid") return rpm / 60;
  if (kind === "burst") {
    const shots = Number(action.shotCount) || 0;
    const cooldown = Number(action.cooldownTime) || 0;
    const denom = 60 + cooldown * shots;
    return denom > 0 ? (shots * rpm) / denom : 0;
  }
  if (kind === "charged") {
    const interval = rpm > 0 ? 60 / rpm : 0;
    const cooldown = Math.max(Number(action.cooldownTime) || 0, interval);
    const total = (Number(action.chargeTime) || 0) + cooldown;
    return total > 0 ? 1 / total : 0;
  }
  if (kind === "beam") return Infinity;
  return 0;
}

function effectiveFireRateHz(actions: AnyRecord[]): number {
  if (!actions || actions.length === 0) return 0;
  const first = actions[0];
  const sequence =
    (first.mode !== undefined && first.mode !== null && first.mode !== "Looping") ||
    (actions.length >= 2 && actions.some((a) => a.delay));
  if (sequence) {
    let total = 0;
    let slowest = 0;
    for (const action of actions) {
      if (action.delay) total += 60 / Number(action.delay);
      if (action.kind !== "beam") {
        const rpm = Number(action.fireRate) || 0;
        if (rpm > 0) slowest = Math.max(slowest, 60 / rpm);
      }
    }
    if (total > 0) return actions.length / Math.max(total, slowest);
  }
  return actionFireRateHz(first);
}

function heatSustain(
  heat: AnyRecord | null | undefined,
  heatPerShot: any,
  alpha: number,
  fireRateHz: number,
  heatReduce: any,
): number {
  if (!heat || alpha <= 0 || fireRateHz <= 0 || !Number.isFinite(fireRateHz) || !heatPerShot) {
    return Number.isFinite(fireRateHz) ? alpha * fireRateHz : alpha;
  }
  const overheat = Number(heat.overheatTemperature) || 0;
  const minTemp = Number(heat.minTemperature) || 0;
  const tempAfterFix = Number(heat.temperatureAfterOverheatFix) || 0;
  const cooling = Number(heat.coolingPerSecond) || 0;
  const delay = Number(heat.timeTillCoolingStarts) || 0;
  const fixTime = Number(heat.overheatFixTime) || 0;
  const burst = alpha * fireRateHz;
  const interval = 1 / fireRateHz;
  const cooled = Math.max(0, interval - delay) * cooling;
  const netHeatPerSec = Number(heatPerShot) * fireRateHz - cooled * fireRateHz;
  if (netHeatPerSec <= 0) return burst;
  const baseline = heatReduce !== null && heatReduce !== undefined ? Math.max(minTemp, overheat - Number(heatReduce)) : tempAfterFix;
  const toOverheat = overheat - baseline;
  if (toOverheat <= 0) return burst;
  const overheatTime = toOverheat / netHeatPerSec;
  const shots = Math.ceil(overheatTime * fireRateHz);
  const cycle = overheatTime + fixTime;
  return cycle > 0 ? (shots * alpha) / cycle : burst;
}

function weaponStats(item: AnyRecord) {
  const weapon = item.weapon ?? {};
  const actions: AnyRecord[] = weapon.fireActions ?? [];
  const ammo = weapon.ammo ?? {};
  const first = actions[0] ?? {};
  const kind = first.kind ?? "";
  let alpha = 0;
  let burst = 0;
  let sustained = 0;
  const dpsVec: Record<string, number> = { physical: 0, energy: 0, distortion: 0, thermal: 0, biochemical: 0, stun: 0 };
  let rateHz = effectiveFireRateHz(actions);
  let rpm = 0;
  let rng = 0;
  let capacity = 0;
  if (kind === "beam") {
    const dpsSrc = first.damagePerSecond ?? ammo.damage ?? {};
    for (const k of DAMAGE_KEYS) dpsVec[k] = Number(dpsSrc[k]) || 0;
    burst = DAMAGE_KEYS.reduce((sum, k) => sum + dpsVec[k], 0);
    sustained = burst;
    rateHz = 0;
    alpha = 0;
    rng = Number(first.fullDamageRange ?? first.zeroDamageRange ?? 0);
    capacity = Number(ammo.maxAmmoCount ?? 0);
  } else {
    const dmgSrc = ammo.damage ?? {};
    const dmgs: Record<string, number> = {};
    for (const k of DAMAGE_KEYS) dmgs[k] = Number(dmgSrc[k]) || 0;
    const pellets = Number(first.pelletCount ?? 1);
    const mult = Number(first.damageMultiplier ?? 1);
    const chargeMult = kind === "charged" ? Number(first.maxChargeDamageMultiplier ?? 1) : 1;
    const totalMult = pellets * mult * chargeMult;
    alpha = DAMAGE_KEYS.reduce((sum, k) => sum + dmgs[k], 0) * totalMult;
    for (const k of DAMAGE_KEYS) dpsVec[k] = dmgs[k] * totalMult * (Number.isFinite(rateHz) ? rateHz : 0);
    burst = Number.isFinite(rateHz) ? alpha * rateHz : 0;
    const regen = weapon.regen;
    const connection = weapon.connection ?? {};
    const heat = connection.heat;
    if (kind === "charged") {
      sustained = heatSustain(heat, first.heatPerShot, alpha, rateHz, connection.heatReduceWhenOverheatIsFixed);
    } else if (regen) {
      const maxLoad = Number(regen.maxAmmoLoad ?? 0);
      const regenRate = Number(regen.maxRegenPerSec ?? 0);
      const regenCd = Number(regen.regenerationCooldown ?? 0);
      if (maxLoad > 0 && regenRate > 0 && rateHz > 0 && alpha > 0) {
        const denom = regenCd + maxLoad / regenRate + maxLoad / rateHz;
        sustained = denom > 0 ? (maxLoad * alpha) / denom : burst;
      } else {
        sustained = burst;
      }
    } else if ((kind === "single" || kind === "rapid" || kind === "burst") && rateHz > 0) {
      sustained = heatSustain(heat, first.heatPerShot, alpha, rateHz, connection.heatReduceWhenOverheatIsFixed);
    } else {
      sustained = burst;
    }
    rpm = Number.isFinite(rateHz) ? rateHz * 60 : 0;
    const speed = Number(ammo.speed ?? 0);
    const lifetime = Number(ammo.lifetime ?? 0);
    rng = speed && lifetime ? speed * lifetime : 0;
    capacity = Number(ammo.maxAmmoCount ?? 0) || Number(regen?.maxAmmoLoad ?? 0);
  }
  const profile = powerProfile(item);
  return {
    burstDps: num(burst),
    sustainedDps: num(sustained),
    alpha: num(alpha),
    damage: Object.fromEntries(DAMAGE_KEYS.map((k) => [k, num(dpsVec[k])])) as unknown as DamageVector,
    rpm: num(rpm),
    range: num(rng),
    capacity: num(capacity),
    powerUnits: profile.powerUnits,
    emNominal: profile.emNominal,
    irNominal: profile.irNominal,
  };
}

function buildGuns(
  weapons: AnyRecord[],
  oldGuns: Gun[],
  manuByUuid: Map<string, string>,
  manuByClass: Map<string, string>,
  gunTypeZh: Map<string, string>,
): Gun[] {
  const oldById = new Map(oldGuns.map((g) => [g.id, g]));
  const out: Gun[] = [];
  for (const item of weapons) {
    if (item.type !== "WeaponGun" || item.subType !== "Gun") continue;
    const ref = item.ref;
    const old = oldById.get(ref);
    const i18n = item.i18n ?? {};
    const displayType = i18n.displayType ?? "";
    const stats = weaponStats(item);
    out.push({
      id: ref,
      name: i18n.name || old?.name || item.className || "未知武器",
      size: item.size || 1,
      className: item.className || "",
      weaponClass: "Gun",
      type: displayType,
      typeZh: gunTypeZh.get(displayType) || displayType || "武器",
      rpm: stats.rpm,
      range: stats.range,
      capacity: stats.capacity,
      burstDps: stats.burstDps,
      sustainedDps: stats.sustainedDps,
      alpha: stats.alpha,
      damage: stats.damage,
      manufacturer: itemManufacturer(item, manuByUuid, manuByClass),
      image: old?.image || "",
      requiredTags: stripTags(item.requiredTags ?? item.required_tags),
      powerUnits: stats.powerUnits,
      emNominal: stats.emNominal,
      irNominal: stats.irNominal,
    });
  }
  out.sort((a, b) => a.size - b.size || b.burstDps - a.burstDps || a.name.localeCompare(b.name));
  return out;
}

function buildMissiles(
  missiles: AnyRecord[],
  oldMissiles: Missile[],
  manuByUuid: Map<string, string>,
  manuByClass: Map<string, string>,
): Missile[] {
  const oldById = new Map(oldMissiles.map((m) => [m.id, m]));
  const out: Missile[] = [];
  for (const item of missiles) {
    const ref = item.ref;
    const old = oldById.get(ref);
    const i18n = item.i18n ?? {};
    const missile = item.missile ?? {};
    const dmgSrc = missile.damage ?? {};
    const vec = Object.fromEntries(
      DAMAGE_KEYS.map((k) => [k, num(dmgSrc[k] ?? 0)]),
    ) as unknown as DamageVector;
    const total = DAMAGE_KEYS.reduce((sum, k) => sum + vec[k], 0);
    const targeting = missile.targeting ?? {};
    const gcs = missile.gcs ?? {};
    const speed = num(gcs.linearSpeed);
    const lifetime = Number(missile.maxLifetime ?? 0);
    out.push({
      id: ref,
      name: i18n.name || old?.name || item.className || "未知导弹",
      size: item.size || 1,
      subType: item.subType || "Missile",
      className: item.className || "",
      damageTotal: num(total),
      damage: vec,
      lockTime: num(targeting.lockTime, 2),
      lockRange: num(targeting.lockRangeMax),
      speed,
      range: num(speed * lifetime),
      manufacturer: itemManufacturer(item, manuByUuid, manuByClass),
      image: old?.image || "",
    });
  }
  out.sort((a, b) => a.size - b.size || b.damageTotal - a.damageTotal || a.name.localeCompare(b.name));
  return out;
}

function buildRackItems(
  racks: AnyRecord[],
  oldRacks: Rack[],
  manuByUuid: Map<string, string>,
  manuByClass: Map<string, string>,
): Rack[] {
  const oldById = new Map(oldRacks.map((r) => [r.id, r]));
  const out: Rack[] = [];
  for (const item of racks) {
    if (item.subType !== "MissileRack") continue;
    const ref = item.ref;
    const old = oldById.get(ref);
    const i18n = item.i18n ?? {};
    const slots: number[] = [];
    for (const port of item.ports ?? []) {
      const accepts = port.accepts ?? [];
      if (accepts.some((a: AnyRecord) => a.type === "Missile" || a.type === "Bomb")) {
        slots.push(Number(port.maxSize ?? port.minSize ?? 1));
      }
    }
    if (slots.length === 0) continue;
    out.push({
      id: ref,
      name: i18n.name || old?.name || item.className || "未知挂架",
      size: item.size || 1,
      className: item.className || "",
      slots,
      maxMissiles: slots.length,
      manufacturer: itemManufacturer(item, manuByUuid, manuByClass),
      requiredTags: stripTags(item.requiredTags ?? item.required_tags),
    });
  }
  out.sort((a, b) => a.size - b.size || a.name.localeCompare(b.name));
  return out;
}

// --------------------------------------------------------------------------
// Ships
// --------------------------------------------------------------------------
function hardpointGunSizes(hp: AnyRecord | undefined, mountItem: AnyRecord, childSlot: AnyRecord | undefined, stockGun: AnyRecord | undefined): [number, number] {
  const ranges: [number, number][] = [];
  const accepts: AnyRecord[] = hp?.accepts ?? [];
  if (accepts.some((a) => a.type === "WeaponGun")) {
    ranges.push([Number(hp?.minSize) || 1, Number(hp?.maxSize) || 1]);
  }
  const childSize = Number(stockGun?.size) || 1;
  if (mountItem.type !== "WeaponGun") {
    const ports = new Map<string, AnyRecord>();
    for (const p of mountItem.ports ?? []) if (p?.name) ports.set(p.name, p);
    const p = ports.get(childSlot?.portName);
    if (p) ranges.push([Number(p.minSize) || childSize, Number(p.maxSize) || childSize]);
    else ranges.push([childSize, childSize]);
    ranges.push([childSize, childSize]);
  } else {
    ranges.push([childSize, childSize]);
  }
  if (ranges.length === 0) ranges.push([childSize, childSize]);
  let lo = Math.min(...ranges.map((r) => r[0]));
  let hi = Math.max(...ranges.map((r) => r[1]));
  if (lo > hi) [lo, hi] = [hi, lo];
  return [lo, hi];
}

function makeHardpoint(
  ship: AnyRecord,
  slot: AnyRecord,
  mountItem: AnyRecord,
  hp: AnyRecord | undefined,
  gun: AnyRecord,
  gunsById: Map<string, Gun>,
  current: ShipHardpoint[],
  minSize: number,
  maxSize: number,
  childIndex: number,
  childTotal: number,
): ShipHardpoint {
  const gunRef = gun?.ref ?? null;
  const stockGun = gunRef ? gunsById.get(gunRef) : undefined;
  const mountTags = [...stripTags(mountItem.tags), ...stripTags(mountItem.requiredTags)];
  const stockRequired = stripTags(stockGun?.requiredTags ?? (stockGun as any)?.required_tags);
  const tags = shipTags(ship, hp, [...mountTags, ...stockRequired]);
  const port = slot.portName ?? "";
  const baseLabel = portLabel(port, "gun", current.length);
  const size = Math.max(minSize, maxSize);
  const idx = current.length;
  const label = childTotal > 1 ? `${baseLabel} · ${childIndex + 1}` : baseLabel;
  return {
    id: `${ship.ref}-gun-${idx}`,
    label,
    portName: port,
    size,
    minSize,
    maxSize,
    stockMountName: mountItem.i18n?.name || (mountItem.type === "WeaponGun" ? "固定挂点" : "枪座"),
    stockGunId: gunRef,
    stockGunName: gun?.i18n?.name || stockGun?.name || "未安装",
    editable: true,
    availableTags: tags,
  };
}

function buildHardpoints(ship: AnyRecord, gunsById: Map<string, Gun>): ShipHardpoint[] {
  const hpMap = hardpointMap(ship);
  const out: ShipHardpoint[] = [];
  for (const slot of topSlots(ship)) {
    const item = slot.item ?? {};
    const slotName = slot.portName ?? "";
    if (item.type === "WeaponGun") {
      const hp = hpMap.get(slotName);
      if (isPilotWeaponHardpoint(hp) && gunsById.has(item.ref)) {
        const [minSize, maxSize] = hardpointGunSizes(hp, item, undefined, item);
        out.push(makeHardpoint(ship, slot, item, hp, item, gunsById, out, minSize, maxSize, 1, 1));
      }
      continue;
    }
    if (item.type !== "Turret" && item.type !== "TurretBase") continue;
    if (item.type === "TurretBase" || item.subType === "MannedTurret") continue;
    if (["PDCTurret", "MissileTurret", "Utility"].includes(item.subType)) continue;
    const hp = hpMap.get(slotName) ?? hpMap.get((slot.portPath ?? [undefined])[0]);
    if (!isPilotWeaponHardpoint(hp)) continue;
    const weaponChildren: { childSlot: AnyRecord; childGun: AnyRecord }[] = [];
    for (const childSlot of childItems(slot)) {
      for (const childGun of weaponDescendants({ children: [childSlot] })) {
        if (gunsById.has(childGun.ref)) weaponChildren.push({ childSlot, childGun });
      }
    }
    if (weaponChildren.length === 0) continue;
    for (let i = 0; i < weaponChildren.length; i += 1) {
      const { childSlot, childGun } = weaponChildren[i];
      const [minSize, maxSize] = hardpointGunSizes(hp, item, childSlot, childGun);
      out.push(makeHardpoint(ship, slot, item, hp, childGun, gunsById, out, minSize, maxSize, i, weaponChildren.length));
    }
  }
  return out;
}

function buildShipRacks(
  ship: AnyRecord,
  racksById: Map<string, Rack>,
  missilesById: Map<string, Missile>,
): ShipRack[] {
  const hpMap = hardpointMap(ship);
  const out: ShipRack[] = [];
  for (const slot of topSlots(ship)) {
    const item = slot.item ?? {};
    if (item.type !== "MissileLauncher" || item.subType !== "MissileRack") continue;
    const rack = racksById.get(item.ref);
    if (!rack) continue;
    const hp = hpMap.get(slot.portName) ?? hpMap.get((slot.portPath ?? [undefined])[0]);
    const size = Number(item.size) || rack.size || 1;
    let minSize = Number(hp?.minSize) || size;
    let maxSize = Number(hp?.maxSize) || size;
    if (minSize > maxSize) [minSize, maxSize] = [maxSize, minSize];
    const stockSlots: ShipRack["slots"] = [];
    const childMissiles: { size: number; ref: string }[] = [];
    for (const child of childItems(slot)) {
      const cItem = child.item ?? {};
      if (cItem.type === "Missile") childMissiles.push({ size: Number(cItem.size) || 1, ref: cItem.ref });
    }
    const sizes = rack.slots ?? childMissiles.map((c) => c.size);
    for (let i = 0; i < sizes.length; i += 1) {
      if (i < childMissiles.length && childMissiles[i].size === sizes[i]) {
        stockSlots.push({ size: sizes[i], stockMissileId: childMissiles[i].ref });
      } else {
        stockSlots.push({ size: sizes[i], stockMissileId: "" });
      }
    }
    out.push({
      id: `${ship.ref}-rack-${out.length}`,
      label: portLabel(slot.portName, "rack", out.length),
      portName: slot.portName ?? "",
      size,
      minSize,
      maxSize,
      stockRackId: rack.id,
      stockRackName: rack.name,
      editable: slot.kind === "swappable",
      availableTags: shipTags(ship, hp, stripTags(rack.requiredTags)),
      slots: stockSlots,
    });
  }
  return out;
}

function buildShipComponents(ship: AnyRecord, componentsById: Map<string, ComponentItem>): ShipComponentSlot[] {
  const hpMap = hardpointMap(ship);
  const raw: { kind: ComponentKind; slot: AnyRecord; item: AnyRecord; hp: AnyRecord | undefined }[] = [];
  for (const slot of topSlots(ship)) {
    const item = slot.item ?? {};
    const kind = KIND_MAP[item.type];
    if (!kind) continue;
    if (kind === "flight" && slot.kind !== "swappable") continue;
    if (!item.ref) continue;
    const hp = hpMap.get(slot.portName) ?? hpMap.get((slot.portPath ?? [undefined])[0]);
    if (kind === "flight" && !(hp?.requiredTags || hp?.portTags)) continue;
    raw.push({ kind, slot, item, hp });
  }
  const counts = new Map<ComponentKind, number>();
  for (const entry of raw) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1);
  const seen = new Map<ComponentKind, number>();
  const out: ShipComponentSlot[] = [];
  for (const { kind, slot, item, hp } of raw) {
    const ref = item.ref;
    const index = seen.get(kind) ?? 0;
    seen.set(kind, index + 1);
    const stockItem = componentsById.get(ref);
    const size = Number(item.size) || 1;
    let minSize = Number(hp?.minSize) || size;
    let maxSize = Number(hp?.maxSize) || size;
    if (minSize > maxSize) [minSize, maxSize] = [maxSize, minSize];
    const tags = shipTags(ship, hp);
    let bladeTags = kind === "flight" ? stripTags(hp?.requiredTags ?? hp?.portTags) : [];
    if (kind === "flight" && bladeTags.length === 0) bladeTags = stripTags(stockItem?.requiredTags ?? []);
    out.push({
      id: `${ship.ref}-comp-${kind}-${index}`,
      kind,
      label: componentLabel(slot.portName, kind, index, counts.get(kind) ?? 1),
      portName: slot.portName ?? "",
      minSize,
      maxSize,
      size: maxSize,
      stockItemId: ref,
      stockItemName: item.i18n?.name || "",
      stockItemClass: item.className || "",
      editable: slot.kind === "swappable" && kind !== "life",
      availableTags: tags,
      bladeTags,
    });
  }
  return out;
}

function componentStockValues(
  components: ShipComponentSlot[],
  componentsById: Map<string, ComponentItem>,
): { shieldHp: number; shieldRegen: number; qd: ComponentItem | null; fc: ComponentItem | null } {
  let shieldHp = 0;
  let shieldRegen = 0;
  let qd: ComponentItem | null = null;
  let fc: ComponentItem | null = null;
  for (const comp of components) {
    const item = comp.stockItemId ? componentsById.get(comp.stockItemId) : undefined;
    if (!item) continue;
    if (comp.kind === "shield") {
      shieldHp += item.shieldHp || 0;
      shieldRegen += item.shieldRegen || 0;
    } else if (comp.kind === "quantum" && !qd) {
      qd = item;
    } else if (comp.kind === "flight" && !fc) {
      fc = item;
    }
  }
  return { shieldHp, shieldRegen, qd, fc };
}

function shipArmorSignals(ship: AnyRecord): { em: number; ir: number; cs: number } {
  for (const slot of topSlots(ship)) {
    const item = slot.item ?? {};
    if (item.category === "Armor") {
      const armor = item.armor ?? {};
      return {
        em: Number(armor.signalElectromagnetic) || 1,
        ir: Number(armor.signalInfrared) || 1,
        cs: Number(armor.signalCrossSection) || 1,
      };
    }
  }
  return { em: 1, ir: 1, cs: 1 };
}

function shipPowerPools(ship: AnyRecord): { weaponPoolSize: number; shieldMaxItemCount: number } {
  const pools: AnyRecord[] = ship.vehicle?.powerPools?.pools ?? [];
  let weaponPoolSize = 0;
  let shieldMax: number | null = null;
  for (const pool of pools) {
    if (pool.kind === "Fixed" && pool.itemType === "WeaponGun") weaponPoolSize = Number(pool.poolSize) || 0;
    if (pool.kind === "Dynamic" && pool.itemType === "Shield") {
      const maxCount = pool.maxItemCount;
      shieldMax = maxCount === null || maxCount === undefined || Number(maxCount) < 0 ? 2 : Number(maxCount);
    }
  }
  return { weaponPoolSize, shieldMaxItemCount: shieldMax ?? 2 };
}

function defaultMissileForSize(size: number, missiles: Missile[], avgDamage: number): string {
  let pool = missiles.filter((m) => m.size === size && m.subType !== "GroundVehicleMissile");
  if (pool.length === 0) pool = missiles.filter((m) => m.size === size);
  if (pool.length === 0) pool = missiles;
  if (pool.length === 0) return "";
  if (avgDamage) {
    return pool.reduce((best, m) => (Math.abs(m.damageTotal - avgDamage) < Math.abs(best.damageTotal - avgDamage) ? m : best), pool[0]).id;
  }
  return pool[0].id;
}

function buildWeaponry(
  hardpoints: ShipHardpoint[],
  racks: ShipRack[],
  gunsById: Map<string, Gun>,
  missilesById: Map<string, Missile>,
): ShipWeaponry {
  const guns: Gun[] = [];
  for (const hp of hardpoints) {
    const gun = hp.stockGunId ? gunsById.get(hp.stockGunId) : undefined;
    if (gun) guns.push(gun);
  }
  const pilotDps = num(guns.reduce((sum, gun) => sum + (gun.burstDps || 0), 0));
  const pilotSustained = num(guns.reduce((sum, gun) => sum + (gun.sustainedDps || 0), 0));
  const pilotAlpha = num(guns.reduce((sum, gun) => sum + (gun.alpha || 0), 0));
  let missileCount = 0;
  let missileDamage = 0;
  for (const rack of racks) {
    for (const slot of rack.slots ?? []) {
      missileCount += 1;
      const missile = slot.stockMissileId ? missilesById.get(slot.stockMissileId) : undefined;
      if (missile) missileDamage += missile.damageTotal || 0;
    }
  }
  return {
    pilotDps,
    pilotAlpha,
    pilotSustainedDps: pilotSustained,
    turretDps: 0,
    missileCount,
    missileDamage: num(missileDamage),
    fixedWeapons: guns.map((gun) => ({
      name: gun.name || "",
      dps: gun.burstDps || 0,
      sustainedDps: gun.sustainedDps || 0,
      alpha: gun.alpha || 0,
      uuid: gun.id || "",
    })),
  };
}

function shipCrew(value: any): [number | null, number | null] {
  if (value && typeof value === "object") {
    return [value.min ?? value.max ?? null, value.max ?? value.min ?? null];
  }
  if (typeof value === "number") return [Math.trunc(value), Math.trunc(value)];
  return [null, null];
}

function newShipShell(ship: AnyRecord): Ship {
  const i18n = ship.i18n ?? {};
  const vehicle = ship.vehicle ?? {};
  const dims = vehicle.dimensions ?? {};
  return {
    id: ship.ref,
    name: i18n.shortName || vehicle.vehicleDisplayName || i18n.name || ship.className,
    gameName: i18n.name || vehicle.vehicleDisplayName || ship.className,
    slug: String(ship.className ?? "").replace(/_/g, "-"),
    manufacturer: "Unknown",
    manufacturerZh: "未知",
    career: vehicle.career || "",
    careerZh: vehicle.career || "未分类",
    role: vehicle.role || "",
    roleZh: vehicle.role || "未分类",
    sizeClass: ship.size || 0,
    sizeLabel: `S${ship.size || "?"}`,
    description: cleanText(i18n.description || "", 1600),
    descriptionEn: cleanText(i18n.description || "", 1600),
    status: "可飞行",
    crewMin: null,
    crewMax: null,
    cargo: 0,
    mass: 0,
    health: 0,
    shieldHp: 0,
    shieldRegen: 0,
    speedScm: 0,
    speedMax: 0,
    agility: { pitch: 0, yaw: 0, roll: 0 },
    quantumSpeed: 0,
    quantumRange: 0,
    quantumFuel: 0,
    dimensions: { length: dims.x || 0, width: dims.z || 0, height: dims.y || 0 },
    msrp: null,
    pledgeUrl: "",
    webUrl: "",
    addedIn: "",
    loaner: [],
    image: "",
    imageFull: "",
    imageLocal: "",
    gallery: [],
    weaponry: {
      pilotDps: 0,
      pilotAlpha: 0,
      pilotSustainedDps: 0,
      turretDps: 0,
      missileCount: 0,
      missileDamage: 0,
      fixedWeapons: [],
    },
    hardpoints: [],
    racks: [],
    components: [],
    pricesBuy: [],
    pricesRent: [],
    version: "",
    updatedAt: "",
    weaponPoolSize: 0,
    shieldMaxItemCount: 2,
    armorSignals: { em: 1, ir: 1, cs: 1 },
    crossSection: { x: 0, y: 0, z: 0 },
  };
}

interface BuildContext {
  gunsById: Map<string, Gun>;
  missiles: Missile[];
  missilesById: Map<string, Missile>;
  racksById: Map<string, Rack>;
  componentsById: Map<string, ComponentItem>;
  manuByUuid: Map<string, string>;
  manuByClass: Map<string, string>;
  prefixes: string[];
  manuZh: Map<string, string>;
  careerZh: Map<string, string>;
  roleZh: Map<string, string>;
}

function buildShipRecord(
  ship: AnyRecord,
  old: Ship | undefined,
  ctx: BuildContext,
  dataVersion: string,
  generatedAt: string,
): Ship {
  const out: Ship = old ? ({ ...old } as Ship) : newShipShell(ship);
  const vehicle = ship.vehicle ?? {};
  const pre = ship.precomputed ?? {};
  const i18n = ship.i18n ?? {};
  const manufacturer = itemManufacturer(ship, ctx.manuByUuid, ctx.manuByClass);
  if (!old) {
    out.manufacturer = manufacturer;
    out.manufacturerZh = ctx.manuZh.get(manufacturer) || manufacturer;
    const fullName = i18n.name || vehicle.vehicleDisplayName || ship.className;
    out.name = stripNamePrefix(fullName, ctx.prefixes) || i18n.shortName || fullName;
    out.gameName = i18n.name || vehicle.vehicleDisplayName || ship.className;
    out.slug = String(ship.className ?? "").replace(/_/g, "-");
    out.description = cleanText(i18n.description || "", 1600);
    out.descriptionEn = cleanText(i18n.description || "", 1600);
    out.addedIn = "";
    out.status = "可飞行";
  }
  out.dataVersion = dataVersion;
  out.isStale = false;
  out.version = dataVersion;
  out.updatedAt = generatedAt;
  const size = old
    ? Number(ship.size) || old.sizeClass || 0
    : Number(ship.size) || 0;
  out.sizeClass = size;
  out.sizeLabel = `S${size || "?"}`;
  out.career = vehicle.career || out.career || "";
  out.careerZh = ctx.careerZh.get(vehicle.career) || out.careerZh || out.career || "未分类";
  out.role = vehicle.role || out.role || "";
  out.roleZh = ctx.roleZh.get(vehicle.role) || out.roleZh || out.role || "未分类";
  const [crewMin, crewMax] = shipCrew(vehicle.crewSize);
  if (crewMin !== null) {
    out.crewMin = crewMin;
    out.crewMax = crewMax;
  }
  const flight = pre.flight ?? {};
  if (flight && Object.keys(flight).length > 0) {
    out.speedScm = num(flight.scmSpeed);
    out.speedMax = num(flight.maxSpeed);
    out.agility = {
      pitch: num(flight.pitch),
      yaw: num(flight.yaw),
      roll: num(flight.roll) || num(flight.rollRate),
    };
  }
  const hp = pre.hp ?? {};
  if (hp && Object.keys(hp).length > 0) out.health = num(hp.total);
  if (pre.cargo !== undefined && pre.cargo !== null) out.cargo = num(pre.cargo);
  if (vehicle.totalMass) out.mass = num(vehicle.totalMass);
  const fuel = pre.fuel ?? {};
  if (fuel.quantumCapacity !== undefined && fuel.quantumCapacity !== null) {
    out.quantumFuel = num(fuel.quantumCapacity, 4);
  }
  const hardpoints = buildHardpoints(ship, ctx.gunsById);
  const racks = buildShipRacks(ship, ctx.racksById, ctx.missilesById);
  const components = buildShipComponents(ship, ctx.componentsById);
  const stock = componentStockValues(components, ctx.componentsById);
  out.shieldHp = num(stock.shieldHp);
  out.shieldRegen = num(stock.shieldRegen);
  if (stock.qd) {
    out.quantumSpeed = stock.qd.quantumSpeed || 0;
    if (stock.qd.fuelPerGm && out.quantumFuel) {
      out.quantumRange = num((out.quantumFuel / stock.qd.fuelPerGm) * 1e9, 0);
    }
  } else if (pre.quantum?.rangeGm) {
    out.quantumRange = num(Number(pre.quantum.rangeGm) * 1e9, 0);
  }
  if (stock.fc?.flight) {
    const f = stock.fc.flight;
    out.speedScm = f.scmSpeed || out.speedScm || 0;
    out.speedMax = f.maxSpeed || out.speedMax || 0;
    out.agility = { pitch: f.pitch || 0, yaw: f.yaw || 0, roll: f.roll || 0 };
  }
  const pools = shipPowerPools(ship);
  out.weaponPoolSize = pools.weaponPoolSize;
  out.shieldMaxItemCount = pools.shieldMaxItemCount;
  out.armorSignals = shipArmorSignals(ship);
  const crossSection = vehicle.crossSection ?? {};
  out.crossSection = {
    x: num(crossSection.x, 0),
    y: num(crossSection.y, 0),
    z: num(crossSection.z, 0),
  };
  out.hardpoints = hardpoints;
  out.racks = racks;
  out.components = components;
  const present: number[] = [];
  for (const rack of racks) {
    for (const slot of rack.slots ?? []) {
      const missile = slot.stockMissileId ? ctx.missilesById.get(slot.stockMissileId) : undefined;
      if (missile) present.push(missile.damageTotal || 0);
    }
  }
  const avgDamage = present.length > 0 ? present.reduce((sum, v) => sum + v, 0) / present.length : 0;
  for (const rack of racks) {
    for (const slot of rack.slots ?? []) {
      if (!slot.stockMissileId || !ctx.missilesById.has(slot.stockMissileId)) {
        slot.stockMissileId = defaultMissileForSize(slot.size || 1, ctx.missiles, avgDamage);
      }
    }
  }
  out.weaponry = buildWeaponry(hardpoints, racks, ctx.gunsById, ctx.missilesById);
  return out;
}

// --------------------------------------------------------------------------
// Fetching
// --------------------------------------------------------------------------
function baseFromVersion(dataVersion: string | undefined, fallback: string): string {
  return dataVersion || fallback;
}

export function versionBuildNumber(version: string | undefined): number {
  if (!version) return 0;
  const tail = version.split(".").pop() ?? "";
  const n = Number(tail);
  return Number.isFinite(n) ? n : 0;
}

export function isErkulVersionNewer(remote: string | undefined, current: string | undefined): boolean {
  return versionBuildNumber(remote) > versionBuildNumber(current);
}

async function fetchWithTimeout(url: string, timeoutMs = 45000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await appFetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCompressedJson(url: string): Promise<any> {
  let lastError: unknown;
  // Mobile networks occasionally drop one of the many catalog blobs; retry a couple
  // of times before surfacing an update failure to the user.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetchWithTimeout(url);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (typeof DecompressionStream === "undefined") {
        throw new Error("当前系统 WebView 不支持 deflate 解压，无法在线更新数据");
      }
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw" as any));
      const text = await new Response(stream).text();
      return JSON.parse(text);
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise<void>((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

/** Fetch only the tiny catalog manifest, useful for a cheap version check. */
export async function fetchErkulManifest(): Promise<any> {
  return fetchCompressedJson(`${ERKUL_LIVE_BASE}catalog.bin`);
}

/** Download the complete LIVE catalog feed (manifest, required item families, ships). */
export async function fetchErkulFeed(
  onProgress?: (progress: ErkulProgress) => void,
  manifestOverride?: any,
): Promise<ErkulFeed> {
  onProgress?.({ phase: "manifest", message: manifestOverride ? "读取 erkul 数据清单…" : "读取 erkul 数据清单…" });
  const manifest = manifestOverride ?? (await fetchErkulManifest());
  if (!manifest?.dataVersion) throw new Error("erkul 清单缺少 dataVersion");
  const familyByKind = new Map<string, AnyRecord>();
  for (const family of manifest.families ?? []) familyByKind.set(family.kind, family);
  const families: Record<string, AnyRecord[]> = {};
  let loadedFamilies = 0;
  await mapLimit(REQUIRED_FAMILIES, 4, async (kind) => {
    const family = familyByKind.get(kind);
    if (!family?.path) throw new Error(`erkul 清单缺少 ${kind} 数据族`);
    families[kind] = await fetchCompressedJson(`${ERKUL_LIVE_BASE}${family.path}`);
    loadedFamilies += 1;
    onProgress?.({
      phase: "families",
      message: `下载装备目录 ${loadedFamilies}/${REQUIRED_FAMILIES.length}…`,
      loaded: loadedFamilies,
      total: REQUIRED_FAMILIES.length,
    });
  });

  const groups: AnyRecord[] = manifest.groups ?? [];
  const shipGroup = groups.find((g) => g.kind === "ships");
  const groundGroup = groups.find((g) => g.kind === "groundvehicles");
  if (!shipGroup?.indexPath) throw new Error("erkul 清单缺少舰船分组");
  // Fetch both indexes first so progress shows one accurate denominator across ships
  // and ground vehicles, and keep the ships-before-ground order of the Python builder.
  const indexes = await mapLimit(
    [shipGroup.indexPath, groundGroup?.indexPath].filter((path): path is string => Boolean(path)),
    2,
    async (path) => fetchCompressedJson(`${ERKUL_LIVE_BASE}${path}`),
  );
  const blobs: AnyRecord[] = indexes.flatMap((index) => index.blobs ?? []);
  const total = blobs.length;
  let loadedShips = 0;
  const shipBlobs = await mapLimit(blobs, 6, async (blob) => {
    const data = await fetchCompressedJson(`${ERKUL_LIVE_BASE}${blob.path}`);
    loadedShips += 1;
    if (loadedShips % 8 === 0 || loadedShips === total) {
      onProgress?.({
        phase: "ships",
        message: `下载舰船数据 ${loadedShips}/${total}…`,
        loaded: loadedShips,
        total,
      });
    }
    return data;
  });
  return { manifest, families, ships: shipBlobs };
}

/** Rebuild the overridable datasets from a feed. Pure: does not touch storage or React. */
export function buildErkulUpdate(base: Datasets, feed: ErkulFeed): ErkulUpdate {
  const manifest = feed.manifest;
  const dataVersion: string = manifest.dataVersion || "5.0.0-LIVE";
  const generatedAt: string = manifest.generatedAt || new Date().toISOString();
  const manufacturers: AnyRecord[] = feed.families.manufacturers ?? [];
  const manuByUuid = new Map<string, string>();
  const manuByClass = new Map<string, string>();
  for (const m of manufacturers) {
    const name = m.i18n?.name || m.className || "Unknown";
    if (m.ref || m.uuid) manuByUuid.set(m.ref || m.uuid, name);
    if (m.className) manuByClass.set(m.className, name);
  }
  const prefixes = namePrefixes(manufacturers);
  const manuZh = new Map<string, string>();
  const careerZh = new Map<string, string>();
  const roleZh = new Map<string, string>();
  for (const ship of base.ships) {
    if (ship.manufacturer && ship.manufacturerZh) manuZh.set(ship.manufacturer, ship.manufacturerZh);
    if (ship.career && ship.careerZh) careerZh.set(ship.career, ship.careerZh);
    if (ship.role && ship.roleZh) roleZh.set(ship.role, ship.roleZh);
  }
  const gunTypeZh = new Map<string, string>();
  for (const gun of base.guns) {
    if (gun.type && gun.typeZh) gunTypeZh.set(gun.type, gun.typeZh);
  }
  const oldGunsById = new Map(base.guns.map((g) => [g.id, g]));
  const oldMissilesById = new Map(base.missiles.map((m) => [m.id, m]));
  const oldRacksById = new Map(base.racks.map((r) => [r.id, r]));

  const guns = buildGuns(feed.families.weapons ?? [], base.guns, manuByUuid, manuByClass, gunTypeZh);
  const missiles = buildMissiles(feed.families.missiles ?? [], base.missiles, manuByUuid, manuByClass);
  const racks = buildRackItems(feed.families.missileracks ?? [], base.racks, manuByUuid, manuByClass);

  const components: ComponentItem[] = [];
  for (const [kind, family] of Object.entries(FAMILY_FOR_KIND)) {
    for (const item of feed.families[family] ?? []) {
      if (kind === "flight" && item.params?.flavor !== "flight") continue;
      components.push(componentFromErkul(item, kind as ComponentKind, new Map(base.components.map((c) => [c.id, c])), manuByUuid, manuByClass));
    }
  }
  const lifeItems = new Map<string, AnyRecord>();
  for (const ship of feed.ships) {
    for (const slot of topSlots(ship)) {
      const item = slot.item ?? {};
      if (item.type === "LifeSupportGenerator" && item.ref) lifeItems.set(item.ref, item);
    }
  }
  for (const item of lifeItems.values()) {
    components.push(componentFromErkul(item, "life", new Map(base.components.map((c) => [c.id, c])), manuByUuid, manuByClass));
  }
  components.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.size || 0) - (b.size || 0) || a.name.localeCompare(b.name));
  const gunsById = new Map(guns.map((g) => [g.id, g]));
  const missilesById = new Map(missiles.map((m) => [m.id, m]));
  const racksById = new Map(racks.map((r) => [r.id, r]));
  const componentsById = new Map(components.map((c) => [c.id, c]));
  const ctx: BuildContext = {
    gunsById,
    missiles,
    missilesById,
    racksById,
    componentsById,
    manuByUuid,
    manuByClass,
    prefixes,
    manuZh,
    careerZh,
    roleZh,
  };

  const oldById = new Map(base.ships.map((s) => [s.id, s]));
  const erkulRefs = new Set(feed.ships.map((s) => s.ref));
  const matchedRefs = new Set(base.ships.filter((s) => erkulRefs.has(s.id)).map((s) => s.id));
  const oldByName = new Map<string, Ship[]>();
  for (const old of base.ships) {
    if (matchedRefs.has(old.id)) continue;
    const key = normalizeShipName(old.name, prefixes);
    const list = oldByName.get(key) ?? [];
    list.push(old);
    oldByName.set(key, list);
  }
  const nameMatchedOld = new Map<string, Ship>();
  for (const ship of feed.ships) {
    const ref = ship.ref;
    if (oldById.has(ref)) continue;
    const candidates = [ship.i18n?.shortName, ship.i18n?.name, ship.vehicle?.vehicleDisplayName];
    for (const candidate of candidates) {
      const key = normalizeShipName(candidate, prefixes);
      const pool = oldByName.get(key);
      if (pool && pool.length > 0) {
        const old = pool.shift()!;
        nameMatchedOld.set(ref, old);
        matchedRefs.add(old.id);
        break;
      }
    }
  }
  const newShips: Ship[] = [];
  for (const ship of feed.ships) {
    const old = oldById.get(ship.ref) ?? nameMatchedOld.get(ship.ref);
    const record = buildShipRecord(ship, old, ctx, dataVersion, generatedAt);
    newShips.push(record);
    matchedRefs.add(ship.ref);
  }
  const stale: Ship[] = [];
  for (const old of base.ships) {
    if (matchedRefs.has(old.id)) continue;
    stale.push({
      ...old,
      isStale: true,
      dataVersion: old.dataVersion || base.meta.dataVersion || base.meta.wikiVersion,
      weaponPoolSize: old.weaponPoolSize ?? 0,
      shieldMaxItemCount: old.shieldMaxItemCount ?? 2,
      armorSignals: old.armorSignals ?? { em: 1, ir: 1, cs: 1 },
      crossSection: old.crossSection ?? { x: 0, y: 0, z: 0 },
    });
  }
  const oldOrder = base.ships.map((s) => s.id);
  const freshById = new Map(newShips.map((s) => [s.id, s]));
  const staleById = new Map(stale.map((s) => [s.id, s]));
  const shipsOut: Ship[] = [];
  for (const oldId of oldOrder) {
    if (freshById.has(oldId)) shipsOut.push(freshById.get(oldId)!);
    else if (staleById.has(oldId)) shipsOut.push(staleById.get(oldId)!);
  }
  for (const s of newShips) {
    if (!oldById.has(s.id)) shipsOut.push(s);
  }

  const meta: MetaInfo = {
    ...base.meta,
    generatedAt: generatedAt.slice(0, 10),
    dataVersion,
    erkulVersion: dataVersion,
    gameVersionLive: dataVersion.split("-")[0].split(".").slice(0, 3).join("."),
    counts: {
      ...base.meta.counts,
      ships: shipsOut.length,
      ships5: shipsOut.filter((s) => !s.isStale).length,
      guns: guns.length,
      missiles: missiles.length,
      racks: racks.length,
      components: components.length,
    },
    runtimeSource: "runtime",
    runtimeUpdatedAt: new Date().toISOString(),
  };

  return { ships: shipsOut, guns, missiles, racks, components, meta };
}

/** Fetch and build in one call. */
export async function fetchAndBuildErkulUpdate(
  base: Datasets,
  onProgress?: (progress: ErkulProgress) => void,
  manifestOverride?: any,
): Promise<ErkulUpdate> {
  const feed = await fetchErkulFeed(onProgress, manifestOverride);
  onProgress?.({ phase: "build", message: "整理舰船挂点、组件与电力数据…" });
  // Yield once so the progress message paints before the synchronous build.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const update = buildErkulUpdate(base, feed);
  onProgress?.({ phase: "build", message: "舰船与装备数据整理完成", loaded: update.ships.length, total: update.ships.length });
  return update;
}

export function formatDataVersion(version: string | undefined): string {
  return baseFromVersion(version, "—");
}
