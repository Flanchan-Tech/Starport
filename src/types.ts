export interface DamageVector {
  physical: number;
  energy: number;
  distortion: number;
  thermal: number;
  biochemical: number;
  stun: number;
}

export interface Gun {
  id: string;
  name: string;
  size: number;
  className: string;
  weaponClass: string;
  type: string;
  typeZh: string;
  rpm: number;
  range: number;
  capacity: number;
  burstDps: number;
  sustainedDps: number;
  alpha: number;
  damage: DamageVector;
  manufacturer: string;
  image: string;
  requiredTags: string[];
  /** Power consumption for the weapon pool (erkul: ceil of the sum of these units). */
  powerUnits: number;
  /** Online-state EM / IR signature contributions at full power. */
  emNominal: number;
  irNominal: number;
}

export interface Missile {
  id: string;
  name: string;
  size: number;
  subType: string;
  className: string;
  damageTotal: number;
  damage: DamageVector;
  lockTime: number;
  lockRange: number;
  speed: number;
  range: number;
  manufacturer: string;
  image: string;
}

export interface Rack {
  id: string;
  name: string;
  size: number;
  className: string;
  slots: number[];
  maxMissiles: number;
  manufacturer: string;
  requiredTags: string[];
}

export type ComponentKind = "shield" | "power" | "cooler" | "quantum" | "radar" | "flight" | "life";

export interface PowerRange {
  start: number;
  modifier: number;
  band: string;
}

export interface FlightStats {
  scmSpeed: number;
  maxSpeed: number;
  boostForward: number;
  boostBackward: number;
  pitch: number;
  yaw: number;
  roll: number;
  pitchBoosted: number;
  yawBoosted: number;
  rollBoosted: number;
}

export interface ComponentItem {
  id: string;
  kind: ComponentKind;
  name: string;
  size: number;
  grade: string;
  itemClass: string;
  className: string;
  subType: string;
  manufacturer: string;
  powerDraw: number;
  powerOutput: number;
  coolantDraw: number;
  coolantOutput: number;
  shieldHp: number;
  shieldRegen: number;
  shieldRegenDelay: number;
  shieldDownDelay: number;
  quantumSpeed: number;
  fuelPerGm: number;
  spoolTime: number;
  cooldownTime: number;
  aimMin: number;
  aimMax: number;
  sensitivityIr: number;
  sensitivityEm: number;
  sensitivityCs: number;
  sensitivityResource: number;
  flight: FlightStats | null;
  tags: string[];
  requiredTags: string[];
  image: string;
  description: string;
  /** Maximum and minimum power pips from the Online flow (erkul `H()`). */
  powerUnits: number;
  powerMinFraction: number;
  powerFloor: number;
  powerRanges: PowerRange[];
  powerUnitKind: string;
  /** Signature contribution emitted by this component when powered (erkul Online state). */
  emNominal: number;
  irNominal: number;
}

export interface ShipComponentSlot {
  id: string;
  kind: ComponentKind;
  label: string;
  portName: string;
  minSize: number;
  maxSize: number;
  size: number;
  stockItemId: string | null;
  stockItemName: string;
  stockItemClass: string;
  editable: boolean;
  availableTags: string[];
  /** Ship-family tag(s) from the flight-controller port; matched against a blade's tags[]. */
  bladeTags: string[];
}

export interface RackSlot {
  size: number;
  stockMissileId: string;
}

export interface ShipRack {
  id: string;
  label: string;
  portName: string;
  size: number;
  minSize: number;
  maxSize: number;
  stockRackId: string;
  stockRackName: string;
  editable: boolean;
  availableTags: string[];
  slots: RackSlot[];
}

export interface ShipHardpoint {
  id: string;
  label: string;
  portName: string;
  size: number;
  minSize: number;
  maxSize: number;
  stockMountName: string;
  stockGunId: string | null;
  stockGunName: string;
  editable: boolean;
  availableTags: string[];
}

export interface StockWeapon {
  name: string;
  dps: number;
  sustainedDps: number;
  alpha: number;
  uuid: string;
}

export interface ShipWeaponry {
  pilotDps: number;
  pilotAlpha: number;
  pilotSustainedDps: number;
  turretDps: number;
  missileCount: number;
  missileDamage: number;
  fixedWeapons: StockWeapon[];
}

export interface ShipPrice {
  price: number | null;
  terminal: string;
  location: string;
  system: string;
}

export interface Ship {
  id: string;
  name: string;
  gameName: string;
  slug: string;
  manufacturer: string;
  manufacturerZh: string;
  career: string;
  careerZh: string;
  role: string;
  roleZh: string;
  sizeClass: number;
  sizeLabel: string;
  description: string;
  descriptionEn: string;
  status: string;
  crewMin: number | null;
  crewMax: number | null;
  cargo: number;
  mass: number;
  health: number;
  shieldHp: number;
  shieldRegen: number;
  speedScm: number;
  speedMax: number;
  agility: { pitch: number; yaw: number; roll: number };
  quantumSpeed: number;
  quantumRange: number;
  quantumFuel: number;
  dimensions: { length: number; width: number; height: number };
  msrp: number | null;
  pledgeUrl: string;
  webUrl: string;
  addedIn: string;
  loaner: string[];
  image: string;
  imageFull: string;
  imageLocal: string;
  gallery: string[];
  weaponry: ShipWeaponry;
  hardpoints: ShipHardpoint[];
  racks: ShipRack[];
  components: ShipComponentSlot[];
  pricesBuy: ShipPrice[];
  pricesRent: ShipPrice[];
  version: string;
  updatedAt: string;
  /** Fixed WeaponGun power pool size from the ship's powerPools. */
  weaponPoolSize: number;
  /** Maximum number of shield generators that can draw power (erkul maxItemCount). */
  shieldMaxItemCount: number;
  /** Armor multipliers for EM / IR / cross-section signatures. */
  armorSignals: { em: number; ir: number; cs: number };
  /** Base cross-section dimensions from the vehicle definition (before armor multiplier). */
  crossSection: { x: number; y: number; z: number };
  dataVersion?: string;
  /** True for old Wiki rows that erkul 5.0 does not contain (mostly special editions). */
  isStale?: boolean;
}

export interface BlueprintIngredient {
  name: string;
  kind: string;
  scu: number | null;
  qty: number | null;
}

export interface Blueprint {
  id: string;
  name: string;
  key: string;
  type: string;
  typeLabel: string;
  subType: string;
  craftSeconds: number;
  craftLabel: string;
  ingredientCount: number;
  missionCount: number;
  defaultAvailable: boolean;
  ingredients: BlueprintIngredient[];
  webUrl: string;
  version: string;
}

export interface BlueprintCraftProperty {
  key: string;
  label: string;
  better: "higher" | "lower" | "neutral";
}

export interface BlueprintCraftModifier {
  key: string;
  label: string;
  better: "higher" | "lower" | "neutral";
  type: "linear" | "linear_integer_additive";
  qualityRange: [number, number];
  atMin: number | null;
  atMax: number | null;
  /** [quality_min, quality_max, modifier_at_start, modifier_at_end] rows. */
  segments: [number, number, number, number][];
  unitFormat?: string | null;
}

export interface BlueprintCraftMaterial {
  name: string;
  kind: string;
  uuid: string | null;
  scu: number | null;
  qty: number | null;
  minQuality: number;
}

export interface BlueprintCraftGroup {
  key: string;
  name: string;
  required: number;
  material: BlueprintCraftMaterial;
  modifiers: BlueprintCraftModifier[];
}

export interface BlueprintCraftRecipe {
  complex: boolean;
  properties?: BlueprintCraftProperty[];
  groups?: BlueprintCraftGroup[];
  base?: Record<string, number>;
}

export interface BlueprintCraftingData {
  meta: {
    source: string;
    formula: string;
    generatedAt: string;
    gameVersion: string | null;
    recipeCount: number;
    supportedCount: number;
    complexCount: number;
  };
  recipes: Record<string, BlueprintCraftRecipe>;
}

export type WikeloKind = "ship" | "vehicle" | "weapon" | "armor" | "gear" | "currency";

export interface WikeloEntry {
  id: string;
  kind: WikeloKind;
  missionName: string;
  displayName: string;
  reward: string;
  rewardItems: string[];
  recipe: string;
  recipeItems: string[];
  reputationRequired: number;
  reputationReward: number;
  dateUpdated: string;
  patch: string;
  description?: string;
  notes?: string;
  /** Vehicle rewards link to the matching ship record. */
  shipId?: string;
  shipName?: string;
  /** Local thumbnail, present only when the file actually exists in the bundle. */
  imageUrl?: string;
  /** "base" means this newer special has no independent ship record yet. */
  detailMode?: "special" | "base";
}

export interface WikeloData {
  meta: {
    source: string;
    sourceUrl: string;
    dataUpdated: string;
    patch: string;
    generatedAt: string;
    entryCount: number;
    kindCounts: Record<string, number>;
    vehicleLinks: { special: number; base: number; none: number };
    excludedInactiveItems: number;
    wikeloShipCount: number;
    normalShipCount: number;
  };
  entries: WikeloEntry[];
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  giver: string;
  faction: string;
  illegal: boolean;
  legality: string;
  rewardMin: number;
  rewardMax: number;
  currency: string;
  timeMinutes: number | null;
  systems: string[];
  hasCombat: boolean;
  hasHauling: boolean;
  hasBlueprints: boolean;
  shareable: boolean;
  onceOnly: boolean;
  released: boolean;
  maxPlayers: number;
  rewardScope: string;
  rank: number;
  version: string;
  webUrl: string;
}

export interface UexCategory {
  id: number;
  name: string;
  nameZh: string;
  section: string;
  sectionZh: string;
  count: number;
}

export interface UexItem {
  id: number;
  name: string;
  categoryId: number;
  category: string;
  categoryZh: string;
  section: string;
  sectionZh: string;
  company: string;
  size: string;
  slug: string;
  uuid: string;
  color: string;
  gameVersion: string;
}

export interface Commodity {
  id: number;
  name: string;
  code: string;
  slug: string;
  kind: string;
  priceBuy: number;
  priceSell: number;
  weightScu: number;
  isIllegal: boolean;
  isRefined: boolean;
  isRaw: boolean;
  wiki: string;
}

export interface NewsItem {
  id: number;
  title: string;
  channel: string;
  series: string;
  date: string;
  url: string;
}

export interface MetaInfo {
  generatedAt: string;
  wikiVersion: string;
  gameVersionLive: string;
  dataVersion?: string;
  erkulVersion?: string;
  updatedAt?: string;
  /** Set when the ship / equipment datasets were refreshed from the live updater. */
  runtimeSource?: "bundled" | "runtime";
  runtimeUpdatedAt?: string;
  counts: Record<string, number>;
  sources: { name: string; url: string; data: string }[];
}

export interface TradeTerminal {
  i: number;
  n: string;
  l: string;
  sys: string;
  auto: boolean;
  safe: boolean;
}

export interface TradeCommodity {
  i: number;
  n: string;
  slug: string;
  kind: string;
  illegal: boolean;
}

/** Compact UEX route edge: commodity / from / to / buy / sell / stock / demand / Gm. */
export interface TradeEdge {
  c: number;
  f: number;
  t: number;
  b: number;
  s: number;
  q: number;
  d: number;
  g: number;
}

export interface TradeData {
  meta: {
    source: string;
    sourceUrl: string;
    fetchedAt: string;
    routeCount: number;
    terminalCount: number;
    commodityCount: number;
    systemCount: number;
    note: string;
  };
  systems: string[];
  terminals: TradeTerminal[];
  commodities: TradeCommodity[];
  routes: TradeEdge[];
}

export interface MiningLaser {
  id: number;
  uuid: string;
  name: string;
  manufacturer: string;
  size: number;
  slots: number;
  power: number;
  powerMin: number;
  optimalRange: number;
  maxRange: number;
  price: number | null;
  mods: Record<string, number>;
}

export interface MiningModule {
  id: number;
  uuid: string;
  name: string;
  manufacturer: string;
  active: boolean;
  charges: number | null;
  duration: number | null;
  powerModifier: number;
  price: number | null;
  mods: Record<string, number>;
}

export interface MiningGadget {
  id: number;
  uuid: string;
  name: string;
  manufacturer: string;
  powerModifier: number;
  price: number | null;
  mods: Record<string, number>;
}

export interface MiningData {
  meta: {
    source: string;
    sourceUrls: string[];
    fetchedAt: string;
    counts: { lasers: number; modules: number; gadgets: number };
    formula: string;
    note: string;
  };
  lasers: MiningLaser[];
  modules: MiningModule[];
  gadgets: MiningGadget[];
}

export interface Datasets {
  ships: Ship[];
  guns: Gun[];
  missiles: Missile[];
  racks: Rack[];
  components: ComponentItem[];
  blueprints: Blueprint[];
  blueprintCrafting: BlueprintCraftingData;
  wikelo: WikeloData;
  missions: Mission[];
  uexCategories: UexCategory[];
  uexItems: UexItem[];
  commodities: Commodity[];
  news: NewsItem[];
  trade: TradeData;
  mining: MiningData;
  meta: MetaInfo;
}

export interface UexPriceRow {
  terminal_name?: string;
  city_name?: string | null;
  star_system_name?: string;
  planet_name?: string | null;
  outpost_name?: string | null;
  price_buy?: number;
  price_sell?: number;
  scu_buy?: number | null;
  scu_sell?: number | null;
  price_buy_avg?: number;
  price_sell_avg?: number;
  date_modified?: number;
  game_version?: string;
}

export interface CommodityPriceRow extends UexPriceRow {
  price_buy?: number;
  price_sell?: number;
  scu_buy?: number | null;
  scu_sell?: number | null;
}

export interface RsiStatus {
  summaryStatus?: string;
  systems?: { name: string; status: string; unresolvedIssues?: unknown[] }[];
}

export interface LoadoutPower {
  weapon: number;
  shield: number;
  cooler: number;
  radar: number;
  engine: number;
  lifeSupport: number;
  quantum: number;
}

export interface SavedRackLoadout {
  rackId: string;
  missiles: string[];
}

export interface SavedLoadout {
  id: string;
  name: string;
  shipId: string;
  shipName: string;
  guns: Record<string, string>;
  /** Rack hardpoint id -> chosen rack + one missile id per slot. Missing in v0.1 saves. */
  racks?: Record<string, SavedRackLoadout>;
  /** Component slot id -> chosen component item id. Missing in v0.1 saves. */
  components?: Record<string, string>;
  /** Power allocation in pips per system. Missing in v0.2 and earlier saves. */
  power?: LoadoutPower;
  powerAuto?: boolean;
  /** Game mode whose power model is being simulated. Missing in older saves = SCM. */
  shipMode?: "SCM" | "NAV";
  /** Powered-off systems/components. Keys are family ("weapon", "shield", ...) or component slot id. Missing = all on. */
  disabled?: Record<string, boolean>;
  /** Legacy v0.1 field (one missile per rack hardpoint); ignored when racks is present. */
  missiles?: Record<string, string>;
  createdAt: number;
  dps: number;
  sustained: number;
}
