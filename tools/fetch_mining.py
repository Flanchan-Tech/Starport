"""Fetch mining gear stats (Star Citizen Wiki API) and UEX purchase prices.

UEX item categories 29/30/28 provide the in-game item identity, names and
purchase prices. Star Citizen Wiki item records provide the mining laser,
module and gadget modifier maps. Outputs are cached in _research/uex-mining.
"""
from __future__ import annotations

import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UEX_DIR = ROOT / "_research" / "uex-mining"
WIKI = "https://api.star-citizen.wiki/api/"
UEX = "https://uexcorp.space/api/2.0/"

# UEX category ids: 29 mining laser heads, 30 mining modules, 28 gadgets.
GADGET_NAMES = {"BoreMax", "Okunis", "OptiMax", "Sabir", "Stalwart", "Waveshift"}
EXCLUDE_MODULES = {"ROC Module"}


def get_json(url: str):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "StarportCompanion-research", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.loads(response.read().decode("utf-8"))
        except Exception as error:
            if attempt == 3:
                return {"error": repr(error), "url": url}
            time.sleep(1.2 * (attempt + 1))
    return {}


def main() -> None:
    UEX_DIR.mkdir(parents=True, exist_ok=True)
    # The UEX /items endpoint is paginated/empty without query parameters. The app's
    # existing UEX item snapshot has the 7,813 items with UEX ids and category ids.
    items = json.loads((ROOT / "src" / "datasets" / "uex-items.json").read_text(encoding="utf-8"))
    lasers = [x for x in items if x.get("categoryId") == 29]
    modules = [x for x in items if x.get("categoryId") == 30 and x.get("name") not in EXCLUDE_MODULES]
    gadgets = [x for x in items if x.get("name") in GADGET_NAMES]
    print(f"UEX: lasers={len(lasers)} modules={len(modules)} gadgets={len(gadgets)}", flush=True)

    # Wiki modifier list is also the fallback for newly-added UEX modules without a UUID.
    wiki_modules = get_json(WIKI + "items?filter[type]=MiningModifier&limit=100").get("data", [])
    wiki_by_name = {x.get("name"): x for x in wiki_modules}

    def fetch_one(item: dict) -> tuple[int, dict]:
        uuid = item.get("uuid") or ""
        detail = {}
        if uuid:
            detail = get_json(WIKI + "items/" + uuid).get("data", {})
        if not detail and item.get("name") in wiki_by_name:
            detail = wiki_by_name[item["name"]]
        prices = get_json(UEX + f"items_prices?id_item={item['id']}").get("data", [])
        return item["id"], {"uex": item, "wiki": detail, "prices": prices}

    todos = lasers + modules + gadgets
    out = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = {pool.submit(fetch_one, item): item for item in todos}
        for index, future in enumerate(as_completed(futures), start=1):
            iid, record = future.result()
            out[str(iid)] = record
            if index % 12 == 0 or index == len(todos):
                print(f"{index}/{len(todos)}", flush=True)
    result = {
        "lasers": [out[str(x["id"])] for x in lasers],
        "modules": [out[str(x["id"])] for x in modules],
        "gadgets": [out[str(x["id"])] for x in gadgets],
    }
    (UEX_DIR / "raw.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"saved {UEX_DIR / 'raw.json'}", flush=True)


if __name__ == "__main__":
    main()
