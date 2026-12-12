import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from routing import network
from routing.build_network import BuildLimits, build_network


NOW = datetime(2026, 12, 12, 12, tzinfo=timezone.utc)
BBOX = (110.0, -7.01, 110.02, -6.99)
OSM = b'''<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6">
  <node id="1" lon="110.0000" lat="-7.0000"/>
  <node id="2" lon="110.0004" lat="-7.0000"/>
  <node id="3" lon="110.0008" lat="-7.0000"/>
  <node id="4" lon="110.0012" lat="-7.0000"/>
  <node id="5" lon="110.0050" lat="-7.0000"/>
  <node id="6" lon="110.0054" lat="-7.0000"/>
  <node id="7" lon="110.0008" lat="-7.0004"/>
  <node id="8" lon="110.0012" lat="-7.0004"/>
  <node id="9" lon="110.0016" lat="-7.0004"/>
  <way id="101"><nd ref="1"/><nd ref="2"/><nd ref="3"/><tag k="highway" v="residential"/><tag k="name" v="Jalan Uji"/><tag k="oneway" v="yes"/></way>
  <way id="102"><nd ref="3"/><nd ref="4"/><tag k="highway" v="footway"/><tag k="foot" v="no"/></way>
  <way id="103"><nd ref="5"/><nd ref="6"/><tag k="highway" v="path"/></way>
  <way id="104"><nd ref="3"/><nd ref="7"/><tag k="highway" v="steps"/><tag k="oneway:foot" v="yes"/></way>
  <way id="105"><nd ref="7"/><nd ref="8"/><tag k="highway" v="footway"/><tag k="oneway:foot" v="-1"/></way>
  <way id="106"><nd ref="8"/><nd ref="9"/><tag k="highway" v="service"/><tag k="access" v="private"/><tag k="foot" v="yes"/></way>
</osm>'''


class RoadNetworkTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.osm_path = self.directory / "small.osm"
        self.osm_path.write_bytes(OSM)
        self.patch_dir = patch.object(network, "ROUTING_STATE_DIR", self.directory / "state")
        self.patch_dir.start()

    def tearDown(self):
        self.patch_dir.stop()
        self.temp.cleanup()

    def build(self, **overrides):
        args = dict(area_id="test-area", bbox=BBOX, updated_at=NOW, version="osm-fixture-v1")
        args.update(overrides)
        return build_network(self.osm_path, **args)

    def test_walkable_roads_access_and_pedestrian_direction(self):
        graph = self.build()
        self.assertIsInstance(graph, network.RoadNetwork)
        self.assertEqual(graph.area_id, "test-area")
        self.assertEqual(graph.updated_at, NOW)
        self.assertEqual(graph.version, "osm-fixture-v1")
        self.assertTrue(any(edge.target == 2 and edge.name == "Jalan Uji" for edge in graph.adjacency[1]))
        self.assertTrue(any(edge.target == 1 for edge in graph.adjacency[2]))  # vehicle oneway is not pedestrian oneway
        self.assertFalse(any(edge.target == 4 for edge in graph.adjacency[3]))  # foot=no
        self.assertTrue(any(edge.target == 7 for edge in graph.adjacency[3]))
        self.assertFalse(any(edge.target == 3 for edge in graph.adjacency[7]))
        self.assertTrue(any(edge.target == 7 for edge in graph.adjacency[8]))  # reverse pedestrian oneway
        self.assertFalse(any(edge.target == 8 for edge in graph.adjacency[7]))
        self.assertTrue(any(edge.target == 9 for edge in graph.adjacency[8]))  # foot=yes overrides access=private
        self.assertNotIn(4, graph.nodes)
        self.assertAlmostEqual(graph.adjacency[1][0].length_m, 44, delta=3)
        self.assertEqual(graph.adjacency[1][0].geometry[0], graph.nodes[1])

    def test_disconnected_component_and_snap_limit(self):
        graph = self.build()
        self.assertIn(5, graph.nodes)
        self.assertIn(6, graph.nodes)
        self.assertEqual(network.snap_origin(graph, 110.00002, -7.0), 1)
        self.assertIsNone(network.snap_origin(graph, 110.0100, -7.0))
        self.assertIsNone(network.snap_origin(graph, float("nan"), -7.0))

    def test_near_long_edge_far_from_vertices_is_rejected(self):
        self.osm_path.write_bytes(b'''<osm><node id="1" lon="110.0" lat="-7.0"/>
          <node id="2" lon="110.01" lat="-7.0"/>
          <way id="1"><nd ref="1"/><nd ref="2"/><tag k="highway" v="path"/></way></osm>''')
        graph = self.build()
        snapped = network.snap_origin(graph, 110.005, -7.00002)
        self.assertIsNotNone(snapped)
        self.assertLess(network.distance_m(graph.nodes[snapped], (110.005, -7.00002)), 80)
        self.assertIsNone(network.snap_origin(graph, 110.005, -7.001))

    def test_save_load_freshness_and_corrupt_artifact(self):
        graph = self.build()
        network.save_network(graph)
        loaded = network.load_network("test-area", now=NOW + timedelta(days=1))
        self.assertEqual(loaded, graph)
        self.assertIsNone(network.load_network("../test-area", now=NOW))
        self.assertIsNone(network.load_network("test-area", now=NOW + timedelta(days=31)))
        self.assertIsNone(network.load_network("test-area", now=NOW - timedelta(days=1)))
        path = self.directory / "state" / "test-area.network.json"
        payload = json.loads(path.read_text(encoding="utf-8"))
        payload["edges"][0][3] = -1
        path.write_text(json.dumps(payload), encoding="utf-8")
        self.assertIsNone(network.load_network("test-area", now=NOW))

    def test_bounded_input_and_area(self):
        with self.assertRaises(ValueError):
            self.build(bbox=(109, -8, 111, -6))
        with self.assertRaises(ValueError):
            self.build(area_id="../escape")
        with self.assertRaises(ValueError):
            self.build(limits=BuildLimits(max_osm_bytes=100))


if __name__ == "__main__":
    unittest.main()
