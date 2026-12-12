"""Lexicographic pedestrian route search to the first mapped zone exit."""
from __future__ import annotations

import heapq
import itertools
import math

from shapely.geometry import LineString, Point, mapping
from shapely.ops import transform

from .models import ExitRouteResult, HazardZone
from .network import RoadEdge, RoadNetwork

WALKING_SPEED_MPS = 1.2
MAX_VISITED_STATES = 500_000

def _metric_geometry(zone: HazardZone):
    center=zone.geometry.centroid
    lat0=math.radians(center.y)
    sx=6371008.8*math.cos(lat0)*math.pi/180
    sy=6371008.8*math.pi/180
    return transform(lambda x,y,z=None: ((x-center.x)*sx,(y-center.y)*sy),zone.geometry),sx,sy,center.x,center.y

def _edge_exposure(edge: RoadEdge, metric_zone, sx,sy,cx,cy) -> float:
    line=LineString([((x-cx)*sx,(y-cy)*sy) for x,y in edge.geometry])
    if line.length == 0: return 0.0
    return min(line.length,max(0.0,line.intersection(metric_zone).length))

def find_exit_route(network: RoadNetwork, zone: HazardZone, origin_node: int) -> ExitRouteResult:
    if origin_node not in network.nodes:
        return ExitRouteResult("location_unreachable")
    metric_zone,sx,sy,cx,cy=_metric_geometry(zone)
    target_zone=metric_zone.buffer(float(zone.clearance_m)) if zone.clearance_m else metric_zone
    origin=network.nodes[origin_node]
    origin_m=Point((origin[0]-cx)*sx,(origin[1]-cy)*sy)
    if not target_zone.covers(origin_m):
        return ExitRouteResult("outside_zone")
    # State tracks whether any portion of the route has already left the hazard.
    start=(origin_node,False)
    best={start:(0.0,0.0)}; previous={}; queue=[(0.0,0.0,0,origin_node,False)]
    counter=itertools.count(1); end=None; visited=0
    while queue:
        exposed,seconds,_,node,left=heapq.heappop(queue)
        state=(node,left)
        if (exposed,seconds)!=best.get(state): continue
        visited+=1
        if visited>MAX_VISITED_STATES: return ExitRouteResult("no_route")
        coord=network.nodes[node]
        outside=not target_zone.covers(Point((coord[0]-cx)*sx,(coord[1]-cy)*sy))
        if outside:
            if left: end=state; break
            left=True
        for edge in network.adjacency.get(node,()):
            edge_exposure=_edge_exposure(edge,metric_zone,sx,sy,cx,cy)
            edge_line=LineString([((x-cx)*sx,(y-cy)*sy) for x,y in edge.geometry])
            edge_outside=not target_zone.covers(edge_line.interpolate(0.5,normalized=True))
            next_left=left or edge_outside
            # If a route has left, only traverse fully outside edges; no re-entry.
            if left and edge_exposure > 0: continue
            target_point=network.nodes[edge.target]
            target_outside=not target_zone.covers(Point((target_point[0]-cx)*sx,(target_point[1]-cy)*sy))
            if next_left and not target_outside: continue
            next_state=(edge.target,next_left)
            candidate=(exposed+edge_exposure,seconds+edge.length_m/WALKING_SPEED_MPS)
            if candidate < best.get(next_state,(math.inf,math.inf)):
                best[next_state]=candidate; previous[next_state]=(state,edge)
                heapq.heappush(queue,(*candidate,next(counter),edge.target,next_left))
    if end is None: return ExitRouteResult("no_route")
    path=[]; state=end
    while state!=start:
        prior,edge=previous[state]; path.append(edge); state=prior
    path.reverse()
    coords=[]
    for edge in path:
        coords.extend(edge.geometry if not coords else edge.geometry[1:])
    if not coords: return ExitRouteResult("no_route")
    total_distance=sum(e.length_m for e in path)
    route_geo=mapping(LineString(coords))
    return ExitRouteResult("route",network.nodes[end[0]],tuple(path),route_geo,total_distance,
                           math.ceil(total_distance/WALKING_SPEED_MPS),best[end][0])
