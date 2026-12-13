import unittest

from routing.risk import RiskEdge, RiskGraph, hazard_level, road_factor


def edge(eid, a, b, length, mmi, highway="secondary", bridge=False, oneway=0):
    return RiskEdge(eid, a, b, length, highway, bridge, False, oneway, mmi)


# 1 --- 2 --- 4 is short but crosses MMI 8; 1 --- 3 --- 4 is longer with MMI 6.
NODES = {1: (107.00, -6.80), 2: (107.01, -6.80), 3: (107.01, -6.82), 4: (107.02, -6.80)}
EDGES = [
    edge(1, 1, 2, 1000, 8.0), edge(2, 2, 4, 1000, 8.0),
    edge(3, 1, 3, 1500, 6.0), edge(4, 3, 4, 1500, 6.0),
]


class RiskRoutingTests(unittest.TestCase):
    def setUp(self):
        self.graph = RiskGraph(EDGES, NODES)

    def test_shortest_path_ignores_hazard(self):
        route = self.graph.route(1, 4, risk_aware=False)
        self.assertEqual(route.nodes, [1, 2, 4])
        self.assertEqual(route.stats.length_m, 2000)

    def test_risk_aware_detours_around_high_intensity(self):
        route = self.graph.route(1, 4, risk_aware=True, beta=15)
        self.assertEqual(route.nodes, [1, 3, 4])
        shortest = self.graph.route(1, 4, risk_aware=False)
        self.assertLess(route.stats.exposure_index, shortest.stats.exposure_index)
        self.assertGreater(route.stats.length_m, shortest.stats.length_m)

    def test_zero_beta_keeps_the_short_route_when_roads_are_equal(self):
        route = self.graph.route(1, 4, risk_aware=True, beta=0)
        self.assertEqual(route.nodes, [1, 2, 4])

    def test_one_way_edges_are_respected_for_vehicles_only(self):
        graph = RiskGraph([edge(1, 1, 2, 100, 6.0, oneway=1)], {1: (107.0, -6.8), 2: (107.001, -6.8)})
        self.assertIsNotNone(graph.route(1, 2, risk_aware=False))
        self.assertIsNone(graph.route(2, 1, risk_aware=False))
        walking = RiskGraph([edge(1, 1, 2, 100, 6.0, oneway=1)], {1: (107.0, -6.8), 2: (107.001, -6.8)}, mode="walk")
        self.assertIsNotNone(walking.route(2, 1, risk_aware=False))

    def test_footpaths_are_not_used_by_vehicles(self):
        graph = RiskGraph([edge(1, 1, 2, 100, 6.0, highway="footway")], {1: (107.0, -6.8), 2: (107.001, -6.8)})
        self.assertIsNone(graph.route(1, 2, risk_aware=False))

    def test_unreachable_destination_returns_none(self):
        nodes = {**NODES, 9: (107.5, -6.5), 10: (107.51, -6.5)}
        graph = RiskGraph([*EDGES, edge(9, 9, 10, 500, 6.0)], nodes)
        self.assertIsNone(graph.route(1, 10, risk_aware=False))

    def test_hazard_level_is_clamped_and_handles_missing_values(self):
        self.assertEqual(hazard_level(None), 0.0)
        self.assertEqual(hazard_level(3.0), 0.0)
        self.assertEqual(hazard_level(12.0), 1.0)
        self.assertAlmostEqual(hazard_level(7.5), 0.5)

    def test_bridges_cost_more_than_plain_roads(self):
        self.assertGreater(road_factor("secondary", True, False), road_factor("secondary", False, False))

    def test_nearest_node_respects_radius(self):
        self.assertEqual(self.graph.nearest_node(107.0001, -6.8001), 1)
        self.assertIsNone(self.graph.nearest_node(107.005, -6.81, max_m=50))

    def test_exit_route_stops_at_first_classified_low_hazard_boundary(self):
        nodes = {1: (107.00, -6.80), 2: (107.01, -6.80), 3: (107.02, -6.80), 4: (107.00, -6.81)}
        graph = RiskGraph([
            edge(1, 1, 2, 100, 8.0), edge(2, 2, 3, 100, 6.0), edge(3, 1, 4, 50, None),
        ], nodes)
        route = graph.exit_route(1, beta=15, threshold=7)
        self.assertEqual(route.nodes, [1, 2, 3])

    def test_exit_route_requires_a_classified_road_and_an_origin_inside_the_zone(self):
        nodes = {1: (107.00, -6.80), 2: (107.01, -6.80)}
        self.assertIsNone(RiskGraph([edge(1, 1, 2, 100, None)], nodes).exit_route(1, beta=15, threshold=7))
        self.assertIsNone(RiskGraph([edge(1, 1, 2, 100, 6.0)], nodes).exit_route(1, beta=15, threshold=7))


if __name__ == "__main__":
    unittest.main()
