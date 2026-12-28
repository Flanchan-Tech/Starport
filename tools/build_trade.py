"""Build the bundled UEX trade-route snapshot.

The public UEX route endpoint returns only common routes (8,937 rows at the
snapshot used here), so the app stores all positive-margin routes and performs
multi-stop route search locally. No UEX token is embedded in the app.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "_research" / "uex-trade"
OUT = ROOT / "src" / "datasets" / "trade.json"

# UEX currently has routes only in these systems; Pyro is the lawless system.
SAFE_SYSTEMS = {"Stanton", "Nyx"}


def main() -> None:
    routes = json.loads((SRC / "routes.json").read_text(encoding="utf-8"))
    terminals = json.loads((SRC / "terminals.json").read_text(encoding="utf-8"))
    commodities = json.loads((SRC / "commodities.json").read_text(encoding="utf-8"))
    commodity_by_id = {c["id"]: c for c in commodities}
    terminal_by_id = {t["id"]: t for t in terminals}

    used_terminal_ids: set[int] = set()
    used_commodity_ids: set[int] = set()
    cleaned = []
    for row in routes:
        buy = row.get("price_origin") or 0
        sell = row.get("price_destination") or 0
        stock = row.get("scu_origin") or 0
        demand = row.get("scu_destination") or 0
        if buy <= 0 or sell <= 0 or sell <= buy or stock <= 0 or demand <= 0:
            continue
        origin = row.get("id_terminal_origin")
        dest = row.get("id_terminal_destination")
        cid = row.get("id_commodity")
        if origin not in terminal_by_id or dest not in terminal_by_id or cid not in commodity_by_id:
            continue
        # The snapshot contains a few self-loops; they are not useful as a trade leg.
        if origin == dest:
            continue
        used_terminal_ids.update((origin, dest))
        used_commodity_ids.add(cid)
        cleaned.append(
            {
                "c": cid,
                "f": origin,
                "t": dest,
                "b": int(buy),
                "s": int(sell),
                "q": int(stock),
                "d": int(demand),
                "g": int(row.get("distance") or 0),
            }
        )

    # Preserve UEX's own ordering as a tie-breaker while sorting by margin; the
    # route planner re-ranks for the current cargo capacity/budget anyway.
    cleaned.sort(key=lambda r: (-(r["s"] - r["b"]), -min(r["q"], r["d"]), r["g"]))

    # Use short, readable labels while keeping shop-level terminals distinct.
    base_labels: dict[int, str] = {}
    for tid in sorted(used_terminal_ids):
        t = terminal_by_id[tid]
        base_labels[tid] = (
            t.get("displayname")
            or t.get("city_name")
            or t.get("outpost_name")
            or t.get("space_station_name")
            or t.get("name")
            or f"Terminal {tid}"
        )
    base_counts: dict[str, int] = {}
    for label in base_labels.values():
        base_counts[label] = base_counts.get(label, 0) + 1

    terms = []
    for tid in sorted(used_terminal_ids):
        t = terminal_by_id[tid]
        system = t.get("star_system_name") or ""
        base = base_labels[tid]
        label = base
        if base_counts.get(base, 0) > 1:
            label = t.get("nickname") or base
        label = re.sub(r"\s*\((?:Stanton|Nyx|Pyro)\)\s*$", "", label)
        short_nick = re.sub(r"\s*\((?:Stanton|Nyx|Pyro)\)\s*$", "", t.get("nickname") or "")
        if base_counts.get(base, 0) == 1 and short_nick and len(short_nick) < len(label) and len(short_nick) >= 6:
            label = short_nick
        terms.append(
            {
                "i": tid,
                "n": t.get("name") or label,
                "l": label,
                "sys": system,
                "auto": bool(t.get("is_auto_load")),
                "safe": system in SAFE_SYSTEMS,
            }
        )

    comms = []
    for cid in sorted(used_commodity_ids):
        c = commodity_by_id[cid]
        comms.append(
            {
                "i": cid,
                "n": c.get("name") or f"Commodity {cid}",
                "slug": c.get("slug") or "",
                "kind": c.get("kind") or "",
                "illegal": bool(c.get("is_illegal")),
            }
        )

    systems = sorted({t["sys"] for t in terms if t["sys"]})
    payload = {
        "meta": {
            "source": "UEX Corp API 2.0 commodities_routes + terminals + commodities",
            "sourceUrl": "https://uexcorp.space/api/2.0/commodities_routes",
            "fetchedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "routeCount": len(cleaned),
            "terminalCount": len(terms),
            "commodityCount": len(comms),
            "systemCount": len(systems),
            "note": "UEX common routes; community-reported prices/stock. Safe zone here excludes Pyro.",
        },
        "systems": systems,
        "terminals": terms,
        "commodities": comms,
        "routes": cleaned,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"routes={len(cleaned)} terminals={len(terms)} commodities={len(comms)} systems={systems} -> {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
