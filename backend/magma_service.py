"""Verified MAGMA endpoint registry and backend-only access."""

from __future__ import annotations

import os
from functools import lru_cache

import psycopg

from magma_auth import MagmaAuth
from magma_state import MagmaState
from magma_transport import EndpointSpec, MagmaTransport, MagmaUnavailable


MAGMA_BASE_URL = "https://vsi.esdm.go.id/data"

# Paths and query parameters verified against the supplied public Postman collection.
ENDPOINTS = {
    "volcanoes": EndpointSpec("/api/v2/volcano/list", frozenset(), 1800, 3600),
    "status_levels": EndpointSpec("/api/v2/volcano/list/status-date", frozenset(), 900, 3600),
    "reports": EndpointSpec("/api/v2/volcano/var", frozenset(), 600, 3600),
    "report_filter": EndpointSpec(
        "/api/v2/volcano/var/filter", frozenset({"code", "start_date", "end_date", "page"}), 300, 3600
    ),
    "volcano_var_by_code": EndpointSpec("/api/v2/volcano/var", frozenset(), 600, 3600),
    "eruptions": EndpointSpec("/api/v2/volcano/ven", frozenset({"page"}), 300, 3600),
    "eruption_filter": EndpointSpec(
        "/api/v2/volcano/ven/filter", frozenset({"code", "start_date", "end_date", "page"}), 300, 3600
    ),
    "aviation": EndpointSpec("/api/v2/volcano/vona", frozenset({"page"}), 300, 3600),
    "aviation_filter": EndpointSpec(
        "/api/v2/volcano/vona/filter", frozenset({"code", "start_date", "end_date"}), 300, 3600
    ),
    "earthquakes": EndpointSpec("/api/v2/earthquake-tsunami", frozenset({"page"}), 300, 3600),
    "earthquake_filter": EndpointSpec(
        "/api/v2/earthquake-tsunami/filter",
        frozenset({"start_date", "end_date", "search", "page"}),
        300,
        3600,
    ),
    "press_releases": EndpointSpec(
        "/api/v2/press-release",
        frozenset({"page", "limit", "volcode", "search", "start_date", "end_date"}),
        600,
        3600,
    ),
    "press_release_detail": EndpointSpec("/api/v2/press-release", frozenset(), 3600, 86400),
    "visuals": EndpointSpec("/api/v2/volcano/visual", frozenset(), 600, 3600),
    "helicorders": EndpointSpec("/api/v2/volcano/helicorder", frozenset(), 600, 3600),
    "statistics": EndpointSpec("/api/v2/geohazard-dashboard/statistics", frozenset({"period"}), 600, 3600),
}


@lru_cache(maxsize=1)
def get_transport() -> MagmaTransport:
    app_id = os.getenv("MAGMA_APP_ID", "").strip()
    secret_key = os.getenv("MAGMA_SECRET_KEY", "").strip()
    minute = int(os.getenv("MAGMA_RATE_LIMIT_PER_MINUTE") or "50")
    day = int(os.getenv("MAGMA_RATE_LIMIT_PER_DAY") or "4000")
    if not (1 <= minute <= 60 and 1 <= day <= 5000):
        raise ValueError("MAGMA quotas must not exceed the official 60/minute and 5000/day")
    timeout = float(os.getenv("MAGMA_REQUEST_TIMEOUT_SECONDS") or "25")
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        raise MagmaUnavailable("DATABASE_URL is not configured")
    try:
        state = MagmaState(database_url, app_id, secret_key, archive_only=os.getenv("MAGMA_ARCHIVE_ONLY") == "1")
    except psycopg.Error as exc:
        raise MagmaUnavailable("PostgreSQL is not reachable") from exc
    auth = MagmaAuth(state, app_id, secret_key, MAGMA_BASE_URL, timeout)
    return MagmaTransport(MAGMA_BASE_URL, ENDPOINTS, state, auth.get_token,
                          minute, day, timeout)
