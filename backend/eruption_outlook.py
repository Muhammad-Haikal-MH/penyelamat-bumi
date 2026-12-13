"""Experimental eruption / pyroclastic-flow probability outlook served from the trained logistic models."""

from __future__ import annotations

import asyncio
import json
import os
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import psycopg
from fastapi import APIRouter, HTTPException, Query

from eruption_model import CHANNELS, EVENT_TARGETS, EruptionModel, crossing_window, day_vector
from forecast import refresh_recent
from magma_state import LoginTooSoon
from magma_transport import MagmaUnavailable

ARTIFACT = Path(__file__).resolve().parent.parent / "ai" / "artifacts" / "eruption_model.json"
HISTORY_DAYS = 200
TARGET_TEXT = {
    "erupsi": "erupsi (letusan, termasuk emisi abu) tercatat di laporan harian MAGMA",
    "awan_panas": "awan panas / aliran piroklastik tercatat di laporan harian MAGMA",
    "guguran": "guguran lava atau batuan tercatat di laporan harian MAGMA",
    "hembusan": "hembusan gas atau asap tercatat di laporan harian MAGMA",
    "tremor": "tremor (getaran menerus) tercatat di laporan harian MAGMA",
    "banjir": "getaran banjir (tanda lahar) tercatat di laporan harian MAGMA",
}
LABEL = ("PRAKIRAAN STATISTIK EKSPERIMEN (peluang, bukan tanggal pasti), bukan status, tingkat aktivitas, atau "
         "peringatan resmi. Status resmi hanya dari MAGMA Indonesia, PVMBG.")
DISCLAIMER = "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG."

router = APIRouter(prefix="/api/forecast", tags=["forecast"])
_lock = threading.Lock()
_cache: dict = {}


def load_model() -> EruptionModel | None:
    try:
        stamp = ARTIFACT.stat().st_mtime
    except OSError:
        return None
    with _lock:
        if _cache.get("stamp") != stamp:
            try:
                _cache["model"] = EruptionModel(json.loads(ARTIFACT.read_text(encoding="utf-8")))
            except (OSError, ValueError, KeyError):
                return None
            _cache["stamp"] = stamp
        return _cache["model"]


def _history(code: str) -> list[tuple[date, dict, int]]:
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, connect_timeout=5) as db:
        rows = db.execute(
            "SELECT day, counts, total_volcanic FROM seismic_daily "
            "WHERE volcano_code=%s AND right(notice_number, 4) = '2400' ORDER BY day DESC LIMIT %s",
            (code, HISTORY_DAYS)).fetchall()
    return list(reversed(rows))


def _matrix(history: list[tuple[date, dict, int]]) -> tuple[np.ndarray, date]:
    first, last = history[0][0], history[-1][0]
    matrix = np.full(((last - first).days + 1, len(CHANNELS)), np.nan)
    for day, counts, total in history:
        matrix[(day - first).days] = day_vector(counts, total)
    return matrix, last


@router.get("/eruption-model-info")
def model_info() -> dict:
    model = load_model()
    if model is None:
        raise HTTPException(status_code=503, detail="Model peluang letusan belum dilatih")
    spec = model.spec
    return {"label": LABEL, "trained_at": spec["trained_at"], "data_until": spec["data_until"],
            "test_start": spec["test_start"], "horizons": spec["horizons"],
            "evaluation": spec["evaluation"],
            "volcanoes": {t: sorted(v["volcanoes"]) for t, v in spec["targets"].items()},
            "disclaimer": DISCLAIMER}


@router.get("/eruption-outlook")
async def eruption_outlook(code: str = Query(..., pattern=r"^[A-Z0-9]{2,6}$")) -> dict:
    model = load_model()
    if model is None:
        raise HTTPException(status_code=503, detail="Model peluang letusan belum dilatih")
    try:
        await refresh_recent(code, 10)
    except (ValueError, LoginTooSoon, MagmaUnavailable):
        pass
    try:
        history = await asyncio.to_thread(_history, code)
    except psycopg.Error:
        raise HTTPException(status_code=503, detail="Basis data tidak dapat dijangkau") from None
    if len(history) < 60:
        raise HTTPException(status_code=503, detail="Arsip harian gunung api ini belum cukup untuk prakiraan")
    matrix, last_day = _matrix(history)
    if (datetime.now(timezone.utc).date() - last_day).days > 3:
        raise HTTPException(status_code=503, detail="Data harian terbaru belum tersedia")

    targets = {}
    for target, column in EVENT_TARGETS.items():
        seen = matrix[:, column]
        happened = np.where(np.isnan(seen), 0.0, (seen > 0).astype(float))
        recent = seen[-30:]
        info = {
            "definition": TARGET_TEXT[target],
            "observed_30d": int(happened[-30:].sum()),
            "observed_days_30": int(np.sum(~np.isnan(recent))),
            "rate_200d": round(float(happened.mean()), 3),
        }
        if not model.covers(target, code):
            info.update(covered=False, reason="Arsip MAGMA belum memuat cukup hari kejadian (minimal 5 hari) untuk gunung api ini, "
                        "sehingga peluang tidak dihitung.")
            targets[target] = info
            continue
        probs = model.probabilities(matrix, target)
        evaluation = model.spec["evaluation"][target]["horizons"]
        rows = []
        for horizon, p in zip(model.horizons, probs):
            ev = evaluation.get(str(horizon), {})
            usable = bool(model.spec["targets"][target]["models"].get(str(horizon), {}).get("usable"))
            nontrivial = ev.get("nontrivial") or {}
            rows.append({
                "days": horizon, "until": (last_day + timedelta(days=horizon)).isoformat(),
                "probability": round(p, 3) if usable else None, "usable": usable,
                "skill_vs_climatology": nontrivial.get("brier_skill_vs_climatology", ev.get("logistic", {}).get("brier_skill_vs_climatology")),
                "auc": (nontrivial.get("logistic") or ev.get("logistic") or {}).get("auc"),
            })
        window = crossing_window(model.horizons, [r["probability"] or 0.0 for r in rows])
        info.update(
            covered=True, horizons=rows,
            window50=None if window is None else {
                "from_day": window[0], "to_day": window[1],
                "from_date": (last_day + timedelta(days=window[0])).isoformat(),
                "to_date": (last_day + timedelta(days=window[1])).isoformat()},
            historical_rate_per_day=model.spec["targets"][target]["volcanoes"][code]["event_rate_1d"],
        )
        targets[target] = info
    seismic7 = {"usable": False}
    expected = model.seismic_rate(matrix) if not np.isnan(matrix[-7:, 0]).any() else None
    if expected is not None:
        evaluation = model.seismic7["evaluation"]
        last7 = float(matrix[-7:, 0].mean())
        seismic7 = {
            "usable": True, "expected_per_day": round(expected, 1), "last7_per_day": round(last7, 1),
            "from_date": (last_day + timedelta(days=1)).isoformat(), "to_date": (last_day + timedelta(days=7)).isoformat(),
            "evaluation": {
                "n": evaluation["n"], "volcanoes": evaluation["volcanoes"], "volcanoes_won": evaluation["volcanoes_won"],
                "model": evaluation["model"], "mean7": evaluation["mean7"], "test_start": evaluation["test_start"],
            },
        }
    elif model.seismic7 is not None:
        seismic7["reason"] = "Ada hari tanpa laporan 24 jam lengkap dalam 7 hari terakhir, sehingga hitungan tidak sebanding."
    recent = matrix[-30:]
    eruptive_days = int(np.nansum((recent[:, CHANNELS.index("erupsi")] > 0) | (recent[:, CHANNELS.index("awan_panas")] > 0)))
    avalanche_days = int(np.nansum(recent[:, CHANNELS.index("guguran")] > 0))
    return {
        "simulation": True, "label": LABEL, "volcano_code": code,
        "as_of_day": last_day.isoformat(), "targets": targets, "seismic7": seismic7,
        "lahar": {
            "method": "aturan kualitatif, bukan model; tanpa ambang hujan angka karena belum bersumber terverifikasi",
            "eruptive_days_30": eruptive_days, "avalanche_days_30": avalanche_days,
            "material_available": eruptive_days > 0 or avalanche_days > 0,
        },
        "notes": [
            "Ini peluang statistik dari pola jumlah gempa dan riwayat kejadian di arsip laporan harian MAGMA, bukan tanggal pasti.",
            "Peluang hanya ditampilkan untuk rentang yang pada pengujian kronologis mengungguli rata-rata historis gunung api itu.",
            "Lahar dingin dipicu hujan; lihat prakiraan potensi lahar terpisah (berbasis aturan).",
        ],
        "source": "Laporan VAR harian MAGMA Indonesia, PVMBG, diolah model SuaraBumi",
        "disclaimer": DISCLAIMER,
    }
