"""Experimental next-day volcanic earthquake count forecast (Poisson LSTM, numpy inference).

The model is trained offline by ai/train_lstm.py. This module never changes or
reinterprets any official MAGMA status; it only exposes a clearly labelled
model forecast next to the official daily counts.
"""

from __future__ import annotations

import asyncio
import json
import math
import os
import threading
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import psycopg
from fastapi import APIRouter, HTTPException, Query

from lstm_numpy import LstmModel, count_interval
from magma_service import get_transport
from magma_state import LoginTooSoon
from magma_transport import MagmaUnavailable
from seismic import parse_counts, volcanic_total

ARTIFACT_DIR = Path(__file__).resolve().parent.parent / "ai" / "artifacts"
LABEL = ("PRAKIRAAN MODEL EKSPERIMEN (LSTM), bukan status, tingkat aktivitas, atau peringatan resmi. "
         "Status resmi hanya dari MAGMA Indonesia, PVMBG.")
DISCLAIMER = "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG."
REFRESH_EVERY_S = 1800

router = APIRouter(prefix="/api/forecast", tags=["forecast"])
_lock = threading.Lock()
_model_cache: dict = {}
_refreshed: dict[str, float] = {}


def load_model() -> tuple[LstmModel, dict] | None:
    """Load the trained model; reload automatically when the artifact files change."""
    try:
        stamp = max((ARTIFACT_DIR / name).stat().st_mtime for name in ("lstm_poisson.npz", "lstm_config.json", "metrics.json"))
    except OSError:
        return None
    with _lock:
        cached = _model_cache.get("model")
        if cached is not None and _model_cache.get("stamp") == stamp:
            return cached
        try:
            config = json.loads((ARTIFACT_DIR / "lstm_config.json").read_text(encoding="utf-8"))
            metrics = json.loads((ARTIFACT_DIR / "metrics.json").read_text(encoding="utf-8"))
            with np.load(ARTIFACT_DIR / "lstm_poisson.npz") as data:
                weights = {k: data[k] for k in data.files}
        except (OSError, ValueError, KeyError):
            return None
        _model_cache["model"] = (LstmModel(weights, config), metrics)
        _model_cache["stamp"] = stamp
        return _model_cache["model"]


def channels(counts: dict, total: int, groups: dict, names: list[str]) -> list[float]:
    values = [float(total)]
    for name in names[1:]:
        values.append(float(sum(counts.get(kind, 0) for kind in groups[name])))
    return values


UPSERT = """
INSERT INTO seismic_daily (volcano_code, day, notice_number, counts, total_volcanic, raw_description)
VALUES (%s, %s, %s, %s, %s, %s)
ON CONFLICT (volcano_code, day) DO UPDATE SET notice_number = EXCLUDED.notice_number,
    counts = EXCLUDED.counts, total_volcanic = EXCLUDED.total_volcanic,
    raw_description = EXCLUDED.raw_description, collected_at = now()
WHERE EXCLUDED.notice_number >= seismic_daily.notice_number
"""


async def refresh_recent(code: str, days: int) -> None:
    """Pull the latest daily reports through the backend transport (cache and quota apply)."""
    now = time.time()
    with _lock:
        if now - _refreshed.get(code, 0) < REFRESH_EVERY_S:
            return
        _refreshed[code] = now
    transport = get_transport()
    end = datetime.now(timezone.utc).date() - timedelta(days=1)
    start = end - timedelta(days=days)
    rows, page = [], 1
    while page <= 8:
        result = await transport.get_json("report_filter", {
            "code": code, "start_date": start.isoformat(), "end_date": end.isoformat(), "page": str(page)})
        if result.stale:
            break
        body = result.data
        rows.extend(body.get("data", []))
        if not body.get("next_page_url") or page >= int(body.get("last_page", 1)):
            break
        page += 1
        await asyncio.sleep(3)
    dsn = os.environ["DATABASE_URL"]

    def save() -> None:
        with psycopg.connect(dsn, autocommit=True) as db:
            for item in rows:
                report = item.get("laporan_terakhir") or {}
                notice, day = report.get("noticenumber"), report.get("tanggal")
                if not notice or not day:
                    continue
                lines = (report.get("gempa") or {}).get("deskripsi")
                counts = parse_counts(lines)
                db.execute(UPSERT, (code, day, notice, json.dumps(counts), volcanic_total(counts),
                                    json.dumps(lines, ensure_ascii=False)))

    await asyncio.to_thread(save)


def _history(code: str, window: int) -> list[tuple[date, dict, int]]:
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, connect_timeout=5) as db:
        rows = db.execute(
            "SELECT day, counts, total_volcanic FROM seismic_daily "
            "WHERE volcano_code=%s AND right(notice_number, 4) = '2400' ORDER BY day DESC LIMIT %s",
            (code, window)).fetchall()
    return list(reversed(rows))


@router.get("/model-info")
def model_info() -> dict:
    loaded = load_model()
    if loaded is None:
        raise HTTPException(status_code=503, detail="Model LSTM belum dilatih")
    _, metrics = loaded
    return {"label": LABEL, "trained_at": metrics["trained_at"], "window_days": metrics["window_days"],
            "split": metrics["split"], "sizes": metrics["sizes"], "volcanoes": metrics["volcanoes"],
            "test": metrics["test"], "disclaimer": DISCLAIMER}


@router.get("/volcanic-seismicity")
async def volcanic_seismicity(code: str = Query(..., pattern=r"^[A-Z0-9]{2,6}$")) -> dict:
    loaded = load_model()
    if loaded is None:
        raise HTTPException(status_code=503, detail="Model LSTM belum dilatih")
    model, metrics = loaded
    config = model.config
    if code not in config["static"]:
        raise HTTPException(status_code=404, detail="Model belum mencakup gunung api ini")
    window = int(config["window"])
    try:
        await refresh_recent(code, window + 4)
    except (ValueError, LoginTooSoon, MagmaUnavailable):
        pass
    try:
        history = await asyncio.to_thread(_history, code, window)
    except psycopg.Error:
        raise HTTPException(status_code=503, detail="Basis data tidak dapat dijangkau") from None
    if len(history) < window:
        raise HTTPException(status_code=503, detail="Data harian belum cukup untuk prakiraan")
    days = [h[0] for h in history]
    if any((b - a).days != 1 for a, b in zip(days, days[1:])):
        raise HTTPException(status_code=503, detail="Data harian tidak berurutan; prakiraan ditunda")
    last_day = days[-1]
    if (datetime.now(timezone.utc).date() - last_day).days > 3:
        raise HTTPException(status_code=503, detail="Data harian terbaru belum tersedia")
    names = config["channels"]
    matrix = np.array([channels(c, t, config["groups"], names) for _, c, t in history], dtype=np.float64)
    rate = model.rate(matrix, float(config["static"][code]))
    low, high = count_interval(rate, float(config.get("dispersion", 1.0)))
    test = metrics["test"]
    return {
        "simulation": True,
        "label": LABEL,
        "volcano_code": code,
        "as_of_day": last_day.isoformat(),
        "forecast_day": (last_day + timedelta(days=1)).isoformat(),
        "forecast": {"expected_events": round(rate, 2), "interval80": [low, high],
                     "definition": "Jumlah kejadian gempa vulkanik (tanpa tektonik jauh/lokal dan getaran banjir) pada laporan harian 24 jam berikutnya."},
        "history": [{"day": d.isoformat(), "total_volcanic": t} for d, _, t in history],
        "baselines": {"persistence": history[-1][2], "mean7": round(float(matrix[-7:, 0].mean()), 2)},
        "model_evaluation": {"lstm": test["lstm"], "persistence": test["persistence"], "mean7": test["mean7"],
                             "interval80_coverage": test["interval80_coverage"], "dispersion": config.get("dispersion", 1.0), "test_start": metrics["split"]["test_start"]},
        "source": "Laporan VAR harian MAGMA Indonesia, PVMBG, diolah model SuaraBumi",
        "disclaimer": DISCLAIMER,
    }
