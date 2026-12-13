import hashlib
import time
import unittest

import httpx

from magma_public import get_my_location
from magma_transport import MagmaUnavailable
from pg_support import TempState


class MagmaPublicTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = TempState()
        self.addCleanup(self.temp.cleanup)
        self.state = self.temp.open()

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


    async def test_my_location_retries_a_stalled_upstream_and_counts_each_attempt(self):
        outcomes = iter([httpx.ReadTimeout("stalled"), httpx.ReadTimeout("stalled"),
                         httpx.Response(200, json={"success": True, "data": {"kab_kota": "KOTA BANDUNG"}})])

        def handler(request):
            outcome = next(outcomes)
            if isinstance(outcome, Exception):
                raise outcome
            return outcome

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            result = await get_my_location(-6.9, 107.6, state=self.state, per_minute=10, per_day=100,
                                           timeout_seconds=25, client=client)
        self.assertFalse(result["stale"])
        self.assertEqual(result["data"]["kab_kota"], "KOTA BANDUNG")
        with self.state._connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM quota_events").fetchone()[0], 3)

    async def test_my_location_gives_up_after_three_attempts_without_archive(self):
        attempts = []

        def handler(request):
            attempts.append(request)
            raise httpx.ReadTimeout("stalled")

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with self.assertRaises(MagmaUnavailable):
                await get_my_location(-6.9, 107.6, state=self.state, per_minute=10, per_day=100,
                                      timeout_seconds=25, client=client)
        self.assertEqual(len(attempts), 3)


if __name__ == "__main__":
    unittest.main()
