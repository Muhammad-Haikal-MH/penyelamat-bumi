"""Shared, persistent MAGMA token, cache, and quota state.

No upstream URL or response shape is assumed here. State lives in PostgreSQL
(`DATABASE_URL`), so every worker or host sharing that database shares the
token, cache, and quota counters.
"""

from __future__ import annotations

import base64
import hashlib
import json
import time
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any

import psycopg
from cryptography.fernet import Fernet, InvalidToken
from psycopg import sql


class QuotaExceeded(RuntimeError):
    pass


class LoginTooSoon(RuntimeError):
    pass


@dataclass(frozen=True)
class CachedValue:
    data: Any
    fetched_at: float
    expires_at: float
    stale: bool


class MagmaState:
    def __init__(self, database_url: str, app_id: str, secret_key: str,
                 schema: str = "public", *, archive_only: bool = False):
        if not database_url:
            raise ValueError("DATABASE_URL is required")
        self.database_url = database_url
        self.schema = schema
        self.archive_only = archive_only
        self.cipher = None
        if app_id and secret_key:
            salt = b"suarabumi-magma-token-v1:" + app_id.encode("utf-8")
            key = hashlib.pbkdf2_hmac("sha256", secret_key.encode("utf-8"), salt, 200_000)
            self.cipher = Fernet(base64.urlsafe_b64encode(key))
        with psycopg.connect(database_url, autocommit=True) as db:
            if schema != "public":
                db.execute(sql.SQL("CREATE SCHEMA IF NOT EXISTS {}").format(sql.Identifier(schema)))
        with self._connect() as db, db.transaction():
            db.execute("SELECT pg_advisory_xact_lock(hashtext('suarabumi_magma_init'))")
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS auth (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    token BYTEA,
                    expires_at TEXT,
                    last_login_at DOUBLE PRECISION
                )
                """
            )
            db.execute("INSERT INTO auth (id) VALUES (1) ON CONFLICT (id) DO NOTHING")
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS cache (
                    cache_key TEXT PRIMARY KEY,
                    payload TEXT NOT NULL,
                    fetched_at DOUBLE PRECISION NOT NULL,
                    expires_at DOUBLE PRECISION NOT NULL,
                    stale_until DOUBLE PRECISION NOT NULL
                )
                """
            )
            db.execute("CREATE TABLE IF NOT EXISTS quota_events (at DOUBLE PRECISION NOT NULL)")
            db.execute("CREATE INDEX IF NOT EXISTS quota_events_at ON quota_events(at)")

    @contextmanager
    def _connect(self):
        db = psycopg.connect(self.database_url, autocommit=True, connect_timeout=10,
                             options=f"-c search_path={self.schema}")
        try:
            yield db
        finally:
            db.close()

    def get_token(self) -> str | None:
        if self.cipher is None:
            return None
        with self._connect() as db:
            row = db.execute("SELECT token, expires_at FROM auth WHERE id=1").fetchone()
        if not row or row[0] is None:
            return None
        if row[1]:
            expiry = datetime.combine(date.fromisoformat(row[1][:10]) + timedelta(days=1),
                                      datetime.min.time(), timezone.utc)
            if datetime.now(timezone.utc) >= expiry:
                return None
        try:
            return self.cipher.decrypt(bytes(row[0])).decode("utf-8")
        except InvalidToken as exc:
            raise RuntimeError("Stored MAGMA token cannot be decrypted") from exc

    def reserve_login(self, now: float | None = None) -> None:
        """Atomically enforce at most one login attempt in a rolling hour."""
        now = time.time() if now is None else now
        with self._connect() as db, db.transaction():
            row = db.execute("SELECT last_login_at FROM auth WHERE id=1 FOR UPDATE").fetchone()
            if row and row[0] is not None and now - row[0] < 3600:
                raise LoginTooSoon("MAGMA login was attempted within the last hour")
            db.execute("UPDATE auth SET last_login_at=%s WHERE id=1", (now,))

    def save_token(self, token: str, expires_at: str | None = None) -> None:
        if self.cipher is None or not token:
            raise ValueError("MAGMA credentials and a nonempty token are required")
        if expires_at is not None:
            # MAGMA may serialize expired_at as "YYYY-MM-DD 00:00:00"; store the calendar day only.
            expires_at = date.fromisoformat(expires_at[:10]).isoformat()
        encrypted = self.cipher.encrypt(token.encode("utf-8"))
        with self._connect() as db:
            db.execute("UPDATE auth SET token=%s, expires_at=%s WHERE id=1", (encrypted, expires_at))

    def clear_token(self) -> None:
        with self._connect() as db:
            db.execute("UPDATE auth SET token=NULL, expires_at=NULL WHERE id=1")

    def reserve_request(self, per_minute: int, per_day: int, now: float | None = None) -> None:
        """Reserve one request in a rolling minute and the current UTC day."""
        if per_minute < 1 or per_day < 1:
            raise ValueError("Verified positive MAGMA quotas are required")
        now = time.time() if now is None else now
        day_start = int(now // 86400) * 86400
        with self._connect() as db, db.transaction():
            db.execute("SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':quota'))")
            minute_count = db.execute(
                "SELECT COUNT(*) FROM quota_events WHERE at > %s", (now - 60,)
            ).fetchone()[0]
            day_count = db.execute(
                "SELECT COUNT(*) FROM quota_events WHERE at >= %s", (day_start,)
            ).fetchone()[0]
            if minute_count >= per_minute or day_count >= per_day:
                raise QuotaExceeded("MAGMA request budget reached")
            db.execute("INSERT INTO quota_events(at) VALUES (%s)", (now,))
            db.execute("DELETE FROM quota_events WHERE at < %s", (day_start,))

    def get_cache(self, cache_key: str, now: float | None = None, *, include_archive: bool = False) -> CachedValue | None:
        now = time.time() if now is None else now
        with self._connect() as db:
            row = db.execute(
                "SELECT payload, fetched_at, expires_at, stale_until FROM cache WHERE cache_key=%s",
                (cache_key,),
            ).fetchone()
        if row is None or (not include_archive and now > row[3]):
            return None
        return CachedValue(json.loads(row[0]), row[1], row[2], now > row[2])

    def save_cache(self, cache_key: str, data: Any, ttl_seconds: int,
                   stale_seconds: int, now: float | None = None) -> None:
        if ttl_seconds < 3 or stale_seconds < 0:
            raise ValueError("Cache TTL must be at least three seconds")
        now = time.time() if now is None else now
        payload = json.dumps(data, ensure_ascii=False)
        with self._connect() as db:
            db.execute(
                "INSERT INTO cache (cache_key, payload, fetched_at, expires_at, stale_until) "
                "VALUES (%s, %s, %s, %s, %s) "
                "ON CONFLICT (cache_key) DO UPDATE SET payload=EXCLUDED.payload, "
                "fetched_at=EXCLUDED.fetched_at, expires_at=EXCLUDED.expires_at, "
                "stale_until=EXCLUDED.stale_until",
                (cache_key, payload, now, now + ttl_seconds, now + ttl_seconds + stale_seconds),
            )
