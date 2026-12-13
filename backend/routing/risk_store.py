"""PostGIS storage for the simulated risk-aware routing demo.

CLI (run from backend/):
    python -m routing.risk_store import-area  --area cianjur --osm <file.osm> --version "<source/date>"
    python -m routing.risk_store import-event --event us7000ir9t --grid <grid.xml> --source-url <url>
    python -m routing.risk_store hazard       --area cianjur --event us7000ir9t
"""

from __future__ import annotations

import argparse
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from dotenv import load_dotenv

from .risk import WALK_ROADS, RiskEdge, RiskGraph

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS routing_areas (
    area_id TEXT PRIMARY KEY,
    bbox geometry(Polygon, 4326) NOT NULL,
    osm_source TEXT NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    edge_count INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS road_edges (
    id BIGSERIAL PRIMARY KEY,
    area_id TEXT NOT NULL REFERENCES routing_areas(area_id) ON DELETE CASCADE,
    osm_way_id BIGINT,
    source BIGINT NOT NULL,
    target BIGINT NOT NULL,
    geom geometry(LineString, 4326) NOT NULL,
    length_m DOUBLE PRECISION NOT NULL,
    highway TEXT NOT NULL,
    name TEXT,
    bridge BOOLEAN NOT NULL DEFAULT FALSE,
    tunnel BOOLEAN NOT NULL DEFAULT FALSE,
    oneway SMALLINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS road_edges_geom ON road_edges USING GIST (geom);
CREATE INDEX IF NOT EXISTS road_edges_area ON road_edges (area_id);
CREATE TABLE IF NOT EXISTS hazard_events (
    event_id TEXT PRIMARY KEY,
    title TEXT,
    magnitude REAL,
    event_time TIMESTAMPTZ,
    source TEXT NOT NULL,
    source_url TEXT,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hazard_grid (
    event_id TEXT NOT NULL REFERENCES hazard_events(event_id) ON DELETE CASCADE,
    geom geometry(Point, 4326) NOT NULL,
    mmi REAL NOT NULL,
    pga REAL,
    pgv REAL
);
CREATE INDEX IF NOT EXISTS hazard_grid_geom ON hazard_grid USING GIST (geom);
CREATE INDEX IF NOT EXISTS hazard_grid_event ON hazard_grid (event_id);
CREATE TABLE IF NOT EXISTS edge_hazard (
    event_id TEXT NOT NULL REFERENCES hazard_events(event_id) ON DELETE CASCADE,
    edge_id BIGINT NOT NULL REFERENCES road_edges(id) ON DELETE CASCADE,
    mmi REAL,
    PRIMARY KEY (event_id, edge_id)
);
"""

_AREA = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}\Z")
_EVENT = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}\Z")


def connect(dsn: str | None = None) -> psycopg.Connection:
    return psycopg.connect(dsn or os.environ["DATABASE_URL"], autocommit=True)


def ensure_schema(db: psycopg.Connection) -> None:
    db.execute(SCHEMA)


def _parse_osm(path: Path):
    nodes: dict[int, tuple[float, float]] = {}
    ways = []
    for _, el in ET.iterparse(path, events=("end",)):
        if el.tag == "node":
            nodes[int(el.attrib["id"])] = (float(el.attrib["lon"]), float(el.attrib["lat"]))
            el.clear()
        elif el.tag == "way":
            tags = {t.attrib["k"]: t.attrib.get("v", "") for t in el.findall("tag")}
            refs = [int(n.attrib["ref"]) for n in el.findall("nd")]
            ways.append((int(el.attrib["id"]), tags, refs))
            el.clear()
    return nodes, ways


def import_area(db: psycopg.Connection, area_id: str, osm_path: Path, version: str,
                max_bytes: int = 100 * 1024 * 1024) -> int:
    if not _AREA.fullmatch(area_id):
        raise ValueError("invalid area id")
    if osm_path.stat().st_size > max_bytes:
        raise ValueError("OSM file exceeds the 100 MB limit")
    ensure_schema(db)
    nodes, ways = _parse_osm(osm_path)
    rows = []
    for way_id, tags, refs in ways:
        highway = tags.get("highway", "")
        if highway not in WALK_ROADS or tags.get("area") == "yes":
            continue
        if tags.get("access", "").lower() in {"no", "private"} and tags.get("foot", "").lower() != "yes":
            continue
        oneway_tag = tags.get("oneway", "no").lower()
        oneway = 1 if oneway_tag in {"yes", "1", "true"} else -1 if oneway_tag == "-1" else 0
        if highway in {"motorway", "motorway_link"} and oneway_tag == "no" and "oneway" not in tags:
            oneway = 1
        bridge = tags.get("bridge", "no") not in {"no", ""}
        tunnel = tags.get("tunnel", "no") not in {"no", ""}
        for a, b in zip(refs, refs[1:]):
            if a in nodes and b in nodes and a != b:
                (lon1, lat1), (lon2, lat2) = nodes[a], nodes[b]
                rows.append((way_id, a, b, lon1, lat1, lon2, lat2, highway, tags.get("name"), bridge, tunnel, oneway))
    if not rows:
        raise ValueError("no usable road segments in the OSM file")
    lons = [r[3] for r in rows] + [r[5] for r in rows]
    lats = [r[4] for r in rows] + [r[6] for r in rows]
    with db.transaction():
        db.execute("DELETE FROM routing_areas WHERE area_id=%s", (area_id,))
        db.execute(
            "INSERT INTO routing_areas (area_id, bbox, osm_source, edge_count) "
            "VALUES (%s, ST_MakeEnvelope(%s,%s,%s,%s,4326), %s, %s)",
            (area_id, min(lons), min(lats), max(lons), max(lats), version, len(rows)),
        )
        db.execute("""CREATE TEMP TABLE staging_edges (
            way_id BIGINT, source BIGINT, target BIGINT, lon1 DOUBLE PRECISION, lat1 DOUBLE PRECISION,
            lon2 DOUBLE PRECISION, lat2 DOUBLE PRECISION, highway TEXT, name TEXT,
            bridge BOOLEAN, tunnel BOOLEAN, oneway SMALLINT) ON COMMIT DROP""")
        with db.cursor() as cur, cur.copy("COPY staging_edges FROM STDIN") as copy:
            for row in rows:
                copy.write_row(row)
        db.execute("""INSERT INTO road_edges (area_id, osm_way_id, source, target, geom, length_m, highway, name, bridge, tunnel, oneway)
            SELECT %s, way_id, source, target, g, ST_Length(g::geography), highway, name, bridge, tunnel, oneway
            FROM (SELECT *, ST_SetSRID(ST_MakeLine(ST_MakePoint(lon1, lat1), ST_MakePoint(lon2, lat2)), 4326) AS g
                  FROM staging_edges) s WHERE ST_Length(g::geography) > 0""", (area_id,))
    return len(rows)


def import_event(db: psycopg.Connection, event_id: str, grid_path: Path, source_url: str | None = None) -> int:
    if not _EVENT.fullmatch(event_id):
        raise ValueError("invalid event id")
    ensure_schema(db)
    root = ET.parse(grid_path).getroot()
    ns = {"s": root.tag.split("}")[0].strip("{")} if root.tag.startswith("{") else {}
    q = (lambda t: f"s:{t}") if ns else (lambda t: t)
    event = root.find(q("event"), ns)
    fields = {f.attrib["name"]: int(f.attrib["index"]) - 1 for f in root.findall(q("grid_field"), ns)}
    for needed in ("LON", "LAT", "MMI"):
        if needed not in fields:
            raise ValueError(f"grid.xml has no {needed} column")
    data = root.find(q("grid_data"), ns).text.strip().splitlines()
    title = event.attrib.get("event_description") if event is not None else None
    magnitude = float(event.attrib["magnitude"]) if event is not None and "magnitude" in event.attrib else None
    when = None
    if event is not None and event.attrib.get("event_timestamp"):
        when = datetime.fromisoformat(event.attrib["event_timestamp"]).replace(tzinfo=timezone.utc)
    count = 0
    with db.transaction():
        db.execute("DELETE FROM hazard_events WHERE event_id=%s", (event_id,))
        db.execute(
            "INSERT INTO hazard_events (event_id, title, magnitude, event_time, source, source_url) VALUES (%s,%s,%s,%s,%s,%s)",
            (event_id, title, magnitude, when, "USGS ShakeMap", source_url),
        )
        db.execute("""CREATE TEMP TABLE staging_grid (lon DOUBLE PRECISION, lat DOUBLE PRECISION, mmi REAL,
                      pga REAL, pgv REAL) ON COMMIT DROP""")
        with db.cursor() as cur, cur.copy("COPY staging_grid FROM STDIN") as copy:
            for line in data:
                parts = line.split()
                if len(parts) <= max(fields.values()):
                    continue
                copy.write_row((float(parts[fields["LON"]]), float(parts[fields["LAT"]]), float(parts[fields["MMI"]]),
                                float(parts[fields["PGA"]]) if "PGA" in fields else None,
                                float(parts[fields["PGV"]]) if "PGV" in fields else None))
                count += 1
        db.execute("""INSERT INTO hazard_grid (event_id, geom, mmi, pga, pgv)
                      SELECT %s, ST_SetSRID(ST_MakePoint(lon, lat), 4326), mmi, pga, pgv FROM staging_grid""", (event_id,))
    db.execute("ANALYZE hazard_grid")
    return count


def assign_edge_hazard(db: psycopg.Connection, area_id: str, event_id: str) -> int:
    with db.transaction():
        db.execute("DELETE FROM edge_hazard WHERE event_id=%s AND edge_id IN (SELECT id FROM road_edges WHERE area_id=%s)",
                   (event_id, area_id))
        cur = db.execute("""INSERT INTO edge_hazard (event_id, edge_id, mmi)
            SELECT %s, e.id, h.mmi FROM road_edges e
            CROSS JOIN LATERAL (SELECT g.mmi FROM hazard_grid g WHERE g.event_id = %s
                                ORDER BY g.geom <-> ST_LineInterpolatePoint(e.geom, 0.5) LIMIT 1) h
            WHERE e.area_id = %s""", (event_id, event_id, area_id))
        return cur.rowcount


def load_graph(db: psycopg.Connection, area_id: str, event_id: str, mode: str = "vehicle") -> RiskGraph:
    edges: list[RiskEdge] = []
    nodes: dict[int, tuple[float, float]] = {}
    with db.transaction(), db.cursor(name="load_risk_graph") as cur:
        cur.execute("""SELECT e.id, e.source, e.target, e.length_m, e.highway, e.bridge, e.tunnel, e.oneway, h.mmi,
                              ST_X(ST_StartPoint(e.geom)), ST_Y(ST_StartPoint(e.geom)),
                              ST_X(ST_EndPoint(e.geom)), ST_Y(ST_EndPoint(e.geom))
                       FROM road_edges e LEFT JOIN edge_hazard h ON h.edge_id = e.id AND h.event_id = %s
                       WHERE e.area_id = %s""", (event_id, area_id))
        for eid, src, dst, length, highway, bridge, tunnel, oneway, mmi, x1, y1, x2, y2 in cur:
            edges.append(RiskEdge(eid, src, dst, length, highway, bridge, tunnel, oneway, mmi))
            nodes[src] = (x1, y1)
            nodes[dst] = (x2, y2)
    return RiskGraph(edges, nodes, mode)


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("import-area")
    a.add_argument("--area", required=True)
    a.add_argument("--osm", required=True, type=Path)
    a.add_argument("--version", required=True)
    e = sub.add_parser("import-event")
    e.add_argument("--event", required=True)
    e.add_argument("--grid", required=True, type=Path)
    e.add_argument("--source-url")
    h = sub.add_parser("hazard")
    h.add_argument("--area", required=True)
    h.add_argument("--event", required=True)
    args = parser.parse_args()
    with connect() as db:
        if args.cmd == "import-area":
            print("segmen jalan:", import_area(db, args.area, args.osm, args.version))
        elif args.cmd == "import-event":
            print("titik grid:", import_event(db, args.event, args.grid, args.source_url))
        else:
            print("ruas diberi MMI:", assign_edge_hazard(db, args.area, args.event))


if __name__ == "__main__":
    main()
