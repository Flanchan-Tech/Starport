import type { Ship, WikeloKind } from "../types";

const WIKELO_COLOR_NAMES = new Set(["ATLS Cool Metal Color", "ATLS Snowland Color", "ATLS Orange Line"]);

/**
 * Wikelo Special vehicles (including IKTI and ATLS color exchanges) belong in
 * the dedicated Wikelo codex, not the standard ship encyclopedia.
 */
export function isWikeloShip(ship: Pick<Ship, "name">): boolean {
  return /wikelo/i.test(ship.name) || /\bIKTI\b/.test(ship.name) || WIKELO_COLOR_NAMES.has(ship.name);
}

export const WIKELO_KIND_LABELS: Record<WikeloKind, string> = {
  ship: "飞船",
  vehicle: "地面载具",
  weapon: "武器",
  armor: "护甲",
  gear: "装备",
  currency: "恩惠 / 货币",
};
