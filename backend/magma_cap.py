"""Backend-only reader for the documented public MAGMA CAP Atom feed."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID
from xml.etree import ElementTree

import httpx

from magma_service import MAGMA_BASE_URL, get_transport
from magma_transport import MagmaUnavailable


ATOM = "{http://www.w3.org/2005/Atom}"
CAP = "{urn:oasis:names:tc:emergency:cap:1.2}"
CACHE_KEY = "cap-feed-v1"


async def get_cap_feed() -> dict:
    transport = get_transport()

    state = transport.state
    cached = state.get_cache(CACHE_KEY)
    if cached and not cached.stale:
        data = cached.data
        fetched_at = cached.fetched_at
        stale = False
    else:
        try:
            state.reserve_request(transport.per_minute, transport.per_day)
            async with httpx.AsyncClient(timeout=transport.timeout_seconds, follow_redirects=False) as client:
                response = await client.get(MAGMA_BASE_URL + "/api/public/cap/feed")
            response.raise_for_status()
            if len(response.content) > 2_000_000:
                raise ValueError("CAP feed is unexpectedly large")
            root = ElementTree.fromstring(response.content)
            if root.tag != ATOM + "feed":
                raise ValueError("Unexpected CAP feed root")
            data = {
                "updated_at": root.findtext(ATOM + "updated"),
                "entries": [
                    {
                        "id": entry.findtext(ATOM + "id"),
                        "title": entry.findtext(ATOM + "title"),
                        "updated_at": entry.findtext(ATOM + "updated"),
                        "summary": entry.findtext(ATOM + "summary"),
                        "url": (entry.find(ATOM + "link").get("href")
                                if entry.find(ATOM + "link") is not None else None),
                    }
                    for entry in root.findall(ATOM + "entry")
                ],
            }
            state.save_cache(CACHE_KEY, data, 300, 3600)
            saved = state.get_cache(CACHE_KEY)
            fetched_at = saved.fetched_at
            stale = False
        except (httpx.HTTPError, ElementTree.ParseError, ValueError, RuntimeError):
            cached = state.get_cache(CACHE_KEY, include_archive=True)
            if not cached:
                raise MagmaUnavailable("MAGMA CAP feed is currently unavailable") from None
            data = cached.data
            fetched_at = cached.fetched_at
            stale = True
    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
        "data": data,
    }


def parse_cap_ven(content: bytes) -> dict:
    root = ElementTree.fromstring(content)
    if root.tag != CAP + "alert":
        raise ValueError("Unexpected CAP alert root")
    info = root.find(CAP + "info")
    if info is None:
        raise ValueError("CAP alert has no info")
    params = {
        p.findtext(CAP + "valueName"): p.findtext(CAP + "value")
        for p in info.findall(CAP + "parameter")
        if p.findtext(CAP + "valueName")
    }
    area = info.find(CAP + "area")
    return {
        "id": root.findtext(CAP + "identifier"),
        "sent_at": root.findtext(CAP + "sent"),
        "status": root.findtext(CAP + "status"),
        "event": info.findtext(CAP + "event"),
        "effective_at": info.findtext(CAP + "effective"),
        "expires_at": info.findtext(CAP + "expires"),
        "sender": info.findtext(CAP + "senderName"),
        "headline": info.findtext(CAP + "headline"),
        "description": info.findtext(CAP + "description"),
        "recommendation": info.findtext(CAP + "instruction"),
        "url": info.findtext(CAP + "web"),
        "parameters": params,
        "area": {
            "description": area.findtext(CAP + "areaDesc"),
            "circle": area.findtext(CAP + "circle"),
        } if area is not None else None,
    }


async def get_cap_ven(identifier: str) -> dict:
    # Fixed documented route; the caller may only supply a UUID path segment.
    normalized_id = str(UUID(identifier))
    transport = get_transport()
    state = transport.state
    cache_key = "cap-ven:" + normalized_id
    cached = state.get_cache(cache_key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            state.reserve_request(transport.per_minute, transport.per_day)
            async with httpx.AsyncClient(timeout=transport.timeout_seconds, follow_redirects=False) as client:
                response = await client.get(MAGMA_BASE_URL + "/api/public/cap/ven/" + normalized_id)
            response.raise_for_status()
            if len(response.content) > 2_000_000:
                raise ValueError("CAP alert is unexpectedly large")
            data = parse_cap_ven(response.content)
            state.save_cache(cache_key, data, 21600, 86400)
            saved = state.get_cache(cache_key)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ElementTree.ParseError, ValueError, RuntimeError):
            cached = state.get_cache(cache_key, include_archive=True)
            if not cached:
                raise MagmaUnavailable("MAGMA CAP alert is currently unavailable") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True
    expiry = data.get("expires_at")
    try:
        active = bool(expiry and datetime.now(timezone.utc) < datetime.fromisoformat(expiry))
    except ValueError:
        active = False
    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "active": not stale and active,
        "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
        "data": data,
    }
