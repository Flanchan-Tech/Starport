import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@babel/parser";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "_research", "i18n-source.json");
const ZH = /[\u4e00-\u9fff]/;
const ZH_PUNCT = "，。：；！？、「」『』（）【】《》—…·";

function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}

function collectFiles(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "datasets") continue;
      result.push(...collectFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      result.push(full);
    }
  }
  return result;
}

const literals = new Map();
const jsxTexts = new Map();
const templates = new Map();

function add(map, key, rel) {
  if (!key) return;
  const existing = map.get(key);
  if (existing) existing.add(rel);
  else map.set(key, new Set([rel]));
}

function walk(node, rel) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, rel);
    return;
  }
  if (typeof node.type === "string") {
    if (node.type === "StringLiteral") {
      const value = node.value;
      if (ZH.test(value)) add(literals, normalize(value), rel);
    } else if (node.type === "JSXText") {
      const value = normalize(node.value);
      if (value && ZH.test(value)) add(jsxTexts, value, rel);
    } else if (node.type === "TemplateLiteral") {
      const parts = node.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw);
      if (node.expressions.length === 0) {
        const value = normalize(parts[0] ?? "");
        if (value && ZH.test(value)) add(literals, value, rel);
      } else {
        const joined = parts
          .map((part, index) => part + (index < parts.length - 1 ? `{${index}}` : ""))
          .join("");
        const sourcePattern = normalize(joined);
        if (
          (ZH.test(sourcePattern) || [...ZH_PUNCT].some((char) => sourcePattern.includes(char))) &&
          sourcePattern.length <= 320
        ) {
          add(templates, sourcePattern, rel);
        }
      }
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") {
      continue;
    }
    if (value && typeof value === "object") walk(value, rel);
  }
}

for (const file of collectFiles(SRC)) {
  const rel = path.relative(SRC, file);
  const source = fs.readFileSync(file, "utf8");
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["jsx", "typescript"],
    errorRecovery: true,
  });
  walk(ast, rel);
}

// Data labels and identity strings.
const DATASETS = path.join(SRC, "datasets");
const load = (name) => JSON.parse(fs.readFileSync(path.join(DATASETS, name), "utf8"));
const ships = load("ships.json");
const categories = load("uex-categories.json");
const items = load("uex-items.json");
const guns = load("guns.json");
const meta = load("meta.json");
const blueprints = load("blueprints.json");

const labelEn = {};
const labelConflicts = {};
const labelSources = {};
const addLabel = (zhValue, enValue, field) => {
  if (!zhValue || typeof zhValue !== "string" || !ZH.test(zhValue) || !enValue) return;
  if (labelEn[zhValue] !== undefined && labelEn[zhValue] !== enValue) {
    labelConflicts[zhValue] = [...new Set([...(labelConflicts[zhValue] ?? []), labelEn[zhValue], enValue])];
  } else if (labelEn[zhValue] === undefined) {
    labelEn[zhValue] = enValue;
  }
  labelSources[zhValue] = [...new Set([...(labelSources[zhValue] ?? []), field])];
};

for (const ship of ships) {
  addLabel(ship.manufacturerZh, ship.manufacturer, "ship.manufacturer");
  addLabel(ship.careerZh, ship.career, "ship.career");
  addLabel(ship.roleZh, ship.role, "ship.role");
}
for (const category of categories) {
  addLabel(category.nameZh, category.name, "uex.category");
  addLabel(category.sectionZh, category.section, "uex.section");
}
for (const item of items) {
  addLabel(item.categoryZh, item.category, "uexItem.category");
  addLabel(item.sectionZh, item.section, "uexItem.section");
}
for (const gun of guns) {
  addLabel(gun.typeZh, gun.type, "gun.type");
}

const manualLabels = {
  可飞行: "Flight Ready",
  未知: "Unknown",
  概念: "Concept",
  未命名蓝图: "Unnamed Blueprint",
  光灯节: "Luminalia",
  火红节: "Red Festival",
  舰队周: "Invictus Launch Week",
  奠基节: "Foundation Festival",
};
for (const [key, value] of Object.entries(manualLabels)) {
  labelEn[key] = value;
  labelSources[key] = [...new Set([...(labelSources[key] ?? []), "manual"])];
}

const manualStringsEn = {
  "星港": "Starport",
  "5.0 舰船、枪炮、导弹、挂架、组件、飞控叶片、电力/冷却/信号数据":
    "5.0 ships, guns, missiles, racks, components, flight blades, power/cooling/signal data",
  "蓝图、任务、情报；未在 erkul 5.0 收录的旧版特殊变体":
    "Blueprints, missions and news; legacy special variants not in erkul 5.0",
  "物品图鉴、商品行情、物价": "Item codex, commodity market and prices",
  "官网头图视频与海报": "Official homepage hero video and poster",
};

const dataLabelKeys = new Set(Object.keys(labelEn));
const allLabelRecords = [
  [ships, ["manufacturerZh", "careerZh", "roleZh", "status"]],
  [categories, ["nameZh", "sectionZh"]],
  [guns, ["typeZh"]],
  [blueprints, ["name"]],
];
for (const [records, fields] of allLabelRecords) {
  for (const record of records) {
    for (const field of fields) {
      const value = record[field];
      if (value && ZH.test(value)) dataLabelKeys.add(value);
    }
  }
}

// Ship hardpoint/rack/component labels are generated Chinese labels nested in
// the ship records (for example "左挂点" or "弹舱挂架"). They appear throughout
// the calculator and ship detail pages.
for (const ship of ships) {
  for (const field of ["hardpoints", "racks", "components"]) {
    for (const item of ship[field] ?? []) {
      if (item.label && ZH.test(item.label)) dataLabelKeys.add(item.label);
    }
  }
}
for (const source of meta.sources ?? []) {
  if (source.data) dataLabelKeys.add(source.data);
}

add(literals, "星港 · 星际公民辅助终端", "index.html");

const staticKeys = new Set([...literals.keys(), ...jsxTexts.keys(), ...dataLabelKeys, ...Object.keys(manualStringsEn)]);
const result = {
  static: [...staticKeys].sort(),
  literals: [...literals.keys()].sort(),
  jsx: [...jsxTexts.keys()].sort(),
  templates: [...templates.keys()].sort(),
  labelEn,
  labelConflicts,
  labelSources,
  manualStringsEn,
};
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
console.log(
  "static",
  result.static.length,
  "literals",
  result.literals.length,
  "jsx",
  result.jsx.length,
  "templates",
  result.templates.length,
  "label conflicts",
  Object.keys(labelConflicts).length,
);
console.log("templates:", result.templates.slice(0, 30));
