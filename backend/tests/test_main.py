import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from magma_transport import MagmaResult, MagmaUnavailable
from main import app


class FakeTransport:
    async def get_json(self, key, params=None):
        if key == "volcanoes":
            return MagmaResult([{"ga_status": 3}], 1_700_000_000, True)
        raise MagmaUnavailable("mock failure")


class MainApiTests(unittest.TestCase):
    def test_stale_flag_reaches_frontend_and_failure_is_safe(self):
        with patch("main.get_transport", return_value=FakeTransport()):
            client = TestClient(app)
            response = client.get("/api/magma/volcanoes")
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json()["stale"])
            self.assertEqual(response.json()["source"], "MAGMA Indonesia, PVMBG")
            self.assertEqual(client.get("/api/magma/earthquakes").status_code, 503)


if __name__ == "__main__":
    unittest.main()
