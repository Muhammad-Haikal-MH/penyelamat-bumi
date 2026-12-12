"""Validated, directed pedestrian road graph artifacts."""
from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from shapely.geometry import LineString, Point

ROUTING_STATE_DIR = Path(__file__).resolve().parent.parent / ".state" / "routing"
_AREA = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}\Z")
MAX_ARTIFACT_BYTES = 200 * 1024 * 1024
MAX_NODES = 1_000_000
MAX_EDGES = 2_000_000
MAX_AGE = timedelta(days=30)
SNAP_LIMIT_M = 80.0


@dataclass(frozen=True, slots=True)
class RoadEdge:
    source: int
    target: int
    geometry: tuple[tuple[float, float], ...]
    length_m: float
    name: str | None = None


@dataclass(frozen=True, slots=True)
class RoadNetwork:
    area_id: str
    updated_at: datetime
    version: str
    bbox: tuple[float, float, float, float]
    nodes: dict[int, tuple[float, float]]
    adjacency: dict[int, tuple[RoadEdge, ...]]


def distance_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat = math.radians((a[1] + b[1]) / 2)
    dx = math.radians(b[0] - a[0]) * 6371008.8 * math.cos(lat)
    dy = math.radians(b[1] - a[1]) * 6371008.8
    return math.hypot(dx, dy)


def _valid_area(area_id: str) -> bool:
    return isinstance(area_id, str) and _AREA.fullmatch(area_id) is not None


def save_network(network: RoadNetwork) -> Path:
    if not _valid_area(network.area_id):
        raise ValueError("invalid area id")
    root = ROUTING_STATE_DIR.resolve()
    root.mkdir(parents=True, exist_ok=True)
    path = root / f"{network.area_id}.network.json"
    payload = {"area_id": network.area_id, "updated_at": network.updated_at.isoformat(), "version": network.version,
               "bbox": network.bbox, "nodes": [[k, *v] for k, v in network.nodes.items()],
               "edges": [[e.source, e.target, e.geometry, e.length_m, e.name] for edges in network.adjacency.values() for e in edges]}
    encoded = json.dumps(payload, separators=(",", ":"), allow_nan=False).encode()
    if len(encoded) > MAX_ARTIFACT_BYTES:
        raise ValueError("network artifact exceeds size limit")
    temp = path.with_suffix(".tmp")
    temp.write_bytes(encoded)
    temp.replace(path)
    return path


def load_network(area_id: str, now: datetime | None = None) -> RoadNetwork | None:
    if not _valid_area(area_id):
        return None
    now = now or datetime.now(timezone.utc)
    try:
        path = ROUTING_STATE_DIR.resolve() / f"{area_id}.network.json"
        if path.stat().st_size > MAX_ARTIFACT_BYTES:
            return None
        raw = json.loads(path.read_text(encoding="utf-8"))
        if raw.get("area_id") != area_id:
            return None
        updated = datetime.fromisoformat(raw["updated_at"])
        if updated.tzinfo is None or now.tzinfo is None or updated > now or now - updated > MAX_AGE:
            return None
        nodes_list = raw["nodes"]
        edges_list = raw["edges"]
        if not isinstance(nodes_list, list) or not 1 <= len(nodes_list) <= MAX_NODES or not isinstance(edges_list, list) or len(edges_list) > MAX_EDGES:
            return None
        nodes: dict[int, tuple[float, float]] = {}
        for item in nodes_list:
            key, lon, lat = int(item[0]), float(item[1]), float(item[2])
            if not math.isfinite(lon) or not math.isfinite(lat) or not -180 <= lon <= 180 or not -90 <= lat <= 90 or key in nodes:
                return None
            nodes[key] = (lon, lat)
        adjacency: dict[int, list[RoadEdge]] = {k: [] for k in nodes}
        for item in edges_list:
            src, dst = int(item[0]), int(item[1])
            geom = tuple((float(p[0]), float(p[1])) for p in item[2])
            length, name = float(item[3]), item[4]
            if src not in nodes or dst not in nodes or len(geom) < 2 or not math.isfinite(length) or length <= 0 or (name is not None and not isinstance(name, str)):
                return None
            if any(not (-180 <= x <= 180 and -90 <= y <= 90) for x, y in geom):
                return None
            adjacency[src].append(RoadEdge(src, dst, geom, length, name))
        bbox = tuple(float(x) for x in raw["bbox"])
        if len(bbox) != 4 or not (-180 <= bbox[0] < bbox[2] <= 180 and -90 <= bbox[1] < bbox[3] <= 90):
            return None
        return RoadNetwork(area_id, updated, str(raw["version"]), bbox, nodes, {k: tuple(v) for k, v in adjacency.items()})
    except (OSError, ValueError, TypeError, KeyError, IndexError, json.JSONDecodeError, OverflowError):
        return None


def snap_origin(network: RoadNetwork, lng: float, lat: float) -> int | None:
    if not (math.isfinite(lng) and math.isfinite(lat) and -180 <= lng <= 180 and -90 <= lat <= 90):
        return None
    p = Point(lng, lat)
    nearest: tuple[int, float] | None = None
    for node_id, coord in network.nodes.items():
        d = distance_m(coord, (lng, lat))
        if nearest is None or d < nearest[1]:
            nearest = (node_id, d)
    if nearest and nearest[1] <= SNAP_LIMIT_M:
        return nearest[0]
    # Split a nearby directed edge at the GPS projection so the route starts
    # on the actual road without inventing a long straight connector.
    scale_x, scale_y = 6371008.8 * math.cos(math.radians(lat)) * math.pi / 180, 6371008.8 * math.pi / 180
    best = None
    for edges in network.adjacency.values():
        for edge in edges:
            projected = LineString([((x-lng)*scale_x, (y-lat)*scale_y) for x, y in edge.geometry])
            offset = projected.project(Point(0, 0))
            gap = projected.distance(Point(0, 0))
            if best is None or gap < best[0]: best = (gap, edge, projected, offset)
    if best and best[0] <= SNAP_LIMIT_M:
        _, edge, projected, offset = best
        fraction = offset / projected.length if projected.length else 0
        point = LineString(edge.geometry).interpolate(fraction, normalized=True)
        coord = (point.x, point.y)
        new_id = min(network.nodes, default=0) - 1
        network.nodes[new_id] = coord
        network.adjacency[new_id] = ()
        left_geom = (edge.geometry[0], coord); right_geom = (coord, edge.geometry[-1])
        left = RoadEdge(edge.source, new_id, left_geom, distance_m(left_geom[0], left_geom[-1]), edge.name)
        right = RoadEdge(new_id, edge.target, right_geom, distance_m(right_geom[0], right_geom[-1]), edge.name)
        network.adjacency[edge.source] = tuple(e for e in network.adjacency[edge.source] if e is not edge) + (left,)
        network.adjacency[new_id] = (right,)
        return new_id
    return None
