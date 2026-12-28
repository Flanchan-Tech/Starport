"""Fetch the community-maintained Wikelo Emporium dataset (SeekND/Wikelo).

The public JSON is a single file updated by the repository maintainers each
patch. `tools/build_wikelo.py` turns its active entries into the bundled
catalog (76 exchanges in patch 5.0).
"""
from __future__ import annotations

import base64
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_research" / "wikelo-seeknd.json"
RAW_URL = "https://raw.githubusercontent.com/SeekND/Wikelo/main/data/wikelo_data.json"
API_URL = "https://api.github.com/repos/SeekND/Wikelo/contents/data/wikelo_data.json"


def fetch(url: str, *, api: bool = False) -> dict:
    headers = {"User-Agent": "StarportCompanion-research"}
    if api:
        headers["Accept"] = "application/vnd.github+json"
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=60) as response:
        body = response.read().decode("utf-8")
    if api:
        body = base64.b64decode(json.loads(body)["content"]).decode("utf-8")
    return json.loads(body)


def main() -> None:
    errors = []
    data = None
    for url, api in ((RAW_URL, False), (API_URL, True)):
        try:
            data = fetch(url, api=api)
            break
        except Exception as error:  # try the alternate GitHub endpoint
            errors.append(f"{url}: {error}")
    if data is None:
        raise SystemExit("Could not fetch Wikelo data:\n" + "\n".join(errors))
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    meta = data.get("meta", {})
    active_ships = sum(1 for item in data.get("ships", []) if item.get("status") == "active")
    active_items = sum(1 for item in data.get("items", []) if item.get("status") == "active")
    print(
        f"patch={meta.get('current_patch')} updated={meta.get('data_updated')} "
        f"active={active_ships}+{active_items}+{len(data.get('currency_exchanges', []))} "
        f"-> {OUT.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
