"""Safe upstream transport. Register endpoint specs only from official docs."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import httpx

from magma_state import MagmaState


class MagmaUnavailable(RuntimeError):
    pass


@dataclass(frozen=True)
class EndpointSpec:
    path: str
    allowed_params: frozenset[str]
    cache_seconds: int
    stale_seconds: int


@dataclass(frozen=True)
class MagmaResult:
    data: Any
    fetched_at: float
    stale: bool


class MagmaTransport:
    def __init__(self, base_url: str, endpoints: dict[str, EndpointSpec],
                 state: MagmaState, token_provider: Callable[[], Awaitable[str]],
                 per_minute: int, per_day: int, timeout_seconds: float = 10,
                 client: httpx.AsyncClient | None = None):
        parsed = urlparse(base_url)
        if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
            raise ValueError("Verified HTTPS MAGMA base URL is required")
        if per_minute < 1 or per_day < 1 or timeout_seconds <= 0:
            raise ValueError("Verified positive quotas and timeout are required")
        for spec in endpoints.values():
            if not spec.path.startswith("/") or spec.path.startswith("//") or "://" in spec.path:
                raise ValueError("Endpoint path must be an official relative path")
            if spec.cache_seconds < 3 or spec.stale_seconds < 0:
                raise ValueError("Invalid cache policy")
        self.base_url = base_url.rstrip("/")
        self.endpoints = endpoints
        self.state = state
        self.token_provider = token_provider
        self.per_minute = per_minute
        self.per_day = per_day
        self.timeout_seconds = timeout_seconds
        self.client = client

    async def get_json(self, endpoint_key: str, params: dict[str, str] | None = None) -> MagmaResult:
        if endpoint_key not in self.endpoints:
            raise ValueError("Endpoint is not in the verified MAGMA allowlist")
        spec = self.endpoints[endpoint_key]
        params = params or {}
        if set(params) - spec.allowed_params:
            raise ValueError("Undocumented MAGMA parameter")
        cache_input = json.dumps([endpoint_key, sorted(params.items())], separators=(",", ":"))
        cache_key = hashlib.sha256(cache_input.encode("utf-8")).hexdigest()
        cached = self.state.get_cache(cache_key)
        if cached and not cached.stale:
            return MagmaResult(cached.data, cached.fetched_at, False)

        try:
            token = await self.token_provider()
            self.state.reserve_request(self.per_minute, self.per_day)
            url = self.base_url + spec.path
            if self.client is None:
                async with httpx.AsyncClient(timeout=self.timeout_seconds, follow_redirects=False) as client:
                    response = await client.get(url, params=params, headers={"Authorization": f"Bearer {token}"})
            else:
                response = await self.client.get(
                    url, params=params, headers={"Authorization": f"Bearer {token}"},
                    timeout=self.timeout_seconds, follow_redirects=False,
                )
            if response.status_code in (401, 403):
                # A revoked or expired bearer must not be reused on later requests.
                self.state.clear_token()
            response.raise_for_status()
            data = response.json()
            self.state.save_cache(cache_key, data, spec.cache_seconds, spec.stale_seconds)
            saved = self.state.get_cache(cache_key)
            return MagmaResult(saved.data, saved.fetched_at, False)
        except (httpx.HTTPError, ValueError, RuntimeError) as exc:
            cached = self.state.get_cache(cache_key)
            if cached:
                return MagmaResult(cached.data, cached.fetched_at, True)
            raise MagmaUnavailable("MAGMA data is currently unavailable") from exc
