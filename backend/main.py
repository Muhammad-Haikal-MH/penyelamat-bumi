"""Internal API entry point. MAGMA data routes require verified documentation."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from magma_cap import get_cap_feed, get_cap_ven
from magma_service import ENDPOINTS, get_transport
from magma_state import LoginTooSoon
from magma_transport import MagmaUnavailable


BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

app = FastAPI(title="SuaraBumi API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")],
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/magma/status")
def magma_status() -> dict[str, str | bool | int]:
    return {
        "configured": bool(os.getenv("MAGMA_APP_ID") and os.getenv("MAGMA_SECRET_KEY")),
        "verified_endpoints": len(ENDPOINTS) + 2,
        "source": "MAGMA Indonesia, PVMBG",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "disclaimer": "SuaraBumi bukan kanal peringatan resmi.",
    }


async def resource(key: str, page: int | None = None) -> dict:
    try:
        transport = get_transport()
        params = {"page": str(page)} if page is not None else None
        result = await transport.get_json(key, params)
    except (ValueError, LoginTooSoon, MagmaUnavailable):
        raise HTTPException(status_code=503, detail="Data MAGMA belum tersedia; coba lagi nanti") from None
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
