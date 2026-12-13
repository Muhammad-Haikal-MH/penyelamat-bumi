import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from psycopg.conninfo import make_conninfo

from pg_support import TempState


spec = importlib.util.spec_from_file_location(
    "collect_magma_var", Path(__file__).resolve().parents[2] / "ai" / "collect_magma_var.py"
)
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


class CollectorTests(unittest.TestCase):
    def setUp(self):
        temp = TempState()
        self.addCleanup(temp.cleanup)
        self.state = temp.open()
        self.dsn = make_conninfo(temp.dsn, options=f"-c search_path={temp.schema}")
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.queue = Path(folder) / "queue.json"
        self.enterContext(patch.object(collector, "GAPS_FILE", self.queue))
        self.enterContext(patch.dict("os.environ", {"DATABASE_URL": self.dsn, "MAGMA_RATE_LIMIT_PER_DAY": "4000"}))
        self.enterContext(patch.object(collector.time, "sleep"))

    def run_collector(self, args, handler):
        client = httpx.Client(base_url="http://localhost:8000", transport=httpx.MockTransport(handler))
        def with_hooks(*, base_url, event_hooks):
            client.event_hooks = event_hooks
            return client

        with patch.object(sys, "argv", ["collect_magma_var", *args]), patch.object(collector.httpx, "Client", side_effect=with_hooks):
            collector.main()

    def test_full_budget_preserves_queue_without_calling_backend(self):
        with self.state._connect() as db:
            db.execute("INSERT INTO quota_events (at) SELECT extract(epoch FROM now()) FROM generate_series(1, 4000)")
        with self.assertRaises(SystemExit) as stop:
            self.run_collector(["--codes", "SMR", "MER", "--start", "2024-01-01", "--end", "2024-01-02"],
                               lambda request: self.fail("request made after quota was exhausted"))
        self.assertEqual(stop.exception.code, 2)
        self.assertEqual([(x["code"], x["page"]) for x in json.loads(self.queue.read_text())], [("SMR", 1), ("MER", 1)])

    def test_resume_preserves_current_page_and_later_volcano(self):
        pages = []

        def upstream(request):
            code, page = (request.url.params[key] for key in ("code", "page"))
            pages.append((code, page))
            if page == "2":
                return httpx.Response(503)
            return httpx.Response(200, json={"stale": False, "data": {"data": [], "last_page": 2, "next_page_url": "next"}})

        with self.assertRaises(SystemExit):
            self.run_collector(["--codes", "SMR", "MER", "--start", "2024-01-01", "--end", "2024-01-02"], upstream)
        self.assertEqual(pages, [("SMR", "1"), ("SMR", "2")])
        self.assertEqual([(x["code"], x["page"]) for x in json.loads(self.queue.read_text())], [("SMR", 2), ("MER", 1)])

        def recovered(request):
            pages.append(tuple(request.url.params[key] for key in ("code", "page")))
            return httpx.Response(200, json={"stale": False, "data": {"data": [], "last_page": 2}})

        self.run_collector(["--gaps-only"], recovered)
        self.assertEqual(pages, [("SMR", "1"), ("SMR", "2"), ("SMR", "2"), ("MER", "1")])
        self.assertEqual(json.loads(self.queue.read_text()), [])

    def test_poisoned_page_is_skipped_recorded_and_later_pages_still_download(self):
        seen = []

        def upstream(request):
            page = request.url.params["page"]
            seen.append(page)
            if page == "2":
                return httpx.Response(200, json={"stale": True, "data": {"data": [], "last_page": 3}})
            return httpx.Response(200, json={"stale": False, "data": {"data": [], "last_page": 3, "next_page_url": "next"}})

        with self.assertRaises(SystemExit) as stop:
            self.run_collector(["--codes", "SMR", "--start", "2024-01-01", "--end", "2024-01-02", "--retry-passes", "0"], upstream)
        self.assertEqual(stop.exception.code, 2)
        self.assertEqual(seen.count("1"), 1)
        self.assertEqual(seen.count("3"), 1)
        self.assertEqual([(x["page"], x["only_page"]) for x in json.loads(self.queue.read_text())], [(2, True)])

