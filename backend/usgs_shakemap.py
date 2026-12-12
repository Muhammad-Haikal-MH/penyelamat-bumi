"""Cached, single-event USGS ShakeMap metadata for the Cianjur demo candidate."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import math
import re
from urllib.parse import urlparse

import httpx

from magma_service import get_transport
from magma_transport import MagmaUnavailable


EVENT_ID = "us7000ir9t"
EVENT_URL = (
    "https://earthquake.usgs.gov/fdsnws/event/1/query"
    f"?eventid={EVENT_ID}&format=geojson"
)
CACHE_KEY = "usgs-shakemap-cianjur-us7000ir9t-v1"


def _iso_millis(value: object) -> str | None:
    if not isinstance(value, (int, float)):
        return None
    return datetime.fromtimestamp(value / 1000, timezone.utc).isoformat()


def _select_content(contents: object, *names: str) -> dict | None:
    if not isinstance(contents, dict):
        return None
    for name in names:
        match = contents.get(name) or next(
            (value for key, value in contents.items() if key.endswith("/" + name)), None
        )
        if isinstance(match, dict) and isinstance(match.get("url"), str):
            return {"name": name, **match}
    return None


def _normalize(payload: object) -> dict:
    if not isinstance(payload, dict):
        raise ValueError("Unexpected USGS event response")
    if payload.get("type") == "Feature":
        feature = payload if payload.get("id") == EVENT_ID else None
    else:
        feature = next(
            (item for item in payload.get("features", []) if isinstance(item, dict)
             and item.get("id") == EVENT_ID), None)
    if feature is None:
        raise ValueError("USGS event was not found")
    properties = feature["properties"]
    geometry = feature.get("geometry")
    coordinates = geometry.get("coordinates") if isinstance(geometry, dict) else None
    if not isinstance(coordinates, list) or len(coordinates) < 3:
        raise ValueError("USGS event has no coordinates")

    products = properties.get("products")
    shakemaps = products.get("shakemap") if isinstance(products, dict) else None
    product = next(
        (item for item in shakemaps if isinstance(item, dict)
         and isinstance(item.get("contents"), dict)),
        None,
    ) if isinstance(shakemaps, list) else None
    contents = product.get("contents", {}) if product else {}
    available_contents = []
    if isinstance(contents, dict):
        for name, entry in contents.items():
            if name.rsplit("/", 1)[-1] not in {
                "cont_mi.json", "cont_mmi.json", "grid.xml",
                "coverage_mmi_high_res.covjson", "intensity.jpg",
            }:
                continue
            if isinstance(entry, dict) and isinstance(entry.get("url"), str):
                available_contents.append({
                    "name": name,
                    "content_type": entry.get("contentType"),
                    "url": entry["url"],
                    "last_modified": entry.get("lastModified"),
                    "status": entry.get("status"),
                })

    return {
        "event": {
            "id": EVENT_ID,
            "time": _iso_millis(properties.get("time")),
            "latitude": coordinates[1],
            "longitude": coordinates[0],
            "depth_km": coordinates[2],
            "magnitude": properties.get("mag"),
            "place": properties.get("place"),
            "url": properties.get("url"),
        },
        "shakemap": {
            "available": product is not None,
            "version": product.get("version") if product else None,
            "source": product.get("source") if product else None,
            "updated_at": _iso_millis(product.get("updateTime")) if product else None,
            "contents": available_contents,
            "intensity_geojson": _select_content(contents, "cont_mi.json", "cont_mmi.json"),
            "grid_xml": _select_content(contents, "grid.xml"),
            "coveragejson": _select_content(contents, "coverage_mmi_high_res.covjson"),
            "intensity_image": _select_content(contents, "intensity.jpg"),
        },
    }


async def get_cianjur_shakemap() -> dict:
    state = get_transport().state
    cached = state.get_cache(CACHE_KEY)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
                response = await client.get(EVENT_URL, headers={"Accept": "application/geo+json"})
            if response.url.host != "earthquake.usgs.gov":
                raise ValueError("USGS redirected outside its documented host")
            response.raise_for_status()
            data = _normalize(response.json())
            state.save_cache(CACHE_KEY, data, 86400, 604800)
            saved = state.get_cache(CACHE_KEY)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError, OverflowError):
            cached = state.get_cache(CACHE_KEY)
            if not cached:
                raise MagmaUnavailable("USGS ShakeMap metadata is currently unavailable") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True

    return {
        "source": "USGS ComCat / ShakeMap",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "disclaimer": "Produk ShakeMap historis. Bukan data gempa terkini atau kanal peringatan resmi Indonesia.",
        "data": data,
    }


async def get_event_contours(event_id: str) -> dict:
    """Return only documented ShakeMap intensity GeoJSON for a selected USGS event."""
    if not re.fullmatch(r"[a-z0-9]{4,24}", event_id):
        raise ValueError("Invalid USGS event ID")
    state = get_transport().state
    key = f"usgs-mmi-contours-v1:{event_id}"
    cached = state.get_cache(key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            async with httpx.AsyncClient(timeout=20, follow_redirects=False) as client:
                metadata = await client.get("https://earthquake.usgs.gov/fdsnws/event/1/query",
                                            params={"eventid": event_id, "format": "geojson"},
                                            headers={"Accept": "application/geo+json"})
                if metadata.url.host != "earthquake.usgs.gov":
                    raise ValueError("Unexpected USGS metadata host")
                metadata.raise_for_status()
                payload = metadata.json()
                feature = payload if payload.get("type") == "Feature" else next(
                    (item for item in payload.get("features", []) if item.get("id") == event_id), None)
                if not isinstance(feature, dict):
                    raise ValueError("USGS event was not found")
                products = feature.get("properties", {}).get("products", {}).get("shakemap", [])
                product = next((item for item in products if isinstance(item, dict) and isinstance(item.get("contents"), dict)), None)
                if product is None:
                    raise ValueError("No ShakeMap product")
                content = _select_content(product["contents"], "cont_mi.json", "cont_mmi.json")
                if content is None:
                    raise ValueError("No intensity contour GeoJSON")
                url = content["url"]
                parsed = urlparse(url)
                if parsed.scheme != "https" or parsed.hostname != "earthquake.usgs.gov" or "/product/shakemap/" not in parsed.path or not parsed.path.endswith(("/cont_mi.json", "/cont_mmi.json")):
                    raise ValueError("Unexpected USGS product URL")
                response = await client.get(url)
                if response.url.host != "earthquake.usgs.gov":
                    raise ValueError("Unexpected USGS product host")
                response.raise_for_status()
                if len(response.content) > 5_000_000:
                    raise ValueError("Intensity contours too large")
                geojson = response.json()
                if geojson.get("type") != "FeatureCollection" or not isinstance(geojson.get("features"), list):
                    raise ValueError("Invalid intensity contour GeoJSON")
                features = [item for item in geojson["features"][:2000]
                            if isinstance(item, dict) and isinstance(item.get("properties", {}).get("value"), (int, float))
                            and item.get("geometry", {}).get("type") in ("LineString", "MultiLineString")]
                if not features:
                    raise ValueError("No valid MMI contour features")
                data = {"event_id": event_id, "product_version": product.get("version"),
                        "product_source": product.get("source"), "product_updated_at": _iso_millis(product.get("updateTime")),
                        "content_url": url, "geojson": {"type": "FeatureCollection", "features": features}}
            state.save_cache(key, data, 86400, 604800)
            saved = state.get_cache(key)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError, KeyError, OverflowError):
            if not cached:
                raise MagmaUnavailable("USGS intensity contours are unavailable") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True
    return {"source": "USGS ShakeMap", "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
            "stale": stale, "disclaimer": "ShakeMap MMI contours are modeled estimates from USGS, not official BMKG intensity boundaries.",
            "data": data}


async def get_matched_event_contours(lat: float, lon: float, magnitude: float,
                                      event_time: datetime) -> dict:
    """Match a BMKG/MAGMA event to a USGS event conservatively before using its contours."""
    if (not all(math.isfinite(x) for x in (lat, lon, magnitude)) or not (-90 <= lat <= 90)
            or not (-180 <= lon <= 180) or not (0 <= magnitude <= 10)
            or event_time.tzinfo is None or event_time > datetime.now(timezone.utc)):
        raise ValueError("Invalid earthquake parameters")
    event_time = event_time.astimezone(timezone.utc)
    key = "usgs-event-match-v1:" + hashlib.sha256(
        f"{round(lat, 3)}:{round(lon, 3)}:{round(magnitude, 1)}:{event_time.isoformat()}".encode()).hexdigest()
    state = get_transport().state
    cached = state.get_cache(key)
    if cached and not cached.stale:
        match = cached.data
    else:
        try:
            params = {"format": "geojson", "starttime": (event_time - timedelta(minutes=3)).isoformat(),
                      "endtime": (event_time + timedelta(minutes=3)).isoformat(),
                      "latitude": round(lat, 3), "longitude": round(lon, 3),
                      "maxradiuskm": 50, "minmagnitude": max(0, magnitude - 0.5),
                      "maxmagnitude": magnitude + 0.5, "producttype": "shakemap", "limit": 20}
            async with httpx.AsyncClient(timeout=20, follow_redirects=False) as client:
                response = await client.get("https://earthquake.usgs.gov/fdsnws/event/1/query", params=params)
            if response.url.host != "earthquake.usgs.gov":
                raise ValueError("Unexpected USGS search host")
            if response.status_code == 204:
                features = []
            else:
                response.raise_for_status()
                features = response.json().get("features", [])
            candidates = []
            for feature in features[:20]:
                if not isinstance(feature, dict):
                    continue
                coords = feature.get("geometry", {}).get("coordinates", [])
                props = feature.get("properties", {})
                if len(coords) < 2 or not isinstance(props.get("time"), (int, float)) or not isinstance(props.get("mag"), (int, float)):
                    continue
                dt = abs((datetime.fromtimestamp(props["time"] / 1000, timezone.utc) - event_time).total_seconds())
                phi1, phi2 = math.radians(lat), math.radians(coords[1])
                dphi, dlambda = phi2 - phi1, math.radians(coords[0] - lon)
                a = math.sin(dphi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2)**2
                distance = 6371 * 2 * math.asin(min(1, math.sqrt(a)))
                delta_mag = abs(props["mag"] - magnitude)
                if dt <= 120 and distance <= 30 and delta_mag <= 0.4:
                    candidates.append((dt / 120 + distance / 30 + delta_mag / 0.4,
                                       {"event_id": feature.get("id"), "time_difference_seconds": round(dt),
                                        "distance_km": round(distance, 1), "magnitude_difference": round(delta_mag, 1)}))
            candidates.sort(key=lambda row: row[0])
            match = candidates[0][1] if candidates and isinstance(candidates[0][1]["event_id"], str) else None
            state.save_cache(key, {"match": match}, 86400, 604800)
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError, KeyError, OverflowError):
            if not cached:
                raise MagmaUnavailable("USGS event matching is unavailable") from None
            match = cached.data.get("match")
    if isinstance(match, dict) and "match" in match:
        match = match["match"]
    if not match:
        raise LookupError("No matching USGS ShakeMap event")
    contours = await get_event_contours(match["event_id"])
    return {**contours, "match": match}
