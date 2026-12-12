import unittest
from pydantic import ValidationError
from routing.service import ExitRequest, exit_route, list_zones

class RoutingApiTests(unittest.TestCase):
    def test_zone_catalog_is_empty_and_attributed_until_data_gate_passes(self):
        body=list_zones()
        self.assertEqual(body["zones"],[])
        self.assertEqual(body["source"],"MAGMA Indonesia, PVMBG")
        self.assertIn("bukan kanal peringatan resmi",body["disclaimer"])
    def test_invalid_coordinates_are_rejected(self):
        with self.assertRaises(ValidationError): ExitRequest(lat=91,lng=110,zone_id="zone")
    def test_unknown_zone_fails_closed_without_route_geometry(self):
        body=exit_route(ExitRequest(lat=-7,lng=110,zone_id="missing"))
        self.assertEqual(body["status"],"data_unavailable")
        self.assertIsNone(body["geometry"])
        self.assertEqual(body["instructions"],[])
    def test_zone_id_validation_rejects_paths(self):
        with self.assertRaises(ValidationError): ExitRequest(lat=0,lng=0,zone_id="../zone")

if __name__=="__main__": unittest.main()
