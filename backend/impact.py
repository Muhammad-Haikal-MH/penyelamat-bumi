"""Resolve official BMKG felt intensities to licensed administrative point data."""

from __future__ import annotations

import json
import re
from pathlib import Path

from bmkg import get_earthquake_feed


_PLACES = json.loads((Path(__file__).parent / "data" / "id_regency_centroids.json").read_text(encoding="utf-8"))["places"]
_MMI = re.compile(r"^\s*(XII|XI|IX|VIII|VII|VI|IV|V|III|II|I|X)(?:\s*-\s*(XII|XI|IX|VIII|VII|VI|IV|V|III|II|I|X))?\s+(.+?)\s*$", re.IGNORECASE)
_ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6,
          "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12}


def _normalize(value: str) -> str:
    value = value.casefold().replace("kab.", "kabupaten ").replace("kotamadya", "kota")
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def _match_place(name: str) -> dict | None:
    needle = _normalize(name)
    if not needle:
        return None
    exact = [place for place in _PLACES if _normalize(place["name"]) == needle]
    if len(exact) == 1:
        return exact[0]
    if exact:
        return None
    # BMKG frequently omits the Kabupaten/Kota prefix. Accept only unique names.
    bare = [place for place in _PLACES if re.sub(r"^(kabupaten|kota) ", "", _normalize(place["name"])) == needle]
    return bare[0] if len(bare) == 1 else None


def parse_felt_regions(felt: str | None) -> tuple[list[dict], list[str]]:
    if not isinstance(felt, str):
        return [], []
    regions, unmatched = [], []
    for segment in felt.split(","):
        match = _MMI.match(segment)
        if not match:
            if segment.strip():
                unmatched.append(segment.strip())
            continue
        low, high, name = match.groups()
        place = _match_place(name)
        if place is None:
            unmatched.append(segment.strip())
            continue
        regions.append({"name": name.strip(), "mmi": low.upper() + (f"-{high.upper()}" if high else ""),
                        "mmi_min": _ROMAN[low.upper()], "mmi_max": _ROMAN[(high or low).upper()],
                        "latitude": place["lat"], "longitude": place["lon"],
                        "admin_name": place["name"]})
    return regions, unmatched


async def get_bmkg_felt_regions(event_id: str) -> dict | None:
    if not event_id or len(event_id) > 80:
        raise ValueError("Invalid BMKG event identifier")
    feed = await get_earthquake_feed("felt")
    event = next((row for row in feed["data"] if row["id"] == event_id), None)
    if event is None:
        return None
    regions, unmatched = parse_felt_regions(event.get("felt_mmi"))
    return {"source": "BMKG Dirasakan; titik administratif: Laravel Nusa / Peta Nusa (MIT)",
            "fetched_at": feed["fetched_at"], "stale": feed["stale"],
            "event_time": event["datetime"], "event_id": event_id,
            "felt_original": event.get("felt_mmi"), "regions": regions, "unmatched": unmatched,
            "disclaimer": "Titik adalah koordinat acuan kabupaten/kota, bukan pusat intensitas atau batas wilayah guncangan. Intensitas MMI sesuai laporan BMKG; wilayah tidak cocok tidak dipetakan."}
