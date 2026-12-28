import type {
  ComponentItem,
  ComponentKind,
  DamageVector,
  FlightStats,
  Gun,
  LoadoutPower,
  Missile,
  Rack,
  Ship,
  ShipComponentSlot,
  ShipHardpoint,
  ShipRack,
} from "../types";

export interface RackLoadout {
  rackId: string;
  /** One missile id per slot in the chosen rack. */
  missiles: string[];
}

export interface LoadoutState {
  shipId: string;
  guns: Record<string, string>;
  racks: Record<string, RackLoadout>;
  components: Record<string, string>;
  power: LoadoutPower;
  /** When true the power pips are recalculated from the components (recommended). */
  powerAuto: boolean;
  /** Master mode. NAV deactivates weapons/shields and activates the quantum drive. */
  shipMode: "SCM" | "NAV";
  /** Powered-off systems/components. Family key or component slot id; missing = on. */
  disabled: Record<string, boolean>;
}

export type PowerFamilyKey = keyof LoadoutPower;

export const POWER_FAMILY_KEYS: PowerFamilyKey[] = [
  "weapon",
  "shield",
  "cooler",
  "radar",
  "engine",
  "lifeSupport",
  "quantum",
];

/** Families that draw from the SCM power budget. Quantum drive is a NAV-mode system. */
const SCM_FAMILIES: PowerFamilyKey[] = ["weapon", "shield", "cooler", "radar", "engine", "lifeSupport"];
const EXTRA_PRIORITY: PowerFamilyKey[] = ["shield", "radar", "engine"];

export const POWER_FAMILY_LABELS: Record<PowerFamilyKey, string> = {
  weapon: "武器",
  shield: "护盾",
  cooler: "冷却器",
  radar: "雷达",
  engine: "引擎 / 飞控",
  lifeSupport: "生命维持",
  quantum: "量子引擎",
};

const COMPONENT_FAMILY: Partial<Record<ComponentKind, PowerFamilyKey>> = {
  shield: "shield",
  cooler: "cooler",
  radar: "radar",
  flight: "engine",
  life: "lifeSupport",
  quantum: "quantum",
};

export function powerFamilyForKind(kind: ComponentKind): PowerFamilyKey | undefined {
  return COMPONENT_FAMILY[kind];
}

export interface PowerFamilyInfo {
  key: PowerFamilyKey;
  label: string;
  /** True when at least one item/weapon is installed (even if powered off). */
  present: boolean;
  /** True when the current master mode permits this family (quantum = NAV, weapons/shields = SCM). */
  available: boolean;
  /** Backwards-compatible alias for `available`. */
  active: boolean;
  /** True when the family master switch is off. */
  masterOff: boolean;
  /** True when the family is available, switched on and has at least one active item. */
  enabled: boolean;
  selected: number;
  min: number;
  max: number;
  required?: number;
}

export interface WeaponPowerInfo {
  present: boolean;
  poolSize: number;
  rawUnits: number;
  required: number;
  selected: number;
  factor: number;
}

export interface CoolingResult {
  /** Effective cooling at the current pip allocation. */
  generation: number;
  /** Cooling at full power for all coolers. */
  max: number;
  /** Estimated heat / coolant load (erkul-style power-and-thermal model). */
  load: number;
  margin: number;
  ratio: number;
}

export interface SignatureResult {
  /** Approximate EM signature with armor multiplier applied. */
  em: number;
  /** Approximate IR signature with armor and cooling-ratio multipliers applied. */
  ir: number;
  /** Cross-section dimensions after the armor CS multiplier. */
  cs: { x: number; y: number; z: number };
  armor: { em: number; ir: number; cs: number };
  /** How much of the power-budget total the current allocation represents. */
  powerLoadFraction: number;
}

export interface PowerPlantInfo {
  slotId: string;
  item: ComponentItem;
  enabled: boolean;
  output: number;
}

export interface PowerStateResult {
  total: number;
  /** Sum of the active plants' nominal output before parallel derating. */
  rawTotal: number;
  /** Number of active power plants. */
  plantCount: number;
  parallelEfficiency: number;
  plants: PowerPlantInfo[];
  used: number;
  remaining: number;
  pips: LoadoutPower;
  families: PowerFamilyInfo[];
  weapon: WeaponPowerInfo;
  perSlot: Record<string, number>;
  mode: "SCM" | "NAV";
}

export interface CalcContext {
  guns: Gun[];
  gunById: Map<string, Gun>;
  gunPerSize: Map<number, Gun[]>;
  missiles: Missile[];
  missileById: Map<string, Missile>;
  racks: Rack[];
  rackById: Map<string, Rack>;
  components: ComponentItem[];
  componentById: Map<string, ComponentItem>;
}

export interface GunContribution {
  hardpointId: string;
  gun: Gun | null;
  burstDps: number;
  sustainedDps: number;
  alpha: number;
}

export interface RackContribution {
  rackId: string;
  rackName: string;
  count: number;
  damage: number;
}

export interface LoadoutResult {
  burstDps: number;
  sustainedDps: number;
  alpha: number;
  missileCount: number;
  missileDamage: number;
  totalAlpha: number;
  damage: DamageVector;
  gunContributions: GunContribution[];
  rackContributions: RackContribution[];
  shieldHp: number;
  shieldRegen: number;
  powerOutput: number;
  coolingOutput: number;
  powerLoad: number;
  coolingLoad: number;
  quantumSpeed: number;
  quantumRangeGm: number;
  quantumSpoolTime: number;
  quantumCooldownTime: number;
  radarAimMin: number;
  radarAimMax: number;
  radarAimEffective: number;
  radarSensitivityIr: number;
  radarSensitivityEm: number;
  radarSensitivityCs: number;
  flight: FlightStats;
  power: PowerStateResult;
  cooling: CoolingResult;
  signatures: SignatureResult;
  weaponPowerFactor: number;
}

export const EMPTY_DAMAGE: DamageVector = { physical: 0, energy: 0, distortion: 0, thermal: 0, biochemical: 0, stun: 0 };

export function emptyPower(): LoadoutPower {
  return { weapon: 0, shield: 0, cooler: 0, radar: 0, engine: 0, lifeSupport: 0, quantum: 0 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function stockFlight(ship: Ship): FlightStats {
  return {
    scmSpeed: ship.speedScm,
    maxSpeed: ship.speedMax,
    boostForward: 0,
    boostBackward: 0,
    pitch: ship.agility.pitch,
    yaw: ship.agility.yaw,
    roll: ship.agility.roll,
    pitchBoosted: ship.agility.pitch,
    yawBoosted: ship.agility.yaw,
    rollBoosted: ship.agility.roll,
  };
}

function zeroFlight(): FlightStats {
  return {
    scmSpeed: 0,
    maxSpeed: 0,
    boostForward: 0,
    boostBackward: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    pitchBoosted: 0,
    yawBoosted: 0,
    rollBoosted: 0,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function normalizeTag(tag: string): string {
  return tag.replace(/^\$/, "").toLowerCase();
}

/** True when every tag an item requires is present in the ship/port's available tags. */
function requiredTagsMet(requiredTags: string[], availableTags: string[]): boolean {
  if (!requiredTags || requiredTags.length === 0) return true;
  const owned = new Set((availableTags ?? []).map(normalizeTag));
  return requiredTags.every((tag) => owned.has(normalizeTag(tag)));
}

export function buildGunPerSize(guns: Gun[]): Map<number, Gun[]> {
  const map = new Map<number, Gun[]>();
  for (const g of guns) {
    const list = map.get(g.size) ?? [];
    list.push(g);
    map.set(g.size, list);
  }
  return map;
}

/** Guns that fit a hardpoint's accepted size range and available item tags. */
export function gunsForRange(
  ctx: CalcContext,
  minSize: number,
  maxSize: number,
  selectedId?: string,
  availableTags: string[] = [],
): Gun[] {
  const list: Gun[] = [];
  for (let size = minSize; size <= maxSize; size += 1) {
    for (const g of ctx.gunPerSize.get(size) ?? []) {
      if (g.weaponClass === "Gun" && requiredTagsMet(g.requiredTags ?? [], availableTags)) list.push(g);
    }
  }
  list.sort((a, b) => b.burstDps - a.burstDps || a.size - b.size || a.name.localeCompare(b.name));
  const selected = selectedId ? ctx.gunById.get(selectedId) : undefined;
  if (selected && !list.some((g) => g.id === selected.id)) list.push(selected);
  return list;
}

export function missileOptions(missiles: Missile[], slotSize: number, ship?: Ship): Missile[] {
  const usable = missiles.filter((m) => m.size === slotSize && (ship?.career === "Ground" || m.subType !== "GroundVehicleMissile"));
  const pool = usable.length > 0 ? usable : missiles.filter((m) => m.size === slotSize);
  return [...pool].sort((a, b) => b.damageTotal - a.damageTotal);
}

export function missilesForSlot(ctx: CalcContext, slotSize: number, ship: Ship): Missile[] {
  return missileOptions(ctx.missiles, slotSize, ship);
}

/** Pick a default missile close to the ship's reference average damage; keeps new racks close to stock firepower. */
export function defaultMissileForSlot(ctx: CalcContext, slotSize: number, ship: Ship): Missile | null {
  const options = missilesForSlot(ctx, slotSize, ship);
  if (options.length === 0) return null;
  const count = ship.weaponry.missileCount;
  const avg = count > 0 ? ship.weaponry.missileDamage / count : 0;
  if (avg <= 0) return options[0];
  return options.reduce((best, m) => (Math.abs(m.damageTotal - avg) < Math.abs(best.damageTotal - avg) ? m : best), options[0]);
}

export function defaultMissilesForRack(rack: Rack, ship: Ship, ctx: CalcContext): string[] {
  return rack.slots.map((size) => defaultMissileForSlot(ctx, size, ship)?.id ?? "");
}

/** Racks compatible with a missile hardpoint's accepted size range. */
export function rackOptions(slot: ShipRack, ctx: CalcContext, selectedId?: string): Rack[] {
  const min = slot.minSize ?? slot.size;
  const max = slot.maxSize ?? slot.size;
  const filtered = ctx.racks.filter(
    (r) =>
      r.slots.length > 0 &&
      r.size >= min &&
      r.size <= max &&
      requiredTagsMet(r.requiredTags ?? [], slot.availableTags ?? []),
  );
  // Wiki repeats several identical rack entries under different UUIDs; collapse them,
  // preferring the selected or stock rack so the current loadout stays visible.
  const unique = new Map<string, Rack>();
  for (const r of filtered) {
    const key = JSON.stringify([r.name, r.size, r.slots.join(","), r.manufacturer]);
    const existing = unique.get(key);
    if (!existing || r.id === selectedId || r.id === slot.stockRackId) unique.set(key, r);
  }
  const list = [...unique.values()].sort(
    (a, b) => a.size - b.size || b.slots.length - a.slots.length || a.name.localeCompare(b.name),
  );
  const selected = selectedId ? ctx.rackById.get(selectedId) : undefined;
  if (selected && !list.some((r) => r.id === selected.id)) list.push(selected);
  return list;
}

function componentItemFits(slot: ShipComponentSlot, item: ComponentItem): boolean {
  if (item.kind !== slot.kind) return false;
  if (item.size < slot.minSize || item.size > slot.maxSize) return false;
  if (slot.kind === "flight") {
    const owned = new Set((item.tags ?? []).map(normalizeTag));
    return (slot.bladeTags ?? []).every((tag) => owned.has(normalizeTag(tag)));
  }
  return requiredTagsMet(item.requiredTags ?? [], slot.availableTags ?? []);
}

/**
 * Wiki has a few duplicate item UUIDs that are stat-identical under the same name
 * (and a few duplicate flight-blade records). Collapse those, preferring the selected
 * item or the slot's stock item so the current setup remains visible.
 */
function dedupeComponents(list: ComponentItem[], selectedId?: string, stockId?: string): ComponentItem[] {
  const unique = new Map<string, ComponentItem>();
  for (const item of list) {
    const key = JSON.stringify([
      item.kind,
      item.name,
      item.size,
      item.grade,
      item.itemClass,
      item.manufacturer,
      item.powerUnits,
      item.powerFloor,
      item.powerRanges,
      item.emNominal,
      item.irNominal,
      item.powerDraw,
      item.powerOutput,
      item.coolantDraw,
      item.coolantOutput,
      item.shieldHp,
      item.shieldRegen,
      item.quantumSpeed,
      item.fuelPerGm,
      item.spoolTime,
      item.cooldownTime,
      item.aimMin,
      item.aimMax,
      item.sensitivityIr,
      item.sensitivityEm,
      item.sensitivityCs,
      item.flight,
    ]);
    const existing = unique.get(key);
    if (!existing || item.id === selectedId || item.id === stockId) unique.set(key, item);
  }
  return [...unique.values()];
}

/** Components compatible with a component slot (kind, size range and item tags). */
export function componentOptions(slot: ShipComponentSlot, ctx: CalcContext, selectedId?: string): ComponentItem[] {
  const list = dedupeComponents(
    ctx.components.filter((item) => componentItemFits(slot, item)),
    selectedId,
    slot.stockItemId ?? undefined,
  );
  const selected = selectedId ? ctx.componentById.get(selectedId) : undefined;
  if (selected && !list.some((item) => item.id === selected.id)) list.push(selected);
  return list;
}

export function defaultRackLoadout(ship: Ship, shipRack: ShipRack, ctx: CalcContext): RackLoadout {
  const rack = ctx.rackById.get(shipRack.stockRackId);
  const sizes = rack?.slots?.length ? rack.slots : shipRack.slots.map((s) => s.size);
  const missiles = sizes.map((size, i) => {
    const stock = shipRack.slots[i];
    if (stock && stock.size === size && stock.stockMissileId) return stock.stockMissileId;
    return defaultMissileForSlot(ctx, size, ship)?.id ?? "";
  });
  return { rackId: rack?.id ?? shipRack.stockRackId, missiles };
}

export function isGunCompatible(hp: ShipHardpoint, gunId: string, ctx: CalcContext): boolean {
  const gun = ctx.gunById.get(gunId);
  if (!gun) return false;
  const min = hp.minSize ?? hp.size;
  const max = hp.maxSize ?? hp.size;
  if (gun.size < min || gun.size > max) return false;
  if (gun.weaponClass !== "Gun" && hp.stockGunId !== gun.id) return false;
  return hp.stockGunId === gun.id || requiredTagsMet(gun.requiredTags ?? [], hp.availableTags ?? []);
}

export function isRackCompatible(slot: ShipRack, rackId: string, ctx: CalcContext): boolean {
  const rack = ctx.rackById.get(rackId);
  if (!rack || rack.slots.length === 0) return false;
  const min = slot.minSize ?? slot.size;
  const max = slot.maxSize ?? slot.size;
  if (rack.size < min || rack.size > max) return false;
  return slot.stockRackId === rack.id || requiredTagsMet(rack.requiredTags ?? [], slot.availableTags ?? []);
}

export function isComponentCompatible(slot: ShipComponentSlot, itemId: string, ctx: CalcContext): boolean {
  const item = ctx.componentById.get(itemId);
  if (!item || item.kind !== slot.kind) return false;
  if (item.size < slot.minSize || item.size > slot.maxSize) return false;
  return slot.stockItemId === item.id || componentItemFits(slot, item);
}

// --------------------------------------------------------------------------
// Power pips, cooling, shields, radar
// --------------------------------------------------------------------------

interface PowerItemEntry {
  slotId: string;
  item: ComponentItem;
}

interface PowerFamilySpec {
  key: PowerFamilyKey;
  label: string;
  present: boolean;
  available: boolean;
  masterOff: boolean;
  enabled: boolean;
  items: PowerItemEntry[];
  min: number;
  max: number;
  required?: number;
  rawUnits?: number;
  poolSize?: number;
}

interface PowerBase {
  total: number;
  rawTotal: number;
  plantCount: number;
  parallelEfficiency: number;
  plants: PowerPlantInfo[];
  mode: "SCM" | "NAV";
  families: Record<PowerFamilyKey, PowerFamilySpec>;
  weapon: WeaponPowerInfo;
}

/**
 * Star Citizen's resource network derates parallel power plants. Two plants
 * each contribute ~60% (Asgard 2×20 -> 24 segments); three contribute ~55%
 * (Paladin 3×20 -> 33). The game does not expose a single global factor, so
 * higher counts use a conservative extension of the observed values.
 */
export function powerPlantParallelEfficiency(count: number): number {
  if (count <= 1) return 1;
  if (count === 2) return 0.6;
  if (count === 3) return 0.55;
  return 0.5;
}

/** Families that can be powered in the given master mode. */
export function familyAvailableInMode(key: PowerFamilyKey, mode: "SCM" | "NAV"): boolean {
  if (key === "quantum") return mode === "NAV";
  if (key === "weapon" || key === "shield") return mode === "SCM";
  return true;
}

/**
 * Effective cooling of one cooler at a given pip count. This mirrors erkul's
 * Y(cooler, pips) = ratedCooling * pips/units * powerRangeModifier(pips).
 */
export function effectiveCooling(item: ComponentItem, pips: number): number {
  if (!item.powerUnits || item.powerUnits <= 0) return 0;
  if (pips <= 0 || pips < (item.powerFloor ?? 0)) return 0;
  const ratio = clamp(pips / item.powerUnits, 0, 1);
  return (item.coolantOutput || 0) * ratio * powerBandModifier(item, pips);
}

export function effectiveShieldRegen(item: ComponentItem, pips: number): number {
  if (!item.powerUnits || item.powerUnits <= 0) return 0;
  if (pips <= 0 || pips < (item.powerFloor ?? 0)) return 0;
  const ratio = clamp(pips / item.powerUnits, 0, 1);
  return (item.shieldRegen || 0) * ratio * powerBandModifier(item, pips);
}

/** Effective aim-assist distance for a radar at a given pip count. */
export function effectiveRadarAim(item: ComponentItem, pips: number): number {
  if (!item.powerUnits || item.powerUnits <= 0) return 0;
  if (pips <= 0 || pips < (item.powerFloor ?? 0)) return 0;
  const ratio = clamp(pips / item.powerUnits, 0, 1);
  const spread = Math.max(0, (item.aimMax || 0) - (item.aimMin || 0));
  return (item.aimMin || 0) + spread * ratio * powerBandModifier(item, pips);
}

/**
 * Erkul's `B(powerRanges, pips)` selector. It picks the range whose `start` is the
 * greatest one not above the pip count but still below the next range's start; duplicate
 * `start` entries (e.g. radar low/medium both start at 0) are skipped naturally.
 */
export function powerBandModifier(item: ComponentItem, pips: number): number {
  const ranges = item.powerRanges ?? [];
  if (ranges.length === 0) return 1;
  for (let i = 0; i < ranges.length; i += 1) {
    const start = ranges[i].start;
    const next = i < ranges.length - 1 ? ranges[i + 1].start : Number.POSITIVE_INFINITY;
    if (pips >= start && pips < next) return ranges[i].modifier ?? 1;
  }
  return ranges[ranges.length - 1]?.modifier ?? 1;
}

function effectiveMetric(item: ComponentItem, pips: number, key: PowerFamilyKey): number {
  switch (key) {
    case "shield":
      return effectiveShieldRegen(item, pips);
    case "cooler":
      return effectiveCooling(item, pips);
    case "radar":
      return effectiveRadarAim(item, pips);
    default:
      return pips;
  }
}

function distributeFamily(spec: PowerFamilySpec, totalPips: number): Record<string, number> {
  const result: Record<string, number> = {};
  if (spec.items.length === 0) return result;
  if (totalPips <= 0) {
    for (const entry of spec.items) result[entry.slotId] = 0;
    return result;
  }
  const allocations = spec.items.map((entry) => Math.min(entry.item.powerUnits, entry.item.powerFloor ?? 0));
  let used = allocations.reduce((sum, value) => sum + value, 0);
  let remaining = Math.max(0, totalPips - used);
  while (remaining > 0 && used < totalPips) {
    let best = -1;
    let bestGain = -Infinity;
    let bestUtil = Infinity;
    for (let i = 0; i < spec.items.length; i += 1) {
      const entry = spec.items[i];
      const current = allocations[i];
      if (current >= entry.item.powerUnits) continue;
      const gain = effectiveMetric(entry.item, current + 1, spec.key) - effectiveMetric(entry.item, current, spec.key);
      const util = (current + 1) / entry.item.powerUnits;
      if (gain > bestGain + 1e-9 || (Math.abs(gain - bestGain) <= 1e-9 && util < bestUtil - 1e-9)) {
        best = i;
        bestGain = gain;
        bestUtil = util;
      }
    }
    if (best < 0) break;
    allocations[best] += 1;
    used += 1;
    remaining -= 1;
  }
  for (let i = 0; i < spec.items.length; i += 1) result[spec.items[i].slotId] = allocations[i];
  return result;
}

function buildPowerBase(ship: Ship, state: LoadoutState, ctx: CalcContext): PowerBase {
  const mode = state.shipMode ?? "SCM";
  const disabled = state.disabled ?? {};
  const installedByFamily: Record<PowerFamilyKey, PowerItemEntry[]> = {
    weapon: [],
    shield: [],
    cooler: [],
    radar: [],
    engine: [],
    lifeSupport: [],
    quantum: [],
  };
  const plants: PowerPlantInfo[] = [];
  for (const slot of ship.components) {
    const item = ctx.componentById.get(state.components[slot.id] ?? "");
    if (!item) continue;
    if (item.kind === "power") {
      plants.push({
        slotId: slot.id,
        item,
        enabled: disabled[slot.id] !== true,
        output: item.powerOutput || 0,
      });
      continue;
    }
    const family = COMPONENT_FAMILY[item.kind];
    if (!family) continue;
    installedByFamily[family].push({ slotId: slot.id, item });
  }

  const activePlants = plants.filter((plant) => plant.enabled);
  const rawTotal = activePlants.reduce((sum, plant) => sum + plant.output, 0);
  const parallelEfficiency = powerPlantParallelEfficiency(activePlants.length);
  const total = rawTotal * parallelEfficiency;

  const shieldCap = ship.shieldMaxItemCount > 0 ? ship.shieldMaxItemCount : 2;
  const itemsForFamily = (key: PowerFamilyKey): PowerItemEntry[] => {
    const eligible = installedByFamily[key].filter(
      (entry) => disabled[entry.slotId] !== true && entry.item.powerUnits > 0,
    );
    return key === "shield" ? eligible.slice(0, shieldCap) : eligible;
  };

  let selectedGunCount = 0;
  let weaponRawUnits = 0;
  for (const hp of ship.hardpoints) {
    const gun = ctx.gunById.get(state.guns[hp.id] ?? "");
    if (!gun) continue;
    selectedGunCount += 1;
    weaponRawUnits += Math.max(0, gun.powerUnits ?? 0);
  }
  const weaponPoolSize = ship.weaponPoolSize > 0 ? ship.weaponPoolSize : Math.ceil(weaponRawUnits - 1e-9);
  const weaponRequired = weaponRawUnits > 0 ? Math.min(weaponPoolSize, Math.ceil(weaponRawUnits - 1e-9)) : 0;
  const weaponPresent = selectedGunCount > 0;

  const makeSpec = (
    key: PowerFamilyKey,
    weaponInfo?: { required: number; rawUnits: number; poolSize: number; present: boolean },
  ): PowerFamilySpec => {
    const available = familyAvailableInMode(key, mode);
    const masterOff = disabled[key] === true;
    if (weaponInfo) {
      return {
        key,
        label: POWER_FAMILY_LABELS[key],
        present: weaponInfo.present,
        available,
        masterOff,
        enabled: weaponInfo.present && available && !masterOff,
        items: [],
        min: weaponInfo.present && weaponInfo.required > 0 ? 1 : 0,
        max: weaponInfo.required,
        required: weaponInfo.required,
        rawUnits: weaponInfo.rawUnits,
        poolSize: weaponInfo.poolSize,
      };
    }
    const items = itemsForFamily(key);
    return {
      key,
      label: POWER_FAMILY_LABELS[key],
      present: installedByFamily[key].length > 0,
      available,
      masterOff,
      enabled: installedByFamily[key].length > 0 && available && !masterOff && items.length > 0,
      items,
      min: items.reduce((sum, entry) => sum + (entry.item.powerFloor ?? 0), 0),
      max: items.reduce((sum, entry) => sum + (entry.item.powerUnits ?? 0), 0),
    };
  };

  const families: Record<PowerFamilyKey, PowerFamilySpec> = {
    weapon: makeSpec("weapon", {
      required: weaponRequired,
      rawUnits: weaponRawUnits,
      poolSize: weaponPoolSize,
      present: weaponPresent,
    }),
    shield: makeSpec("shield"),
    cooler: makeSpec("cooler"),
    radar: makeSpec("radar"),
    engine: makeSpec("engine"),
    lifeSupport: makeSpec("lifeSupport"),
    quantum: makeSpec("quantum"),
  };
  return {
    total: round3(total),
    rawTotal: round3(rawTotal),
    plantCount: activePlants.length,
    parallelEfficiency,
    plants,
    mode,
    families,
    weapon: {
      present: weaponPresent,
      poolSize: weaponPoolSize,
      rawUnits: round3(weaponRawUnits),
      required: weaponRequired,
      selected: 0,
      factor: 1,
    },
  };
}

function normalizePower(base: PowerBase, allocation?: Partial<LoadoutPower> | null): LoadoutPower {
  const pips = emptyPower();
  for (const key of POWER_FAMILY_KEYS) {
    const spec = base.families[key];
    if (!spec.enabled || spec.max <= 0 || base.total <= 0) {
      pips[key] = 0;
      continue;
    }
    const raw = allocation?.[key];
    const value = typeof raw === "number" && Number.isFinite(raw) ? Math.round(raw) : spec.min;
    pips[key] = clamp(value, spec.min, spec.max);
  }
  return pips;
}

interface PowerEvaluation {
  pips: LoadoutPower;
  perSlot: Record<string, number>;
  weaponFactor: number;
  cooling: CoolingResult;
  shieldHp: number;
  shieldRegen: number;
  radarAimEffective: number;
}

function evaluatePower(base: PowerBase, allocation?: Partial<LoadoutPower> | null): PowerEvaluation {
  const pips = normalizePower(base, allocation);
  const perSlot: Record<string, number> = {};
  for (const key of ["shield", "cooler", "radar", "engine", "lifeSupport"] as PowerFamilyKey[]) {
    const spec = base.families[key];
    if (!spec.enabled || spec.items.length === 0) continue;
    Object.assign(perSlot, distributeFamily(spec, pips[key]));
  }

  // Cooling load: erkul's G() sums the allocated family pips (weapons capped by their
  // raw consumption) plus an extra per-pip multiplier for shields, life support, radar
  // and quantum hardware.
  let load = pips.cooler + pips.engine + pips.lifeSupport + pips.radar + pips.shield;
  load += Math.min(pips.weapon, base.families.weapon.rawUnits ?? 0);
  for (const key of ["shield", "lifeSupport", "radar"] as PowerFamilyKey[]) {
    const spec = base.families[key];
    for (const entry of spec.items) {
      const itemPips = perSlot[entry.slotId] ?? 0;
      if (itemPips > 0) load += itemPips * powerBandModifier(entry.item, itemPips);
    }
  }

  let generation = 0;
  let maxCooling = 0;
  for (const entry of base.families.cooler.items) {
    const itemPips = perSlot[entry.slotId] ?? 0;
    generation += effectiveCooling(entry.item, itemPips);
    maxCooling += effectiveCooling(entry.item, entry.item.powerUnits);
  }
  const margin = generation - load;
  const cooling: CoolingResult = {
    generation: round1(generation),
    max: round1(maxCooling),
    load: round1(load),
    margin: round1(margin),
    ratio: load > 0 ? round3(Math.min(1, generation / load)) : 1,
  };

  let shieldHp = 0;
  let shieldRegen = 0;
  for (const entry of base.families.shield.items) {
    const itemPips = perSlot[entry.slotId] ?? 0;
    const powered = itemPips > 0 && itemPips >= (entry.item.powerFloor ?? 0);
    if (!powered) continue;
    shieldHp += entry.item.shieldHp || 0;
    shieldRegen += effectiveShieldRegen(entry.item, itemPips);
  }

  let radarAimEffective = 0;
  for (const entry of base.families.radar.items) {
    const itemPips = perSlot[entry.slotId] ?? 0;
    if (itemPips > 0) {
      radarAimEffective = effectiveRadarAim(entry.item, itemPips);
      break;
    }
  }

  const weaponFactor = base.families.weapon.enabled
    ? base.weapon.required > 0
      ? clamp(pips.weapon / base.weapon.required, 0, 1)
      : 1
    : 0;
  base.weapon.selected = pips.weapon;
  base.weapon.factor = weaponFactor;

  return {
    pips,
    perSlot,
    weaponFactor,
    cooling,
    shieldHp: round1(shieldHp),
    shieldRegen: round1(shieldRegen),
    radarAimEffective: round1(radarAimEffective),
  };
}

/** Smallest total cooler pip count that covers the load of a trial allocation. */
function minimalCoolerPips(base: PowerBase, allocation: LoadoutPower): number | null {
  const cooler = base.families.cooler;
  const start = Math.max(allocation.cooler, cooler.min);
  const end = cooler.max;
  if (!cooler.present || end <= 0) {
    const ev = evaluatePower(base, allocation);
    return ev.cooling.generation + 1e-6 >= ev.cooling.load ? allocation.cooler : null;
  }
  for (let pips = start; pips <= end; pips += 1) {
    const ev = evaluatePower(base, { ...allocation, cooler: pips });
    if (ev.cooling.generation + 1e-6 >= ev.cooling.load) return pips;
  }
  return null;
}

function computeAutoFromBase(base: PowerBase): LoadoutPower {
  const alloc = emptyPower();
  if (base.total <= 0) return alloc;
  let used = 0;
  const baseFamilies: PowerFamilyKey[] =
    base.mode === "NAV"
      ? ["quantum", "cooler", "radar", "engine", "lifeSupport"]
      : SCM_FAMILIES;
  for (const key of baseFamilies) {
    const spec = base.families[key];
    if (!spec.enabled) continue;
    alloc[key] = spec.min;
    used += spec.min;
  }
  let remaining = base.total - used;

  // Weapons are powered up to the enabled pool first (erkul's weaponPool).
  const weapon = base.families.weapon;
  while (weapon.enabled && remaining > 0 && alloc.weapon < weapon.max) {
    alloc.weapon += 1;
    remaining -= 1;
  }

  // Make sure the initial allocation can cover cooling before handing spare pips to
  // shields / radar / engines.
  const cooler = base.families.cooler;
  if (remaining > 0 && cooler.enabled) {
    const needed = minimalCoolerPips(base, alloc);
    if (needed !== null && needed > alloc.cooler) {
      const extra = Math.min(needed - alloc.cooler, remaining);
      alloc.cooler += extra;
      remaining -= extra;
    }
  }

  for (const key of EXTRA_PRIORITY) {
    const spec = base.families[key];
    if (!spec.enabled) continue;
    while (remaining > 0 && alloc[key] < spec.max) {
      const trial: LoadoutPower = { ...alloc, [key]: alloc[key] + 1 };
      const needed = minimalCoolerPips(base, trial);
      if (needed === null) break;
      const cost = 1 + Math.max(0, needed - alloc.cooler);
      if (cost > remaining) break;
      alloc[key] += 1;
      alloc.cooler = Math.max(alloc.cooler, needed);
      remaining -= cost;
    }
  }

  if (remaining > 0 && cooler.enabled) {
    const extra = Math.min(cooler.max - alloc.cooler, remaining);
    alloc.cooler += extra;
    remaining -= extra;
  }

  return normalizePower(base, alloc);
}

/** Recalculate the recommended SCM power allocation from the current components. */
export function computeAutoPower(ship: Ship, state: LoadoutState, ctx: CalcContext): LoadoutPower {
  return computeAutoFromBase(buildPowerBase(ship, state, ctx));
}

export function defaultLoadout(ship: Ship, ctx: CalcContext): LoadoutState {
  const guns: Record<string, string> = {};
  for (const hp of ship.hardpoints) {
    const min = hp.minSize ?? hp.size;
    const max = hp.maxSize ?? hp.size;
    const stock = hp.stockGunId ? ctx.gunById.get(hp.stockGunId) : undefined;
    if (stock && stock.size >= min && stock.size <= max) {
      guns[hp.id] = stock.id;
      continue;
    }
    const compatible = gunsForRange(ctx, min, max, undefined, hp.availableTags ?? []);
    guns[hp.id] = (compatible[0] ?? gunsForRange(ctx, min, max)[0])?.id ?? "";
  }

  const racks: Record<string, RackLoadout> = {};
  for (const rack of ship.racks) {
    racks[rack.id] = defaultRackLoadout(ship, rack, ctx);
  }

  const components: Record<string, string> = {};
  for (const slot of ship.components) {
    const stock = slot.stockItemId ? ctx.componentById.get(slot.stockItemId) : undefined;
    if (stock && stock.kind === slot.kind) {
      components[slot.id] = stock.id;
      continue;
    }
    components[slot.id] = componentOptions(slot, ctx)[0]?.id ?? "";
  }

  const state: LoadoutState = {
    shipId: ship.id,
    guns,
    racks,
    components,
    power: emptyPower(),
    powerAuto: true,
    shipMode: "SCM",
    disabled: {},
  };
  state.power = computeAutoPower(ship, state, ctx);
  return state;
}

export function calcLoadout(ship: Ship, state: LoadoutState, ctx: CalcContext): LoadoutResult {
  const base = buildPowerBase(ship, state, ctx);
  const allocation = state.powerAuto ? computeAutoFromBase(base) : state.power;
  const evaluation = evaluatePower(base, allocation);
  const pips = evaluation.pips;
  const weaponFactor = evaluation.weaponFactor;
  const weaponsEnabled = base.families.weapon.enabled;

  const damage: DamageVector = { ...EMPTY_DAMAGE };
  const gunContributions: GunContribution[] = [];
  let burstDps = 0;
  let sustainedDps = 0;
  let alpha = 0;

  for (const hp of ship.hardpoints) {
    const gun = ctx.gunById.get(state.guns[hp.id] ?? "") ?? null;
    if (gun) {
      burstDps += gun.burstDps;
      sustainedDps += gun.sustainedDps;
      alpha += gun.alpha;
      for (const key of Object.keys(damage) as (keyof DamageVector)[]) damage[key] += gun.damage[key];
    }
    gunContributions.push({
      hardpointId: hp.id,
      gun,
      burstDps: (gun?.burstDps ?? 0) * weaponFactor,
      sustainedDps: (gun?.sustainedDps ?? 0) * weaponFactor,
      alpha: (gun?.alpha ?? 0) * weaponFactor,
    });
  }

  const rackContributions: RackContribution[] = [];
  let missileCount = 0;
  let missileDamage = 0;
  for (const shipRack of ship.racks) {
    const entry = state.racks[shipRack.id];
    if (!entry) continue;
    const rack = ctx.rackById.get(entry.rackId);
    const sizes = rack?.slots?.length ? rack.slots : shipRack.slots.map((s) => s.size);
    let rackDamage = 0;
    sizes.forEach((_, index) => {
      const missile = ctx.missileById.get(entry.missiles[index] ?? "");
      if (missile && weaponsEnabled) {
        missileCount += 1;
        rackDamage += missile.damageTotal;
      }
    });
    rackDamage = round1(rackDamage);
    missileDamage += rackDamage;
    rackContributions.push({
      rackId: shipRack.id,
      rackName: rack?.name ?? shipRack.stockRackName,
      count: weaponsEnabled ? sizes.length : 0,
      damage: rackDamage,
    });
  }

  let quantumSpeed = 0;
  let quantumFuelPerGm = 0;
  let quantumSpoolTime = 0;
  let quantumCooldownTime = 0;
  let radarAimMin = 0;
  let radarAimMax = 0;
  let radarIr = 0;
  let radarEm = 0;
  let radarCs = 0;
  let flight: FlightStats | null = null;
  let hasQuantum = false;
  let hasRadar = false;
  const disabled = state.disabled ?? {};
  const hasFlightSlots = ship.components.some((slot) => slot.kind === "flight");

  for (const slot of ship.components) {
    const item = ctx.componentById.get(state.components[slot.id] ?? "");
    if (!item || disabled[slot.id] === true) continue;
    switch (item.kind) {
      case "quantum":
        if (disabled.quantum === true) break;
        if (!hasQuantum) {
          hasQuantum = true;
          quantumSpeed = item.quantumSpeed;
          quantumSpoolTime = item.spoolTime;
          quantumCooldownTime = item.cooldownTime;
        }
        quantumFuelPerGm += item.fuelPerGm;
        break;
      case "radar":
        if (!hasRadar && disabled.radar !== true) {
          hasRadar = true;
          radarAimMin = item.aimMin;
          radarAimMax = item.aimMax;
          radarIr = item.sensitivityIr;
          radarEm = item.sensitivityEm;
          radarCs = item.sensitivityCs;
        }
        break;
      case "flight":
        if (!flight && item.flight && disabled.engine !== true) flight = item.flight;
        break;
      default:
        break;
    }
  }

  // Signature approximation following erkul's power-aware EM/IR model: power
  // sources are loaded by the total power draw, weapons by the weapon-pool ratio,
  // and each powered component by pips/units × its power band. Armor multiplies
  // the totals; IR additionally scales with the current cooling ratio. The
  // cross-section comes from the vehicle definition × armor CS.
  const armor = ship.armorSignals ?? { em: 1, ir: 1, cs: 1 };
  let emPrelim = 0;
  let irPrelim = 0;
  let powerLoadFraction = 0;
  if (base.total > 0) {
    const nonWeaponPips =
      pips.shield + pips.cooler + pips.radar + pips.engine + pips.lifeSupport + pips.quantum;
    powerLoadFraction = Math.min(1, (nonWeaponPips + Math.min(pips.weapon, base.weapon.rawUnits)) / base.total);
  }
  for (const slot of ship.components) {
    const item = ctx.componentById.get(state.components[slot.id] ?? "");
    if (!item || disabled[slot.id] === true) continue;
    if (item.kind === "power") {
      emPrelim += (item.emNominal || 0) * powerLoadFraction;
      continue;
    }
    const itemPips = evaluation.perSlot[slot.id] ?? 0;
    if (itemPips <= 0 || item.powerUnits <= 0) continue;
    const ratio = Math.min(1, itemPips / item.powerUnits);
    const band = powerBandModifier(item, itemPips);
    emPrelim += (item.emNominal || 0) * ratio * band;
    irPrelim += (item.irNominal || 0) * ratio * band;
  }
  for (const hp of ship.hardpoints) {
    const gun = ctx.gunById.get(state.guns[hp.id] ?? "");
    if (!gun) continue;
    emPrelim += (gun.emNominal || 0) * weaponFactor;
  }
  const signatures: SignatureResult = {
    em: round1(emPrelim * armor.em),
    ir: round1(irPrelim * evaluation.cooling.ratio * armor.ir),
    cs: {
      x: round1((ship.crossSection?.x ?? 0) * armor.cs),
      y: round1((ship.crossSection?.y ?? 0) * armor.cs),
      z: round1((ship.crossSection?.z ?? 0) * armor.cs),
    },
    armor,
    powerLoadFraction: round3(powerLoadFraction),
  };

  const families: PowerFamilyInfo[] = POWER_FAMILY_KEYS.map((key) => {
    const spec = base.families[key];
    return {
      key,
      label: spec.label,
      present: spec.present,
      active: spec.available,
      available: spec.available,
      masterOff: spec.masterOff,
      enabled: spec.enabled,
      selected: pips[key],
      min: spec.min,
      max: spec.max,
      required: spec.required,
    };
  });

  const usedPips = round3(POWER_FAMILY_KEYS.reduce((sum, key) => sum + pips[key], 0));
  const power: PowerStateResult = {
    total: base.total,
    rawTotal: base.rawTotal,
    plantCount: base.plantCount,
    parallelEfficiency: base.parallelEfficiency,
    plants: base.plants,
    used: usedPips,
    remaining: round3(base.total - usedPips),
    pips,
    families,
    weapon: {
      present: base.weapon.present,
      poolSize: base.weapon.poolSize,
      rawUnits: base.weapon.rawUnits,
      required: base.weapon.required,
      selected: pips.weapon,
      factor: weaponFactor,
    },
    perSlot: evaluation.perSlot,
    mode: base.mode,
  };

  return {
    burstDps: round1(burstDps * weaponFactor),
    sustainedDps: round1(sustainedDps * weaponFactor),
    alpha: round1(alpha * weaponFactor),
    missileCount,
    missileDamage: round1(missileDamage),
    totalAlpha: round1(alpha * weaponFactor + missileDamage),
    damage: {
      physical: round1(damage.physical * weaponFactor),
      energy: round1(damage.energy * weaponFactor),
      distortion: round1(damage.distortion * weaponFactor),
      thermal: round1(damage.thermal * weaponFactor),
      biochemical: round1(damage.biochemical * weaponFactor),
      stun: round1(damage.stun * weaponFactor),
    },
    gunContributions,
    rackContributions,
    shieldHp: evaluation.shieldHp,
    shieldRegen: evaluation.shieldRegen,
    powerOutput: base.total,
    coolingOutput: evaluation.cooling.generation,
    powerLoad: power.used,
    coolingLoad: evaluation.cooling.load,
    quantumSpeed,
    quantumRangeGm: quantumFuelPerGm > 0 ? round1(ship.quantumFuel / quantumFuelPerGm) : 0,
    quantumSpoolTime,
    quantumCooldownTime,
    radarAimMin,
    radarAimMax,
    radarAimEffective: evaluation.radarAimEffective,
    radarSensitivityIr: radarIr,
    radarSensitivityEm: radarEm,
    radarSensitivityCs: radarCs,
    flight: flight ?? (hasFlightSlots ? zeroFlight() : stockFlight(ship)),
    power,
    cooling: evaluation.cooling,
    signatures,
    weaponPowerFactor: weaponFactor,
  };
}

/** Compact scalar so two loadouts can be compared for "is this still stock?". */
export function loadoutFingerprint(state: LoadoutState): string {
  const guns = Object.keys(state.guns)
    .sort()
    .map((k) => `${k}=${state.guns[k]}`);
  const racks = Object.keys(state.racks)
    .sort()
    .map((k) => `${k}=${state.racks[k].rackId}:${state.racks[k].missiles.join(",")}`);
  const components = Object.keys(state.components)
    .sort()
    .map((k) => `${k}=${state.components[k]}`);
  const power = state.powerAuto
    ? "power=auto"
    : `power=${POWER_FAMILY_KEYS.map((key) => `${key}:${state.power[key]}`).join(",")}`;
  const disabled = Object.entries(state.disabled ?? {})
    .filter(([, value]) => value)
    .map(([key]) => key)
    .sort()
    .join(",");
  return [
    guns.join("|"),
    racks.join("|"),
    components.join("|"),
    power,
    `mode=${state.shipMode ?? "SCM"}`,
    `off=${disabled}`,
  ].join("||");
}

export { round1, round3 };
