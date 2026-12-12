import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from magma_state import LoginTooSoon, MagmaState, QuotaExceeded


class MagmaStateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.state = MagmaState(Path(self.temp.name), "test-app", "test-secret")

    def tearDown(self):
        self.temp.cleanup()

    def test_token_is_encrypted_and_survives_restart(self):
        self.state.reserve_login(now=1000)
        self.state.save_token("sample-bearer-token", "2099-12-31")
        self.assertNotIn(b"sample-bearer-token", self.state.path.read_bytes())
        reopened = MagmaState(Path(self.temp.name), "test-app", "test-secret")
        self.assertEqual(reopened.get_token(), "sample-bearer-token")
        with self.assertRaises(LoginTooSoon):
            reopened.reserve_login(now=4599)
        reopened.reserve_login(now=4600)

    def test_expired_subscription_token_is_not_reused(self):
        yesterday = (date.today() - timedelta(days=2)).isoformat()
        self.state.save_token("expired-token", yesterday)
        self.assertIsNone(self.state.get_token())

    def test_token_accepts_datetime_expiry_string_from_magma(self):
        future = (date.today() + timedelta(days=2)).isoformat() + " 00:00:00"
        self.state.save_token("magma-datetime-token", future)
        self.assertEqual(self.state.get_token(), "magma-datetime-token")
        past = (date.today() - timedelta(days=2)).isoformat() + " 00:00:00"
        self.state.save_token("magma-expired-dt-token", past)
        self.assertIsNone(self.state.get_token())

    def test_quota_is_shared_and_atomic_across_instances(self):
        self.state.reserve_request(per_minute=1, per_day=2, now=1000)
        reopened = MagmaState(Path(self.temp.name), "test-app", "test-secret")
        with self.assertRaises(QuotaExceeded):
            reopened.reserve_request(per_minute=1, per_day=2, now=1001)
        reopened.reserve_request(per_minute=1, per_day=2, now=1060)
        with self.assertRaises(QuotaExceeded):
            self.state.reserve_request(per_minute=1, per_day=2, now=1120)

    def test_rolling_minute_blocks_boundary_burst(self):
        self.state.reserve_request(per_minute=1, per_day=10, now=59)
        with self.assertRaises(QuotaExceeded):
            self.state.reserve_request(per_minute=1, per_day=10, now=61)

    def test_cache_marks_stale_and_expires(self):
        self.state.save_cache("volcanoes", {"status": "official"}, 30, 60, now=1000)
        fresh = self.state.get_cache("volcanoes", now=1020)
        self.assertFalse(fresh.stale)
        stale = self.state.get_cache("volcanoes", now=1040)
        self.assertTrue(stale.stale)
        self.assertEqual(stale.fetched_at, 1000)
        self.assertIsNone(self.state.get_cache("volcanoes", now=1091))


if __name__ == "__main__":
    unittest.main()
