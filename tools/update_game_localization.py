"""Fetch the community 42Kit global.ini files and rebuild the Chinese game map.

This is a build-time updater, intended for developers and a scheduled GitHub
Action. The app itself does not ship the raw 11 MB global.ini files; it only
ships the compact src/i18n/game-zh.json map generated from them.

The script exits 0 without rewriting the map when the bilingual 42Kit file is
unchanged. Set --force to rebuild anyway. The original English file is only
downloaded when the bilingual file changed (or when there is no source record),
so a normal no-op run is one HTTP download.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "_research" / "42kit"
BOTH_URL = "https://ini.42kit.com/both/global.ini"
ORIGINAL_URL = "https://ini.42kit.com/orginal/global.ini"
SOURCE_META = ROOT / "src" / "i18n" / "game-zh.source.json"
BUILDER = ROOT / "tools" / "build_game_loc.py"
MIN_BYTES = 5_000_000
TIMEOUT = 120
ATTEMPTS = 4


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_meta() -> dict:
    try:
        value = json.loads(SOURCE_META.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def download(url: str, destination: Path, etag: str | None = None) -> dict:
    """Download url unless its ETag still matches. Returns metadata."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    last_error: Exception | None = None
    for attempt in range(1, ATTEMPTS + 1):
        temp_path = destination.with_name(destination.name + f".{os.getpid()}.part")
        try:
            headers = {
                "User-Agent": "StarportLocalizationUpdater/1.0 (+https://github.com/Flanchan-Tech/Starport)",
                "Accept": "application/octet-stream",
            }
            if etag and destination.exists():
                headers["If-None-Match"] = etag
            request = urllib.request.Request(url, headers=headers)
            try:
                response = urllib.request.urlopen(request, timeout=TIMEOUT)
            except urllib.error.HTTPError as error:
                if error.code == 304 and destination.exists():
                    return {"notModified": True, "etag": etag, "lastModified": None}
                raise
            with response, temp_path.open("wb") as handle:
                shutil.copyfileobj(response, handle, length=1024 * 1024)
                response_etag = response.headers.get("ETag")
                last_modified = response.headers.get("Last-Modified")
            size = temp_path.stat().st_size
            if size < MIN_BYTES:
                raise RuntimeError(f"download too small ({size} bytes)")
            os.replace(temp_path, destination)
            return {"notModified": False, "etag": response_etag, "lastModified": last_modified}
        except (OSError, urllib.error.URLError, RuntimeError) as error:
            last_error = error
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass
            if attempt < ATTEMPTS:
                time.sleep(2 * attempt)
    raise RuntimeError(f"Could not download {url}: {last_error}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Update the 42Kit Chinese game-data map")
    parser.add_argument("--check", action="store_true", help="only report whether the bilingual source changed")
    parser.add_argument("--force", action="store_true", help="rebuild even when hashes are unchanged")
    parser.add_argument("--offline", action="store_true", help="use cached global.ini files without downloading")
    args = parser.parse_args()

    both_path = CACHE / "global.ini"
    original_path = CACHE / "global-en.ini"
    meta = read_meta()

    both_meta: dict = {}
    original_meta: dict = {}
    if args.offline:
        if not both_path.exists() or not original_path.exists():
            print("offline mode requires cached _research/42kit/global.ini and global-en.ini", file=sys.stderr)
            return 2
    else:
        try:
            both_meta = download(BOTH_URL, both_path, meta.get("bothEtag"))
        except RuntimeError as error:
            if both_path.exists():
                print(f"warning: {error}; using cached bilingual file", file=sys.stderr)
            else:
                print(f"error: {error}", file=sys.stderr)
                return 1

        both_hash = sha256(both_path)
        if not args.force and meta.get("bothSha256") == both_hash and both_meta.get("notModified", False):
            if args.check:
                print("42Kit bilingual global.ini is unchanged; no localization update needed.")
            else:
                print("42Kit bilingual global.ini is unchanged; game-zh.json is up to date.")
            return 0
        if not args.force and meta.get("bothSha256") == both_hash and not both_meta.get("notModified", False):
            if args.check:
                print("42Kit bilingual global.ini is unchanged; no localization update needed.")
            else:
                print("42Kit bilingual global.ini is unchanged; game-zh.json is up to date.")
            return 0
        if args.check:
            print("42Kit bilingual global.ini changed; run this script without --check to rebuild.")
            return 0

        try:
            original_meta = download(ORIGINAL_URL, original_path, meta.get("originalEtag"))
        except RuntimeError as error:
            if original_path.exists():
                print(f"warning: {error}; using cached original English file", file=sys.stderr)
            else:
                print(f"error: {error}", file=sys.stderr)
                return 1

    if not both_path.exists() or not original_path.exists():
        print("error: missing cached 42Kit files", file=sys.stderr)
        return 2

    both_hash = sha256(both_path)
    original_hash = sha256(original_path)
    if not args.force and meta.get("bothSha256") == both_hash and meta.get("originalSha256") == original_hash:
        print("42Kit sources are unchanged; game-zh.json is up to date.")
        return 0

    print(f"Rebuilding game-zh.json from 42Kit both={both_hash[:12]} original={original_hash[:12]} …")
    report_path = ROOT / "_research" / "game-zh-report.json"
    result = subprocess.run(
        [
            sys.executable,
            str(BUILDER),
            "--both",
            str(both_path),
            "--original",
            str(original_path),
            "--report",
            str(report_path),
        ],
        cwd=str(ROOT),
        check=False,
    )
    if result.returncode != 0:
        print("error: build_game_loc.py failed; source metadata was not advanced", file=sys.stderr)
        return result.returncode or 1

    report = json.loads(report_path.read_text(encoding="utf-8"))
    if report.get("mapCount", 0) < 8000:
        print("error: generated map is unexpectedly small; source metadata was not advanced", file=sys.stderr)
        return 1

    next_meta = {
        "source": "42Kit global.ini (both) + global-en.ini (original)",
        "urls": {"both": BOTH_URL, "original": ORIGINAL_URL},
        "bothSha256": both_hash,
        "originalSha256": original_hash,
        "bothEtag": both_meta.get("etag") or meta.get("bothEtag"),
        "originalEtag": original_meta.get("etag") or meta.get("originalEtag"),
        "mapCount": report["mapCount"],
        "updatedAt": datetime.now(timezone.utc).date().isoformat(),
    }
    SOURCE_META.parent.mkdir(parents=True, exist_ok=True)
    SOURCE_META.write_text(json.dumps(next_meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {SOURCE_META} (mapCount={report['mapCount']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
