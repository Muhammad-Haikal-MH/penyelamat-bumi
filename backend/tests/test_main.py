from datetime import datetime, timedelta, timezone
import unittest
from unittest.mock import patch

import psycopg
from fastapi.testclient import TestClient
from psycopg.conninfo import make_conninfo

from magma_transport import MagmaResult, MagmaUnavailable
from main import app
from pg_support import TempState


class FakeTransport:
    def __init__(self):
        self.calls = []

    async def get_json(self, key, params=None):
        self.calls.append((key, params))
        if key == "volcanoes":
            return MagmaResult([{"ga_status": 3}], 1_700_000_000, True)
        if key in {
            "press_releases", "visuals", "helicorders", "statistics",
            "report_filter", "eruption_filter", "earthquake_filter",
        }:
            return MagmaResult({"ok": key, "params": params}, 1_700_000_000, False)
        raise MagmaUnavailable("mock failure")

    async def get_json_path(self, key, path_suffix, cache_seconds=None, stale_seconds=None):
        self.calls.append((key, path_suffix))
        return MagmaResult({"ok": key, "suffix": path_suffix}, 1_700_000_000, False)


class MainApiTests(unittest.TestCase):
    def test_stale_flag_reaches_frontend_and_failure_is_safe(self):
        with patch("main.get_transport", return_value=FakeTransport()):
            client = TestClient(app)
            response = client.get("/api/magma/volcanoes")
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json()["stale"])
            self.assertEqual(response.json()["source"], "MAGMA Indonesia, PVMBG")
            self.assertEqual(client.get("/api/magma/earthquakes").status_code, 503)

    def test_report_history_uses_daily_archive_for_uncached_dates(self):
        temp = TempState()
        self.addCleanup(temp.cleanup)
        temp.open()
        dsn = make_conninfo(temp.dsn, options=f"-c search_path={temp.schema}")
        with psycopg.connect(dsn) as db:
            db.execute("""CREATE TABLE seismic_daily (
                volcano_code text, day date, notice_number text,
                raw_description jsonb, collected_at timestamptz DEFAULT now()
            )""")
            db.execute("""INSERT INTO seismic_daily (volcano_code, day, notice_number, raw_description) VALUES
                ('SMR', '2024-01-01', 'a2400', '[\"3 kali gempa vulkanik\"]'),
                ('SMR', '2024-01-02', 'b1800', '[]'),
                ('MER', '2024-01-03', 'c2400', '[]')""")
        with patch.dict("os.environ", {"DATABASE_URL": dsn}), patch("main.get_transport", side_effect=MagmaUnavailable):
            response = TestClient(app).get("/api/magma/reports/filter?code=SMR&start_date=2024-01-01&end_date=2024-01-03")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["stale"])
        self.assertEqual(body["archive_kind"], "seismic_daily")
        self.assertEqual(body["data"]["total"], 1)
        self.assertEqual(body["data"]["data"][0]["laporan_terakhir"]["tanggal"], "2024-01-01")

    def test_rejects_invalid_route_volcano_code_and_coords(self):
        transport = FakeTransport()
        with patch("main.get_transport", return_value=transport):
            client = TestClient(app)
            self.assertEqual(client.get("/api/magma/press-releases/bad_slug!").status_code, 422)
            self.assertEqual(client.get("/api/magma/volcanoes/invalid!/reports").status_code, 422)
            self.assertEqual(client.get("/api/magma/my-location?lat=999&lng=110").status_code, 422)
            self.assertEqual(client.get("/api/magma/reports/filter?start_date=12-12-2026").status_code, 422)
            self.assertEqual(len(transport.calls), 0)

    def test_new_magma_endpoints_return_standard_envelope(self):
        transport = FakeTransport()
        yesterday = (datetime.now(timezone.utc).date() - timedelta(days=1)).isoformat()
        start_date = (datetime.now(timezone.utc).date() - timedelta(days=10)).isoformat()
        with patch("main.get_transport", return_value=transport):
            client = TestClient(app)
            for path in [
                "/api/magma/press-releases?page=1&limit=10&volcode=KRA&search=hoaks",
                "/api/magma/press-releases/konfirmasi-hoaks-2026",
                "/api/magma/visuals",
                "/api/magma/helicorders",
                "/api/magma/statistics?period=7",
                "/api/magma/volcanoes/KRA/reports",
                f"/api/magma/reports/filter?code=KRA&start_date={start_date}&end_date={yesterday}&page=1",
                f"/api/magma/eruptions/filter?code=KRA&start_date={start_date}&end_date={yesterday}&page=1",
                f"/api/magma/earthquakes/filter?start_date={start_date}&end_date={yesterday}&search=sunda&page=1",
            ]:
                resp = client.get(path)
                self.assertEqual(resp.status_code, 200, path)
                body = resp.json()
                self.assertEqual(body["source"], "MAGMA Indonesia, PVMBG")
                self.assertFalse(body["stale"])
                self.assertIn("fetched_at", body)
                self.assertIn("disclaimer", body)

        async def fake_my_location(lat, lng):
            return {
                "source": "MAGMA Indonesia, PVMBG",
                "fetched_at": "2026-12-12T00:00:00+00:00",
                "stale": False,
                "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
                "data": {"provinsi": "JAWA TENGAH", "kab_kota": "MAGELANG"},
            }

        with patch("main.get_my_location", side_effect=fake_my_location):
            client = TestClient(app)
            resp = client.get("/api/magma/my-location?lat=-7.542&lng=110.446")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.json()["data"]["kab_kota"], "MAGELANG")


if __name__ == "__main__":
    unittest.main()
