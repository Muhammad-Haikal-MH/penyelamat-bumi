import hashlib
import tempfile
import time
import unittest
from pathlib import Path

import httpx

from magma_public import get_my_location
from magma_state import MagmaState


class MagmaPublicTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.state = MagmaState(Path(self.temp.name), "test-app", "test-secret")

    async def asyncTearDown(self):
        self.temp.cleanup()

    async def test_my_location_validates_coords_and_uses_rounded_cache_key(self):
        calls = []

        def handler(request):
            calls.append(request)
            if len(calls) == 1:
                return httpx.Response(
                    200,
                    json={
                        "success": True,
                        "data": {
                            "provinsi": "JAWA TENGAH",
                            "kab_kota": "MAGELANG",
                            "volcano": {"namobj": "MERAPI", "indga": 3},
                            "ground_movement": {"unsur": "Tinggi"},
                            "earthquake": {"kelas": "Kawasan Rawan Bencana Gempabumi Rendah"},
                            "tsunami": None,
                        },
                    },
                )
            return httpx.Response(503)

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with self.assertRaises(ValueError):
                await get_my_location(
                    95.0, 110.0, state=self.state, per_minute=10, per_day=100,
                    timeout_seconds=10, client=client,
                )

            first = await get_my_location(
                -7.5421, 110.4462, state=self.state, per_minute=10, per_day=100,
                timeout_seconds=10, client=client,
            )
            self.assertFalse(first["stale"])
            self.assertEqual(first["source"], "MAGMA Indonesia, PVMBG")
            self.assertEqual(first["data"]["kab_kota"], "MAGELANG")
            self.assertEqual(calls[0].url.path, "/data/api/public/geohazard/my-location")
            self.assertEqual(len(calls), 1)

            second = await get_my_location(
                -7.5424, 110.4464, state=self.state, per_minute=10, per_day=100,
                timeout_seconds=10, client=client,
            )
            self.assertFalse(second["stale"])
            self.assertEqual(len(calls), 1)

            cache_key = "my-location:" + hashlib.sha256(b"-7.542:110.446").hexdigest()
            self.state.save_cache(cache_key, first["data"], 3, 60, now=time.time() - 10)
            fallback = await get_my_location(
                -7.542, 110.446, state=self.state, per_minute=10, per_day=100,
                timeout_seconds=10, client=client,
            )
            self.assertTrue(fallback["stale"])
            self.assertEqual(fallback["data"]["volcano"]["namobj"], "MERAPI")
            self.assertEqual(len(calls), 2)


if __name__ == "__main__":
    unittest.main()
