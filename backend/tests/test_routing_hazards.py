import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from routing import hazards
from routing.models import HazardZone
from shapely.geometry import LineString, Point


NOW = datetime(2026, 12, 12, 12, tzinfo=timezone.utc)
SQUARE_WITH_HOLE = {
    "type": "Polygon",
    "coordinates": [
        [[110.0, -7.0], [110.1, -7.0], [110.1, -7.1], [110.0, -7.1], [110.0, -7.0]],
        [[110.04, -7.04], [110.06, -7.04], [110.06, -7.06], [110.04, -7.06], [110.04, -7.04]],
    ],
}


class HazardCatalogTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.data_dir = Path(self.temp.name)
        self.patch_dir = patch.object(hazards, "ROUTING_DATA_DIR", self.data_dir)
        self.patch_dir.start()

    def tearDown(self):
        self.patch_dir.stop()
        self.temp.cleanup()

    def write_zone(self, zone_id="test-eruption", geometry=None, **metadata_overrides):
        metadata = {
            "id": zone_id,
            "version": "test-fixture-v1",
            "kind": "eruption",
            "hazard_class": "TEST KRB",
            "boundary_type": "official_polygon",
            "volcano_code": "TEST",
            "incident_id": None,
            "source": "MAGMA Indonesia, PVMBG",
            "source_url": "https://magma.esdm.go.id/example-official-document",
            "license": "CC BY 4.0",
            "provenance": "official_geometry",
            "reviewed_by": "Test reviewer",
            "valid_from": "2026-12-01T00:00:00Z",
            "valid_until": "2026-12-31T00:00:00Z",
            "reviewed_at": "2026-12-10T00:00:00Z",
            "official_information_at": "2026-12-09T00:00:00Z",
            "clearance_m": 0,
        }
        metadata.update(metadata_overrides)
        (self.data_dir / f"{zone_id}.metadata.json").write_text(json.dumps(metadata), encoding="utf-8")
        (self.data_dir / f"{zone_id}.geojson").write_text(
            json.dumps({"type": "Feature", "geometry": geometry or SQUARE_WITH_HOLE, "properties": {}}),
            encoding="utf-8",
        )

    def test_valid_polygon_preserves_hole_and_metadata(self):
        self.write_zone()
        zone = hazards.load_hazard_zone("test-eruption", NOW)
        self.assertIsInstance(zone, HazardZone)
        self.assertEqual(zone.id, "test-eruption")
        self.assertEqual(zone.kind, "eruption")
        self.assertEqual(zone.hazard_class, "TEST KRB")
        self.assertEqual(zone.boundary_type, "official_polygon")
        self.assertEqual(zone.official_information_at, datetime(2026, 12, 9, tzinfo=timezone.utc))
        self.assertEqual(zone.volcano_code, "TEST")
        self.assertEqual(zone.source, "MAGMA Indonesia, PVMBG")
        self.assertEqual(zone.version, "test-fixture-v1")
        self.assertEqual(hazards.hazard_status(zone, NOW), "active")
        self.assertTrue(zone.geometry.covers(Point(110.02, -7.02)))
        self.assertFalse(zone.geometry.covers(Point(110.05, -7.05)))
        crossing = LineString([(109.99, -7.05), (110.11, -7.05)])
        self.assertAlmostEqual(zone.geometry.intersection(crossing).length, 0.08)

    def test_multipolygon_keeps_separate_parts(self):
        second = {
            "type": "Polygon",
            "coordinates": [[[111.0, -8.0], [111.1, -8.0], [111.1, -8.1], [111.0, -8.1], [111.0, -8.0]]],
        }
        self.write_zone(geometry={"type": "MultiPolygon", "coordinates": [
            SQUARE_WITH_HOLE["coordinates"], second["coordinates"]
        ]})
        zone = hazards.load_hazard_zone("test-eruption", NOW)
        self.assertEqual(zone.geometry.geom_type, "MultiPolygon")
        self.assertTrue(zone.geometry.covers(Point(111.05, -8.05)))
        self.assertFalse(zone.geometry.covers(Point(110.5, -7.5)))

    def test_missing_provenance_and_demo_source_fail_closed(self):
        for overrides in (
            {"source": ""},
            {"source_url": ""},
            {"source": "Demo SuaraBumi"},
            {"source_url": "https://example.com/demo"},
            {"provenance": "demo"},
            {"reviewed_by": ""},
            {"license": ""},
            {"version": ""},
            {"hazard_class": ""},
            {"boundary_type": ""},
            {"official_information_at": ""},
            {"official_information_at": "2026-12-09T00:00:00"},
            {"official_information_at": "2026-12-11T00:00:00Z"},
            {"boundary_type": "demo_radius"},
        ):
            with self.subTest(overrides=overrides):
                self.write_zone(**overrides)
                self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))

        for field in ("hazard_class", "boundary_type", "official_information_at"):
            with self.subTest(missing=field):
                self.write_zone()
                metadata_path = self.data_dir / "test-eruption.metadata.json"
                metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
                metadata.pop(field)
                metadata_path.write_text(json.dumps(metadata), encoding="utf-8")
                self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))

    def test_expired_or_future_zone_is_unavailable(self):
        self.write_zone()
        zone = hazards.load_hazard_zone("test-eruption", NOW)
        self.assertEqual(hazards.hazard_status(zone, datetime(2027, 1, 1, tzinfo=timezone.utc)), "expired")
        self.assertEqual(hazards.hazard_status(zone, datetime(2026, 11, 30, tzinfo=timezone.utc)), "not_yet_valid")
        self.assertIsNone(hazards.load_hazard_zone("test-eruption", datetime(2027, 1, 1, tzinfo=timezone.utc)))

    def test_non_polygon_invalid_geometry_and_unsafe_id_are_rejected(self):
        self.write_zone(geometry={"type": "Point", "coordinates": [110.0, -7.0]})
        self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))
        self.write_zone(geometry={"type": "Polygon", "coordinates": [
            [[110.0, -7.0], [110.1, -7.1], [110.1, -7.0], [110.0, -7.1], [110.0, -7.0]]
        ]})
        self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))
        self.assertIsNone(hazards.load_hazard_zone("../test-eruption", NOW))

    def test_malformed_coordinates_and_spoofed_official_host_are_rejected(self):
        self.write_zone(geometry={"type": "Polygon", "coordinates": [[[[110.0, -7.0]]]]})
        self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))
        self.write_zone(geometry={"type": "Polygon", "coordinates": [[
            [110.0, -7.0], [110.1, -7.0], [110.1, -7.1], [110.0, -7.1]
        ]]})
        self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))
        self.write_zone(source_url="https://magma.esdm.go.id.example.com/zone")
        self.assertIsNone(hazards.load_hazard_zone("test-eruption", NOW))


if __name__ == "__main__":
    unittest.main()
