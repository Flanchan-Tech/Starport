import collections
import glob
import json
import os
import re

from pathlib import Path
ROOT = str(Path(__file__).resolve().parents[1])
SRC = os.path.join(ROOT, "src")
OUT = os.path.join(ROOT, "_research", "i18n-source.json")
ZH = re.compile(r"[\u4e00-\u9fff]")
ZH_PUNCT = "，。：；！？、「」『』（）【】《》—…·"
CODEY = re.compile(r"Array\.from\(|=>|\bfunction\b|\breturn\b|\bconst\b|\blet\b|;\s*$")


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def split_template(content: str):
    """Split on top-level ${...} expressions, respecting nested braces."""
    parts = []
    start = 0
    i = 0
    n = len(content)
    while i < n:
        if content.startswith("${", i):
            parts.append(content[start:i])
            depth = 1
            j = i + 2
            while j < n and depth:
                ch = content[j]
                if ch == "{":
                    depth += 1
                elif ch == "}":
                    depth -= 1
                j += 1
            if depth:
                return None
            i = j
            start = i
        else:
            i += 1
    parts.append(content[start:])
    return parts


literal_re = re.compile(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', re.S)
backtick_re = re.compile(r"`((?:\\.|[^`\\])*)`", re.S)
jsx_text_re = re.compile(r">([^<>{}]*[\u4e00-\u9fff][^<>{}]*)<")

literals = collections.defaultdict(set)
jsx_texts = collections.defaultdict(set)
templates = collections.defaultdict(set)
files = sorted(
    glob.glob(os.path.join(SRC, "**", "*.ts"), recursive=True)
    + glob.glob(os.path.join(SRC, "**", "*.tsx"), recursive=True)
)

for path in files:
    rel = os.path.relpath(path, SRC)
    if f"{os.sep}datasets{os.sep}" in rel:
        continue
    source = open(path, encoding="utf-8", errors="replace").read()

    # Plain quoted literals (also covers backtick literals with no expression below).
    for match in literal_re.finditer(source):
        text = match.group(0)[1:-1]
        if ZH.search(text):
            key = normalize(text)
            if key:
                literals[key].add(rel)

    for match in jsx_text_re.finditer(source):
        key = normalize(match.group(1))
        if key and not CODEY.search(key) and len(key) <= 260:
            jsx_texts[key].add(rel)

    for match in backtick_re.finditer(source):
        content = match.group(1)
        if not ZH.search(content) and not any(char in ZH_PUNCT for char in content):
            continue
        if "${" not in content:
            key = normalize(content)
            if key and ZH.search(key):
                literals[key].add(rel)
            continue
        parts = split_template(content)
        if parts is None:
            continue
        source_pattern = "".join(
            part + (f"{{{i}}}" if i < len(parts) - 1 else "") for i, part in enumerate(parts)
        )
        source_pattern = normalize(source_pattern)
        if not ZH.search(source_pattern) and not any(char in ZH_PUNCT for char in source_pattern):
            continue
        if CODEY.search(source_pattern) or len(source_pattern) > 320:
            continue
        templates[source_pattern].add(rel)

# Include the document title, which lives in index.html rather than a component.
literals["星港 · 星际公民辅助终端"].add("index.html")

# Data labels, with English pairs taken from the datasets.
DATASETS = os.path.join(SRC, "datasets")


def load(name):
    with open(os.path.join(DATASETS, name), encoding="utf-8") as handle:
        return json.load(handle)


ships = load("ships.json")
categories = load("uex-categories.json")
items = load("uex-items.json")
guns = load("guns.json")
meta = load("meta.json")
blueprints = load("blueprints.json")

label_en = {}
label_conflicts = collections.defaultdict(set)
label_sources = collections.defaultdict(set)


def add_label(zh_value, en_value, field):
    if not zh_value or not isinstance(zh_value, str) or not ZH.search(zh_value):
        return
    if not en_value:
        return
    previous = label_en.get(zh_value)
    if previous is not None and previous != en_value:
        label_conflicts[zh_value].add(previous)
        label_conflicts[zh_value].add(en_value)
    else:
        label_en[zh_value] = en_value
    label_sources[zh_value].add(field)


for ship in ships:
    add_label(ship.get("manufacturerZh"), ship.get("manufacturer"), "ship.manufacturer")
    add_label(ship.get("careerZh"), ship.get("career"), "ship.career")
    add_label(ship.get("roleZh"), ship.get("role"), "ship.role")

for category in categories:
    add_label(category.get("nameZh"), category.get("name"), "uex.category")
    add_label(category.get("sectionZh"), category.get("section"), "uex.section")

for item in items:
    add_label(item.get("categoryZh"), item.get("category"), "uexItem.category")
    add_label(item.get("sectionZh"), item.get("section"), "uexItem.section")

for gun in guns:
    add_label(gun.get("typeZh"), gun.get("type"), "gun.type")

# These fields have no English pair in the datasets; the UI meaning is unambiguous.
manual_labels = {
    "可飞行": "Flight Ready",
    "未知": "Unknown",
    "概念": "Concept",
    "未命名蓝图": "Unnamed Blueprint",
    "光灯节": "Luminalia",
    "火红节": "Red Festival",
    "舰队周": "Invictus Launch Week",
    "奠基节": "Foundation Festival",
}
for zh_value, en_value in manual_labels.items():
    label_en[zh_value] = en_value
    label_sources[zh_value].add("manual")

# Meta source descriptions and identity strings that are not in JSX.
manual_strings_en = {
    "5.0 舰船、枪炮、导弹、挂架、组件、飞控叶片、电力/冷却/信号数据": "5.0 ships, guns, missiles, racks, components, flight blades, power/cooling/signal data",
    "蓝图、任务、情报；未在 erkul 5.0 收录的旧版特殊变体": "Blueprints, missions and news; legacy special variants not in erkul 5.0",
    "物品图鉴、商品行情、物价": "Item codex, commodity market and prices",
    "官网头图视频与海报": "Official homepage hero video and poster",
    "星港": "Starport",
}

data_label_keys = set(label_en)
# Labels present in Chinese but without an English counterpart are translated too.
for field_name, fields in {
    "ship": ["manufacturerZh", "careerZh", "roleZh", "status"],
    "uex": ["nameZh", "sectionZh"],
    "gun": ["typeZh"],
    "blueprint": ["name"],
}.items():
    if field_name == "ship":
        records = ships
    elif field_name == "uex":
        records = categories
    elif field_name == "gun":
        records = guns
    else:
        records = blueprints
    for record in records:
        for field in fields:
            value = record.get(field)
            if value and ZH.search(value):
                data_label_keys.add(value)

for source in meta.get("sources", []):
    if source.get("data"):
        data_label_keys.add(source["data"])

result = {
    "static": sorted(set(literals) | set(jsx_texts) | data_label_keys | set(manual_strings_en)),
    "literals": sorted(literals),
    "jsx": sorted(jsx_texts),
    "templates": sorted(templates),
    "labelEn": label_en,
    "labelConflicts": {key: sorted(values) for key, values in label_conflicts.items()},
    "labelSources": {key: sorted(values) for key, values in label_sources.items()},
    "manualStringsEn": manual_strings_en,
}
with open(OUT, "w", encoding="utf-8") as handle:
    json.dump(result, handle, ensure_ascii=False, indent=1)

print("static", len(result["static"]), "literals", len(literals), "jsx", len(jsx_texts), "templates", len(templates))
print("labelEn", len(label_en), "conflicts", len(label_conflicts), "data-label-keys", len(data_label_keys))
print("static chars", sum(len(item) for item in result["static"]))
if label_conflicts:
    for key, values in list(label_conflicts.items())[:15]:
        print("CONFLICT", key, values)
print("jsx sample", result["jsx"][:15])
