"""MAGMA stakeholder login and persistent bearer-token reuse."""

from __future__ import annotations

import asyncio
import logging
import httpx

from magma_state import MagmaState

logger = logging.getLogger("suarabumi.magma_auth")


class MagmaAuthError(RuntimeError):
    pass


class MagmaAuth:
    def __init__(self, state: MagmaState, app_id: str, secret_key: str,
                 base_url: str = "https://vsi.esdm.go.id/data",
                 timeout_seconds: float = 10,
                 client: httpx.AsyncClient | None = None):
        self.state = state
        self.app_id = app_id
        self.secret_key = secret_key
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.client = client
        self._login_lock = asyncio.Lock()

    async def get_token(self) -> str:
        if not self.app_id or not self.secret_key:
            raise MagmaAuthError("MAGMA credentials are not configured")
        token = self.state.get_token()
        if token:
            return token
        async with self._login_lock:
            token = self.state.get_token()
            if token:
                return token
            self.state.reserve_login()
            try:
                url = self.base_url + "/api/login/stakeholder"
                params = {"app_id": self.app_id, "secret_key": self.secret_key}
                if self.client is None:
                    async with httpx.AsyncClient(timeout=self.timeout_seconds, follow_redirects=False) as client:
                        response = await client.post(url, params=params)
                else:
                    response = await self.client.post(
                        url, params=params, timeout=self.timeout_seconds, follow_redirects=False,
                    )
                if response.status_code != 200:
                    msg = f"MAGMA login returned HTTP {response.status_code}; retry blocked for one hour"
                    logger.warning(msg)
                    raise MagmaAuthError(msg)
                payload = response.json()
                if not isinstance(payload, dict) or not isinstance(payload.get("token"), str):
                    raise ValueError("Missing MAGMA token")
                if payload.get("type") != "Bearer":
                    raise ValueError("Unexpected MAGMA token type")
                expires_at = payload.get("expired_at")
                if not isinstance(expires_at, str):
                    raise ValueError("Missing MAGMA subscription expiry")
                self.state.save_token(payload["token"], expires_at)
                return payload["token"]
            except httpx.TimeoutException:
                logger.warning("MAGMA login timed out; retry blocked for one hour")
                raise MagmaAuthError("MAGMA login timed out; retry blocked for one hour") from None
            except httpx.HTTPError:
                # httpx errors can contain the login URL, including secret_key.
                logger.warning("MAGMA login network error; retry blocked for one hour")
                raise MagmaAuthError("MAGMA login network error; retry blocked for one hour") from None
            except ValueError as exc:
                logger.warning("MAGMA login response invalid (%s); retry blocked for one hour", exc)
                raise MagmaAuthError("MAGMA login response invalid; retry blocked for one hour") from None
