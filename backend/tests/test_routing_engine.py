import unittest
from datetime import datetime, timezone, timedelta
from shapely.geometry import Polygon
from routing.models import HazardZone
from routing.network import RoadEdge, RoadNetwork
from routing.engine import find_exit_route

def zone(geometry):
    now=datetime.now(timezone.utc)
    return HazardZone("z","eruption","KRB II","official_polygon","ABC",None,geometry,
      "MAGMA Indonesia, PVMBG","https://esdm.go.id/map",now-timedelta(days=1),now+timedelta(days=1),now,now,0,"v1","open","official_geometry","reviewer")

def graph(nodes, pairs):
    adjacency={n:[] for n in nodes}
    for a,b in pairs:
        geom=(nodes[a],nodes[b]); edge=RoadEdge(a,b,geom,100,None); adjacency[a].append(edge)
    return RoadNetwork("area",datetime.now(timezone.utc),"v1",(109,-8,111,-6),nodes,{k:tuple(v) for k,v in adjacency.items()})

class EngineTests(unittest.TestCase):
    def test_route_follows_edges_and_stops_outside(self):
        g=graph({1:(110,-7),2:(110.001,-7),3:(110.002,-7)},[(1,2),(2,3)])
        result=find_exit_route(g,zone(Polygon([(109.999,-7.001),(110.0015,-7.001),(110.0015,-6.999),(109.999,-6.999)])),1)
        self.assertEqual(result.status,"route")
        self.assertEqual(result.exit_point,g.nodes[3])
        self.assertEqual(len(result.edge_path),2)
        self.assertEqual(result.geometry["type"],"LineString")

    def test_already_outside_and_disconnected(self):
        z=zone(Polygon([(109.999,-7.001),(110.001,-7.001),(110.001,-6.999),(109.999,-6.999)]))
        self.assertEqual(find_exit_route(graph({1:(110.01,-7)},[]),z,1).status,"outside_zone")
        self.assertEqual(find_exit_route(graph({1:(110,-7),2:(110.01,-7)},[]),z,1).status,"no_route")

    def test_missing_origin(self):
        result=find_exit_route(graph({},[]),zone(Polygon([(0,0),(1,0),(1,1),(0,1)])),5)
        self.assertEqual(result.status,"location_unreachable")

if __name__=="__main__": unittest.main()
