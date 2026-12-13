"""HTTP contract for the labelled SIMULATION of risk-aware post-earthquake routing."""

from __future__ import annotations

import asyncio
import os
import threading
from typing import Literal

import psycopg
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .risk import MMI_CEIL, MMI_FLOOR, RiskGraph, RiskRoute
from .risk_store import load_graph

router = APIRouter(prefix="/api/routing", tags=["routing-simulation"])

LABEL = ("SIMULASI: rute dihitung dari ShakeMap gempa historis dan jaringan jalan OpenStreetMap. "
         "Bukan rute resmi, bukan jaminan keselamatan, dan kondisi jalan tidak dipantau.")
DISCLAIMER = "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG/BMKG."
MAX_CACHED_GRAPHS = 2

_cache: dict[tuple[str, str, str], RiskGraph] = {}
_lock = threading.Lock()


class Point(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)


class RiskRouteRequest(BaseModel):
    area_id: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    event_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$")
    origin: Point
    destination: Point | None = None
    beta: float = Field(default=15.0, ge=0.0, le=60.0, allow_inf_nan=False)
    mode: Literal["vehicle", "walk"] = "vehicle"
    route_kind: Literal["compare", "exit"] = "compare"
    hazard_threshold_mmi: float = Field(default=7.0, ge=6.0, le=9.0, allow_inf_nan=False)


def _connect() -> psycopg.Connection:
    dsn = os.getenv("DATABASE_URL", "").strip()
    if not dsn:
        raise HTTPException(status_code=503, detail="Basis data rute belum dikonfigurasi")
    try:
        return psycopg.connect(dsn, autocommit=True, connect_timeout=5)
    except psycopg.Error:
        raise HTTPException(status_code=503, detail="Basis data rute tidak dapat dijangkau") from None


def _scenario(db: psycopg.Connection, area_id: str, event_id: str):
    try:
        area = db.execute(
            "SELECT ST_XMin(bbox), ST_YMin(bbox), ST_XMax(bbox), ST_YMax(bbox), osm_source FROM routing_areas WHERE area_id=%s",
            (area_id,)).fetchone()
        event = db.execute(
            "SELECT title, magnitude, event_time, source, source_url FROM hazard_events WHERE event_id=%s",
            (event_id,)).fetchone()
    except psycopg.errors.UndefinedTable:
        return None, None
    return area, event


def _graph(db: psycopg.Connection, area_id: str, event_id: str, mode: str) -> RiskGraph:
    key = (area_id, event_id, mode)
    with _lock:
        graph = _cache.get(key)
    if graph is None:
        graph = load_graph(db, area_id, event_id, mode)
        with _lock:
            while len(_cache) >= MAX_CACHED_GRAPHS:
                _cache.pop(next(iter(_cache)))
            _cache[key] = graph
    return graph


def _route_payload(graph: RiskGraph, route: RiskRoute) -> dict:
    s = route.stats
    return {
        "geometry": {"type": "LineString", "coordinates": graph.coordinates(route)},
        "length_m": round(s.length_m, 1),
        "exposure_index": round(s.exposure_index, 4),
        "mean_mmi": None if s.mean_mmi is None else round(s.mean_mmi, 2),
        "max_mmi": None if s.max_mmi is None else round(s.max_mmi, 1),
        "km_mmi_ge_7": round(s.km_mmi_ge_7, 2),
        "bridges_or_tunnels": s.structures,
        "segments": s.edge_count,
    }


def _compute(request: RiskRouteRequest) -> dict:
    with _connect() as db:
        area, event = _scenario(db, request.area_id, request.event_id)
        if area is None or event is None:
            raise HTTPException(status_code=404, detail="Skenario (area atau kejadian) tidak tersedia")
        west, south, east, north = area[:4]
        points = (request.origin,) if request.route_kind == "exit" else (request.origin, request.destination)
        if request.route_kind == "compare" and request.destination is None:
            raise HTTPException(status_code=422, detail="Tujuan wajib diisi untuk perbandingan rute")
        for p in points:
            if not (west <= p.lng <= east and south <= p.lat <= north):
                raise HTTPException(status_code=422, detail="Titik berada di luar cakupan jaringan jalan skenario")
        graph = _graph(db, request.area_id, request.event_id, request.mode)
    start = graph.nearest_node(request.origin.lng, request.origin.lat)
    if start is None:
        raise HTTPException(status_code=404, detail="Tidak ada jalan dalam radius 400 m dari titik yang dipilih")
    if request.route_kind == "exit":
        route = graph.exit_route(start, request.beta, request.hazard_threshold_mmi)
        if route is None:
            raise HTTPException(status_code=404, detail="Tidak ada rute ke batas zona simulasi dari titik ini")
        return {
            "simulation": True,
            "label": "SIMULASI KELUAR ZONA: rute menuju batas di bawah ambang MMI pada ShakeMap historis. Bukan titik aman atau rute evakuasi resmi.",
            "scenario": {
                "area_id": request.area_id,
                "event": {"event_id": request.event_id, "title": event[0], "magnitude": event[1],
                          "event_time": event[2].isoformat() if event[2] else None,
                          "source": event[3], "source_url": event[4]},
                "road_data": area[4],
            },
            "parameters": {"beta": request.beta, "mode": request.mode,
                           "hazard_threshold_mmi": request.hazard_threshold_mmi},
            "route": _route_payload(graph, route),
            "exit_point": graph.coordinates(route)[-1],
            "source": "USGS ShakeMap; OpenStreetMap contributors",
            "disclaimer": DISCLAIMER,
        }
    goal = graph.nearest_node(request.destination.lng, request.destination.lat)
    if goal is None:
        raise HTTPException(status_code=404, detail="Tidak ada jalan dalam radius 400 m dari titik yang dipilih")
    shortest = graph.route(start, goal, risk_aware=False)
    aware = graph.route(start, goal, risk_aware=True, beta=request.beta)
    if shortest is None or aware is None:
        raise HTTPException(status_code=404, detail="Tidak ada rute yang terhubung antara kedua titik")
    a, b = shortest.stats, aware.stats
    pct = lambda before, after: None if before <= 0 else round(100.0 * (before - after) / before, 1)
    return {
        "simulation": True,
        "label": LABEL,
        "scenario": {
            "area_id": request.area_id,
            "event": {"event_id": request.event_id, "title": event[0], "magnitude": event[1],
                      "event_time": event[2].isoformat() if event[2] else None,
                      "source": event[3], "source_url": event[4]},
            "road_data": area[4],
        },
        "parameters": {"beta": request.beta, "mode": request.mode, "mmi_floor": MMI_FLOOR, "mmi_ceiling": MMI_CEIL},
        "routes": {"shortest": _route_payload(graph, shortest), "risk_aware": _route_payload(graph, aware)},
        "comparison": {
            "exposure_reduction_pct": pct(a.exposure_index, b.exposure_index),
            "km_mmi_ge_7_reduction": round(a.km_mmi_ge_7 - b.km_mmi_ge_7, 2),
            "length_increase_pct": None if a.length_m <= 0 else round(100.0 * (b.length_m - a.length_m) / a.length_m, 1),
        },
        "source": "USGS ShakeMap; OpenStreetMap contributors",
        "disclaimer": DISCLAIMER,
    }


@router.get("/risk-demo/scenarios")
def scenarios() -> dict:
    with _connect() as db:
        try:
            areas = db.execute(
                "SELECT area_id, ST_XMin(bbox), ST_YMin(bbox), ST_XMax(bbox), ST_YMax(bbox), edge_count, imported_at "
                "FROM routing_areas ORDER BY area_id").fetchall()
            events = db.execute(
                "SELECT event_id, title, magnitude, event_time, source_url FROM hazard_events ORDER BY event_time DESC").fetchall()
        except psycopg.errors.UndefinedTable:
            areas, events = [], []
    return {
        "simulation": True,
        "label": LABEL,
        "areas": [{"area_id": r[0], "bbox": [r[1], r[2], r[3], r[4]], "segments": r[5], "imported_at": r[6].isoformat()}
                  for r in areas],
        "events": [{"event_id": r[0], "title": r[1], "magnitude": r[2],
                    "event_time": r[3].isoformat() if r[3] else None, "source_url": r[4]} for r in events],
        "disclaimer": DISCLAIMER,
    }


@router.post("/risk-demo")
async def risk_demo(request: RiskRouteRequest) -> dict:
    return await asyncio.to_thread(_compute, request)
