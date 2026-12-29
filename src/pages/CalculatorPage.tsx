import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BatteryCharging,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Download,
  FilePen,
  FolderOpen,
  Gauge,
  Info,
  Minus,
  Plus,
  Power,
  Radar,
  Rocket,
  RotateCcw,
  Save,
  Search,
  Settings,
  Share2,
  Shield,
  ShoppingCart,
  Snowflake,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useData, useDataIndex } from "../data";
import { gameZh, normalizeChineseQuery } from "../i18n/gameZh";
import { useLoadouts } from "../lib/store";
import { copyText } from "../lib/clipboard";
import { decodeLoadoutShare, encodeLoadoutShare, sharePayloadToSaved } from "../lib/loadoutShare";
import { useToast } from "../context/ToastContext";
import { TopBar } from "../components/TopBar";
import { BottomSheet } from "../components/BottomSheet";
import { PageIntro, Tag } from "../components/Ui";
import { ShipImage } from "../components/ShipImage";
import {
  buildGunPerSize,
  calcLoadout,
  componentOptions,
  computeAutoPower,
  defaultLoadout,
  defaultMissilesForRack,
  effectiveCooling,
  effectiveRadarAim,
  effectiveShieldRegen,
  emptyPower,
  gunsForRange,
  isComponentCompatible,
  isGunCompatible,
  isRackCompatible,
  loadoutFingerprint,
  missilesForSlot,
  POWER_FAMILY_KEYS,
  powerFamilyForKind,
  rackOptions,
  type CalcContext,
  type LoadoutState,
  type PowerFamilyInfo,
  type RackLoadout,
} from "../lib/calc";
import { classNames, fmtCompact, fmtInt, fmtNum, fmtQuantumSpeed } from "../lib/format";
import type { ComponentItem, ComponentKind, Gun, LoadoutPower, SavedLoadout, Ship, ShipComponentSlot } from "../types";

type GunFilter = "all" | "physical" | "energy" | "distortion";

interface ShoppingItem {
  id: string;
  name: string;
  group: "武器" | "导弹" | "部件";
  detail: string;
  qty: number;
}

const GUN_FILTERS: { id: GunFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "physical", label: "实弹" },
  { id: "energy", label: "能量" },
  { id: "distortion", label: "畸变" },
];

const COMPONENT_META: Record<ComponentKind, { title: string; kicker: string; badge: string; jump: string; sectionKey: string }> = {
  shield: { title: "护盾发生器", kicker: "SHIELDS", badge: "盾", jump: "护盾", sectionKey: "shields" },
  power: { title: "动力装置", kicker: "POWER PLANT", badge: "电", jump: "动力", sectionKey: "power" },
  cooler: { title: "冷却器", kicker: "COOLERS", badge: "冷", jump: "冷却", sectionKey: "coolers" },
  quantum: { title: "量子引擎", kicker: "QUANTUM DRIVE", badge: "跃", jump: "量子", sectionKey: "quantum" },
  radar: { title: "雷达", kicker: "RADAR", badge: "雷", jump: "雷达", sectionKey: "radar" },
  flight: { title: "飞控", kicker: "FLIGHT BLADE", badge: "控", jump: "飞控", sectionKey: "flight" },
  life: { title: "生命维持", kicker: "LIFE SUPPORT", badge: "生", jump: "生命维持", sectionKey: "life" },
};

const COMPONENT_CLASS_ZH: Record<string, string> = {
  Civilian: "民用",
  Military: "军用",
  Stealth: "隐身",
  Competition: "竞速",
  Industrial: "工业",
  None: "通用",
};

const COMPONENT_KINDS: ComponentKind[] = ["shield", "power", "cooler", "quantum", "radar"];

function gunCategory(gun: Gun): GunFilter {
  if (gun.damage.physical > 0) return "physical";
  if (gun.damage.distortion > 0) return "distortion";
  if (gun.damage.energy > 0) return "energy";
  return "all";
}

function compClassZh(itemClass: string): string {
  return COMPONENT_CLASS_ZH[itemClass] ?? itemClass ?? "通用";
}

/** Flight blades carry a ship name plus a mode suffix; show the mode in the compact loadout row. */
function flightModeLabel(item: ComponentItem): string {
  const cls = item.className.toUpperCase();
  if (cls.endsWith("_HND")) return "HND · 高机动飞行叶片";
  if (cls.endsWith("_SPD")) return "SPD · 高速飞行叶片";
  if (cls.includes("HIGH_AGILITY")) return "STD · 高机动标准叶片";
  return "STD · 标准飞行叶片";
}

function componentDisplayName(item: ComponentItem): string {
  return item.kind === "flight" ? flightModeLabel(item) : item.name;
}

function componentTypeLabel(item: ComponentItem): string {
  return item.kind === "flight" ? "飞控" : compClassZh(item.itemClass);
}

function sizeRangeLabel(min: number, max: number): string {
  return min === max ? `S${max}` : `S${min}–S${max}`;
}

function formatSlotSizes(sizes: number[]): string {
  const counts = new Map<number, number>();
  for (const size of sizes) counts.set(size, (counts.get(size) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([size, count]) => `${count} × S${size}`)
    .join(" + ");
}

/** Primary sortable/displayed number for a component. */
function componentScore(item: ComponentItem): number {
  switch (item.kind) {
    case "shield":
      return item.shieldHp;
    case "power":
      return item.powerOutput;
    case "cooler":
      return item.coolantOutput;
    case "quantum":
      return item.quantumSpeed;
    case "radar":
      return item.aimMax;
    case "flight":
      return item.flight?.scmSpeed ?? 0;
    default:
      return 0;
  }
}

function componentPrimary(item: ComponentItem): { text: string; unit: string; value: number } {
  switch (item.kind) {
    case "shield":
      return { text: fmtInt(item.shieldHp), unit: "护盾 HP", value: item.shieldHp };
    case "power":
      return { text: fmtInt(item.powerOutput), unit: "供电段", value: item.powerOutput };
    case "cooler":
      return { text: fmtInt(item.coolantOutput), unit: "制冷量", value: item.coolantOutput };
    case "quantum":
      return { text: fmtQuantumSpeed(item.quantumSpeed), unit: "跃迁速度", value: item.quantumSpeed };
    case "radar":
      return { text: fmtInt(item.aimMax), unit: "m 辅助瞄准", value: item.aimMax };
    case "flight":
      return { text: fmtInt(item.flight?.scmSpeed ?? 0), unit: "SCM m/s", value: item.flight?.scmSpeed ?? 0 };
    default:
      return { text: "—", unit: "", value: 0 };
  }
}

/** Primary figure shown on a component row, using the current power pips for shield/cooler/radar. */
function componentLivePrimary(item: ComponentItem, pips: number): { text: string; unit: string; value: number } {
  if (item.kind === "shield") {
    const value = effectiveShieldRegen(item, pips);
    return { text: pips > 0 ? fmtInt(value) : "—", unit: pips > 0 ? "有效回盾/s" : "未供电", value };
  }
  if (item.kind === "cooler") {
    const value = effectiveCooling(item, pips);
    return { text: pips > 0 ? fmtNum(value, 1) : "—", unit: pips > 0 ? "有效制冷" : "未供电", value };
  }
  if (item.kind === "radar") {
    const value = effectiveRadarAim(item, pips);
    return { text: pips > 0 ? fmtInt(value) : "—", unit: pips > 0 ? "m 辅助瞄准" : "未供电", value };
  }
  return componentPrimary(item);
}

const POWER_FAMILY_BADGE: Record<PowerFamilyInfo["key"], string> = {
  weapon: "武",
  shield: "盾",
  cooler: "冷",
  radar: "雷",
  engine: "引",
  lifeSupport: "生",
  quantum: "量",
};

function powerFamilyValue(
  family: PowerFamilyInfo,
  data: {
    burstDps: number;
    shieldRegen: number;
    coolingGeneration: number;
    radarAim: number;
    scmSpeed: number;
    weaponEnabled: boolean;
  },
): string {
  if (!family.available) return family.key === "quantum" ? "仅 NAV" : "仅 SCM";
  if (family.masterOff || !family.enabled) return "已关闭";
  switch (family.key) {
    case "weapon":
      return data.weaponEnabled ? `DPS ${fmtInt(data.burstDps)}` : "武器离线";
    case "shield":
      return `回盾 ${fmtInt(data.shieldRegen)}/s`;
    case "cooler":
      return `制冷 ${fmtNum(data.coolingGeneration, 1)}`;
    case "radar":
      return `${fmtInt(data.radarAim)} m`;
    case "engine":
      return `SCM ${fmtInt(data.scmSpeed)} m/s`;
    case "lifeSupport":
      return family.selected > 0 ? "在线" : "离线";
    case "quantum":
      return family.selected > 0 ? "在线" : "离线";
    default:
      return "";
  }
}

function applySavedLoadout(ship: Ship, base: LoadoutState, saved: SavedLoadout, ctx: CalcContext): LoadoutState {
  const knownOffKeys = new Set<string>([...POWER_FAMILY_KEYS, ...ship.components.map((slot) => slot.id)]);
  const disabled = Object.fromEntries(
    Object.entries(saved.disabled ?? {}).filter(([key, value]) => value === true && knownOffKeys.has(key)),
  );
  const next: LoadoutState = {
    shipId: ship.id,
    guns: { ...base.guns },
    racks: Object.fromEntries(Object.entries(base.racks).map(([k, v]) => [k, { rackId: v.rackId, missiles: [...v.missiles] }])),
    components: { ...base.components },
    power: emptyPower(),
    powerAuto: true,
    shipMode: saved.shipMode === "NAV" ? "NAV" : "SCM",
    disabled,
  };

  for (const hp of ship.hardpoints) {
    const gunId = saved.guns?.[hp.id];
    if (gunId && isGunCompatible(hp, gunId, ctx)) next.guns[hp.id] = gunId;
  }

  for (const shipRack of ship.racks) {
    const entry = saved.racks?.[shipRack.id];
    if (!entry || !isRackCompatible(shipRack, entry.rackId, ctx)) continue;
    const rack = ctx.rackById.get(entry.rackId);
    if (!rack) continue;
    const missiles = rack.slots.map((size, index) => {
      const savedMissile = entry.missiles?.[index];
      const missile = savedMissile ? ctx.missileById.get(savedMissile) : undefined;
      if (missile && missile.size === size) return missile.id;
      return defaultMissilesForRack(rack, ship, ctx)[index] ?? "";
    });
    next.racks[shipRack.id] = { rackId: rack.id, missiles };
  }

  for (const slot of ship.components) {
    const itemId = saved.components?.[slot.id];
    if (itemId === "") {
      if (slot.editable) next.components[slot.id] = "";
    } else if (itemId && isComponentCompatible(slot, itemId, ctx)) {
      next.components[slot.id] = itemId;
    }
  }

  if (saved.powerAuto === false && saved.power) {
    next.power = { ...emptyPower(), ...saved.power };
    next.powerAuto = false;
  } else {
    next.powerAuto = true;
    next.power = computeAutoPower(ship, next, ctx);
  }

  return next;
}

export function CalculatorPage() {
  const data = useData();
  const { shipById, gunById, missileById, rackById, componentById } = useDataIndex();
  const gunPerSize = useMemo(() => buildGunPerSize(data.guns), [data.guns]);
  const ctx = useMemo<CalcContext>(
    () => ({
      guns: data.guns,
      gunById,
      gunPerSize,
      missiles: data.missiles,
      missileById,
      racks: data.racks,
      rackById,
      components: data.components,
      componentById,
    }),
    [data, gunById, gunPerSize, missileById, rackById, componentById],
  );
  const { save, loadouts, remove } = useLoadouts();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();

  const gunners = useMemo(
    () =>
      data.ships.filter(
        (s) => !s.isStale && (s.hardpoints.length > 0 || s.racks.length > 0 || s.components.length > 0),
      ),
    [data.ships],
  );
  const fallbackShip = useMemo(
    () => gunners.find((s) => s.name === "300i") ?? gunners.find((s) => s.name === "Gladius") ?? gunners[0],
    [gunners],
  );
  const requested = params.get("ship");
  const requestedShip = requested ? shipById.get(requested) : undefined;
  const requestedFresh = requested ? gunners.find((s) => s.id === requested) : undefined;
  const ship = requestedFresh ?? fallbackShip;
  const staleRequested = requestedShip?.isStale ? requestedShip : undefined;
  const loadoutParam = params.get("loadout");
  const requestedSaved = loadoutParam ? loadouts.find((l) => l.id === loadoutParam) : undefined;
  const savedForShip = requestedSaved && requestedSaved.shipId === ship.id ? requestedSaved : undefined;

  const stockLoadout = useMemo(() => defaultLoadout(ship, ctx), [ship, ctx]);
  const stockFingerprint = useMemo(() => loadoutFingerprint(stockLoadout), [stockLoadout]);

  const initialLoadout = (): LoadoutState => {
    if (savedForShip) return applySavedLoadout(ship, stockLoadout, savedForShip, ctx);
    return stockLoadout;
  };
  const [loadout, setLoadout] = useState<LoadoutState>(initialLoadout);
  const [loadoutName, setLoadoutName] = useState(() => (savedForShip ? savedForShip.name : ""));
  const loadoutKeyRef = useRef(`${ship.id}:${loadoutParam ?? ""}`);

  const [shipSheet, setShipSheet] = useState(false);
  const [gunSheet, setGunSheet] = useState<string | null>(null);
  const [rackSheet, setRackSheet] = useState<string | null>(null);
  const [missileSheet, setMissileSheet] = useState<{ rackSlotId: string; index: number } | null>(null);
  const [componentSheet, setComponentSheet] = useState<string | null>(null);
  const [loadoutsOpen, setLoadoutsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [pendingImport, setPendingImport] = useState<SavedLoadout | null>(null);

  const [shipQuery, setShipQuery] = useState("");
  const [gunQuery, setGunQuery] = useState("");
  const [gunFilter, setGunFilter] = useState<GunFilter>("all");
  const [gunSizeFilter, setGunSizeFilter] = useState<number | "all">("all");
  const [rackQuery, setRackQuery] = useState("");
  const [rackSizeFilter, setRackSizeFilter] = useState<number | "all">("all");
  const [missileQuery, setMissileQuery] = useState("");
  const [compQuery, setCompQuery] = useState("");
  const [compClassFilter, setCompClassFilter] = useState<string>("all");

  const closeSheets = () => {
    setGunSheet(null);
    setRackSheet(null);
    setMissileSheet(null);
    setComponentSheet(null);
  };

  useLayoutEffect(() => {
    // Reset only when the ship or requested saved loadout actually changes.
    // Layout effect so a directly changed URL / browser back never paints one frame
    // of the new ship with the previous ship's loadout.
    const base = defaultLoadout(ship, ctx);
    if (pendingImport && pendingImport.shipId === ship.id) {
      setLoadout(applySavedLoadout(ship, base, pendingImport, ctx));
      setLoadoutName(pendingImport.name);
      setPendingImport(null);
      loadoutKeyRef.current = `${ship.id}:`;
      if (loadoutParam) {
        setParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete("loadout");
            return next;
          },
          { replace: true },
        );
      }
      return;
    }
    const key = `${ship.id}:${loadoutParam ?? ""}`;
    if (loadoutKeyRef.current === key) return;
    loadoutKeyRef.current = key;
    const saved = loadoutParam ? loadouts.find((l) => l.id === loadoutParam) : undefined;
    setLoadout(saved && saved.shipId === ship.id ? applySavedLoadout(ship, base, saved, ctx) : base);
    setLoadoutName(saved && saved.shipId === ship.id ? saved.name : "");
    closeSheets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ship.id, loadoutParam, pendingImport]);

  const result = useMemo(() => calcLoadout(ship, loadout, ctx), [ship, loadout, ctx]);
  const currentMode = loadout.shipMode ?? "SCM";
  const disabled = loadout.disabled ?? {};
  const weaponFamily = result.power.families.find((family) => family.key === "weapon");
  const shieldInstalled = ship.components.some(
    (slot) => slot.kind === "shield" && Boolean(loadout.components[slot.id]),
  );
  const changed = loadoutFingerprint(loadout) !== stockFingerprint;
  const stockDps = ship.weaponry.pilotDps;
  const deltaPct = stockDps > 0 ? ((result.burstDps - stockDps) / stockDps) * 100 : 0;
  const radarFamily = result.power.families.find((f) => f.key === "radar");
  const radarSlot = ship.components.find((c) => c.kind === "radar");
  const radarItem = radarSlot ? componentById.get(loadout.components[radarSlot.id] ?? "") : undefined;
  const radarPips = radarSlot ? result.power.perSlot[radarSlot.id] ?? 0 : 0;
  const radarSteps =
    radarItem && radarItem.powerUnits > 0
      ? Array.from(
          { length: Math.max(1, Math.floor(radarItem.powerUnits) - Math.floor(radarItem.powerFloor) + 1) },
          (_, index) => Math.floor(radarItem.powerFloor) + index,
        )
      : [];
  const powerFamilies = result.power.families.filter((f) => f.present);

  const componentPowerSlots = useMemo(() => {
    const map = new Map<PowerFamilyInfo["key"], { slot: ShipComponentSlot; item: ComponentItem }[]>();
    for (const slot of ship.components) {
      const item = componentById.get(loadout.components[slot.id] ?? "");
      if (!item) continue;
      const family = powerFamilyForKind(item.kind);
      if (!family) continue;
      const list = map.get(family) ?? [];
      list.push({ slot, item });
      map.set(family, list);
    }
    return map;
  }, [ship.components, loadout.components, componentById]);

  const withAutoPower = (next: LoadoutState): LoadoutState => {
    const power = computeAutoPower(ship, next, ctx);
    return { ...next, powerAuto: true, power };
  };

  const toggleFamilyPower = (key: PowerFamilyInfo["key"]) => {
    setLoadout((prev) =>
      withAutoPower({
        ...prev,
        disabled: { ...(prev.disabled ?? {}), [key]: !(prev.disabled ?? {})[key] },
      }),
    );
  };

  const toggleSlotPower = (slotId: string) => {
    setLoadout((prev) =>
      withAutoPower({
        ...prev,
        disabled: { ...(prev.disabled ?? {}), [slotId]: !(prev.disabled ?? {})[slotId] },
      }),
    );
  };

  const toggleComponentFamily = (
    key: PowerFamilyInfo["key"],
    installedSlots: { slot: ShipComponentSlot; item: ComponentItem }[],
  ) => {
    if (installedSlots.length === 0) return;
    setLoadout((prev) => {
      const next = { ...(prev.disabled ?? {}) };
      const effectiveOn =
        next[key] !== true && installedSlots.some(({ slot }) => next[slot.id] !== true);
      for (const { slot } of installedSlots) next[slot.id] = effectiveOn;
      delete next[key];
      return withAutoPower({ ...prev, disabled: next });
    });
  };

  const setShipMode = (mode: "SCM" | "NAV") => {
    if (mode === loadout.shipMode) return;
    setLoadout((prev) => withAutoPower({ ...prev, shipMode: mode }));
    toast(mode === "NAV" ? "已切换到 NAV 模式并重新分配电力" : "已切换到 SCM 模式并重新分配电力", "info");
  };

  const adjustPower = (key: PowerFamilyInfo["key"], delta: number) => {
    setLoadout((prev) => {
      const family = result.power.families.find((f) => f.key === key);
      if (!family || !family.enabled) return prev;
      const current = prev.powerAuto ? computeAutoPower(ship, prev, ctx) : prev.power;
      const nextValue = current[key] + delta;
      if (nextValue < family.min || nextValue > family.max) return prev;
      if (delta > 0) {
        const used = POWER_FAMILY_KEYS.reduce((sum, familyKey) => sum + current[familyKey], 0);
        if (used + delta > result.power.total) return prev;
      }
      return { ...prev, powerAuto: false, power: { ...current, [key]: nextValue } as LoadoutPower };
    });
  };

  const autoPower = () => {
    const mode = loadout.shipMode ?? "SCM";
    setLoadout((prev) => ({ ...prev, powerAuto: true, power: computeAutoPower(ship, prev, ctx) }));
    toast(`已按当前配置自动分配 ${mode} 电力`, "info");
  };

  const rackSlotCount = ship.racks.reduce((count, shipRack) => {
    const entry = loadout.racks[shipRack.id];
    const rack = entry ? rackById.get(entry.rackId) : undefined;
    return count + (rack?.slots.length ?? shipRack.slots.length);
  }, 0);

  const sectionKeys = [
    "state",
    ...(ship.hardpoints.length > 0 ? ["weapons"] : []),
    ...(ship.racks.length > 0 ? ["missiles"] : []),
    ...(ship.components.some((c) => c.kind === "shield") ? ["shields"] : []),
    ...(ship.components.some((c) => c.kind === "power") ? ["power"] : []),
    ...(ship.components.some((c) => c.kind === "cooler") ? ["coolers"] : []),
    ...(ship.components.some((c) => c.kind === "quantum") ? ["quantum"] : []),
    ...(ship.components.some((c) => c.kind === "radar") ? ["radar"] : []),
    "flight",
  ];
  const sectionNo = (key: string) => String(Math.max(1, sectionKeys.indexOf(key) + 1)).padStart(2, "0");
  const jumpTo = (key: string) => {
    document.getElementById(`calc-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const damageTotal = result.damage.physical + result.damage.energy + result.damage.distortion;
  const damageLegend = [
    { id: "physical", label: "实弹", value: result.damage.physical, color: "var(--type-physical)" },
    { id: "energy", label: "能量", value: result.damage.energy, color: "var(--accent)" },
    { id: "distortion", label: "畸变", value: result.damage.distortion, color: "var(--type-distortion)" },
  ].filter((d) => d.value > 0);

  const fallbackSchemeName = `${ship.name} · ${fmtCompact(result.burstDps)} DPS`;
  const schemeName = loadoutName.trim() || fallbackSchemeName;
  const shareCode = useMemo(
    () => encodeLoadoutShare(ship.id, schemeName, loadout, stockLoadout),
    [ship.id, schemeName, loadout, stockLoadout],
  );

  const shoppingItems = useMemo<ShoppingItem[]>(() => {
    const items = new Map<string, ShoppingItem>();
    const add = (group: ShoppingItem["group"], name: string, detail: string, qty = 1) => {
      if (!name) return;
      const id = `${group}|${name}|${detail}`;
      const existing = items.get(id);
      if (existing) existing.qty += qty;
      else items.set(id, { id, name, group, detail, qty });
    };
    for (const hp of ship.hardpoints) {
      const selected = gunById.get(loadout.guns[hp.id] ?? "");
      const stock = gunById.get(stockLoadout.guns[hp.id] ?? "");
      if (selected && selected.id !== stock?.id) add("武器", selected.name, hp.label);
    }
    for (const shipRack of ship.racks) {
      const entry = loadout.racks[shipRack.id];
      const stockEntry = stockLoadout.racks[shipRack.id];
      if (!entry) continue;
      const rack = rackById.get(entry.rackId);
      const rackChanged = entry.rackId !== stockEntry?.rackId;
      if (rackChanged && rack) add("导弹", rack.name, `${shipRack.label} · S${rack.size} 挂架`);
      const stockMissiles = stockEntry?.missiles ?? [];
      const missileIds = rackChanged
        ? entry.missiles
        : entry.missiles.filter((id, index) => id !== stockMissiles[index]);
      const counts = new Map<string, number>();
      for (const missileId of missileIds) {
        if (missileId) counts.set(missileId, (counts.get(missileId) ?? 0) + 1);
      }
      for (const [missileId, count] of counts) {
        const missile = missileById.get(missileId);
        if (missile) add("导弹", missile.name, `${shipRack.label} · S${missile.size} 导弹`, count);
      }
    }
    for (const slot of ship.components) {
      const selected = componentById.get(loadout.components[slot.id] ?? "");
      const stock = componentById.get(stockLoadout.components[slot.id] ?? "");
      if (selected && selected.id !== stock?.id) {
        add("部件", componentDisplayName(selected), `${COMPONENT_META[slot.kind].title} · ${slot.label}`);
      }
    }
    const order: ShoppingItem["group"][] = ["武器", "导弹", "部件"];
    return [...items.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  }, [ship, loadout, stockLoadout, gunById, componentById, rackById, missileById]);
  const shoppingTotal = shoppingItems.reduce((sum, item) => sum + item.qty, 0);

  const activeHp = gunSheet ? ship.hardpoints.find((h) => h.id === gunSheet) ?? null : null;
  const activeHpMin = activeHp ? activeHp.minSize ?? activeHp.size : 1;
  const activeHpMax = activeHp ? activeHp.maxSize ?? activeHp.size : 1;
  const gunPool = useMemo(
    () =>
      activeHp
        ? gunsForRange(ctx, activeHpMin, activeHpMax, loadout.guns[activeHp.id], activeHp.availableTags ?? [])
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeHp, activeHpMin, activeHpMax, ctx, loadout.guns],
  );
  const gunSizes = useMemo(() => Array.from(new Set(gunPool.map((g) => g.size))).sort((a, b) => a - b), [gunPool]);
  const gunChoices = useMemo(() => {
    const q = normalizeChineseQuery(gunQuery.trim()).toLowerCase();
    return gunPool.filter((g) => {
      if (gunFilter !== "all" && gunCategory(g) !== gunFilter) return false;
      if (gunSizeFilter !== "all" && g.size !== gunSizeFilter) return false;
      if (!q) return true;
      return `${g.name} ${g.typeZh} ${g.type} ${g.manufacturer} S${g.size} ${gameZh(g.name)} ${gameZh(g.manufacturer)} ${gameZh(g.type)}`.toLowerCase().includes(q);
    });
  }, [gunPool, gunQuery, gunFilter, gunSizeFilter]);

  const activeShipRack = rackSheet ? ship.racks.find((r) => r.id === rackSheet) ?? null : null;
  const activeRackEntry = activeShipRack ? loadout.racks[activeShipRack.id] : undefined;
  const activeRackChoicesAll = useMemo(
    () => (activeShipRack ? rackOptions(activeShipRack, ctx, activeRackEntry?.rackId) : []),
    [activeShipRack, ctx, activeRackEntry?.rackId],
  );
  const activeRackSizes = useMemo(
    () => Array.from(new Set(activeRackChoicesAll.map((r) => r.size))).sort((a, b) => a - b),
    [activeRackChoicesAll],
  );
  const rackChoices = useMemo(() => {
    const q = normalizeChineseQuery(rackQuery.trim()).toLowerCase();
    return activeRackChoicesAll.filter((r) => {
      if (rackSizeFilter !== "all" && r.size !== rackSizeFilter) return false;
      if (!q) return true;
      return `${r.name} ${r.manufacturer} S${r.size} ${formatSlotSizes(r.slots)} ${gameZh(r.name)} ${gameZh(r.manufacturer)}`.toLowerCase().includes(q);
    });
  }, [activeRackChoicesAll, rackQuery, rackSizeFilter]);

  const activeMissileRack = missileSheet ? ship.racks.find((r) => r.id === missileSheet.rackSlotId) ?? null : null;
  const activeMissileEntry = activeMissileRack ? loadout.racks[activeMissileRack.id] : undefined;
  const activeMissileRackData = activeMissileEntry ? rackById.get(activeMissileEntry.rackId) : undefined;
  const activeMissileSize = activeMissileRackData && missileSheet ? activeMissileRackData.slots[missileSheet.index] : undefined;
  const activeMissileCurrentId =
    activeMissileEntry && missileSheet ? activeMissileEntry.missiles[missileSheet.index] : undefined;
  const missileChoices = useMemo(() => {
    if (!activeMissileSize) return [];
    const q = normalizeChineseQuery(missileQuery.trim()).toLowerCase();
    return missilesForSlot(ctx, activeMissileSize, ship).filter(
      (m) => !q || `${m.name} ${m.manufacturer} ${m.subType} ${gameZh(m.name)} ${gameZh(m.manufacturer)}`.toLowerCase().includes(q),
    );
  }, [activeMissileSize, missileQuery, ship, ctx]);

  const activeCompSlot = componentSheet ? ship.components.find((c) => c.id === componentSheet) ?? null : null;
  const activeCompCurrentId = activeCompSlot ? loadout.components[activeCompSlot.id] ?? "" : "";
  const activeCompCurrent = activeCompCurrentId ? componentById.get(activeCompCurrentId) ?? null : null;
  const compPool = useMemo(
    () => (activeCompSlot ? componentOptions(activeCompSlot, ctx, activeCompCurrentId) : []),
    [activeCompSlot, ctx, activeCompCurrentId],
  );
  const compClasses = useMemo(
    () => Array.from(new Set(compPool.map((c) => c.itemClass || "Other"))).sort(),
    [compPool],
  );
  const compChoices = useMemo(() => {
    const q = normalizeChineseQuery(compQuery.trim()).toLowerCase();
    return compPool
      .filter((c) => {
        if (compClassFilter !== "all" && (c.itemClass || "Other") !== compClassFilter) return false;
        if (!q) return true;
        return `${c.name} ${c.manufacturer} ${compClassZh(c.itemClass)} ${c.grade} S${c.size} ${gameZh(c.name)} ${gameZh(c.manufacturer)}`.toLowerCase().includes(q);
      })
      .sort((a, b) => componentScore(b) - componentScore(a) || a.name.localeCompare(b.name));
  }, [compPool, compQuery, compClassFilter]);

  const filteredGunners = useMemo(() => {
    const q = normalizeChineseQuery(shipQuery.trim()).toLowerCase();
    if (!q) return gunners;
    return gunners.filter((s) =>
      `${s.name} ${s.manufacturerZh} ${s.manufacturer} ${s.roleZh} ${s.sizeLabel} ${gameZh(s.name)} ${gameZh(s.gameName)} ${gameZh(s.manufacturer)} ${gameZh(s.role)}`.toLowerCase().includes(q),
    );
  }, [gunners, shipQuery]);

  const selectShip = (id: string) => {
    closeSheets();
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("ship", id);
        next.delete("loadout");
        return next;
      },
      { replace: true },
    );
  };

  const selectGun = (gunId: string) => {
    if (!activeHp) return;
    setLoadout((prev) => withAutoPower({ ...prev, guns: { ...prev.guns, [activeHp.id]: gunId } }));
    setGunSheet(null);
  };

  const selectRack = (rackId: string) => {
    if (!activeShipRack) return;
    const rack = rackById.get(rackId);
    if (!rack) return;
    setLoadout((prev) =>
      withAutoPower({
        ...prev,
        racks: {
          ...prev.racks,
          [activeShipRack.id]: { rackId: rack.id, missiles: defaultMissilesForRack(rack, ship, ctx) },
        },
      }),
    );
    setRackSheet(null);
  };

  const selectMissile = (missileId: string) => {
    if (!missileSheet) return;
    setLoadout((prev) => {
      const entry = prev.racks[missileSheet.rackSlotId];
      if (!entry) return prev;
      const missiles = [...entry.missiles];
      missiles[missileSheet.index] = missileId;
      return withAutoPower({ ...prev, racks: { ...prev.racks, [missileSheet.rackSlotId]: { ...entry, missiles } } });
    });
    setMissileSheet(null);
  };

  const selectComponent = (itemId: string) => {
    if (!activeCompSlot || !activeCompSlot.editable) return;
    setLoadout((prev) => withAutoPower({ ...prev, components: { ...prev.components, [activeCompSlot.id]: itemId } }));
    setComponentSheet(null);
  };

  const resetToStock = () => {
    setLoadout(defaultLoadout(ship, ctx));
    setLoadoutName("");
    if (loadoutParam) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("loadout");
          return next;
        },
        { replace: true },
      );
    }
    toast("已还原为原厂配置", "info");
  };

  const handleSave = () => {
    const racks: Record<string, RackLoadout> = Object.fromEntries(
      Object.entries(loadout.racks).map(([k, v]) => [k, { rackId: v.rackId, missiles: [...v.missiles] }]),
    );
    save({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: schemeName,
      shipId: ship.id,
      shipName: ship.name,
      guns: { ...loadout.guns },
      racks,
      components: { ...loadout.components },
      power: result.power.pips,
      powerAuto: loadout.powerAuto,
      shipMode: loadout.shipMode,
      disabled: Object.fromEntries(
        Object.entries(loadout.disabled ?? {}).filter(([, value]) => value === true),
      ),
      createdAt: Date.now(),
      dps: result.burstDps,
      sustained: result.sustainedDps,
    });
    setLoadoutName(schemeName);
    toast("配装方案已保存到「我的机库」");
  };

  const handleCopyShare = async () => {
    const copied = await copyText(shareCode);
    toast(copied ? "分享码已复制" : "复制失败，请长按选择文本", copied ? "ok" : "info");
  };

  const handleCopyShopping = async () => {
    const text = [
      `购物清单 · ${ship.name}`,
      ...shoppingItems.map((item) => `${item.qty}× ${item.name}（${item.group} · ${item.detail}）`),
      "",
      `共 ${shoppingTotal} 件`,
    ].join("\n");
    const copied = await copyText(text);
    toast(copied ? "购物清单已复制" : "复制失败，请长按选择文本", copied ? "ok" : "info");
  };

  const handleImportShare = () => {
    const payload = decodeLoadoutShare(importText);
    if (!payload) {
      toast("分享码无效或已损坏", "info");
      return;
    }
    const target = gunners.find((candidate) => candidate.id === payload.s);
    if (!target) {
      toast("分享码对应的舰船当前不可用", "info");
      return;
    }
    const saved = sharePayloadToSaved(payload, target.name);
    setShareOpen(false);
    setImportText("");
    setPendingImport(saved);
    setLoadoutName(saved.name);
    if (target.id !== ship.id) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("ship", target.id);
          next.delete("loadout");
          return next;
        },
        { replace: true },
      );
    }
    toast("已导入分享方案", "ok");
  };

  const loadSavedLoadout = (saved: SavedLoadout) => {
    const target = gunners.find((candidate) => candidate.id === saved.shipId);
    if (!target) {
      toast("该方案对应的舰船当前不可用", "info");
      return;
    }
    setLoadoutsOpen(false);
    setLoadoutName(saved.name);
    setPendingImport(saved);
    if (target.id !== ship.id) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("ship", target.id);
          next.delete("loadout");
          return next;
        },
        { replace: true },
      );
    }
  };

  const deleteSavedLoadout = (saved: SavedLoadout) => {
    remove(saved.id);
    if (loadoutParam === saved.id) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("loadout");
          return next;
        },
        { replace: true },
      );
    }
    toast("方案已删除", "info");
  };

  const openComponentSheet = (slotId: string) => {
    setCompQuery("");
    setCompClassFilter("all");
    setComponentSheet(slotId);
  };

  const renderComponentRow = (slot: ShipComponentSlot) => {
    const selectedId = loadout.components[slot.id] ?? "";
    const item = componentById.get(selectedId) ?? null;
    const choices = componentOptions(slot, ctx, selectedId);
    const canPick = slot.editable;
    const pips = item ? result.power.perSlot[slot.id] ?? 0 : 0;
    const primary = item ? componentLivePrimary(item, pips) : null;
    const showPips = !!item && item.kind !== "power" && item.kind !== "quantum" && item.powerUnits > 0;
    const effectNote =
      item?.kind === "shield"
        ? `护盾 ${fmtInt(item.shieldHp)} HP`
        : item?.kind === "cooler"
          ? `额定 ${fmtInt(item.coolantOutput)}`
          : item?.kind === "radar"
            ? `额定 ${fmtInt(item.aimMin)}–${fmtInt(item.aimMax)} m`
            : "";
    return (
      <button
        key={slot.id}
        type="button"
        className={classNames("loadout-row glass", !canPick && "is-locked", !item && "is-empty")}
        disabled={!canPick}
        onClick={() => openComponentSheet(slot.id)}
        aria-label={`${slot.label}：${item?.name ?? "空置"}${canPick ? "，点击更换" : "，固定配置"}`}
      >
        <span className="size-badge comp">{COMPONENT_META[slot.kind].badge}</span>
        <span className="loadout-row-main">
          <small>
            {slot.label} · {sizeRangeLabel(slot.minSize, slot.maxSize)}
            {!slot.editable ? " · 固定" : ""}
          </small>
          <b>{item ? componentDisplayName(item) : "空置"}</b>
          <em>
            {item ? (
              <>
                {componentTypeLabel(item)}
                {item.grade ? (
                  <>
                    {" · "}
                    {item.grade}
                    {" 级"}
                  </>
                ) : null}
                {" · "}
                {item.manufacturer}
                {effectNote ? (
                  <>
                    {" · "}
                    {effectNote}
                  </>
                ) : null}
              </>
            ) : (
              "槽位留空"
            )}
            {showPips && (
              <Tag tone={pips > 0 ? "neutral" : "warn"}>
                {pips}/{item.powerUnits} 电
              </Tag>
            )}
            {item && slot.stockItemId === item.id && <Tag tone="neutral">原厂</Tag>}
          </em>
        </span>
        <span className="loadout-row-side">
          <b>{primary?.text ?? "—"}</b>
          <small>{primary?.unit ?? ""}</small>
          {canPick && <ChevronDown size={15} aria-hidden="true" />}
        </span>
      </button>
    );
  };

  const renderComponentSection = (kind: ComponentKind) => {
    const slots = ship.components.filter((s) => s.kind === kind);
    if (slots.length === 0) return null;
    const meta = COMPONENT_META[kind];
    return (
      <section className="detail-section calc-section" id={`calc-${meta.sectionKey}`} key={kind}>
        <div className="section-head compact">
          <div className="section-head-text">
            <div className="eyebrow">
              <span className="eyebrow-index">{sectionNo(meta.sectionKey)}</span>
              <span>{meta.kicker}</span>
            </div>
            <h2 className="section-title">{meta.title}</h2>
          </div>
          <span className="section-side">
            {slots.length} 个槽位
            {kind === "shield" && ship.shieldMaxItemCount > 0 && ship.shieldMaxItemCount < slots.length
              ? ` · 最多 ${ship.shieldMaxItemCount} 个供电`
              : ""}
          </span>
        </div>
        <div className="loadout-list">{slots.map(renderComponentRow)}</div>
      </section>
    );
  };

  const flightSlots = ship.components.filter((s) => s.kind === "flight");
  const flight = result.flight;
  const jumpItems = [
    { key: "state", label: "船况" },
    ...(ship.hardpoints.length > 0 ? [{ key: "weapons", label: "武器" }] : []),
    ...(ship.racks.length > 0 ? [{ key: "missiles", label: "导弹" }] : []),
    ...COMPONENT_KINDS.filter((kind) => ship.components.some((s) => s.kind === kind)).map((kind) => ({
      key: COMPONENT_META[kind].sectionKey,
      label: COMPONENT_META[kind].jump,
    })),
    { key: "flight", label: "飞控" },
  ];

  return (
    <div className="page calculator-page">
      <TopBar
        title="星港"
        right={
          <Link to="/settings" className="icon-btn" aria-label="设置">
            <Settings size={19} aria-hidden="true" />
          </Link>
        }
      />
      <div className="page-pad">
        <PageIntro
          eyebrow="04 / LOADOUT LAB"
          title="DPS 配装台"
          description="换装枪炮、导弹、护盾、电源、冷却、量子引擎、雷达与飞控，命名保存、分享方案、生成购物清单，并逐段分配 SCM 电力，实时模拟供电、制冷、回盾与雷达辅助瞄准。"
          aside={
            <span className="intro-count">
              {fmtInt(gunners.length)}
              <small>CONFIGURABLE</small>
            </span>
          }
        />

        {staleRequested && (
          <div className="glass card-note-box stale-note" role="status">
            你请求的 <b>{staleRequested.name}</b> 只有旧版 Wiki 数据，尚未收录进 5.0 配装；已切换到 <b>{ship.name}</b>。
            该舰船仍可在图鉴中查看旧数据。
          </div>
        )}

        <div className="calc-layout">
          <div className="calc-side">
        <button
          type="button"
          className="ship-select glass"
          onClick={() => {
            setShipQuery("");
            setShipSheet(true);
          }}
          aria-label="更换舰船"
        >
          <div className="ship-select-media">
            <ShipImage ship={ship} loading="eager" />
          </div>
          <div className="ship-select-text">
            <span className="ship-select-kicker">
              {ship.manufacturerZh} · {ship.sizeLabel} · {ship.roleZh}
            </span>
            <b>{ship.name}</b>
            <small>
              {ship.hardpoints.length} 枪炮 · {rackSlotCount} 导弹位 · {ship.components.length} 部件
            </small>
          </div>
          <span className="ship-select-change">
            更换
            <ChevronDown size={15} aria-hidden="true" />
          </span>
        </button>

        <section className="loadout-toolbar glass" aria-label="配装方案">
          <div className="loadout-name-row">
            <label className="loadout-name-field">
              <FilePen size={16} aria-hidden="true" />
              <span className="sr-only">方案名称</span>
              <input
                id="loadout-name-input"
                value={loadoutName}
                onChange={(event) => setLoadoutName(event.target.value)}
                placeholder="方案名称（如：满配 PVP）"
                maxLength={40}
                autoComplete="off"
              />
            </label>
            <button type="button" className="btn btn-primary loadout-save-btn" id="loadout-save-btn" onClick={handleSave}>
              <Save size={16} aria-hidden="true" />
              保存方案
            </button>
          </div>
          <div className="loadout-tools" role="toolbar" aria-label="方案工具">
            <button type="button" className="tool-chip" id="open-loadouts" onClick={() => setLoadoutsOpen(true)}>
              <FolderOpen size={15} aria-hidden="true" />
              我的方案
              <em>{loadouts.length}</em>
            </button>
            <button type="button" className="tool-chip" id="open-share" onClick={() => setShareOpen(true)}>
              <Share2 size={15} aria-hidden="true" />
              分享 / 导入
            </button>
            <button type="button" className="tool-chip" id="open-shopping" onClick={() => setShoppingOpen(true)}>
              <ShoppingCart size={15} aria-hidden="true" />
              购物清单
              <em>{shoppingTotal}</em>
            </button>
            <button type="button" className="tool-chip" id="reset-stock" onClick={resetToStock} disabled={!changed}>
              <RotateCcw size={15} aria-hidden="true" />
              还原原厂
            </button>
            <Link to={`/ships/${ship.id}`} className="tool-chip">
              <BookOpen size={15} aria-hidden="true" />
              舰船百科
            </Link>
          </div>
        </section>

        <section className="dps-panel glass" aria-label="配装总览">
          <div className="dps-panel-head">
            <span className="dps-panel-title">
              <Crosshair size={16} aria-hidden="true" /> 配装总览
            </span>
            <span className="live-chip">
              <i aria-hidden="true" /> 实时
            </span>
          </div>
          <div className="dps-main">
            <div className="dps-main-big">
              <span className="dps-big">{fmtInt(result.burstDps)}</span>
              <span className="dps-unit">爆发 DPS</span>
            </div>
            <div className="dps-main-side">
              <div>
                <b>{fmtInt(result.sustainedDps)}</b>
                <span>持续 DPS</span>
              </div>
              <div>
                <b>{fmtInt(result.alpha)}</b>
                <span>齐射 Alpha</span>
              </div>
              <div>
                <b>{fmtInt(result.missileDamage)}</b>
                <span>导弹总伤</span>
              </div>
            </div>
          </div>

          {damageLegend.length > 0 && (
            <div className="damage-block">
              <div
                className="damage-bar"
                role="img"
                aria-label={damageLegend.map((d) => `${d.label} ${fmtInt(d.value)} DPS`).join("，")}
              >
                {damageLegend.map((d) => (
                  <span key={d.id} style={{ width: `${(d.value / damageTotal) * 100}%`, background: d.color }} />
                ))}
              </div>
              <div className="damage-legend">
                {damageLegend.map((d) => (
                  <span key={d.id}>
                    <i style={{ background: d.color }} aria-hidden="true" />
                    {d.label} <b>{fmtInt(d.value)}</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="calc-metrics">
            <div>
              <small>护盾 HP</small>
              <b>{result.shieldHp > 0 ? fmtInt(result.shieldHp) : "—"}</b>
              <em>{result.shieldHp > 0 ? `回复 ${fmtInt(result.shieldRegen)} / 秒` : shieldInstalled ? "护盾离线" : "未安装护盾"}</em>
            </div>
            <div>
              <small>雷达辅助瞄准</small>
              <b>{radarItem ? `${fmtInt(result.radarAimEffective)} m` : "—"}</b>
              <em>
                {radarFamily
                  ? `${radarFamily.selected}/${radarFamily.max} 电 · 额定 ${fmtInt(result.radarAimMax)} m`
                  : "未安装雷达"}
              </em>
            </div>
            <div>
              <small>电力分配</small>
              <b>
                {result.power.total > 0 ? fmtInt(result.power.used) : "—"} <i>/</i>{" "}
                {result.power.total > 0 ? fmtInt(result.power.total) : "—"} 段
              </b>
              <em>{result.power.total > 0 ? `剩余 ${fmtNum(result.power.remaining, 1)} 段` : "未安装动力装置"}</em>
            </div>
            <div>
              <small>冷却生成 / 需求</small>
              <b>
                {fmtNum(result.cooling.generation, 1)} <i>/</i> {fmtNum(result.cooling.load, 1)}
              </b>
              <em>
                {result.cooling.ratio < 1
                  ? `不足 ${fmtNum(result.cooling.margin, 1)}`
                  : `余量 +${fmtNum(result.cooling.margin, 1)}`}
              </em>
            </div>
            <div>
              <small>量子航程</small>
              <b>{result.quantumRangeGm > 0 ? `${fmtNum(result.quantumRangeGm, 1)} Gm` : "—"}</b>
              <em>{result.quantumSpeed > 0 ? `速度 ${fmtQuantumSpeed(result.quantumSpeed)}` : "未安装量子引擎"}</em>
            </div>
            <div>
              <small>SCM / 极速</small>
              <b>
                {fmtInt(flight.scmSpeed)} <i>/</i> {fmtInt(flight.maxSpeed)}
              </b>
              <em>m/s · 由飞控叶片决定</em>
            </div>
          </div>

          <div className="dps-foot">
            <span className="dps-compare">
              {stockDps > 0 ? (
                changed || Math.abs(deltaPct) >= 0.5 ? (
                  <>
                    对比原厂 {fmtInt(stockDps)}
                    <em className={deltaPct >= 0 ? "up" : "down"}>
                      {deltaPct >= 0 ? "+" : ""}
                      {fmtNum(deltaPct, 1)}%
                    </em>
                  </>
                ) : (
                  <>当前为原厂配置 · 爆发 {fmtInt(stockDps)}</>
                )
              ) : (
                <>该舰暂无原厂 DPS 参考</>
              )}
            </span>
          </div>

        </section>

        {jumpItems.length > 1 && (
          <div className="chip-scroll calc-jump" role="navigation" aria-label="配装分区快速跳转">
            {jumpItems.map((item) => (
              <button key={item.key} type="button" className="chip" onClick={() => jumpTo(item.key)}>
                {item.label}
              </button>
            ))}
          </div>
        )}

          </div>
          <div className="calc-main">
        <section className="detail-section calc-section" id="calc-state" aria-label="船况模拟">
          <div className="section-head compact">
            <div className="section-head-text">
              <div className="eyebrow">
                <span className="eyebrow-index">{sectionNo("state")}</span>
                <span>SHIP STATE</span>
              </div>
              <h2 className="section-title">船况模拟</h2>
            </div>
            <span className="section-side">{currentMode} · {fmtInt(result.power.total)} 段供电</span>
          </div>

          <div className="power-panel glass">
            <div className="power-panel-head">
              <div className="power-panel-title">
                <span className="icon-tile">
                  <Power size={18} aria-hidden="true" />
                </span>
                <div>
                  <b>电力分配</b>
                  <small>{loadout.powerAuto ? `自动分配 · 参照 erkul 的 ${currentMode} 策略` : "手动分配 · 不超过当前供电预算"}</small>
                </div>
              </div>
              <button type="button" className="btn btn-secondary power-auto-btn" onClick={autoPower}>
                <BatteryCharging size={16} aria-hidden="true" />
                自动分配
              </button>
            </div>

            <div className="power-mode-row">
              <div className="segmented power-mode-switch" role="tablist" aria-label="飞行模式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={currentMode === "SCM"}
                  className={classNames("segmented-item", currentMode === "SCM" && "active")}
                  onClick={() => setShipMode("SCM")}
                >
                  SCM 模式
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={currentMode === "NAV"}
                  className={classNames("segmented-item", currentMode === "NAV" && "active")}
                  onClick={() => setShipMode("NAV")}
                >
                  NAV 模式
                </button>
              </div>
              <span className="power-mode-hint">
                {currentMode === "SCM" ? "武器 / 护盾在线" : "量子引擎在线 · 武器 / 护盾离线"}
              </span>
            </div>

            <div className="power-source-row">
              <div className="power-source-title">
                <span>动力源</span>
                <small>
                  {result.power.plants.length === 0
                    ? "未安装动力装置"
                    : result.power.plantCount === 0
                      ? "全部关闭 · 0 段供电"
                      : result.power.plantCount === 1
                        ? `单台动力 · 合计 ${fmtInt(result.power.total)} 段`
                        : `${result.power.plantCount} 台并联 ×${String(Number(result.power.parallelEfficiency.toFixed(2)))} · 合计 ${fmtInt(result.power.total)} 段`}
                </small>
              </div>
              <div className="power-source-chips">
                {result.power.plants.map((plant) => {
                  const slotLabel =
                    ship.components.find((slot) => slot.id === plant.slotId)?.label ?? plant.item.name;
                  return (
                    <button
                      key={plant.slotId}
                      type="button"
                      className={classNames("power-item-chip", plant.enabled && "is-on")}
                      aria-pressed={plant.enabled}
                      onClick={() => toggleSlotPower(plant.slotId)}
                      title={`${slotLabel} · ${plant.item.name}`}
                    >
                      <Power size={12} aria-hidden="true" />
                      {slotLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="power-budget">
              <div className="power-budget-head">
                <span>
                  已用 <b>{fmtInt(result.power.used)}</b> / {fmtInt(result.power.total)} 段
                </span>
                <em className={result.power.remaining < 0 ? "is-over" : undefined}>
                  {result.power.remaining >= 0
                    ? `剩余 ${fmtNum(result.power.remaining, 1)} 段`
                    : `超载 ${fmtNum(-result.power.remaining, 1)} 段`}
                </em>
              </div>
              <div
                className="power-budget-bar"
                role="img"
                aria-label={`电力已用 ${fmtInt(result.power.used)} 段，共 ${fmtInt(result.power.total)} 段`}
              >
                {powerFamilies
                  .filter((family) => family.enabled && family.selected > 0)
                  .map((family) => (
                    <span
                      key={family.key}
                      className={`power-segment power-segment-${family.key}`}
                      style={{
                        width: `${result.power.total > 0 ? (family.selected / result.power.total) * 100 : 0}%`,
                      }}
                    />
                  ))}
              </div>
            </div>

            <div className="power-rows">
              {powerFamilies.map((family) => {
                const inactive = !family.available;
                const installedSlots = componentPowerSlots.get(family.key) ?? [];
                const isWeapon = family.key === "weapon";
                const anyOn = installedSlots.some(({ slot }) => disabled[slot.id] !== true);
                const isOff = isWeapon ? family.masterOff : family.masterOff || !anyOn;
                const canDecrease = family.enabled && family.selected > family.min;
                const canIncrease =
                  family.enabled && family.selected < family.max && result.power.remaining >= 1;
                return (
                  <div
                    className={classNames("power-row", (inactive || isOff) && "is-inactive")}
                    key={family.key}
                  >
                    <div className="power-row-head">
                      <div className="power-row-name">
                        <span className={`power-mark power-mark-${family.key}`} aria-hidden="true">
                          {POWER_FAMILY_BADGE[family.key]}
                        </span>
                        <div>
                          <b>{family.label}</b>
                          <small>
                            {powerFamilyValue(family, {
                              burstDps: result.burstDps,
                              shieldRegen: result.shieldRegen,
                              coolingGeneration: result.cooling.generation,
                              radarAim: result.radarAimEffective,
                              scmSpeed: flight.scmSpeed,
                              weaponEnabled: result.weaponPowerFactor > 0,
                            })}
                          </small>
                        </div>
                      </div>
                      <div className="power-row-actions">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={!inactive && !isOff}
                          className={classNames("power-switch", !inactive && !isOff && "is-on")}
                          onClick={() =>
                            isWeapon
                              ? toggleFamilyPower(family.key)
                              : toggleComponentFamily(family.key, installedSlots)
                          }
                          disabled={inactive}
                          aria-label={`${family.label} 系统开关`}
                          title={
                            inactive
                              ? family.key === "quantum"
                                ? "仅 NAV 模式可用"
                                : "仅 SCM 模式可用"
                              : isOff
                                ? "点击开启"
                                : "点击关闭"
                          }
                        >
                          <Power size={15} aria-hidden="true" />
                        </button>
                        {!inactive && !isOff && (
                          <div className="pip-controls">
                            <button
                              type="button"
                              className="pip-btn"
                              onClick={() => adjustPower(family.key, -1)}
                              disabled={!canDecrease}
                              aria-label={`${family.label} 减少一段供电`}
                            >
                              <Minus size={15} aria-hidden="true" />
                            </button>
                            <span className="pip-count">
                              <b>{family.selected}</b>
                              <small>/{family.max}</small>
                            </span>
                            <button
                              type="button"
                              className="pip-btn"
                              onClick={() => adjustPower(family.key, 1)}
                              disabled={!canIncrease}
                              aria-label={`${family.label} 增加一段供电`}
                            >
                              <Plus size={15} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    {family.enabled && (
                      <div className="pip-track" aria-hidden="true">
                        {Array.from({ length: family.max }, (_, index) => (
                          <span key={index} className={classNames("pip-dot", index < family.selected && "is-on")} />
                        ))}
                      </div>
                    )}
                    {!isWeapon && installedSlots.length > 1 && (
                      <div className="power-item-chips">
                        {installedSlots.map(({ slot, item }) => {
                          const slotOff = disabled[slot.id] === true;
                          const locked = inactive || isOff;
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              className={classNames("power-item-chip", !slotOff && !locked && "is-on")}
                              aria-pressed={!slotOff && !locked}
                              disabled={locked}
                              onClick={() => toggleSlotPower(slot.id)}
                              title={`${slot.label} · ${item.name}`}
                            >
                              <Power size={12} aria-hidden="true" />
                              {slot.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className={classNames("thermal-block", result.cooling.ratio < 0.999 && "is-warning")}>
              <div className="thermal-head">
                <span>
                  <Snowflake size={14} aria-hidden="true" /> 冷却
                </span>
                <b>
                  {fmtNum(result.cooling.generation, 1)} / {fmtNum(result.cooling.load, 1)}
                </b>
              </div>
              <div
                className="thermal-bar"
                role="img"
                aria-label={`有效制冷 ${fmtNum(result.cooling.generation, 1)}，冷却需求 ${fmtNum(result.cooling.load, 1)}`}
              >
                <span
                  style={{
                    width: `${result.cooling.load > 0 ? Math.min(100, result.cooling.ratio * 100) : 100}%`,
                  }}
                />
              </div>
              <div className="thermal-legend">
                <span>需求 {fmtNum(result.cooling.load, 1)}</span>
                <span>有效 {fmtNum(result.cooling.generation, 1)}</span>
                <span>满额 {fmtNum(result.cooling.max, 1)}</span>
                <em className={result.cooling.margin < 0 ? "down" : "up"}>
                  余量 {result.cooling.margin >= 0 ? "+" : ""}
                  {fmtNum(result.cooling.margin, 1)}
                </em>
              </div>
            </div>

            {result.power.used > result.power.total + 1e-6 && (
              <div className="power-warning">
                <Info size={14} aria-hidden="true" />
                <span>电力超载：当前分配超过供电预算，请降低非关键系统供电。</span>
              </div>
            )}
            {result.cooling.ratio < 0.999 && (
              <div className="power-warning">
                <Info size={14} aria-hidden="true" />
                <span>散热不足：冷却需求大于有效制冷，增加冷却器供电或降低负载。</span>
              </div>
            )}
            {result.power.total <= 0 && (
              <div className="power-warning">
                <Info size={14} aria-hidden="true" />
                <span>无供电：动力装置已全部关闭或空置。</span>
              </div>
            )}
            {result.power.total > 0 && ship.hardpoints.length > 0 && weaponFamily?.enabled && result.weaponPowerFactor < 0.999 && (
              <div className="power-warning">
                <Info size={14} aria-hidden="true" />
                <span>武器供电不足：当前 DPS 按 {fmtInt(result.weaponPowerFactor * 100)}% 计算。</span>
              </div>
            )}

            {radarItem && radarSlot && radarSteps.length > 0 && (
              <div className="radar-block">
                <div className="radar-block-head">
                  <span className="icon-tile small">
                    <Radar size={17} aria-hidden="true" />
                  </span>
                  <div>
                    <b>{radarItem.name}</b>
                    <small>辅助瞄准距离 · 逐段对照</small>
                  </div>
                  <strong>{fmtInt(result.radarAimEffective)} m</strong>
                </div>
                <div className="radar-steps">
                  {radarSteps.map((pips) => (
                    <span key={pips} className={classNames("radar-step", pips === radarPips && "is-current")}>
                      <b>{pips} 电</b>
                      <small>{fmtInt(effectiveRadarAim(radarItem, pips))} m</small>
                    </span>
                  ))}
                </div>
                <div className="radar-detect">
                  <span>探测灵敏度</span>
                  <em>IR {Math.round((radarItem.sensitivityIr ?? 0) * 100)}%</em>
                  <em>EM {Math.round((radarItem.sensitivityEm ?? 0) * 100)}%</em>
                  <em>CS {Math.round((radarItem.sensitivityCs ?? 0) * 100)}%</em>
                </div>
              </div>
            )}

            <div className="signature-block">
              <div className="signature-head">
                <span>信号特征</span>
                <small>当前供电下的近似值</small>
              </div>
              <div className="signature-grid">
                <div>
                  <small>EM</small>
                  <b>{fmtInt(result.signatures.em)}</b>
                  <em>装甲 ×{fmtNum(result.signatures.armor.em, 2)}</em>
                </div>
                <div>
                  <small>IR</small>
                  <b>{fmtInt(result.signatures.ir)}</b>
                  <em>装甲 ×{fmtNum(result.signatures.armor.ir, 2)}</em>
                </div>
              </div>
              <div className="signature-cs">
                <span>CS 截面</span>
                <b>
                  {result.signatures.cs.x > 0 || result.signatures.cs.y > 0 || result.signatures.cs.z > 0
                    ? `${fmtInt(result.signatures.cs.x)} × ${fmtInt(result.signatures.cs.y)} × ${fmtInt(
                        result.signatures.cs.z,
                      )}`
                    : "—"}
                </b>
                <em>装甲 ×{fmtNum(result.signatures.armor.cs, 2)}</em>
              </div>
            </div>
            <p className="power-note">
              SCM 模式武器 / 护盾在线、量子待机；NAV 模式量子在线、武器 / 护盾离线。关闭系统或拆除组件后会重新自动分配电力、冷却与信号；
              EM/IR 按 erkul 的供电信号贡献近似计算，CS 为车体截面 × 装甲倍率；冷却需求同样是电力与热负载模型的估算值。
            </p>
          </div>
        </section>

        {ship.hardpoints.length > 0 && (
          <section className="detail-section calc-section" id="calc-weapons">
            <div className="section-head compact">
              <div className="section-head-text">
                <div className="eyebrow">
                  <span className="eyebrow-index">{sectionNo("weapons")}</span>
                  <span>HARDPOINTS</span>
                </div>
                <h2 className="section-title">枪炮挂点</h2>
              </div>
              <span className="section-side">{ship.hardpoints.length} 个</span>
            </div>
            <div className="loadout-list">
              {ship.hardpoints.map((hp) => {
                const gun = gunById.get(loadout.guns[hp.id] ?? "");
                const contribution = result.gunContributions.find((c) => c.hardpointId === hp.id);
                const range = sizeRangeLabel(hp.minSize ?? hp.size, hp.maxSize ?? hp.size);
                return (
                  <button
                    key={hp.id}
                    type="button"
                    className="loadout-row glass"
                    onClick={() => {
                      setGunQuery("");
                      setGunFilter("all");
                      setGunSizeFilter("all");
                      setGunSheet(hp.id);
                    }}
                    aria-label={`${hp.label}：${gun?.name ?? "未选择"}，点击更换武器`}
                  >
                    <span className="size-badge">S{hp.size}</span>
                    <span className="loadout-row-main">
                      <small>
                        {hp.label} · {range} · {hp.stockMountName}
                      </small>
                      <b>{gun?.name ?? "选择武器"}</b>
                      <em>
                        {gun ? `${gun.typeZh} · ${gun.manufacturer}` : "暂无可用武器"}
                        {hp.stockGunId && gun?.id === hp.stockGunId && <Tag tone="neutral">原厂</Tag>}
                      </em>
                    </span>
                    <span className="loadout-row-side">
                      <b>{fmtInt(contribution?.burstDps ?? 0)}</b>
                      <small>DPS</small>
                      <ChevronDown size={15} aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {ship.racks.length > 0 && (
          <section className="detail-section calc-section" id="calc-missiles">
            <div className="section-head compact">
              <div className="section-head-text">
                <div className="eyebrow">
                  <span className="eyebrow-index">{sectionNo("missiles")}</span>
                  <span>MISSILE RACKS</span>
                </div>
                <h2 className="section-title">导弹挂架</h2>
              </div>
              <span className="section-side">{rackSlotCount} 个挂位</span>
            </div>
            <div className="loadout-list">
              {ship.racks.map((shipRack) => {
                const entry = loadout.racks[shipRack.id];
                const rack = entry ? rackById.get(entry.rackId) : undefined;
                const sizes = rack?.slots?.length ? rack.slots : shipRack.slots.map((s) => s.size);
                const contribution = result.rackContributions.find((c) => c.rackId === shipRack.id);
                const range = sizeRangeLabel(shipRack.minSize ?? shipRack.size, shipRack.maxSize ?? shipRack.size);
                return (
                  <div className="rack-card glass" key={shipRack.id}>
                    <button
                      type="button"
                      className="rack-head"
                      onClick={() => {
                        setRackQuery("");
                        setRackSizeFilter("all");
                        setRackSheet(shipRack.id);
                      }}
                      aria-label={`${shipRack.label}：${rack?.name ?? "未选择挂架"}，点击更换挂架`}
                    >
                      <span className="size-badge rack">S{rack?.size ?? shipRack.size}</span>
                      <span className="loadout-row-main">
                        <small>
                          {shipRack.label} · 挂点 {range}
                        </small>
                        <b>{rack?.name ?? shipRack.stockRackName}</b>
                        <em>
                          {formatSlotSizes(sizes)} · 点击更换挂架
                          {rack?.id === shipRack.stockRackId && <Tag tone="neutral">原厂</Tag>}
                        </em>
                      </span>
                      <span className="loadout-row-side">
                        <b>{fmtInt(contribution?.damage ?? 0)}</b>
                        <small>总伤</small>
                        <ChevronDown size={15} aria-hidden="true" />
                      </span>
                    </button>
                    <div className="rack-slots">
                      {sizes.map((size, index) => {
                        const missile = missileById.get(entry?.missiles[index] ?? "");
                        return (
                          <button
                            key={`${shipRack.id}-slot-${index}`}
                            type="button"
                            className="rack-slot"
                            onClick={() => {
                              setMissileQuery("");
                              setMissileSheet({ rackSlotId: shipRack.id, index });
                            }}
                            aria-label={`${shipRack.label} ${index + 1} 号位：${missile?.name ?? "未选择导弹"}，点击更换导弹`}
                          >
                            <span className="rack-slot-tag">
                              {index + 1} 号位 <i>S{size}</i>
                            </span>
                            <b>{missile?.name ?? "选择导弹"}</b>
                            <em>{fmtInt(missile?.damageTotal ?? 0)} 伤害</em>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {COMPONENT_KINDS.map((kind) => renderComponentSection(kind))}

        <section className="detail-section calc-section" id="calc-flight">
          <div className="section-head compact">
            <div className="section-head-text">
              <div className="eyebrow">
                <span className="eyebrow-index">{sectionNo("flight")}</span>
                <span>FLIGHT &amp; ENGINES</span>
              </div>
              <h2 className="section-title">飞控与引擎</h2>
            </div>
            <span className="section-side">{flightSlots.length > 0 ? `${flightSlots.length} 个飞控槽` : "固定飞控"}</span>
          </div>
          {flightSlots.length > 0 ? (
            <div className="loadout-list">{flightSlots.map(renderComponentRow)}</div>
          ) : (
            <div className="glass card-note-box">这艘舰船的飞控由舰体固定提供，无法更换飞行叶片；下方显示当前飞行性能。</div>
          )}

          <div className="flight-panel glass">
            <div className="flight-panel-head">
              <span className="icon-tile"><Rocket size={19} aria-hidden="true" /></span>
              <div>
                <b>飞行性能</b>
                <small>由所选飞控叶片决定；主引擎与推进器为舰体固定部件，不在装配列表中。</small>
              </div>
            </div>
            <div className="flight-grid">
              <div>
                <span>SCM 速度</span>
                <b>{fmtInt(flight.scmSpeed)}</b>
                <em>m/s</em>
              </div>
              <div>
                <span>极速</span>
                <b>{fmtInt(flight.maxSpeed)}</b>
                <em>m/s</em>
              </div>
              <div>
                <span>俯仰 标准 / 加力</span>
                <b>
                  {fmtInt(flight.pitch)} <i>/</i> {fmtInt(flight.pitchBoosted)}
                </b>
                <em>°/s</em>
              </div>
              <div>
                <span>偏航 标准 / 加力</span>
                <b>
                  {fmtInt(flight.yaw)} <i>/</i> {fmtInt(flight.yawBoosted)}
                </b>
                <em>°/s</em>
              </div>
              <div>
                <span>滚转 标准 / 加力</span>
                <b>
                  {fmtInt(flight.roll)} <i>/</i> {fmtInt(flight.rollBoosted)}
                </b>
                <em>°/s</em>
              </div>
              <div>
                <span>加力前向</span>
                <b>{flight.boostForward > 0 ? fmtInt(flight.boostForward) : "—"}</b>
                <em>m/s</em>
              </div>
            </div>
          </div>
        </section>

        <section className="detail-section calc-section" aria-label="舰体基础">
          <div className="eyebrow">
            <span>PLATFORM</span>
          </div>
          <h2 className="detail-title">舰体基础</h2>
          <div className="platform-grid">
            <div className="platform-cell glass">
              <Shield size={17} aria-hidden="true" />
              <b>{fmtInt(ship.health)}</b>
              <span>船体 HP</span>
            </div>
            <div className="platform-cell glass">
              <Gauge size={17} aria-hidden="true" />
              <b>{fmtCompact(ship.cargo)}</b>
              <span>货舱 SCU</span>
            </div>
            <div className="platform-cell glass">
              <Zap size={17} aria-hidden="true" />
              <b>{ship.crewMax ?? ship.crewMin ?? "—"}</b>
              <span>最大乘员</span>
            </div>
            <div className="platform-cell glass">
              <Snowflake size={17} aria-hidden="true" />
              <b>{fmtCompact(ship.mass)}</b>
              <span>质量 kg</span>
            </div>
          </div>
        </section>

        <div className="calc-note glass">
          <Info size={16} aria-hidden="true" />
          <p>
            计算口径：驾驶位枪炮（按挂点尺寸范围）的爆发 / 持续 DPS 与 Alpha、所选导弹挂架与导弹的单轮总伤、护盾 HP
            / 有效回盾、动力装置供电段与 SCM 电力分配、冷却器有效制冷与估计热负载、雷达辅助瞄准的逐段供电曲线、量子引擎速度 /
            航程，以及飞控叶片决定的飞行性能。舰船与装备数据来自 erkul 公共目录（{data.meta.dataVersion ?? data.meta.wikiVersion}），蓝图、任务来自
            Star Citizen Wiki（{data.meta.wikiVersion}），行情来自 UEX。电力与冷却是对游戏模型的近似：手动分配不会超出供电预算，武器供电不足时
            DPS 按比例缩放；支持 SCM / NAV 模式、系统开关与空置组件；未计入炮塔 / 队友武器、距离衰减、目标抗性、完整热容与接线 / 损伤。配装结果仅供规划参考。
          </p>
        </div>
          </div>
        </div>
      </div>

      <BottomSheet
        open={shipSheet}
        onClose={() => setShipSheet(false)}
        title="选择舰船"
        subtitle={`${gunners.length} 艘 5.0 可配装舰船`}
      >
        <div className="search-box sheet-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={shipQuery}
            onChange={(e) => setShipQuery(e.target.value)}
            placeholder="搜索舰船、厂商或定位"
            aria-label="搜索可配装舰船"
          />
          {shipQuery && (
            <button type="button" className="clear-btn" onClick={() => setShipQuery("")} aria-label="清空搜索">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="option-list">
          {filteredGunners.map((s) => (
            <button
              key={s.id}
              type="button"
              className={classNames("option-row ship-option", s.id === ship.id && "selected")}
              onClick={() => {
                selectShip(s.id);
                setShipSheet(false);
              }}
            >
              <span className="option-thumb">
                <ShipImage ship={s} />
              </span>
              <span className="option-main">
                <b>{s.name}</b>
                <small>
                  {s.manufacturerZh} · {s.roleZh} · {s.sizeLabel}
                </small>
              </span>
              {s.id === ship.id ? (
                <Check size={18} className="option-check" aria-hidden="true" />
              ) : (
                <span className="option-side">
                  {s.hardpoints.length} 炮 · {s.components.length} 件
                </span>
              )}
            </button>
          ))}
          {filteredGunners.length === 0 && <p className="sheet-empty">没有匹配的舰船，换个关键词试试。</p>}
        </div>
      </BottomSheet>

      <BottomSheet
        open={!!activeHp}
        onClose={() => setGunSheet(null)}
        title={activeHp ? `选择武器 · ${activeHp.label}` : "选择武器"}
        subtitle={
          activeHp
            ? `挂点 ${sizeRangeLabel(activeHpMin, activeHpMax)} · 原厂枪座 ${activeHp.stockMountName} · ${gunPool.length} 款兼容武器`
            : undefined
        }
      >
        {activeHp && activeHpMin === activeHpMax && (
          <p className="sheet-hint">
            该挂点的枪座仅接受 <b>S{activeHpMax}</b> 武器；这是游戏硬点限制，无法装入其他尺寸。
          </p>
        )}
        <div className="search-box sheet-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={gunQuery}
            onChange={(e) => setGunQuery(e.target.value)}
            placeholder="搜索武器或制造商"
            aria-label="搜索武器"
          />
          {gunQuery && (
            <button type="button" className="clear-btn" onClick={() => setGunQuery("")} aria-label="清空搜索">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {gunSizes.length > 1 && (
          <div className="chip-scroll sheet-chips" aria-label="按武器尺寸筛选">
            <button
              type="button"
              className={classNames("chip", gunSizeFilter === "all" && "active")}
              onClick={() => setGunSizeFilter("all")}
            >
              全部尺寸
            </button>
            {gunSizes.map((size) => (
              <button
                key={size}
                type="button"
                className={classNames("chip", gunSizeFilter === size && "active")}
                onClick={() => setGunSizeFilter(size)}
              >
                S{size}
              </button>
            ))}
          </div>
        )}
        <div className="chip-scroll sheet-chips">
          {GUN_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={classNames("chip", gunFilter === f.id && "active")}
              onClick={() => setGunFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="option-list">
          {gunChoices.map((g) => {
            const selected = activeHp && loadout.guns[activeHp.id] === g.id;
            return (
              <button
                key={g.id}
                type="button"
                className={classNames("option-row gun-option", selected && "selected")}
                onClick={() => selectGun(g.id)}
              >
                <span className="option-mark">{fmtCompact(g.burstDps)}</span>
                <span className="option-main">
                  <b>{g.name}</b>
                  <small>
                    {g.typeZh} · {g.manufacturer}
                    {activeHp?.stockGunId === g.id ? " · 原厂" : ""}
                  </small>
                  <span className="option-tags">
                    <Tag tone="neutral">S{g.size}</Tag>
                    <Tag
                      tone={gunCategory(g) === "physical" ? "warn" : gunCategory(g) === "distortion" ? "neutral" : "accent"}
                    >
                      {GUN_FILTERS.find((f) => f.id === gunCategory(g))?.label ?? "武器"}
                    </Tag>
                    <Tag tone="neutral">{fmtInt(g.rpm)} RPM</Tag>
                    <Tag tone="neutral">{fmtInt(g.range)} m</Tag>
                  </span>
                </span>
                <span className="option-dps">
                  <b>{fmtInt(g.burstDps)}</b>
                  <small>爆发 DPS</small>
                  <em>持续 {fmtInt(g.sustainedDps)}</em>
                </span>
                {selected && <Check size={18} className="option-check" aria-hidden="true" />}
              </button>
            );
          })}
          {gunChoices.length === 0 && <p className="sheet-empty">没有符合条件的武器，换个筛选条件看看。</p>}
        </div>
      </BottomSheet>

      <BottomSheet
        open={!!activeShipRack}
        onClose={() => setRackSheet(null)}
        title={activeShipRack ? `更换导弹挂架 · ${activeShipRack.label}` : "更换导弹挂架"}
        subtitle={
          activeShipRack
            ? `挂点 ${sizeRangeLabel(activeShipRack.minSize ?? activeShipRack.size, activeShipRack.maxSize ?? activeShipRack.size)} · ${activeRackChoicesAll.length} 款兼容挂架`
            : undefined
        }
      >
        <div className="search-box sheet-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={rackQuery}
            onChange={(e) => setRackQuery(e.target.value)}
            placeholder="搜索挂架或制造商"
            aria-label="搜索导弹挂架"
          />
          {rackQuery && (
            <button type="button" className="clear-btn" onClick={() => setRackQuery("")} aria-label="清空搜索">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {activeRackSizes.length > 1 && (
          <div className="chip-scroll sheet-chips" aria-label="按挂架尺寸筛选">
            <button
              type="button"
              className={classNames("chip", rackSizeFilter === "all" && "active")}
              onClick={() => setRackSizeFilter("all")}
            >
              全部尺寸
            </button>
            {activeRackSizes.map((size) => (
              <button
                key={size}
                type="button"
                className={classNames("chip", rackSizeFilter === size && "active")}
                onClick={() => setRackSizeFilter(size)}
              >
                S{size}
              </button>
            ))}
          </div>
        )}
        <div className="option-list">
          {rackChoices.map((rack) => {
            const selected = activeRackEntry?.rackId === rack.id;
            return (
              <button
                key={rack.id}
                type="button"
                className={classNames("option-row gun-option", selected && "selected")}
                onClick={() => selectRack(rack.id)}
              >
                <span className="option-mark">S{rack.size}</span>
                <span className="option-main">
                  <b>{rack.name}</b>
                  <small>
                    {rack.manufacturer || "未知厂商"} · {formatSlotSizes(rack.slots)}
                  </small>
                  <span className="option-tags">
                    {rack.slots.length > 0 && <Tag tone="accent">最大 S{Math.max(...rack.slots)} 导弹</Tag>}
                    {activeShipRack?.stockRackId === rack.id && <Tag tone="neutral">原厂</Tag>}
                  </span>
                </span>
                <span className="option-dps">
                  <b>{rack.slots.length}</b>
                  <small>导弹位</small>
                  <em>S{rack.size} 挂架</em>
                </span>
                {selected && <Check size={18} className="option-check" aria-hidden="true" />}
              </button>
            );
          })}
          {rackChoices.length === 0 && <p className="sheet-empty">没有符合条件的挂架。</p>}
        </div>
      </BottomSheet>

      <BottomSheet
        open={!!activeMissileRack && !!(activeMissileRackData && missileSheet)}
        onClose={() => setMissileSheet(null)}
        title={
          activeMissileRack && missileSheet
            ? `选择导弹 · ${activeMissileRack.label} ${missileSheet.index + 1} 号位`
            : "选择导弹"
        }
        subtitle={activeMissileSize ? `S${activeMissileSize} 导弹位 · ${missileChoices.length} 款可选` : undefined}
      >
        <div className="search-box sheet-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={missileQuery}
            onChange={(e) => setMissileQuery(e.target.value)}
            placeholder="搜索导弹"
            aria-label="搜索导弹"
          />
          {missileQuery && (
            <button type="button" className="clear-btn" onClick={() => setMissileQuery("")} aria-label="清空搜索">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="option-list">
          {missileChoices.map((m) => {
            const selected = activeMissileCurrentId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={classNames("option-row gun-option", selected && "selected")}
                onClick={() => selectMissile(m.id)}
              >
                <span className="option-mark">{fmtCompact(m.damageTotal)}</span>
                <span className="option-main">
                  <b>{m.name}</b>
                  <small>
                    {m.manufacturer || "未知厂商"} · {m.subType}
                  </small>
                  <span className="option-tags">
                    <Tag tone={m.subType === "Torpedo" ? "warn" : "accent"}>{m.subType === "Torpedo" ? "鱼雷" : "导弹"}</Tag>
                    <Tag tone="neutral">锁定 {fmtNum(m.lockTime, 1)} s</Tag>
                    <Tag tone="neutral">{fmtInt(m.speed)} m/s</Tag>
                  </span>
                </span>
                <span className="option-dps">
                  <b>{fmtInt(m.damageTotal)}</b>
                  <small>单发伤害</small>
                  <em>{activeMissileSize ? `S${activeMissileSize} 导弹` : ""}</em>
                </span>
                {selected && <Check size={18} className="option-check" aria-hidden="true" />}
              </button>
            );
          })}
          {missileChoices.length === 0 && <p className="sheet-empty">没有找到匹配的导弹。</p>}
        </div>
      </BottomSheet>

      <BottomSheet
        open={!!activeCompSlot}
        onClose={() => setComponentSheet(null)}
        title={activeCompSlot ? `更换${COMPONENT_META[activeCompSlot.kind].title}` : "更换部件"}
        subtitle={
          activeCompSlot
            ? `${activeCompSlot.label} · 兼容 ${sizeRangeLabel(activeCompSlot.minSize, activeCompSlot.maxSize)} · ${compPool.length} 款可用`
            : undefined
        }
      >
        <div className="search-box sheet-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={compQuery}
            onChange={(e) => setCompQuery(e.target.value)}
            placeholder="搜索部件或制造商"
            aria-label="搜索部件"
          />
          {compQuery && (
            <button type="button" className="clear-btn" onClick={() => setCompQuery("")} aria-label="清空搜索">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {compClasses.length > 1 && (
          <div className="chip-scroll sheet-chips" aria-label="按部件级别筛选">
            <button
              type="button"
              className={classNames("chip", compClassFilter === "all" && "active")}
              onClick={() => setCompClassFilter("all")}
            >
              全部
            </button>
            {compClasses.map((cls) => (
              <button
                key={cls}
                type="button"
                className={classNames("chip", compClassFilter === cls && "active")}
                onClick={() => setCompClassFilter(cls)}
              >
                {compClassZh(cls)}
              </button>
            ))}
          </div>
        )}
        <div className="option-list">
          {activeCompSlot?.editable && (
            <button
              type="button"
              className={classNames("option-row component-option is-empty-option", activeCompCurrentId === "" && "selected")}
              onClick={() => selectComponent("")}
            >
              <span className="option-mark">空</span>
              <span className="option-main">
                <b>空置</b>
                <small>拆除当前部件，槽位留空</small>
              </span>
              <span className="option-dps">
                <b>—</b>
                <small>不占用电力和冷却</small>
              </span>
              {activeCompCurrentId === "" && <Check size={18} className="option-check" aria-hidden="true" />}
            </button>
          )}
          {compChoices.map((item) => {
            const selected = activeCompCurrentId === item.id;
            const primary = componentPrimary(item);
            const currentScore = activeCompCurrent ? componentScore(activeCompCurrent) : 0;
            const delta = currentScore > 0 ? ((primary.value - currentScore) / currentScore) * 100 : 0;
            return (
              <button
                key={item.id}
                type="button"
                className={classNames("option-row gun-option component-option", selected && "selected")}
                onClick={() => selectComponent(item.id)}
              >
                <span className="option-mark">{item.grade || "—"}</span>
                <span className="option-main">
                  <b>{componentDisplayName(item)}</b>
                  <small>
                    {item.kind === "flight"
                      ? `${item.name} · ${item.manufacturer}`
                      : `${compClassZh(item.itemClass)} · ${item.manufacturer}`}
                    {activeCompSlot?.stockItemId === item.id ? " · 原厂" : ""}
                  </small>
                  <span className="option-tags">
                    <Tag tone="neutral">S{item.size}</Tag>
                    <Tag tone="accent">{componentTypeLabel(item)}</Tag>
                    {item.grade && <Tag tone="neutral">{item.grade} 级</Tag>}
                    {item.kind === "flight" && item.flight && (
                      <Tag tone="neutral">
                        俯仰 {fmtInt(item.flight.pitch)} · 偏航 {fmtInt(item.flight.yaw)} · 滚转 {fmtInt(item.flight.roll)}
                      </Tag>
                    )}
                  </span>
                </span>
                <span className="option-dps">
                  <b>{primary.text}</b>
                  <small>{primary.unit}</small>
                  <em className={delta > 0.05 ? "up" : delta < -0.05 ? "down" : undefined}>
                    {selected || Math.abs(delta) < 0.05
                      ? selected
                        ? "当前选用"
                        : "与当前持平"
                      : `较当前 ${delta > 0 ? "+" : ""}${fmtNum(delta, 1)}%`}
                  </em>
                </span>
                {selected && <Check size={18} className="option-check" aria-hidden="true" />}
              </button>
            );
          })}
          {compChoices.length === 0 && <p className="sheet-empty">没有符合条件的部件，换个筛选条件看看。</p>}
        </div>
      </BottomSheet>

      <BottomSheet
        open={loadoutsOpen}
        onClose={() => setLoadoutsOpen(false)}
        title="我的方案"
        subtitle={loadouts.length > 0 ? `${loadouts.length} 套保存在本机的方案` : undefined}
      >
        {loadouts.length === 0 ? (
          <p className="sheet-empty">还没有保存方案。在上方输入名字，点「保存方案」即可留档。</p>
        ) : (
          <div className="saved-loadout-list">
            {loadouts.map((saved) => (
              <div className="saved-loadout-row" key={saved.id}>
                <button type="button" className="option-row saved-loadout-open" onClick={() => loadSavedLoadout(saved)}>
                  <span className="option-main">
                    <b>{saved.name}</b>
                    <small>
                      {saved.shipName} · {fmtInt(saved.dps)} DPS · {new Date(saved.createdAt).toLocaleDateString()}
                    </small>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn saved-loadout-delete"
                  aria-label={`删除方案 ${saved.name}`}
                  onClick={() => deleteSavedLoadout(saved)}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="sheet-hint">方案只保存在这台设备上。载入方案会替换当前配装；如果方案属于其他舰船，会自动切换舰船。</p>
      </BottomSheet>

      <BottomSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="分享 / 导入方案"
        subtitle={`${ship.name} · 当前配置`}
      >
        <div className="share-block">
          <h3 className="sheet-section-title">分享当前方案</h3>
          <p className="sheet-hint">分享码只记录与原厂不同的部分；导入时会按目标舰船的兼容挂点重新校验。</p>
          <textarea
            className="share-code"
            readOnly
            value={shareCode}
            aria-label="当前方案的分享码"
            onFocus={(event) => event.currentTarget.select()}
          />
          <button type="button" className="btn btn-secondary btn-block" id="copy-share-code" onClick={handleCopyShare}>
            <Copy size={16} aria-hidden="true" />
            复制分享码
          </button>
        </div>
        <div className="share-block">
          <h3 className="sheet-section-title">导入分享码</h3>
          <p className="sheet-hint">粘贴分享码后导入；需要切换到其他舰船时会自动切换。</p>
          <textarea
            className="share-code share-code-input"
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            placeholder="在此粘贴分享码"
            aria-label="导入分享码"
            spellCheck={false}
          />
          <button
            type="button"
            className="btn btn-primary btn-block"
            id="import-share-code"
            onClick={handleImportShare}
            disabled={!importText.trim()}
          >
            <Download size={16} aria-hidden="true" />
            导入方案
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={shoppingOpen}
        onClose={() => setShoppingOpen(false)}
        title="购物清单"
        subtitle={shoppingTotal > 0 ? `${shoppingTotal} 件与原厂不同的装备` : undefined}
      >
        {shoppingItems.length === 0 ? (
          <p className="sheet-empty">当前配装与原厂一致，没有需要采购的装备。</p>
        ) : (
          <>
            <div className="shopping-list">
              {(["武器", "导弹", "部件"] as const).map((group) => {
                const groupItems = shoppingItems.filter((item) => item.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <section className="shopping-group" key={group}>
                    <h3 className="shopping-group-title">{group}</h3>
                    <div className="shopping-rows">
                      {groupItems.map((item) => (
                        <div className="shopping-row" key={item.id}>
                          <b>{item.name}</b>
                          <span>{item.detail}</span>
                          <em>×{item.qty}</em>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
            <button type="button" className="btn btn-secondary btn-block" id="copy-shopping-list" onClick={handleCopyShopping}>
              <Copy size={16} aria-hidden="true" />
              复制清单
            </button>
          </>
        )}
        <p className="sheet-hint">清单是与原厂配置的差集，逐项列出需要更换的装备，不包含价格和采购地点。</p>
      </BottomSheet>
    </div>
  );
}
