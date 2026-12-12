"""Internal API entry point. MAGMA data routes require verified documentation."""

from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from magma_cap import get_cap_feed, get_cap_ven
from magma_public import get_my_location
from magma_service import ENDPOINTS, get_transport
from magma_state import LoginTooSoon
from magma_transport import MagmaUnavailable
from routing.service import router as routing_router


BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

app = FastAPI(title="SuaraBumi API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.include_router(routing_router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/magma/status")
def magma_status() -> dict[str, str | bool | int]:
    configured = bool(os.getenv("MAGMA_APP_ID") and os.getenv("MAGMA_SECRET_KEY"))
    has_token = False
    if configured:
        try:
            has_token = bool(get_transport().state.get_token())
        except Exception:
            has_token = False
    return {
        "configured": configured,
        "has_token": has_token,
        "verified_endpoints": len(ENDPOINTS) + 3,
        "source": "MAGMA Indonesia, PVMBG",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "disclaimer": "SuaraBumi bukan kanal peringatan resmi.",
    }


async def resource(key: str, page: int | None = None, params: dict[str, str] | None = None) -> dict:
    try:
        transport = get_transport()
        query_params = dict(params or {})
        if page is not None:
            query_params["page"] = str(page)
        result = await transport.get_json(key, query_params or None)
    except (ValueError, LoginTooSoon, MagmaUnavailable):
        raise HTTPException(status_code=503, detail="Data MAGMA belum tersedia; coba lagi nanti") from None
    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": datetime.fromtimestamp(result.fetched_at, timezone.utc).isoformat(),
        "stale": result.stale,
        "disclaimer": "SuaraBumi bukan kanal peringatan resmi.",
        "data": result.data,
    }


def _wrap_result(result) -> dict:
    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": datetime.fromtimestamp(result.fetched_at, timezone.utc).isoformat(),
        "stale": result.stale,
        "disclaimer": "SuaraBumi bukan kanal peringatan resmi.",
        "data": result.data,
    }


@app.get("/api/magma/volcanoes")
async def volcanoes() -> dict:
    return await resource("volcanoes")


@app.get("/api/magma/volcanoes/{code}/reports")
async def volcano_reports_by_code(code: str) -> dict:
    if not re.fullmatch(r"[A-Z0-9]{2,6}", code):
        raise HTTPException(status_code=422, detail="Kode gunung api tidak valid")
    try:
        transport = get_transport()
        result = await transport.get_json_path("volcano_var_by_code", code)
    except ValueError:
        raise HTTPException(status_code=422, detail="Kode gunung api tidak valid") from None
    except (LoginTooSoon, MagmaUnavailable):
        raise HTTPException(status_code=503, detail="Laporan gunung api MAGMA belum tersedia") from None
    return _wrap_result(result)


@app.get("/api/magma/status-levels")
async def status_levels() -> dict:
    return await resource("status_levels")


@app.get("/api/magma/reports")
async def reports() -> dict:
    return await resource("reports")


@app.get("/api/magma/eruptions")
async def eruptions(page: int = Query(1, ge=1, le=1000)) -> dict:
    return await resource("eruptions", page)


@app.get("/api/magma/aviation")
async def aviation(page: int = Query(1, ge=1, le=1000)) -> dict:
    return await resource("aviation", page)


@app.get("/api/magma/earthquakes")
async def earthquakes(page: int = Query(1, ge=1, le=1000)) -> dict:
    return await resource("earthquakes", page)


@app.get("/api/magma/press-releases")
async def press_releases(
    page: int = Query(1, ge=1, le=1000),
    limit: int = Query(10, ge=1, le=50),
    volcode: str | None = Query(None, pattern=r"^[A-Z0-9]{2,6}$"),
    search: str | None = Query(None, max_length=80),
) -> dict:
    params: dict[str, str] = {"limit": str(limit)}
    if volcode:
        params["volcode"] = volcode
    if search and search.strip():
        params["search"] = search.strip()
    return await resource("press_releases", page, params)


@app.get("/api/magma/press-releases/{route}")
async def press_release_detail(route: str) -> dict:
    if not re.fullmatch(r"[a-z0-9-]+", route):
        raise HTTPException(status_code=422, detail="Rute laporan khusus tidak valid")
    try:
        transport = get_transport()
        result = await transport.get_json_path("press_release_detail", route)
    except ValueError:
        raise HTTPException(status_code=422, detail="Rute laporan khusus tidak valid") from None
    except (LoginTooSoon, MagmaUnavailable):
        raise HTTPException(status_code=503, detail="Detail laporan khusus MAGMA belum tersedia") from None
    return _wrap_result(result)


@app.get("/api/magma/visuals")
async def visuals() -> dict:
    return await resource("visuals")


@app.get("/api/magma/helicorders")
async def helicorders() -> dict:
    return await resource("helicorders")


@app.get("/api/magma/statistics")
async def statistics(period: int = Query(7, ge=1, le=30)) -> dict:
    return await resource("statistics", params={"period": str(period)})


@app.get("/api/magma/my-location")
async def my_location(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
) -> dict:
    try:
        return await get_my_location(lat, lng)
    except ValueError:
        raise HTTPException(status_code=422, detail="Koordinat lokasi tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Data kerawanan lokasi MAGMA belum tersedia") from None


@app.get("/api/magma/cap-feed")
async def cap_feed() -> dict:
    try:
        return await get_cap_feed()
    except (ValueError, MagmaUnavailable):
        raise HTTPException(status_code=503, detail="Feed MAGMA belum tersedia; coba lagi nanti") from None


@app.get("/api/magma/cap-eruptions/{identifier}")
async def cap_eruptions(identifier: str) -> dict:
    try:
        return await get_cap_ven(identifier)
    except ValueError:
        raise HTTPException(status_code=422, detail="ID erupsi tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Laporan erupsi MAGMA belum tersedia") from None
