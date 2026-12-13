"""Backend-only reader for verified public MAGMA geospatial endpoints."""

from __future__ import annotations

import hashlib
import math
from datetime import datetime, timezone

import httpx

from magma_service import MAGMA_BASE_URL, get_transport
from magma_state import MagmaState, QuotaExceeded
from magma_transport import MagmaUnavailable

ATTEMPTS = 3
ATTEMPT_TIMEOUT_SECONDS = 7.0


async def get_my_location(
    lat: float,
    lng: float,
    *,
    state: MagmaState | None = None,
    per_minute: int | None = None,
    per_day: int | None = None,
    timeout_seconds: float | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict:
    """Query PVMBG Geohazard Location Awareness for validated coordinates with PostgreSQL caching."""
    if not (math.isfinite(lat) and math.isfinite(lng)) or not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
        raise ValueError("Koordinat tidak valid")

    if state is None or per_minute is None or per_day is None or timeout_seconds is None:
        transport = get_transport()
        state = transport.state
        per_minute = transport.per_minute
        per_day = transport.per_day
        timeout_seconds = transport.timeout_seconds

    lat_q = f"{lat:.3f}"
    lng_q = f"{lng:.3f}"
    cache_key = "my-location:" + hashlib.sha256(f"{lat_q}:{lng_q}".encode("utf-8")).hexdigest()
    cached = state.get_cache(cache_key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            url = MAGMA_BASE_URL + "/api/public/geohazard/my-location"
            params = {"lat": lat_q, "lng": lng_q}
            # The upstream occasionally stalls; several short attempts beat one long wait. Each attempt counts toward the budget.
            attempt_timeout = min(timeout_seconds, ATTEMPT_TIMEOUT_SECONDS)
            for attempt in range(ATTEMPTS):
                state.reserve_request(per_minute, per_day)
                try:
                    if client is None:
                        async with httpx.AsyncClient(timeout=attempt_timeout, follow_redirects=False) as http:
                            response = await http.get(url, params=params)
                    else:
                        response = await client.get(url, params=params, timeout=attempt_timeout, follow_redirects=False)
                    break
                except (httpx.TimeoutException, httpx.ConnectError):
                    if attempt + 1 == ATTEMPTS:
                        raise
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, dict) or not isinstance(payload.get("data"), dict):
                raise ValueError("Unexpected MAGMA my-location response shape")
            data = payload["data"]
            state.save_cache(cache_key, data, 1800, 3600)
            saved = state.get_cache(cache_key)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, QuotaExceeded):
            cached = state.get_cache(cache_key, include_archive=True)
            if not cached:
                raise MagmaUnavailable("Data lokasi MAGMA belum tersedia") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True

    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
        "data": data,
    }
