"""Offline checks for official felt-region matching and wind trajectory math."""

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from impact import parse_felt_regions
from volcanic_wind import PRESSURE_LEVELS, get_eruption_trajectory
from magma_transport import MagmaUnavailable


class FeltRegionsTest(unittest.TestCase):
    def test_official_mmi_and_ambiguous_place(self):
        rows, unmatched = parse_felt_regions("III-IV Bener Meriah, III-IV Aceh Tengah, II Kota Mataram, III Bima")
        self.assertEqual([(row["name"], row["mmi"]) for row in rows],
                         [("Bener Meriah", "III-IV"), ("Aceh Tengah", "III-IV"), ("Kota Mataram", "II")])
        self.assertEqual(unmatched, ["III Bima"])
        self.assertTrue(all(90 < row["longitude"] < 120 for row in rows))


class TrajectoryTest(unittest.IsolatedAsyncioTestCase):
    async def test_wind_is_resampled_at_each_position(self):
        event = datetime(2026, 7, 14, 13, 15, tzinfo=timezone.utc)
        times = [(event.replace(minute=0) + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(7)]
        hourly = {"time": times}
        for level, height in PRESSURE_LEVELS:
            hourly[f"wind_speed_{level}hPa"] = [36] * len(times)
            hourly[f"wind_direction_{level}hPa"] = [270] * len(times)
            hourly[f"geopotential_height_{level}hPa"] = [height] * len(times)
        mock = AsyncMock(return_value=(hourly, False, "Open-Meteo Historical Forecast API", event.timestamp()))
        with patch("volcanic_wind._historical_hourly_at", mock):
            result = await get_eruption_trajectory(-8.108, 112.92, 3676, 1000, event)
        self.assertEqual(mock.await_count, 4)
        self.assertEqual(len(result["samples"]), 5)
        self.assertGreater(result["samples"][-1]["longitude"], 113.2)
        self.assertAlmostEqual(result["samples"][-1]["latitude"], -8.108, places=2)

    async def test_incomplete_height_returns_unavailable(self):
        event = datetime(2026, 7, 14, 13, 15, tzinfo=timezone.utc)
        with patch("volcanic_wind._historical_hourly_at", AsyncMock(return_value=({"time": []}, False, "Open-Meteo", event.timestamp()))):
            with self.assertRaises(MagmaUnavailable):
                await get_eruption_trajectory(-8.108, 112.92, 3676, 1000, event)


if __name__ == "__main__":
    unittest.main()
