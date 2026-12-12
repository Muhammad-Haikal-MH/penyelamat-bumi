import hashlib
import json
import asyncio
import tempfile
import time
import unittest
from pathlib import Path

import httpx

from magma_auth import MagmaAuth
from magma_state import MagmaState
from magma_transport import EndpointSpec, MagmaTransport, MagmaUnavailable


class MagmaTransportTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.state = MagmaState(Path(self.temp.name), "test-app", "test-secret")

    async def asyncTearDown(self):
        self.temp.cleanup()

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
            reopened = MagmaState(Path(self.temp.name), "test-app", "test-secret")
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
