"""Bounded, cached USGS FDSN earthquake catalog around a selected map point."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

import httpx

from magma_service import get_transport
from magma_transport import MagmaUnavailable


USGS_QUERY = "https://earthquake.usgs.gov/fdsnws/event/1/query"


async def get_nearby_history(latitude: float, longitude: float, year: int,
                             radius_km: int = 100, shakemap_only: bool = False,
                             page: int = 1) -> dict:
    current_year = datetime.now(timezone.utc).year
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError("Invalid earthquake coordinates")
    if not (1900 <= year <= current_year and 1 <= radius_km <= 200 and 1 <= page <= 100):
        raise ValueError("Invalid catalog query range")

    params = {
        "format": "geojson",
        "latitude": f"{latitude:.4f}",
        "longitude": f"{longitude:.4f}",
        "maxradiuskm": str(radius_km),
        "starttime": f"{year}-01-01",
        "endtime": f"{year + 1}-01-01" if year < current_year else datetime.now(timezone.utc).isoformat(),
        "minmagnitude": "3",
        "orderby": "time",
        "limit": "200",
        "offset": str((page - 1) * 200 + 1),
    }
    if shakemap_only:
        params["producttype"] = "shakemap"

    cache_key = "usgs-catalog-v1-" + hashlib.sha256(json.dumps(params, sort_keys=True).encode()).hexdigest()
    state = get_transport().state
    cached = state.get_cache(cache_key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
                response = await client.get(USGS_QUERY, params=params, headers={"Accept": "application/geo+json"})
            if response.url.host != "earthquake.usgs.gov":
                raise ValueError("Unexpected USGS host")
            response.raise_for_status()
            payload = {"features": []} if response.status_code == 204 else response.json()
            if not isinstance(payload, dict) or not isinstance(payload.get("features"), list):
                raise ValueError("Unexpected USGS catalog response")
            events = []
            for feature in payload["features"]:
                if not isinstance(feature, dict):
                    continue
                prop, geom = feature.get("properties"), feature.get("geometry")
                coords = geom.get("coordinates") if isinstance(geom, dict) else None
                if not isinstance(prop, dict) or not isinstance(coords, list) or len(coords) < 3:
                    continue
                event_id = feature.get("id")
                if not isinstance(event_id, str) or not event_id.isalnum():
                    continue
                events.append({
                    "id": event_id,
                    "time": datetime.fromtimestamp(prop["time"] / 1000, timezone.utc).isoformat() if isinstance(prop.get("time"), (int, float)) else None,
                    "magnitude": prop.get("mag"),
                    "depth_km": coords[2],
                    "latitude": coords[1],
                    "longitude": coords[0],
                    "place": prop.get("place"),
                    "has_shakemap": "shakemap" in str(prop.get("types", "")),
                })
            data = {"events": events, "count_returned": len(events), "limit": 200, "page": page,
                    "year": year, "radius_km": radius_km, "shakemap_only": shakemap_only}
            state.save_cache(cache_key, data, 3600, 604800)
            fetched_at, stale = state.get_cache(cache_key).fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError, OverflowError):
            cached = state.get_cache(cache_key)
            if not cached:
                raise MagmaUnavailable("USGS catalog unavailable") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True

    return {
        "source": "USGS Earthquake Catalog (ComCat)",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "disclaimer": "Katalog gempa historis; kedekatan lokasi tidak membuktikan sumber gempa yang sama. SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
        "data": data,
    }
