import type { MiningData, MiningGadget, MiningLaser, MiningModule } from "../types";

export interface MiningTarget {
  mass: number;
  resistance: number;
  instability: number;
  distance: number;
}

export interface MiningConfig {
  laserId: number;
  moduleIds: number[];
  gadgetId: number | null;
}

export interface MiningResult {
  laser: MiningLaser;
  modules: MiningModule[];
  gadget: MiningGadget | null;
  target: MiningTarget;
  /** Laser max power after module/gadget power modifiers, before rock resistance. */
  basePower: number;
  effectivePower: number;
  threshold: number;
  maxMass: number;
  resistance: number;
  instability: number;
  window: number;
  /** Product of all resistance modifiers (used for the breakability chart). */
  resistanceMultiplier: number;
  rangeOk: boolean;
  feasible: boolean;
  ratio: number;
  cost: number;
  costKnown: boolean;
}

export type MiningSort = "balanced" | "max" | "cost";

export interface MiningSolverOptions {
  allowActive: boolean;
  allowGadget: boolean;
  sort: MiningSort;
}

export const MINING_PRESETS = [
  { label: "8k / 20%", mass: 8000, resistance: 20 },
  { label: "15k / 35%", mass: 15000, resistance: 35 },
  { label: "28k / 50%", mass: 28000, resistance: 50 },
  { label: "45k / 60%", mass: 45000, resistance: 60 },
];

export const DEFAULT_MINING_TARGET: MiningTarget = {
  mass: 15000,
  resistance: 35,
  instability: 30,
  distance: 30,
};

function product(values: number[]): number {
  return values.reduce((total, value) => total * value, 1);
}

function modulesFor(data: MiningData, ids: number[]): MiningModule[] {
  const modules: MiningModule[] = [];
  for (const id of ids) {
    const found = data.modules.find((module) => module.id === id);
    if (found) modules.push(found);
  }
  return modules;
}

function resultFromParts(
  laser: MiningLaser,
  modules: MiningModule[],
  gadget: MiningGadget | null,
  target: MiningTarget,
): MiningResult {
  const powerMultipliers = [
    ...modules.map((module) => 1 + module.powerModifier),
    ...(gadget ? [1 + gadget.powerModifier] : []),
  ];
  const powerMultiplier = product(powerMultipliers);
  const basePower = laser.power * powerMultiplier;
  const resistanceMultiplier = product([
    1 + (laser.mods.resistance ?? 0) / 100,
    ...modules.map((module) => 1 + (module.mods.resistance ?? 0) / 100),
    ...(gadget ? [1 + (gadget.mods.resistance ?? 0) / 100] : []),
  ]);
  const resistance = Math.max(0, Math.min(0.99, (target.resistance / 100) * resistanceMultiplier));
  const effectivePower = Math.max(0, basePower * (1 - resistance));
  const threshold = 0.2 * Math.max(0, target.mass);
  const instability = Math.max(
    0,
    target.instability *
      product([
        1 + (laser.mods.laser_instability ?? 0) / 100,
        ...modules.map((module) => 1 + (module.mods.laser_instability ?? 0) / 100),
        ...(gadget ? [1 + (gadget.mods.laser_instability ?? 0) / 100] : []),
      ]),
  );
  const window = product([
    1 + (laser.mods.optimal_charge_window_size ?? 0) / 100,
    ...modules.map((module) => 1 + (module.mods.optimal_charge_window_size ?? 0) / 100),
    ...(gadget ? [1 + (gadget.mods.optimal_charge_window_size ?? 0) / 100] : []),
  ]);
  const prices = [laser, ...modules, ...(gadget ? [gadget] : [])].map((item) => item.price);
  const costKnown = prices.every((price) => price !== null);
  const cost = prices.reduce<number>((sum, price) => sum + (price ?? 0), 0);
  const rangeOk = target.distance <= laser.maxRange;
  const maxMass = 5 * effectivePower;
  const ratio = threshold > 0 ? effectivePower / threshold : 0;
  return {
    laser,
    modules,
    gadget,
    target,
    basePower,
    effectivePower,
    threshold,
    maxMass,
    resistance,
    instability,
    window,
    resistanceMultiplier,
    rangeOk,
    feasible: rangeOk && threshold > 0 && effectivePower >= threshold - 1e-6,
    ratio,
    cost,
    costKnown,
  };
}

export function calcMining(data: MiningData, config: MiningConfig, target: MiningTarget): MiningResult | null {
  const laser = data.lasers.find((item) => item.id === config.laserId);
  if (!laser) return null;
  const modules = modulesFor(data, config.moduleIds.slice(0, laser.slots));
  const gadget = config.gadgetId === null ? null : data.gadgets.find((item) => item.id === config.gadgetId) ?? null;
  return resultFromParts(laser, modules, gadget, target);
}

export function miningMaxMassAtResistance(result: MiningResult, resistancePercent: number): number {
  const resistance = Math.max(0, Math.min(0.99, (resistancePercent / 100) * result.resistanceMultiplier));
  return Math.max(0, 5 * result.basePower * (1 - resistance));
}

function combosFor(data: MiningData, allowActive: boolean): MiningModule[][] {
  const modules = data.modules.filter((module) => allowActive || !module.active);
  const maxSlots = Math.max(0, ...data.lasers.map((laser) => laser.slots));
  const combos: MiningModule[][] = [];
  const chosen: MiningModule[] = [];
  const walk = (start: number) => {
    combos.push([...chosen]);
    if (chosen.length >= maxSlots) return;
    for (let index = start; index < modules.length; index += 1) {
      chosen.push(modules[index]);
      walk(index);
      chosen.pop();
    }
  };
  walk(0);
  return combos;
}

function costKey(result: MiningResult): number {
  return result.costKnown ? result.cost : Number.POSITIVE_INFINITY;
}

function compareMining(a: MiningResult, b: MiningResult, sort: MiningSort, target: MiningTarget): number {
  if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
  if (sort === "max") {
    return b.maxMass - a.maxMass || costKey(a) - costKey(b) || b.window - a.window;
  }
  if (sort === "cost") {
    return costKey(a) - costKey(b) || b.maxMass - a.maxMass;
  }
  const score = (result: MiningResult): number => {
    const ratio = target.mass > 0 ? Math.min(result.maxMass / target.mass, 1.15) : 0;
    const costPenalty = Number.isFinite(costKey(result)) ? Math.log10(Math.max(1, costKey(result))) : 12;
    return ratio * 100 + result.window * 20 - costPenalty * 2;
  };
  return score(b) - score(a) || b.maxMass - a.maxMass || costKey(a) - costKey(b);
}

/** Enumerate a single head, its module slots and one optional gadget. */
export function solveMining(
  data: MiningData,
  target: MiningTarget,
  options: MiningSolverOptions,
  limit = 40,
): MiningResult[] {
  const combos = combosFor(data, options.allowActive);
  const gadgets: (MiningGadget | null)[] = [null, ...(options.allowGadget ? data.gadgets : [])];
  const top: MiningResult[] = [];
  const better = (candidate: MiningResult, current: MiningResult): boolean =>
    compareMining(candidate, current, options.sort, target) < 0;

  for (const laser of data.lasers) {
    for (const modules of combos) {
      if (modules.length > laser.slots) continue;
      for (const gadget of gadgets) {
        const candidate = resultFromParts(laser, modules, gadget, target);
        const last = top[top.length - 1];
        if (top.length >= limit && last && !better(candidate, last)) continue;
        let position = top.length;
        while (position > 0 && better(candidate, top[position - 1])) position -= 1;
        top.splice(position, 0, candidate);
        if (top.length > limit) top.pop();
      }
    }
  }
  return top;
}

export function miningConfigKey(config: MiningConfig): string {
  return `${config.laserId}:${config.moduleIds.join(",")}:${config.gadgetId ?? "none"}`;
}
