"""Shared, persistent MAGMA token, cache, and quota state.

No upstream URL or response shape is assumed here. All workers must use the
same SQLite file on persistent storage; a separate host needs a shared store.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import sqlite3
import time
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from cryptography.fernet import Fernet, InvalidToken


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
    def __init__(self, state_dir: Path, app_id: str, secret_key: str):
        if not app_id or not secret_key:
            raise ValueError("MAGMA_APP_ID and MAGMA_SECRET_KEY are required")
        state_dir.mkdir(parents=True, exist_ok=True)
        os.chmod(state_dir, 0o700)
        self.path = state_dir / "magma.sqlite3"
        salt = b"suarabumi-magma-token-v1:" + app_id.encode("utf-8")
        key = hashlib.pbkdf2_hmac("sha256", secret_key.encode("utf-8"), salt, 200_000)
        self.cipher = Fernet(base64.urlsafe_b64encode(key))
        with self._connect() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(
                """
                CREATE TABLE IF NOT EXISTS auth (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    token BLOB,
                    expires_at TEXT,
                    last_login_at REAL
                );
                INSERT OR IGNORE INTO auth (id) VALUES (1);
                CREATE TABLE IF NOT EXISTS cache (
                    cache_key TEXT PRIMARY KEY,
                    payload TEXT NOT NULL,
                    fetched_at REAL NOT NULL,
                    expires_at REAL NOT NULL,
                    stale_until REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS quota_events (
                    at REAL NOT NULL
                );
                CREATE INDEX IF NOT EXISTS quota_events_at ON quota_events(at);
                """
            )
            columns = {row[1] for row in db.execute("PRAGMA table_info(auth)")}
            if "expires_at" not in columns:
                db.execute("ALTER TABLE auth ADD COLUMN expires_at TEXT")
        os.chmod(self.path, 0o600)

    @contextmanager
    def _connect(self):
        db = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        db.execute("PRAGMA busy_timeout=10000")
        try:
            yield db
        finally:
            db.close()

    def get_token(self) -> str | None:
        with self._connect() as db:
            row = db.execute("SELECT token, expires_at FROM auth WHERE id=1").fetchone()
        if not row or row[0] is None:
            return None
        if row[1]:
            expiry = datetime.combine(date.fromisoformat(row[1]) + timedelta(days=1),
                                      datetime.min.time(), timezone.utc)
            if datetime.now(timezone.utc) >= expiry:
                return None
        try:
            return self.cipher.decrypt(row[0]).decode("utf-8")
        except InvalidToken as exc:
            raise RuntimeError("Stored MAGMA token cannot be decrypted") from exc

    def reserve_login(self, now: float | None = None) -> None:
        """Atomically enforce at most one login attempt in a rolling hour."""
        now = time.time() if now is None else now
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT last_login_at FROM auth WHERE id=1").fetchone()
            if row and row[0] is not None and now - row[0] < 3600:
                db.rollback()
                raise LoginTooSoon("MAGMA login was attempted within the last hour")
            db.execute("UPDATE auth SET last_login_at=? WHERE id=1", (now,))
            db.commit()

    def save_token(self, token: str, expires_at: str | None = None) -> None:
        if not token:
            raise ValueError("Empty MAGMA token")
        if expires_at is not None:
            try:
                expiry_day = date.fromisoformat(expires_at)
            except ValueError:
                # MAGMA may serialize expired_at as "YYYY-MM-DD 00:00:00".
                # The subscription remains valid through that calendar day;
                # get_token() applies the documented next-day UTC cutoff.
                expiry_day = datetime.fromisoformat(
                    expires_at.replace("Z", "+00:00")
                ).date()
            expires_at = expiry_day.isoformat()
        encrypted = self.cipher.encrypt(token.encode("utf-8"))
        with self._connect() as db:
            db.execute("UPDATE auth SET token=?, expires_at=? WHERE id=1", (encrypted, expires_at))

    def clear_token(self) -> None:
        with self._connect() as db:
            db.execute("UPDATE auth SET token=NULL, expires_at=NULL WHERE id=1")

    def reserve_request(self, per_minute: int, per_day: int, now: float | None = None) -> None:
        """Reserve one request in a rolling minute and the current UTC day."""
        if per_minute < 1 or per_day < 1:
            raise ValueError("Verified positive MAGMA quotas are required")
        now = time.time() if now is None else now
        day_start = int(now // 86400) * 86400
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            minute_count = db.execute(
                "SELECT COUNT(*) FROM quota_events WHERE at > ?", (now - 60,)
            ).fetchone()[0]
            day_count = db.execute(
                "SELECT COUNT(*) FROM quota_events WHERE at >= ?", (day_start,)
            ).fetchone()[0]
            if minute_count >= per_minute or day_count >= per_day:
                db.rollback()
                raise QuotaExceeded("MAGMA request budget reached")
            db.execute("INSERT INTO quota_events(at) VALUES (?)", (now,))
            db.execute("DELETE FROM quota_events WHERE at < ?", (day_start,))
            db.commit()

    def get_cache(self, cache_key: str, now: float | None = None) -> CachedValue | None:
        now = time.time() if now is None else now
        with self._connect() as db:
            row = db.execute(
                "SELECT payload, fetched_at, expires_at, stale_until FROM cache WHERE cache_key=?",
                (cache_key,),
            ).fetchone()
        if row is None or now > row[3]:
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
                "INSERT INTO cache VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload, "
                "fetched_at=excluded.fetched_at, expires_at=excluded.expires_at, "
                "stale_until=excluded.stale_until",
                (cache_key, payload, now, now + ttl_seconds, now + ttl_seconds + stale_seconds),
            )
