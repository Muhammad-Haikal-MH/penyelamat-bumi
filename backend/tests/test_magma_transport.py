import hashlib
import json
import asyncio
import time
import unittest

import httpx

from magma_auth import MagmaAuth
from pg_support import TempState
from magma_transport import EndpointSpec, MagmaTransport, MagmaUnavailable


class MagmaTransportTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = TempState()
        self.addCleanup(self.temp.cleanup)
        self.state = self.temp.open()

    async def test_allowlist_cache_and_stale_fallback_with_mock_api(self):
        calls = []

        def handler(request):
            calls.append(request)
            if len(calls) == 1:
                return httpx.Response(200, json={"observed": "sample"})
            return httpx.Response(503)

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            async def token_provider():
                return "test-token"

            transport = MagmaTransport(
                "https://example.test", {"sample": EndpointSpec("/documented", frozenset({"page"}), 3, 60)},
                self.state, token_provider, per_minute=10, per_day=100, client=client,
            )
            with self.assertRaises(ValueError):
                await transport.get_json("unknown")
            with self.assertRaises(ValueError):
                await transport.get_json("sample", {"undocumented": "1"})
            self.assertEqual(len(calls), 0)

            first = await transport.get_json("sample", {"page": "1"})
            self.assertFalse(first.stale)
            self.assertEqual(calls[0].url.path, "/documented")
            self.assertEqual(calls[0].headers["Authorization"], "Bearer test-token")
            second = await transport.get_json("sample", {"page": "1"})
            self.assertEqual(second.data, first.data)
            self.assertEqual(len(calls), 1)

            key_input = json.dumps(["sample", [["page", "1"]]], separators=(",", ":"))
            key = hashlib.sha256(key_input.encode()).hexdigest()
            self.state.save_cache(key, first.data, 3, 60, now=time.time() - 10)
            fallback = await transport.get_json("sample", {"page": "1"})
            self.assertTrue(fallback.stale)
            self.assertEqual(fallback.data, first.data)
            self.assertEqual(len(calls), 2)

    async def test_archive_survives_restart_and_sync_replaces_it(self):
        responses = iter((httpx.Response(503), httpx.Response(200, json={"status": "new"})))
        key = hashlib.sha256(b'["sample",[]]').hexdigest()
        old_time = time.time() - 86_400
        self.state.save_cache(key, {"status": "old"}, 3, 60, now=old_time)
        self.assertIsNone(self.state.get_cache(key))
        state = self.temp.open()

        async def token_provider():
            return "test-token"

        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: next(responses))) as client:
            transport = MagmaTransport(
                "https://example.test", {"sample": EndpointSpec("/documented", frozenset(), 3, 60)},
                state, token_provider, per_minute=10, per_day=100, client=client,
            )
            archive = await transport.get_json("sample")
            self.assertTrue(archive.stale)
            self.assertEqual(archive.fetched_at, old_time)
            self.assertEqual(archive.data, {"status": "old"})

            updated = await transport.get_json("sample")
            self.assertFalse(updated.stale)
            self.assertGreater(updated.fetched_at, old_time)
            self.assertEqual(updated.data, {"status": "new"})
            self.assertEqual(await transport.get_json("sample"), updated)

    async def test_archive_available_without_magma_credentials(self):
        from magma_state import MagmaState

        key = hashlib.sha256(b'["sample",[]]').hexdigest()
        self.state.save_cache(key, {"status": "old"}, 3, 0, now=time.time() - 86_400)
        state = MagmaState(self.temp.dsn, "", "", schema=self.temp.schema)
        auth = MagmaAuth(state, "", "")
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: self.fail("unexpected upstream request"))) as client:
            transport = MagmaTransport(
                "https://example.test", {"sample": EndpointSpec("/documented", frozenset(), 3, 60)},
                state, auth.get_token, per_minute=10, per_day=100, client=client,
            )
            result = await transport.get_json("sample")
            self.assertTrue(result.stale)
            self.assertEqual(result.data, {"status": "old"})

    async def test_archive_only_never_uses_token_and_never_reports_fresh_data(self):
        from magma_state import MagmaState

        state = MagmaState(self.temp.dsn, "test-app", "test-secret", schema=self.temp.schema, archive_only=True)
        key = hashlib.sha256(b'["sample",[]]').hexdigest()
        state.save_cache(key, {"status": "stored"}, 3600, 0)

        async def token_provider():
            self.fail("archive-only mode must not log in")

        transport = MagmaTransport(
            "https://example.test", {"sample": EndpointSpec("/documented", frozenset({"page"}), 3, 60)},
            state, token_provider, per_minute=10, per_day=100,
        )
        self.assertTrue((await transport.get_json("sample")).stale)
        with self.assertRaises(MagmaUnavailable):
            await transport.get_json("sample", {"page": "2"})
        state.reserve_request(10, 100)  # tokenless public endpoints keep working, within the budget

    async def test_auth_reuses_persisted_token_without_login(self):
        calls = 0

        def login(request):
            nonlocal calls
            calls += 1
            self.assertEqual(request.url.path, "/data/api/login/stakeholder")
            return httpx.Response(200, json={"token": "mock-token", "type": "Bearer", "expired_at": "2099-12-31", "days_remaining": 1})

        async with httpx.AsyncClient(transport=httpx.MockTransport(login)) as client:
            auth = MagmaAuth(self.state, "test-app", "test-secret", client=client)
            self.assertEqual(await asyncio.gather(auth.get_token(), auth.get_token(), auth.get_token()), ["mock-token"] * 3)
            reopened = self.temp.open()
            self.assertEqual(await MagmaAuth(reopened, "test-app", "test-secret", client=client).get_token(), "mock-token")
        self.assertEqual(calls, 1)

    async def test_revoked_bearer_is_removed_before_next_request(self):
        self.state.save_token("revoked-token", "2099-12-31")

        async def token_provider():
            return self.state.get_token()

        async with httpx.AsyncClient(transport=httpx.MockTransport(
            lambda request: httpx.Response(401)
        )) as client:
            transport = MagmaTransport(
                "https://example.test", {"sample": EndpointSpec("/documented", frozenset(), 3, 60)},
                self.state, token_provider, per_minute=10, per_day=100, client=client,
            )
            with self.assertRaises(MagmaUnavailable):
                await transport.get_json("sample")
        self.assertIsNone(self.state.get_token())


if __name__ == "__main__":
    unittest.main()
