"""Cached access to BMKG's documented public earthquake feeds."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Literal

import httpx

from magma_service import get_transport
from magma_transport import MagmaUnavailable


FeedName = Literal["latest", "recent", "felt"]
FEEDS: dict[FeedName, tuple[str, str]] = {
    "latest": ("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json", "bmkg-quake-latest-v2"),
    "recent": ("https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json", "bmkg-quake-recent-v2"),
    "felt": ("https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json", "bmkg-quake-felt-v2"),
}
BMKG_IMAGE_BASE = "https://cdn.bmkg.go.id/"
BMKG_HOSTS = {"data.bmkg.go.id", "www.bmkg.go.id"}
CACHE_TTL_SECONDS = 300
STALE_SECONDS = 1800


def _parse_rows(payload: object) -> list[dict]:
    if not isinstance(payload, dict):
        raise ValueError("Unexpected BMKG earthquake response")
    infogempa = payload.get("Infogempa")
    rows = infogempa.get("gempa") if isinstance(infogempa, dict) else None
    if isinstance(rows, dict):
        rows = [rows]
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise ValueError("Unexpected BMKG earthquake response")
    return rows[:15]


def _normalize(row: dict) -> dict | None:
    coordinates = str(row.get("Coordinates") or "").split(",")
    if len(coordinates) != 2:
        return None
    try:
        # BMKG documents coordinate order as latitude, longitude.
        latitude, longitude = (float(value.strip()) for value in coordinates)
        magnitude = float(row["Magnitude"])
        depth_km = float(str(row["Kedalaman"]).split()[0])
    except (ValueError, KeyError, TypeError, IndexError):
        return None
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        return None

    shakemap_name = row.get("Shakemap")
    if not isinstance(shakemap_name, str) or not re.fullmatch(r"[A-Za-z0-9_.-]+\.jpg", shakemap_name):
        shakemap_name = None

    return {
        "id": row.get("DateTime") or f"{latitude}:{longitude}:{row.get('Jam', '')}",
        "date": row.get("Tanggal"),
        "time": row.get("Jam"),
        "datetime": row.get("DateTime"),
        "latitude": latitude,
        "longitude": longitude,
        "magnitude": magnitude,
        "depth_km": depth_km,
        "region": row.get("Wilayah"),
        "potential": row.get("Potensi"),
        "felt_mmi": row.get("Dirasakan"),
        "shakemap": shakemap_name,
        "shakemap_url": f"{BMKG_IMAGE_BASE}{shakemap_name}" if shakemap_name else None,
    }


async def get_earthquake_feed(feed: FeedName) -> dict:
    if feed not in FEEDS:
        raise ValueError("Unknown BMKG feed")
    url, cache_key = FEEDS[feed]
    state = get_transport().state
    cached = state.get_cache(cache_key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
                response = await client.get(url, headers={"Accept": "application/json"})
            if response.url.host not in BMKG_HOSTS:
                raise ValueError("BMKG redirected outside its documented host")
            response.raise_for_status()
            rows = _parse_rows(response.json())
            data = [item for row in rows if (item := _normalize(row)) is not None]
            if not data:
                raise ValueError("BMKG earthquake response contained no valid events")
            state.save_cache(cache_key, data, CACHE_TTL_SECONDS, STALE_SECONDS)
            saved = state.get_cache(cache_key)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError):
            cached = state.get_cache(cache_key)
            if not cached:
                raise MagmaUnavailable("BMKG earthquake feed is currently unavailable") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True

    return {
        "source": "BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "disclaimer": "Data kejadian BMKG; SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG atau BMKG.",
        "data": data,
    }


async def get_felt_earthquakes() -> dict:
    """Backwards-compatible name used by the current frontend."""
    return await get_earthquake_feed("felt")
