import type {
  BlueprintCraftGroup,
  BlueprintCraftModifier,
  BlueprintCraftProperty,
  BlueprintCraftRecipe,
} from "../types";

export const QUALITY_NEUTRAL = 500;
export const QUALITY_MAX = 1000;

/** Chinese labels for the 24 crafting property keys exposed by the game data. */
export const CRAFT_PROPERTY_LABELS: Record<string, string> = {
  armor_damagemitigation: "伤害减免",
  armor_temperaturemax: "最高温度",
  armor_temperaturemin: "最低温度",
  armor_radiationdissipation: "辐射散热",
  weapon_damage: "武器伤害",
  weapon_firerate: "射速",
  weapon_dps: "衍生 DPS",
  weapon_recoil_smoothness: "后坐力平滑度",
  weapon_recoil_handling: "后坐力控制",
  weapon_recoil_kick: "枪口上跳",
  health_maxhealth: "耐久",
  itemresource_coolantgeneration: "冷却速率",
  itemresource_powergeneration: "电力输出段数",
  shield_maxhealth: "护盾上限",
  radar_minaimassistdistance: "最小辅助瞄准距离",
  radar_maxaimassistdistance: "最大辅助瞄准距离",
  quantum_speed: "量子速度",
  quantum_fuelrequirement: "量子燃料消耗",
  weapon_tractor_fullstrengthdist: "牵引满力距离",
  weapon_tractor_maxdist: "牵引最大距离",
  weapon_tractor_force: "牵引力",
  weapon_tractor_maxvolume: "最大牵引体积",
  weapon_hullscraping_radius: "船体刮削半径",
  weapon_hullscraping_speed: "船体刮削速度",
  weapon_hullscraping_efficiency: "船体刮削效率",
};

export const CRAFT_PROPERTY_UNITS: Record<string, string> = {
  weapon_firerate: "RPM",
  weapon_dps: "DPS",
  weapon_recoil_smoothness: "%",
  weapon_recoil_handling: "%",
  weapon_recoil_kick: "%",
  health_maxhealth: "HP",
  shield_maxhealth: "HP",
  radar_minaimassistdistance: "m",
  radar_maxaimassistdistance: "m",
  armor_temperaturemax: "°C",
  armor_temperaturemin: "°C",
  quantum_speed: "Mm/s",
};

const DERIVED_DPS_FROM = ["weapon_damage", "weapon_firerate"] as const;

export function groupQualityMin(group: BlueprintCraftGroup): number {
  return Math.min(QUALITY_MAX, Math.max(0, group.material.minQuality || 0));
}

export function initialGroupQualities(recipe: BlueprintCraftRecipe): Record<string, number> {
  return Object.fromEntries(
    (recipe.groups ?? []).map((group) => [group.key, Math.min(QUALITY_MAX, Math.max(QUALITY_NEUTRAL, groupQualityMin(group)))]),
  );
}

export function maxThreshold(recipe: BlueprintCraftRecipe): number {
  return (recipe.groups ?? []).reduce((max, group) => Math.max(max, groupQualityMin(group)), 0);
}

export function uniformGroupQualities(recipe: BlueprintCraftRecipe, requested: number): Record<string, number> {
  const value = Math.max(0, Math.min(QUALITY_MAX, Math.round(requested)));
  return Object.fromEntries(
    (recipe.groups ?? []).map((group) => [group.key, Math.min(QUALITY_MAX, Math.max(groupQualityMin(group), value))]),
  );
}

function rawModifier(modifier: BlueprintCraftModifier, quality: number): number {
  const value = Math.max(0, Math.min(QUALITY_MAX, quality));
  if (modifier.segments.length > 0) {
    const segment =
      modifier.segments.find(([min, max]) => value >= min && value <= max) ??
      (value < modifier.segments[0][0] ? modifier.segments[0] : modifier.segments[modifier.segments.length - 1]);
    const [min, max, start, end] = segment;
    const span = max - min;
    const t = span <= 0 ? 0 : (Math.max(min, Math.min(max, value)) - min) / span;
    return start + (end - start) * t;
  }
  const [min, max] = modifier.qualityRange;
  if (modifier.atMin === null || modifier.atMax === null) return 1;
  const span = max - min;
  const t = span <= 0 ? 0 : (Math.max(min, Math.min(max, value)) - min) / span;
  return modifier.atMin + (modifier.atMax - modifier.atMin) * t;
}

/**
 * Interpolate one quality ramp at an input quality of 0..1000.
 *
 * The game's baseline is quality 500. A small number of API ramps are slightly
 * asymmetric around that point (the catalogue figures are still the quality-500
 * figures), so we normalise every ramp to 1.0 at Q500. This keeps "500 = neutral"
 * consistent and matches the community data notes.
 */
export function evaluateModifier(modifier: BlueprintCraftModifier, quality: number): number {
  if (modifier.type === "linear_integer_additive") return 1;
  const raw = rawModifier(modifier, quality);
  const baseline = rawModifier(modifier, QUALITY_NEUTRAL);
  if (!Number.isFinite(baseline) || Math.abs(baseline) < 1e-9) return raw;
  return raw / baseline;
}

export function craftPropertyLabel(property: BlueprintCraftProperty | string, fallback?: string): string {
  const key = typeof property === "string" ? property : property.key;
  return CRAFT_PROPERTY_LABELS[key] ?? fallback ?? (typeof property === "string" ? property : property.label) ?? key;
}

function modifierFactor(modifiers: BlueprintCraftModifier[], quality: number): number {
  return modifiers.reduce((factor, modifier) => factor * evaluateModifier(modifier, quality), 1);
}

function modifiersFor(recipe: BlueprintCraftRecipe, key: string): BlueprintCraftModifier[] {
  return (recipe.groups ?? []).flatMap((group) => group.modifiers.filter((modifier) => modifier.key === key));
}

export interface CraftStatValue {
  key: string;
  label: string;
  better: "higher" | "lower" | "neutral";
  /** Product of the linear quality ramps affecting this property (500 = 1.0). */
  factor: number;
  factorMin: number;
  factorMax: number;
  additiveOnly: boolean;
  base: number | null;
  result: number | null;
  unit: string;
}

export interface CraftEvaluation {
  /** Amount-weighted average of the per-slot qualities, as a planning estimate. */
  weightedQuality: number;
  qualityMin: number;
  qualityMax: number;
  stats: CraftStatValue[];
}

function factorAt(recipe: BlueprintCraftRecipe, key: string, qualities: Record<string, number>): number {
  return (recipe.groups ?? []).reduce((factor, group) => {
    const mods = group.modifiers.filter((modifier) => modifier.key === key && modifier.type !== "linear_integer_additive");
    if (mods.length === 0) return factor;
    const quality = qualities[group.key] ?? initialGroupQualities(recipe)[group.key] ?? QUALITY_NEUTRAL;
    return factor * modifierFactor(mods, quality);
  }, 1);
}

function factorRange(recipe: BlueprintCraftRecipe, key: string): { min: number; max: number } {
  let min = 1;
  let max = 1;
  for (const group of recipe.groups ?? []) {
    const mods = group.modifiers.filter((modifier) => modifier.key === key && modifier.type !== "linear_integer_additive");
    if (mods.length === 0) continue;
    const lo = groupQualityMin(group);
    min *= modifierFactor(mods, lo);
    max *= modifierFactor(mods, QUALITY_MAX);
  }
  return { min, max };
}

export function evaluateCraft(recipe: BlueprintCraftRecipe, qualities: Record<string, number>): CraftEvaluation {
  const groups = recipe.groups ?? [];
  const stats: CraftStatValue[] = [];
  const withModifiers = recipe.properties ?? [];
  const base = recipe.base ?? {};

  const addStat = (key: string, label: string, better: CraftStatValue["better"], factor: number, min: number, max: number) => {
    const baseValue = typeof base[key] === "number" ? base[key] : null;
    const unit = CRAFT_PROPERTY_UNITS[key] ?? "";
    stats.push({
      key,
      label,
      better,
      factor,
      factorMin: min,
      factorMax: max,
      additiveOnly: false,
      base: baseValue,
      result: baseValue === null ? null : baseValue * factor,
      unit,
    });
  };

  for (const property of withModifiers) {
    const label = craftPropertyLabel(property);
    const mods = modifiersFor(recipe, property.key);
    const additiveOnly = mods.length > 0 && mods.every((modifier) => modifier.type === "linear_integer_additive");
    if (additiveOnly) {
      const range = factorRange(recipe, property.key);
      // Additive ramps (power pips) do not expose numeric amounts in the Wiki API.
      // Keep the property visible rather than silently dropping it.
      const baseValue = typeof base[property.key] === "number" ? base[property.key] : null;
      stats.push({
        key: property.key,
        label,
        better: property.better,
        factor: 1,
        factorMin: range.min,
        factorMax: range.max,
        additiveOnly: true,
        base: baseValue,
        result: null,
        unit: "",
      });
      continue;
    }
    const factor = factorAt(recipe, property.key, qualities);
    const range = factorRange(recipe, property.key);
    addStat(property.key, label, property.better, factor, range.min, range.max);
  }

  // Derived DPS follows the weapon damage ramp multiplied by the fire-rate ramp.
  // It is the figure players compare loadouts with, not a separate quality stat.
  const hasDerivedRamp = (recipe.groups ?? []).some((group) =>
    group.modifiers.some((modifier) => DERIVED_DPS_FROM.includes(modifier.key as (typeof DERIVED_DPS_FROM)[number])),
  );
  if (typeof base.weapon_dps === "number" && hasDerivedRamp) {
    const damageKeys = DERIVED_DPS_FROM.map((key) => factorAt(recipe, key, qualities));
    const factor = damageKeys.reduce((product, value) => product * value, 1);
    const ranges = DERIVED_DPS_FROM.map((key) => factorRange(recipe, key));
    const min = ranges.reduce((product, value) => product * value.min, 1);
    const max = ranges.reduce((product, value) => product * value.max, 1);
    addStat("weapon_dps", "衍生 DPS", "higher", factor, min, max);
  }

  let weightedQuality = QUALITY_NEUTRAL;
  if (groups.length > 0) {
    let weightSum = 0;
    let qualitySum = 0;
    for (const group of groups) {
      const amount = Math.max(0.0001, group.material.scu ?? group.material.qty ?? 1);
      const quality = qualities[group.key] ?? initialGroupQualities(recipe)[group.key] ?? QUALITY_NEUTRAL;
      weightSum += amount;
      qualitySum += quality * amount;
    }
    weightedQuality = weightSum > 0 ? qualitySum / weightSum : QUALITY_NEUTRAL;
  }

  const slotValues = groups.map((group) => qualities[group.key] ?? QUALITY_NEUTRAL);
  return {
    weightedQuality,
    qualityMin: slotValues.length > 0 ? Math.min(...slotValues) : QUALITY_NEUTRAL,
    qualityMax: slotValues.length > 0 ? Math.max(...slotValues) : QUALITY_NEUTRAL,
    stats,
  };
}

/** True when a factor is an improvement for the property's direction. */
export function qualityDirection(better: CraftStatValue["better"], factor: number): "up" | "down" | "neutral" {
  if (Math.abs(factor - 1) < 0.0005 || better === "neutral") return "neutral";
  if (better === "lower") return factor < 1 ? "up" : "down";
  return factor > 1 ? "up" : "down";
}
