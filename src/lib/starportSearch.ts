import type { Datasets } from "../types";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";

export interface StarportSearchResults {
  total: number;
  ships: Datasets["ships"];
  items: Datasets["uexItems"];
  commodities: Datasets["commodities"];
  blueprints: Datasets["blueprints"];
  missions: Datasets["missions"];
}

/**
 * Shared full-library search used by the `/search` page and the Windows
 * global-search overlay. Keeps the original matching fields so both surfaces
 * return the same results.
 */
export function searchStarport(data: Datasets, rawQuery: string): StarportSearchResults | null {
  const q = normalizeChineseQuery(rawQuery.trim()).toLowerCase();
  if (!q) return null;

  const ships = data.ships.filter((s) =>
    `${s.name} ${s.gameName} ${s.manufacturer} ${s.manufacturerZh} ${s.roleZh} ${s.careerZh} ${s.sizeLabel} ${gameZh(s.name)} ${gameZh(s.gameName)} ${gameZh(s.manufacturer)} ${gameZh(s.role)} ${gameZh(s.career)}`
      .toLowerCase()
      .includes(q),
  );
  const items = data.uexItems.filter((it) =>
    `${it.name} ${it.company} ${it.category} ${it.categoryZh} ${it.sectionZh} ${it.size} ${gameZh(it.name)} ${gameZh(it.company)}`
      .toLowerCase()
      .includes(q),
  );
  const commodities = data.commodities.filter((c) =>
    `${c.name} ${c.code} ${c.kind} ${c.slug} ${gameZh(c.name)}`.toLowerCase().includes(q),
  );
  const blueprints = data.blueprints.filter((b) =>
    `${b.name} ${b.typeLabel} ${b.type} ${b.key} ${b.ingredients.map((i) => i.name).join(" ")} ${gameZh(b.name)} ${b.ingredients.map((i) => gameZh(i.name)).join(" ")}`
      .toLowerCase()
      .includes(q),
  );
  const missions = data.missions.filter((m) =>
    `${m.title} ${m.giver} ${m.faction} ${m.rewardScope} ${m.systems.join(" ")} ${m.description} ${gameZh(m.title)} ${gameZh(m.description)} ${gameZh(m.giver)} ${gameZh(m.faction)} ${gameZh(m.rewardScope)} ${m.systems.map((s) => gameZh(s)).join(" ")}`
      .toLowerCase()
      .includes(q),
  );

  return {
    total: ships.length + items.length + commodities.length + blueprints.length + missions.length,
    ships,
    items,
    commodities,
    blueprints,
    missions,
  };
}
