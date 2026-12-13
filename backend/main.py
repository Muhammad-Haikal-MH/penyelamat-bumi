"""Internal API entry point. MAGMA data routes require verified documentation."""

from __future__ import annotations

import asyncio
import logging
import os
import re
from contextlib import asynccontextmanager, suppress
from datetime import date, datetime, timezone
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from magma_cap import get_cap_feed, get_cap_ven
from bmkg import get_earthquake_feed, get_felt_earthquakes
from impact import get_bmkg_felt_regions
from magma_public import get_my_location
from magma_service import ENDPOINTS, get_transport
from magma_state import LoginTooSoon
from magma_transport import MagmaUnavailable
from volcanic_wind import get_eruption_trajectory, get_semeru_historical_wind, get_volcanic_wind
from usgs_shakemap import get_cianjur_shakemap, get_event_contours, get_matched_event_contours
from usgs_catalog import get_nearby_history
from eruption_outlook import router as eruption_router
from forecast import router as forecast_router
from voicestudio import router as voicestudio_router
from routing.risk_service import router as risk_routing_router
from routing.service import router as routing_router


BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

logger = logging.getLogger("suarabumi.magma_sync")


async def sync_magma_snapshots() -> None:
    interval = max(600, int(os.getenv("MAGMA_SYNC_INTERVAL_SECONDS") or "1800"))
    while True:
        await asyncio.sleep(interval)
        try:
            transport = get_transport()
            for key, page in (("volcanoes", None), ("reports", None), ("status_levels", None),
                              ("eruptions", "1"), ("aviation", "1"), ("earthquakes", "1")):
                try:
                    await transport.get_json(key, {"page": page} if page else None)
                except MagmaUnavailable:
                    pass
                await asyncio.sleep(3)
            await get_cap_feed()
        except (MagmaUnavailable, ValueError, psycopg.Error) as exc:
            logger.warning("MAGMA sync unavailable: %s", type(exc).__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task = (None if os.getenv("MAGMA_ARCHIVE_ONLY") == "1"
            else asyncio.create_task(sync_magma_snapshots()))
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(title="SuaraBumi API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("FRONTEND_ORIGIN", "").split(",") if origin.strip()]
    or ["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.include_router(routing_router)
app.include_router(risk_routing_router)
app.include_router(forecast_router)
app.include_router(eruption_router)
app.include_router(voicestudio_router)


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
        "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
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
        "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
        "data": result.data,
    }


def _wrap_result(result) -> dict:
    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": datetime.fromtimestamp(result.fetched_at, timezone.utc).isoformat(),
        "stale": result.stale,
        "disclaimer": "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi.",
        "data": result.data,
    }


def _validate_filter_dates(start_date: str, end_date: str, strict_prior_day: bool = False) -> None:
    try:
        start, end = date.fromisoformat(start_date), date.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=422, detail="Tanggal harus berformat YYYY-MM-DD") from None
    if end < start or (end - start).days > 365:
        raise HTTPException(status_code=422, detail="Rentang tanggal harus berurutan dan maksimal 366 hari")
    if strict_prior_day and end >= datetime.now(timezone.utc).date():
        raise HTTPException(status_code=422, detail="Tanggal akhir filter VAR/VEN harus sebelum hari ini UTC")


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


@app.get("/api/magma/reports/filter")
async def reports_filter(
    code: str = Query(..., pattern=r"^[A-Z0-9]{2,6}$"),
    start_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    page: int = Query(1, ge=1, le=1000),
) -> dict:
    _validate_filter_dates(start_date, end_date, strict_prior_day=True)
    try:
        return await resource("report_filter", params={"code": code, "start_date": start_date, "end_date": end_date, "page": str(page)})
    except HTTPException as exc:
        if exc.status_code != 503:
            raise
        local = await asyncio.to_thread(local_var_history, code, start_date, end_date, page)
        if local is None:
            raise
        return local


def local_var_history(code: str, start_date: str, end_date: str, page: int) -> dict | None:
    dsn = os.getenv("DATABASE_URL")
    if not dsn:
        return None
    page_size = 15
    where = "volcano_code=%s AND day BETWEEN %s::date AND %s::date AND right(notice_number, 4) = '2400'"
    filters = (code, start_date, end_date)
    try:
        with psycopg.connect(dsn, connect_timeout=5) as db:
            total, updated_at = db.execute(
                f"SELECT count(*), max(collected_at) FROM seismic_daily WHERE {where}", filters,
            ).fetchone()
            if not total:
                return None
            rows = db.execute(
                f"SELECT day, notice_number, raw_description FROM seismic_daily WHERE {where} ORDER BY day DESC LIMIT %s OFFSET %s",
                (*filters, page_size, (page - 1) * page_size),
            ).fetchall()
    except psycopg.Error:
        return None
    return {
        "source": "MAGMA Indonesia, PVMBG",
        "fetched_at": updated_at.isoformat(),
        "stale": True,
        "archive_kind": "seismic_daily",
        "disclaimer": "Arsip lokal kegempaan 24 jam; cakupan bisa tidak lengkap. SuaraBumi bukan kanal peringatan resmi PVMBG.",
        "data": {"data": [
            {"gunung_api": {"code": code}, "laporan_terakhir": {
                "tanggal": day.isoformat(), "noticenumber": notice,
                "gempa": {"deskripsi": description if isinstance(description, list) else []},
            }} for day, notice, description in rows
        ], "last_page": (total + page_size - 1) // page_size, "total": total},
    }


@app.get("/api/magma/eruptions")
async def eruptions(page: int = Query(1, ge=1, le=1000)) -> dict:
    return await resource("eruptions", page)


@app.get("/api/magma/eruptions/filter")
async def eruptions_filter(
    code: str = Query(..., pattern=r"^[A-Z0-9]{2,6}$"),
    start_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    page: int = Query(1, ge=1, le=1000),
) -> dict:
    _validate_filter_dates(start_date, end_date, strict_prior_day=True)
    return await resource("eruption_filter", params={"code": code, "start_date": start_date, "end_date": end_date, "page": str(page)})


@app.get("/api/magma/aviation")
async def aviation(page: int = Query(1, ge=1, le=1000)) -> dict:
    return await resource("aviation", page)


@app.get("/api/magma/aviation/filter")
async def aviation_filter(
    code: str = Query(..., pattern=r"^[A-Z0-9]{2,6}$"),
    start_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
) -> dict:
    _validate_filter_dates(start_date, end_date)
    return await resource("aviation_filter", params={"code": code, "start_date": start_date, "end_date": end_date})


@app.get("/api/magma/earthquakes")
async def earthquakes(page: int = Query(1, ge=1, le=1000)) -> dict:
    return await resource("earthquakes", page)


@app.get("/api/magma/earthquakes/filter")
async def earthquakes_filter(
    start_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    search: str = Query("", max_length=80),
    page: int = Query(1, ge=1, le=1000),
) -> dict:
    _validate_filter_dates(start_date, end_date)
    return await resource("earthquake_filter", params={
        "start_date": start_date, "end_date": end_date,
        "search": search.strip(), "page": str(page),
    })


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


@app.get("/api/weather/volcanic-wind")
async def volcanic_wind(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
) -> dict:
    try:
        return await get_volcanic_wind(lat, lng)
    except ValueError:
        raise HTTPException(status_code=422, detail="Koordinat tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Prakiraan angin belum tersedia") from None


@app.get("/api/weather/historical-wind/semeru-2026-07-14")
async def historical_semeru_wind() -> dict:
    try:
        return await get_semeru_historical_wind()
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Data angin historis Semeru belum tersedia") from None


@app.get("/api/weather/eruption-trajectory")
async def eruption_trajectory(
    lat: float = Query(..., ge=-12, le=8),
    lon: float = Query(..., ge=94, le=142),
    elevation_m: float = Query(..., ge=0, le=9000),
    plume_height_m: float = Query(..., gt=0, le=20000),
    event_time: datetime = Query(...),
) -> dict:
    try:
        return await get_eruption_trajectory(lat, lon, elevation_m, plume_height_m, event_time)
    except ValueError:
        raise HTTPException(status_code=422, detail="Parameter erupsi tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Lintasan angin historis belum tersedia untuk erupsi ini") from None


@app.get("/api/bmkg/earthquakes/felt")
async def bmkg_felt_earthquakes() -> dict:
    try:
        return await get_felt_earthquakes()
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Feed gempa dirasakan BMKG belum tersedia") from None


@app.get("/api/impact/bmkg-felt-regions")
async def bmkg_felt_regions(event_id: str = Query(..., min_length=1, max_length=80)) -> dict:
    try:
        result = await get_bmkg_felt_regions(event_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="ID gempa BMKG tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Data guncangan BMKG belum tersedia") from None
    if result is None:
        raise HTTPException(status_code=404, detail="Kejadian tidak ada di feed BMKG Dirasakan terbaru")
    return result


@app.get("/api/bmkg/earthquakes/latest")
async def bmkg_latest_earthquake() -> dict:
    try:
        return await get_earthquake_feed("latest")
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Feed gempa terbaru BMKG belum tersedia") from None


@app.get("/api/bmkg/earthquakes/recent")
async def bmkg_recent_earthquakes() -> dict:
    try:
        return await get_earthquake_feed("recent")
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Feed gempa terkini BMKG belum tersedia") from None


@app.get("/api/usgs/earthquakes/cianjur-2022/shakemap")
async def usgs_cianjur_shakemap() -> dict:
    try:
        return await get_cianjur_shakemap()
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Metadata ShakeMap USGS belum tersedia") from None


@app.get("/api/impact/usgs-contours/{event_id}")
async def usgs_impact_contours(event_id: str) -> dict:
    try:
        return await get_event_contours(event_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="ID gempa USGS tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Kontur MMI ShakeMap USGS belum tersedia") from None


@app.get("/api/impact/matched-usgs-contours")
async def matched_usgs_impact_contours(
    lat: float = Query(..., ge=-12, le=8),
    lon: float = Query(..., ge=94, le=142),
    magnitude: float = Query(..., ge=0, le=10),
    event_time: datetime = Query(...),
) -> dict:
    try:
        return await get_matched_event_contours(lat, lon, magnitude, event_time)
    except ValueError:
        raise HTTPException(status_code=422, detail="Parameter pencocokan gempa tidak valid") from None
    except LookupError:
        raise HTTPException(status_code=404, detail="Tidak ada ShakeMap USGS yang cocok secara ketat") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Pencocokan ShakeMap USGS belum tersedia") from None


@app.get("/api/usgs/earthquakes/history")
async def usgs_earthquake_history(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    year: int = Query(..., ge=1900, le=2100),
    radius_km: int = Query(100, ge=1, le=200),
    shakemap_only: bool = False,
    page: int = Query(1, ge=1, le=100),
) -> dict:
    try:
        return await get_nearby_history(lat, lon, year, radius_km, shakemap_only, page)
    except ValueError:
        raise HTTPException(status_code=422, detail="Parameter katalog gempa tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Katalog historis USGS belum tersedia") from None


@app.get("/api/magma/cap-eruptions/{identifier}")
async def cap_eruptions(identifier: str) -> dict:
    try:
        return await get_cap_ven(identifier)
    except ValueError:
        raise HTTPException(status_code=422, detail="ID erupsi tidak valid") from None
    except MagmaUnavailable:
        raise HTTPException(status_code=503, detail="Laporan erupsi MAGMA belum tersedia") from None


_static_dir = os.getenv("STATIC_DIR", "").strip()
if _static_dir and Path(_static_dir).is_dir():
    # Mounted last so every /api route above takes precedence.
    app.mount("/", StaticFiles(directory=_static_dir, html=True), name="site")
