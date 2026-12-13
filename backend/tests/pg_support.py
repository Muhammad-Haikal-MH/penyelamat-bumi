import os
import unittest
import uuid
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from psycopg import sql

from magma_state import MagmaState

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


class TempState:
    """An isolated PostgreSQL schema that is dropped on cleanup."""

    def __init__(self):
        self.dsn = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL", "")
        if not self.dsn:
            raise unittest.SkipTest("DATABASE_URL (or TEST_DATABASE_URL) is not set")
        self.schema = "test_" + uuid.uuid4().hex[:12]

    def open(self) -> MagmaState:
        return MagmaState(self.dsn, "test-app", "test-secret", schema=self.schema)

    def cleanup(self) -> None:
        with psycopg.connect(self.dsn, autocommit=True) as db:
            db.execute(sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(self.schema)))
