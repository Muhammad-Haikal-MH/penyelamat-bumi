"""Risk-aware Dijkstra for a SIMULATED post-earthquake scenario.

Edge cost = length * road-class factor * (1 + beta * hazard), where hazard is a
0..1 level derived from USGS ShakeMap MMI. The shortest-path baseline uses
length only. Nothing here is an official route; callers must label it as a
simulation.
"""

from __future__ import annotations

import heapq
import math
from dataclasses import dataclass, field

VEHICLE_ROADS = frozenset({
    "motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link",
    "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified",
    "residential", "living_street", "service", "track",
})
WALK_ROADS = VEHICLE_ROADS | frozenset({"footway", "path", "pedestrian", "steps", "cycleway"})

ROAD_FACTOR = {
    "motorway": 0.8, "motorway_link": 0.85, "trunk": 0.8, "trunk_link": 0.85,
    "primary": 0.85, "primary_link": 0.9, "secondary": 0.9, "secondary_link": 0.95,
    "tertiary": 1.0, "tertiary_link": 1.0, "unclassified": 1.1, "residential": 1.15,
    "living_street": 1.3, "service": 1.4, "track": 1.8,
    "footway": 1.3, "path": 1.6, "pedestrian": 1.2, "steps": 2.5, "cycleway": 1.3,
}
STRUCTURE_FACTOR = 1.3  # bridges and tunnels are structurally sensitive in strong shaking
# MMI VI is where slight structural damage starts; below it a road segment is treated as hazard-free.
MMI_FLOOR, MMI_CEIL = 6.0, 9.0
EARTH_RADIUS_M = 6371008.8


def hazard_level(mmi: float | None) -> float:
    if mmi is None or not math.isfinite(mmi):
        return 0.0
    return min(1.0, max(0.0, (mmi - MMI_FLOOR) / (MMI_CEIL - MMI_FLOOR)))


def road_factor(highway: str, bridge: bool, tunnel: bool) -> float:
    base = ROAD_FACTOR.get(highway, 1.2)
    return base * (STRUCTURE_FACTOR if bridge or tunnel else 1.0)


def distance_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    lat = math.radians((lat1 + lat2) / 2)
    dx = math.radians(lon2 - lon1) * EARTH_RADIUS_M * math.cos(lat)
    dy = math.radians(lat2 - lat1) * EARTH_RADIUS_M
    return math.hypot(dx, dy)


@dataclass(frozen=True, slots=True)
class RiskEdge:
    id: int
    source: int
    target: int
    length_m: float
    highway: str
    bridge: bool
    tunnel: bool
    oneway: int  # 0 both ways, 1 source->target, -1 target->source
    mmi: float | None


@dataclass(slots=True)
class RouteStats:
    length_m: float
    exposure_index: float
    mean_mmi: float | None
    max_mmi: float | None
    km_mmi_ge_7: float
    structures: int
    edge_count: int


@dataclass(slots=True)
class RiskRoute:
    nodes: list[int]
    edges: list[RiskEdge]
    cost: float
    stats: RouteStats = field(default=None)  # type: ignore[assignment]


def summarize(edges: list[RiskEdge]) -> RouteStats:
    total = sum(e.length_m for e in edges)
    if total <= 0:
        return RouteStats(0.0, 0.0, None, None, 0.0, 0, len(edges))
    known = [e for e in edges if e.mmi is not None]
    known_len = sum(e.length_m for e in known)
    return RouteStats(
        length_m=total,
        exposure_index=sum(e.length_m * hazard_level(e.mmi) for e in edges) / total,
        mean_mmi=(sum(e.length_m * e.mmi for e in known) / known_len) if known_len else None,
        max_mmi=max((e.mmi for e in known), default=None),
        km_mmi_ge_7=sum(e.length_m for e in known if e.mmi >= 7.0) / 1000.0,
        structures=sum(1 for e in edges if e.bridge or e.tunnel),
        edge_count=len(edges),
    )


class RiskGraph:
    def __init__(self, edges: list[RiskEdge], nodes: dict[int, tuple[float, float]], mode: str = "vehicle"):
        allowed = VEHICLE_ROADS if mode == "vehicle" else WALK_ROADS
        self.nodes = nodes
        self.mode = mode
        self.adjacency: dict[int, list[tuple[int, RiskEdge]]] = {}
        for e in edges:
            if e.highway not in allowed or e.source not in nodes or e.target not in nodes:
                continue
            one_way = e.oneway if mode == "vehicle" else 0
            self.adjacency.setdefault(e.source, [])
            self.adjacency.setdefault(e.target, [])
            if one_way >= 0:
                self.adjacency.setdefault(e.source, []).append((e.target, e))
            if one_way <= 0:
                self.adjacency.setdefault(e.target, []).append((e.source, e))
        self._ids = list(self.adjacency)
        self._lon = [nodes[i][0] for i in self._ids]
        self._lat = [nodes[i][1] for i in self._ids]

    def nearest_node(self, lon: float, lat: float, max_m: float = 400.0) -> int | None:
        best, best_d = None, max_m
        for node, nlon, nlat in zip(self._ids, self._lon, self._lat):
            if abs(nlat - lat) > 0.01 or abs(nlon - lon) > 0.01:
                continue
            d = distance_m(lon, lat, nlon, nlat)
            if d < best_d:
                best, best_d = node, d
        return best

    def route(self, origin: int, destination: int, *, risk_aware: bool, beta: float = 15.0) -> RiskRoute | None:
        if destination not in self.adjacency:
            return None
        return self._route(origin, lambda node: node == destination, risk_aware, beta)

    def exit_route(self, origin: int, beta: float, threshold: float) -> RiskRoute | None:
        high, low, unknown = set(), set(), set()
        for outgoing in self.adjacency.values():
            for target, edge in outgoing:
                if edge.mmi is None or not math.isfinite(edge.mmi):
                    group = unknown
                else:
                    group = high if edge.mmi >= threshold else low
                group.update((edge.source, target, edge.target))
        if origin not in high:
            return None
        # Do not accept a boundary node that still touches high or unclassified roads.
        exits = low - high - unknown
        return self._route(origin, exits.__contains__, True, beta, require_mmi=True)

    def _route(self, origin: int, is_destination, risk_aware: bool, beta: float, *, require_mmi: bool = False) -> RiskRoute | None:
        if origin not in self.adjacency:
            return None
        best = {origin: 0.0}
        previous: dict[int, tuple[int, RiskEdge]] = {}
        queue = [(0.0, origin)]
        while queue:
            cost, node = heapq.heappop(queue)
            if cost > best.get(node, math.inf):
                continue
            if is_destination(node):
                destination = node
                break
            for target, edge in self.adjacency.get(node, ()):
                if require_mmi and (edge.mmi is None or not math.isfinite(edge.mmi)):
                    continue
                step = edge.length_m
                if risk_aware:
                    step *= road_factor(edge.highway, edge.bridge, edge.tunnel) * (1.0 + beta * hazard_level(edge.mmi))
                candidate = cost + step
                if candidate < best.get(target, math.inf):
                    best[target] = candidate
                    previous[target] = (node, edge)
                    heapq.heappush(queue, (candidate, target))
        else:
            return None
        path_nodes, path_edges, cursor = [destination], [], destination
        while cursor != origin:
            cursor, edge = previous[cursor][0], previous[cursor][1]
            path_edges.append(edge)
            path_nodes.append(cursor)
        path_nodes.reverse()
        path_edges.reverse()
        route = RiskRoute(path_nodes, path_edges, best[destination])
        route.stats = summarize(path_edges)
        return route

    def coordinates(self, route: RiskRoute) -> list[list[float]]:
        return [[self.nodes[n][0], self.nodes[n][1]] for n in route.nodes]
