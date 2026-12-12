"""Typed, audit-friendly hazard zone loaded from a reviewed local data package."""

from dataclasses import dataclass
from datetime import datetime

from shapely.geometry import MultiPolygon, Polygon


@dataclass(frozen=True, slots=True)
class ExitRouteResult:
    status: str
    exit_point: tuple[float, float] | None = None
    edge_path: tuple[object, ...] = ()
    geometry: dict | None = None
    distance_m: float | None = None
    duration_s: int | None = None
    exposed_m: float | None = None


@dataclass(frozen=True, slots=True)
class HazardZone:
    id: str
    kind: str
    hazard_class: str
    boundary_type: str
    volcano_code: str | None
    incident_id: str | None
    geometry: Polygon | MultiPolygon
    source: str
    source_url: str
    valid_from: datetime
    valid_until: datetime
    reviewed_at: datetime
    official_information_at: datetime
    clearance_m: float
    version: str
    license: str
    provenance: str
    reviewed_by: str
