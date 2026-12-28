"""Fetch UEX Corp 2.0 trade-route inputs for the bundled planner snapshot.

The UEX public API is read-only. Routes are fetched per commodity because the
endpoint requires at least one of id_commodity / id_terminal_origin. Results
are cached in _research for build_trade.py and are not shipped raw in the app.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_research" / "uex-trade"
BASE = "https://uexcorp.space/api/2.0/"


def fetch(path: str):
    for attempt in range(4):
        try:
            req = urllib.request.Request(
                BASE + path,
                headers={"User-Agent": "StarportCompanion-research", "Accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.loads(response.read().decode("utf-8")).get("data", [])
        except Exception as error:  # retry gently; the endpoint is rate limited
            if attempt == 3:
                return {"error": repr(error), "path": path}
            time.sleep(1.5 * (attempt + 1))
    return []


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    commodities = fetch("commodities")
    terminals = fetch("terminals")
    systems = fetch("star_systems")
    (OUT / "commodities.json").write_text(json.dumps(commodities, ensure_ascii=False), encoding="utf-8")
    (OUT / "terminals.json").write_text(json.dumps(terminals, ensure_ascii=False), encoding="utf-8")
    (OUT / "systems.json").write_text(json.dumps(systems, ensure_ascii=False), encoding="utf-8")
    commodity_ids = [c["id"] for c in commodities if c.get("id")]
    print(f"commodities={len(commodity_ids)} terminals={len(terminals)} systems={len(systems)}", flush=True)

    route_cache = OUT / "routes-by-commodity.json"
    cached: dict[str, list] = {}
    if route_cache.exists():
        try:
            cached = json.loads(route_cache.read_text(encoding="utf-8"))
            print(f"cache routes={len(cached)}", flush=True)
        except Exception:
            cached = {}
    todo = [cid for cid in commodity_ids if str(cid) not in cached]
    print(f"routes to fetch={len(todo)}", flush=True)

    started = time.time()
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = {pool.submit(fetch, f"commodities_routes?id_commodity={cid}"): cid for cid in todo}
        for index, future in enumerate(as_completed(futures), start=1):
            cid = futures[future]
            rows = future.result()
            cached[str(cid)] = rows if isinstance(rows, list) else []
            if index % 20 == 0 or index == len(todo):
                print(f"{index}/{len(todo)} fetched in {time.time() - started:.0f}s", flush=True)
                route_cache.write_text(json.dumps(cached, ensure_ascii=False), encoding="utf-8")
    route_cache.write_text(json.dumps(cached, ensure_ascii=False), encoding="utf-8")

    route_rows = []
    errors = 0
    for cid, rows in cached.items():
        if isinstance(rows, dict):
            errors += 1
            continue
        route_rows.extend(rows)
    routes_file = OUT / "routes.json"
    routes_file.write_text(json.dumps(route_rows, ensure_ascii=False), encoding="utf-8")
    print(f"routes={len(route_rows)} errors={errors} -> {routes_file}", flush=True)


if __name__ == "__main__":
    main()
