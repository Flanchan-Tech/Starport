import type { TradeCommodity, TradeData, TradeEdge, TradeTerminal } from "../types";

export interface TradeParams {
  cargo: number;
  budget: number;
  maxStops: number;
  roundTrip: boolean;
  startSystem: string;
  safeOnly: boolean;
  autoLoadOnly: boolean;
  ignoreStock: boolean;
}

export interface TradeRouteLeg {
  edge: TradeEdge;
  from: TradeTerminal;
  to: TradeTerminal;
  commodity: TradeCommodity;
  units: number;
  profit: number;
  margin: number;
}

export interface TradeRoutePlan {
  key: string;
  legs: TradeRouteLeg[];
  profit: number;
  distance: number;
  profitPerGm: number;
  roundTrip: boolean;
  cargo: number;
  startSystem: string;
  maxStops: number;
}

interface TradeIndex {
  terminals: Map<number, TradeTerminal>;
  commodities: Map<number, TradeCommodity>;
  byFrom: Map<number, TradeEdge[]>;
  byPair: Map<string, TradeEdge[]>;
}

const indexCache = new WeakMap<TradeData, TradeIndex>();

function getIndex(data: TradeData): TradeIndex {
  const cached = indexCache.get(data);
  if (cached) return cached;
  const terminals = new Map(data.terminals.map((t) => [t.i, t]));
  const commodities = new Map(data.commodities.map((c) => [c.i, c]));
  const byFrom = new Map<number, TradeEdge[]>();
  const byPair = new Map<string, TradeEdge[]>();
  for (const edge of data.routes) {
    const list = byFrom.get(edge.f);
    if (list) list.push(edge);
    else byFrom.set(edge.f, [edge]);
    const key = pairKey(edge.f, edge.t);
    const pair = byPair.get(key);
    if (pair) pair.push(edge);
    else byPair.set(key, [edge]);
  }
  const index = { terminals, commodities, byFrom, byPair };
  indexCache.set(data, index);
  return index;
}

function pairKey(from: number, to: number): string {
  return `${from}|${to}`;
}

/**
 * The UEX route feed is a set of common single-hop routes. Multi-stop plans are
 * searched locally with a bounded beam over the best outgoing edges, reusing
 * the community-reported stock/demand at each terminal.
 */
export function planTradeRoutes(data: TradeData, params: TradeParams, limit = 24): TradeRoutePlan[] {
  const cargo = Math.max(1, Math.floor(params.cargo));
  const budget = params.budget > 0 ? params.budget : Number.POSITIVE_INFINITY;
  const maxStops = Math.max(2, Math.min(3, Math.floor(params.maxStops)));
  const index = getIndex(data);
  const { terminals, commodities } = index;

  const eligibleEdges: TradeEdge[] = [];
  for (const edge of data.routes) {
    const from = terminals.get(edge.f);
    const to = terminals.get(edge.t);
    if (!from || !to) continue;
    if (params.safeOnly && (!from.safe || !to.safe)) continue;
    if (params.autoLoadOnly && (!from.auto || !to.auto)) continue;
    if (edge.s <= edge.b) continue;
    eligibleEdges.push(edge);
  }

  const unitsFor = (edge: TradeEdge, cash: number): number => {
    let units = cargo;
    if (!params.ignoreStock) units = Math.min(units, edge.q, edge.d);
    if (budget !== Number.POSITIVE_INFINITY) units = Math.min(units, Math.floor(cash / edge.b));
    return Math.max(0, Math.floor(units));
  };

  const score = (edge: TradeEdge): number => {
    const units = unitsFor(edge, budget);
    return units > 0 ? (edge.s - edge.b) * units : 0;
  };

  const byFrom = new Map<number, TradeEdge[]>();
  const byPair = new Map<string, TradeEdge[]>();
  for (const edge of eligibleEdges) {
    const list = byFrom.get(edge.f);
    if (list) list.push(edge);
    else byFrom.set(edge.f, [edge]);
    const key = pairKey(edge.f, edge.t);
    const pair = byPair.get(key);
    if (pair) pair.push(edge);
    else byPair.set(key, [edge]);
  }
  for (const list of byFrom.values()) list.sort((a, b) => score(b) - score(a) || a.g - b.g);
  for (const list of byPair.values()) list.sort((a, b) => score(b) - score(a) || a.g - b.g);

  const topOut = (from: number, count: number): TradeEdge[] => byFrom.get(from)?.slice(0, count) ?? [];
  const topReturn = (from: number, to: number, count: number): TradeEdge[] =>
    byPair.get(pairKey(from, to))?.slice(0, count) ?? [];

  const top: TradeRoutePlan[] = [];
  const routeKeys = new Set<string>();
  const push = (plan: TradeRoutePlan) => {
    if (plan.profit <= 0 || routeKeys.has(plan.key)) return;
    const last = top[top.length - 1];
    if (top.length >= limit && last && plan.profit < last.profit) return;
    routeKeys.add(plan.key);
    let position = top.length;
    while (position > 0 && top[position - 1].profit < plan.profit) position -= 1;
    top.splice(position, 0, plan);
    if (top.length > limit) {
      const removed = top.pop();
      if (removed) routeKeys.delete(removed.key);
    }
  };

  const simulate = (edges: TradeEdge[]): TradeRoutePlan | null => {
    let cash = budget;
    let profit = 0;
    let distance = 0;
    const legs: TradeRouteLeg[] = [];
    for (const edge of edges) {
      const units = unitsFor(edge, cash);
      if (units <= 0) return null;
      const cost = units * edge.b;
      const revenue = units * edge.s;
      if (budget !== Number.POSITIVE_INFINITY) cash = cash - cost + revenue;
      const from = terminals.get(edge.f);
      const to = terminals.get(edge.t);
      const commodity = commodities.get(edge.c);
      if (!from || !to || !commodity) return null;
      const legProfit = revenue - cost;
      profit += legProfit;
      distance += edge.g;
      legs.push({ edge, from, to, commodity, units, profit: legProfit, margin: edge.s - edge.b });
    }
    if (profit <= 0) return null;
    return {
      key: edges.map((edge) => `${edge.c}:${edge.f}:${edge.t}`).join("|"),
      legs,
      profit,
      distance,
      profitPerGm: distance > 0 ? profit / distance : 0,
      roundTrip: params.roundTrip,
      cargo,
      startSystem: params.startSystem,
      maxStops,
    };
  };

  const startTerminals = data.terminals.filter((terminal) => {
    if (params.startSystem !== "ALL" && terminal.sys !== params.startSystem) return false;
    if (params.safeOnly && !terminal.safe) return false;
    if (params.autoLoadOnly && !terminal.auto) return false;
    return byFrom.has(terminal.i);
  });

  // Use different beam widths for the first and subsequent hops; the candidate
  // count stays modest even with all 112 terminals and three hops enabled.
  const START_BEAM = 16;
  const MID_BEAM = 12;
  const TAIL_BEAM = 10;
  const RETURN_BEAM = 4;

  for (const start of startTerminals) {
    const firstEdges = topOut(start.i, START_BEAM);
    if (firstEdges.length === 0) continue;

    if (params.roundTrip) {
      for (const first of firstEdges) {
        const a = first.t;
        if (a === start.i) continue;
        for (const last of topReturn(a, start.i, RETURN_BEAM)) {
          const plan = simulate([first, last]);
          if (plan) push(plan);
        }
        if (maxStops < 3) continue;
        for (const middle of topOut(a, MID_BEAM)) {
          const b = middle.t;
          if (b === start.i || b === a) continue;
          for (const last of topReturn(b, start.i, RETURN_BEAM)) {
            const plan = simulate([first, middle, last]);
            if (plan) push(plan);
          }
        }
      }
      continue;
    }

    for (const first of firstEdges) {
      const a = first.t;
      if (a === start.i) continue;
      for (const second of topOut(a, MID_BEAM)) {
        const b = second.t;
        if (b === start.i || b === a) continue;
        const plan2 = simulate([first, second]);
        if (plan2) push(plan2);
        if (maxStops < 3) continue;
        for (const third of topOut(b, TAIL_BEAM)) {
          const c = third.t;
          if (c === start.i || c === a || c === b) continue;
          const plan3 = simulate([first, second, third]);
          if (plan3) push(plan3);
        }
      }
    }
  }

  return top;
}

export function tradeTerminalLabel(terminal: TradeTerminal): string {
  return terminal.l || terminal.n;
}

export function maxTradeCargo(data: TradeData): number {
  return data.meta.routeCount > 0 ? 696 : 0;
}
