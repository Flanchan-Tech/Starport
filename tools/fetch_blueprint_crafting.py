"""Download blueprint quality data and weapon base stats from the Star Citizen Wiki API.

Development-only helper: caches raw responses under _research/api-cache so the
compact bundled dataset can be rebuilt without another network pass.
"""
from __future__ import annotations

import concurrent.futures
import json
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "_research" / "api-cache"
OUT_DIR = ROOT / "_research" / "blueprint-details"
ITEM_DIR = ROOT / "_research" / "item-details"
UA = {"User-Agent": "StarportCompanion-research", "Accept": "application/json"}
BASE = "https://api.star-citizen.wiki/api"


def fetch(url: str) -> dict:
    last_error: Exception | None = None
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=45) as response:
                return json.loads(response.read())
        except Exception as error:  # noqa: BLE001 - retry network and rate limits
            last_error = error
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"failed: {url}: {last_error!r}")


def fetch_blueprint(blueprint: dict) -> tuple[str, str]:
    blue_id = blueprint["id"]
    target = OUT_DIR / f"{blue_id}.json"
    if target.exists():
        return blue_id, "cached"
    data = fetch(f"{BASE}/blueprints/{blue_id}")
    target.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return blue_id, "ok"


def fetch_item(item_uuid: str) -> tuple[str, str]:
    target = ITEM_DIR / f"{item_uuid}.json"
    if target.exists():
        return item_uuid, "cached"
    data = fetch(f"{BASE}/items/{item_uuid}")
    target.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return item_uuid, "ok"


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ITEM_DIR.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    blueprints = json.loads((ROOT / "src" / "datasets" / "blueprints.json").read_text(encoding="utf-8"))
    print(f"blueprints: {len(blueprints)}", flush=True)
    done = 0
    errors: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for blue_id, status in pool.map(fetch_blueprint, blueprints):
            done += 1
            if status not in ("ok", "cached"):
                errors.append(f"{blue_id}: {status}")
            if done % 150 == 0:
                print(f"blueprint details {done}/{len(blueprints)}", flush=True)

    # Base stats (durability, shields, coolers, radar, armor temperature, weapon
    # damage) come from the output item record for every blueprint.
    item_uuids: list[str] = []
    for blueprint in blueprints:
        detail_path = OUT_DIR / f"{blueprint['id']}.json"
        if not detail_path.exists():
            continue
        detail = json.loads(detail_path.read_text(encoding="utf-8")).get("data", {})
        output_uuid = detail.get("output_item_uuid")
        if output_uuid:
            item_uuids.append(output_uuid)
    item_uuids = sorted(set(item_uuids))
    print(f"output item details: {len(item_uuids)}", flush=True)
    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for item_uuid, status in pool.map(fetch_item, item_uuids):
            done += 1
            if status not in ("ok", "cached"):
                errors.append(f"{item_uuid}: {status}")
            if done % 100 == 0:
                print(f"item details {done}/{len(item_uuids)}", flush=True)

    print(f"done; errors={len(errors)}", flush=True)
    for error in errors[:20]:
        print(error, flush=True)


if __name__ == "__main__":
    main()
