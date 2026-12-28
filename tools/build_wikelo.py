"""Build the bundled Wikelo Emporium exchange catalog (v0.6.1).

Source: SeekND/Wikelo data/wikelo_data.json (community-maintained, patch 5.0,
updated 2026-12-21). The active set is exactly 76 exchanges: 47 vehicles,
24 equipment entries and 5 favor/currency exchanges. Retired items are not
included in the app list.

Rewards are mapped to the app's ship records so vehicle entries can link to
the ship detail page. 39 rewards have a dedicated Wikelo variant record in the
ship snapshot; 8 newer specials have no independent record yet and link to the
base vehicle with an explicit note in the UI.
"""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "datasets" / "wikelo.json"
SOURCE = ROOT / "_research" / "wikelo-seeknd.json"


def norm(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip()).lower()


def split_items(value: str) -> list[str]:
    return [part.strip() for part in (value or "").split(";") if part.strip()]


def main() -> None:
    wikelo = json.loads(SOURCE.read_text(encoding="utf-8"))
    ships = json.loads((ROOT / "src" / "datasets" / "ships.json").read_text(encoding="utf-8"))

    ship_by_key: dict[str, dict] = {}
    for ship in ships:
        for key in (ship.get("name"), ship.get("gameName"), ship.get("slug")):
            if key:
                ship_by_key.setdefault(norm(key), ship)

    def find_exact(part: str) -> dict | None:
        found = ship_by_key.get(norm(part))
        if found:
            return found
        # Some reward strings include a manufacturer prefix the name field omits.
        stripped = re.sub(r"^(MISC|RSI|Aegis|Anvil|Drake|Crusader|Argo|Esperia|Mirai|Kruger|Aopoa)\s+", "", part)
        return ship_by_key.get(norm(stripped))

    def find_base(part: str) -> dict | None:
        base = re.sub(r"\s+wikelo(?:\s+\w+)*\s+special\s*$", "", part, flags=re.I)
        return find_exact(base) if base != part else None

    def is_wikelo_ship(name: str) -> bool:
        return bool(
            re.search(r"wikelo", name, re.I)
            or re.search(r"\bIKTI\b", name, re.I)
            or name in {"ATLS Cool Metal Color", "ATLS Snowland Color", "ATLS Orange Line"}
        )

    entries: list[dict] = []
    link_counts = {"special": 0, "base": 0, "none": 0}

    def add_entry(
        entry_id: str,
        kind: str,
        mission_name: str,
        reward: str,
        recipe: str,
        *,
        description: str = "",
        notes: str = "",
        reputation_required: int = 0,
        reputation_reward: int = 0,
        date_updated: str = "",
        patch: str = "",
        vehicle: bool = False,
    ) -> None:
        rewards = split_items(reward)
        recipes = split_items(recipe)
        primary = rewards[0] if rewards else reward
        ship = None
        detail_mode = None
        if vehicle:
            for part in rewards:
                match = find_exact(part)
                if match:
                    ship = match
                    detail_mode = "special"
                    primary = part
                    break
            if ship is None:
                for part in rewards:
                    match = find_base(part)
                    if match:
                        ship = match
                        detail_mode = "base"
                        primary = part
                        break
            link_counts[detail_mode or "none"] += 1
        entry = {
            "id": entry_id,
            "kind": kind,
            "missionName": mission_name,
            "displayName": primary,
            "reward": reward,
            "rewardItems": rewards,
            "recipe": recipe,
            "recipeItems": recipes,
            "reputationRequired": reputation_required,
            "reputationReward": reputation_reward,
            "dateUpdated": date_updated,
            "patch": patch,
        }
        if description:
            entry["description"] = description
        if notes:
            entry["notes"] = notes
        if ship:
            entry["shipId"] = ship["id"]
            entry["shipName"] = ship["name"]
            entry["detailMode"] = detail_mode
            local = ship.get("imageLocal")
            if local and (ROOT / "public" / local.lstrip("/")).exists():
                entry["imageUrl"] = local
        entries.append(entry)

    for item in wikelo.get("ships", []):
        if item.get("status") != "active":
            continue
        add_entry(
            item["id"],
            item.get("category") or "ship",
            item.get("mission_name", ""),
            item.get("reward") or item.get("name") or item.get("mission_name", ""),
            item.get("recipe", ""),
            reputation_required=item.get("reputation_required", 0),
            reputation_reward=item.get("reputation_reward", 0),
            date_updated=item.get("date_updated", ""),
            patch=item.get("patch", ""),
            vehicle=True,
        )

    for item in wikelo.get("items", []):
        if item.get("status") != "active":
            continue
        add_entry(
            item["id"],
            item.get("category", "gear"),
            item.get("mission_name", ""),
            item.get("reward") or item.get("name") or item.get("mission_name", ""),
            item.get("recipe", ""),
            description=item.get("description", ""),
            notes=item.get("notes", ""),
            reputation_required=item.get("reputation_required", 0),
            reputation_reward=item.get("reputation_reward", 0),
            date_updated=item.get("date_updated", ""),
            patch=item.get("patch", ""),
        )

    for index, item in enumerate(wikelo.get("currency_exchanges", []), start=1):
        add_entry(
            f"currency_{index:03d}",
            "currency",
            item.get("mission_name", ""),
            item.get("reward", ""),
            item.get("recipe", ""),
            description=item.get("description", ""),
            notes=item.get("notes", ""),
            reputation_reward=item.get("reputation_reward", 0),
        )

    meta = wikelo.get("meta", {})
    kind_counts: dict[str, int] = {}
    for entry in entries:
        kind_counts[entry["kind"]] = kind_counts.get(entry["kind"], 0) + 1
    excluded_items = [item for item in wikelo.get("items", []) if item.get("status") != "active"]
    wikelo_ship_count = sum(1 for ship in ships if is_wikelo_ship(ship["name"]))

    out = {
        "meta": {
            "source": "SeekND/Wikelo",
            "sourceUrl": "https://github.com/SeekND/Wikelo",
            "dataUpdated": meta.get("data_updated", ""),
            "patch": meta.get("current_patch", ""),
            "generatedAt": date.today().isoformat(),
            "entryCount": len(entries),
            "kindCounts": kind_counts,
            "vehicleLinks": link_counts,
            "excludedInactiveItems": len(excluded_items),
            "wikeloShipCount": wikelo_ship_count,
            "normalShipCount": len(ships) - wikelo_ship_count,
        },
        "entries": entries,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"entries={len(entries)} kinds={kind_counts} links={link_counts}")
    print(f"wikeloShips={wikelo_ship_count} normalShips={len(ships) - wikelo_ship_count} size={OUT.stat().st_size:,}")
    missing = [entry["displayName"] for entry in entries if entry["kind"] in ("ship", "vehicle") and not entry.get("shipId")]
    if missing:
        print("UNMATCHED VEHICLES:", missing)


if __name__ == "__main__":
    main()
