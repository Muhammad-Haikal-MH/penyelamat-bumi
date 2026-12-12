"""Build a bounded pedestrian graph from a locally reviewed OSM XML extract."""
from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from .network import RoadEdge, RoadNetwork, distance_m, save_network

@dataclass(frozen=True, slots=True)
class BuildLimits:
    max_osm_bytes: int = 100 * 1024 * 1024
    max_bbox_degrees: float = 0.25
    max_nodes: int = 250_000
    max_ways: int = 100_000

_AREA = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}\Z")
_WALKABLE = {"footway", "path", "pedestrian", "steps", "living_street", "residential", "service", "unclassified", "tertiary", "secondary", "primary", "track", "road", "cycleway"}
_NO = {"no", "private"}

def build_network(osm_path: str | Path, *, area_id: str, bbox: tuple[float,float,float,float], updated_at: datetime | None = None,
                  version: str = "", limits: BuildLimits | None = None) -> RoadNetwork:
    limits = limits or BuildLimits()
    if not _AREA.fullmatch(area_id) or not isinstance(bbox, (tuple,list)) or len(bbox) != 4:
        raise ValueError("invalid area id or bounding box")
    west,south,east,north = map(float,bbox)
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90) or max(east-west,north-south) > limits.max_bbox_degrees:
        raise ValueError("bounding box exceeds configured area limit")
    path=Path(osm_path)
    if path.stat().st_size > limits.max_osm_bytes:
        raise ValueError("OSM input exceeds configured byte limit")
    root=ET.parse(path).getroot()
    raw_nodes={}
    for el in root.findall("node"):
        ident=int(el.attrib["id"]); lon=float(el.attrib["lon"]); lat=float(el.attrib["lat"])
        if not (math.isfinite(lon) and math.isfinite(lat) and -180 <= lon <= 180 and -90 <= lat <= 90):
            continue
        raw_nodes[ident]=(lon,lat)
        if len(raw_nodes)>limits.max_nodes: raise ValueError("OSM node limit exceeded")
    ways=root.findall("way")
    if len(ways)>limits.max_ways: raise ValueError("OSM way limit exceeded")
    nodes: dict[int,tuple[float,float]]={}; edges: dict[int,list[RoadEdge]]={}
    def add(src,dst,coords,name):
        length=sum(distance_m(a,b) for a,b in zip(coords,coords[1:]))
        if length <= 0: return
        nodes[src]=coords[0]; nodes[dst]=coords[-1]
        edges.setdefault(src,[]).append(RoadEdge(src,dst,tuple(coords),length,name))
    for way in ways:
        tags={t.attrib.get("k"):t.attrib.get("v","") for t in way.findall("tag")}
        highway=tags.get("highway","")
        if highway not in _WALKABLE or tags.get("area")=="yes": continue
        foot=tags.get("foot","").lower()
        if foot in _NO or tags.get("access","").lower() in _NO and foot!="yes": continue
        refs=[int(n.attrib["ref"]) for n in way.findall("nd")]
        direction=tags.get("oneway:foot","").lower()
        if direction not in {"yes","1","true","-1","no"}: direction=tags.get("oneway","no").lower()
        # OSM vehicle one-way generally does not restrict pedestrians.
        if "oneway:foot" not in tags: direction="no"
        for a,b in zip(refs,refs[1:]):
            if a not in raw_nodes or b not in raw_nodes: continue
            ca,cb=raw_nodes[a],raw_nodes[b]
            if direction!="-1": add(a,b,[ca,cb],tags.get("name"))
            if direction not in {"yes","1","true"}: add(b,a,[cb,ca],tags.get("name"))
    when=updated_at or datetime.now(timezone.utc)
    if when.tzinfo is None or not version.strip(): raise ValueError("timezone-aware update and source version are required")
    return RoadNetwork(area_id,when,version.strip(),(west,south,east,north),nodes,{k:tuple(edges.get(k,())) for k in nodes})

def build_and_save(osm_path: str | Path, **kwargs) -> Path:
    return save_network(build_network(osm_path, **kwargs))
