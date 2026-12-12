"""Fail-closed loader for manually verified official hazard-zone packages.

This catalog only checks packaged geometry, provenance metadata, and validity
dates. A caller must separately verify that the matching official threat report
is active before using a zone for live routing.
"""

import json
import math
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from shapely.errors import GEOSException
from shapely.geometry import MultiPolygon, Polygon, shape

from .models import HazardZone


ROUTING_DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "routing"
_ZONE_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}\Z")
_MAX_PACKAGE_BYTES = 10 * 1024 * 1024
_OFFICIAL_SOURCES = {
    "eruption": ("MAGMA Indonesia, PVMBG", "esdm.go.id"),
    "tsunami": ("BMKG", "bmkg.go.id"),
}


def _nonempty_text(value: object) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("required metadata text is missing")
    return value.strip()


def _instant(value: object) -> datetime:
    raw = _nonempty_text(value)
    moment = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if moment.tzinfo is None or moment.utcoffset() is None:
        raise ValueError("timestamps require a timezone")
    return moment


def _official_url(value: object, domain: str) -> str:
    url = _nonempty_text(value)
    parsed = urlsplit(url)
    host = parsed.hostname
    if (
        parsed.scheme != "https"
        or not host
        or (host != domain and not host.endswith("." + domain))
        or parsed.username is not None
        or parsed.password is not None
    ):
        raise ValueError("source URL must be on the official HTTPS domain")
    return url


def _geometry(payload: object) -> Polygon | MultiPolygon:
    if not isinstance(payload, dict):
        raise ValueError("GeoJSON must be an object")
    if payload.get("type") == "Feature":
        payload = payload.get("geometry")
    if not isinstance(payload, dict) or payload.get("type") not in {"Polygon", "MultiPolygon"}:
        raise ValueError("only Polygon and MultiPolygon are supported")
    coordinates = payload.get("coordinates")
    polygons = [coordinates] if payload["type"] == "Polygon" else coordinates
    if not isinstance(polygons, list) or not polygons:
        raise ValueError("invalid polygon coordinates")
    for polygon in polygons:
        if not isinstance(polygon, list) or not polygon:
            raise ValueError("polygon has no rings")
        for ring in polygon:
            if not isinstance(ring, list) or len(ring) < 4 or ring[0] != ring[-1]:
                raise ValueError("ring must be closed with at least four positions")
            for position in ring:
                if (not isinstance(position, list) or len(position) != 2 or
                        any(isinstance(v, bool) or not isinstance(v, (int, float)) for v in position)):
                    raise ValueError("coordinate must be a 2D lon/lat pair")
                lon, lat = position
                if not (math.isfinite(lon) and math.isfinite(lat) and -180 <= lon <= 180 and -90 <= lat <= 90):
                    raise ValueError("coordinate is outside WGS84 lon/lat bounds")
    geom = shape(payload)
    if not isinstance(geom, (Polygon, MultiPolygon)) or geom.is_empty or not geom.is_valid or geom.area <= 0:
        raise ValueError("invalid polygon geometry")
    return geom


def hazard_status(zone: HazardZone, now: datetime) -> str:
    """Return the temporal package status; this does not establish threat activity."""
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("now must have a timezone")
    if now < zone.valid_from:
        return "not_yet_valid"
    if now >= zone.valid_until:
        return "expired"
    return "active"


def load_hazard_zone(zone_id: str, now: datetime) -> HazardZone | None:
    """Load one reviewed zone or return None for any absent/invalid/stale package."""
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("now must have a timezone")
    if not isinstance(zone_id, str) or not _ZONE_ID.fullmatch(zone_id):
        return None
    metadata_path = ROUTING_DATA_DIR / f"{zone_id}.metadata.json"
    geometry_path = ROUTING_DATA_DIR / f"{zone_id}.geojson"
    try:
        if metadata_path.stat().st_size > _MAX_PACKAGE_BYTES or geometry_path.stat().st_size > _MAX_PACKAGE_BYTES:
            return None
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        geojson = json.loads(geometry_path.read_text(encoding="utf-8"))
        if not isinstance(metadata, dict) or metadata.get("id") != zone_id:
            return None
        kind = _nonempty_text(metadata.get("kind"))
        if kind not in _OFFICIAL_SOURCES:
            return None
        official_source, official_domain = _OFFICIAL_SOURCES[kind]
        source = _nonempty_text(metadata.get("source"))
        if source != official_source or metadata.get("provenance") != "official_geometry":
            return None
        hazard_class = _nonempty_text(metadata.get("hazard_class"))
        boundary_type = _nonempty_text(metadata.get("boundary_type"))
        if boundary_type != "official_polygon":
            return None
        volcano_code = metadata.get("volcano_code")
        incident_id = metadata.get("incident_id")
        if kind == "eruption":
            volcano_code = _nonempty_text(volcano_code)
            if incident_id is not None:
                return None
        else:
            incident_id = _nonempty_text(incident_id)
            if volcano_code is not None:
                return None
        valid_from = _instant(metadata.get("valid_from"))
        valid_until = _instant(metadata.get("valid_until"))
        reviewed_at = _instant(metadata.get("reviewed_at"))
        official_information_at = _instant(metadata.get("official_information_at"))
        if (valid_from >= valid_until or reviewed_at > now or
                official_information_at > reviewed_at):
            return None
        clearance_m = metadata.get("clearance_m")
        if isinstance(clearance_m, bool) or not isinstance(clearance_m, (int, float)) or not math.isfinite(clearance_m) or clearance_m < 0:
            return None
        zone = HazardZone(
            id=zone_id,
            kind=kind,
            hazard_class=hazard_class,
            boundary_type=boundary_type,
            volcano_code=volcano_code,
            incident_id=incident_id,
            geometry=_geometry(geojson),
            source=source,
            source_url=_official_url(metadata.get("source_url"), official_domain),
            valid_from=valid_from,
            valid_until=valid_until,
            reviewed_at=reviewed_at,
            official_information_at=official_information_at,
            clearance_m=float(clearance_m),
            version=_nonempty_text(metadata.get("version")),
            license=_nonempty_text(metadata.get("license")),
            provenance="official_geometry",
            reviewed_by=_nonempty_text(metadata.get("reviewed_by")),
        )
        return zone if hazard_status(zone, now) == "active" else None
    except (OSError, UnicodeError, json.JSONDecodeError, ValueError, TypeError,
            OverflowError, IndexError, RecursionError, GEOSException):
        return None
