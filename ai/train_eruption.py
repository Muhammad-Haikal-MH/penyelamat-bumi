"""Train experimental weekly-outlook models from MAGMA VAR daily counts.

For every event type (erupsi, awan_panas, guguran, hembusan, tremor, banjir) and horizon N in {1,3,7,14,30} it fits a logistic
regression: P(event recorded within the next N days). Evaluation is strictly chronological
and compared with climatology and a gradient-boosting comparator. Weights are exported as
JSON so the backend can run inference with numpy only.
"""

from __future__ import annotations

import argparse
import warnings
import json
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import psycopg
from dotenv import load_dotenv
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from eruption_model import (CHANNELS, EVENT_TARGETS, FEATURE_NAMES, HORIZONS, MIN_HISTORY, SEISMIC_HORIZON,  # noqa: E402
                            TreeEnsemble, day_vector, features, horizon_label)

warnings.filterwarnings("ignore", category=FutureWarning)
load_dotenv(ROOT / "backend" / ".env")
ARTIFACTS = Path(__file__).resolve().parent / "artifacts"
MIN_TRAIN_EVENT_DAYS = 5


def say(message: str) -> None:
    print(message, flush=True)


def load_matrices(dsn: str) -> dict[str, tuple[list[date], np.ndarray]]:
    with psycopg.connect(dsn) as db:
        rows = db.execute(
            "SELECT volcano_code, day, counts, total_volcanic FROM seismic_daily "
            "WHERE right(notice_number, 4) = '2400' ORDER BY volcano_code, day").fetchall()
    per: dict[str, dict[date, list[float]]] = {}
    for code, day, counts, total in rows:
        per.setdefault(code, {})[day] = day_vector(counts, total)
    out = {}
    for code, days in per.items():
        first, last = min(days), max(days)
        dates = [first + timedelta(days=i) for i in range((last - first).days + 1)]
        matrix = np.full((len(dates), len(CHANNELS)), np.nan)
        for i, d in enumerate(dates):
            if d in days:
                matrix[i] = days[d]
        out[code] = (dates, matrix)
    return out


_FEATURE_CACHE: dict[tuple[str, int], np.ndarray] = {}


def cached_features(code: str, matrix: np.ndarray, t: int) -> np.ndarray:
    key = (code, t)
    if key not in _FEATURE_CACHE:
        _FEATURE_CACHE[key] = features(matrix, t)
    return _FEATURE_CACHE[key]


def build(series, target: str, horizon: int, lo: date, hi: date):
    """Samples with t in [lo, hi] whose whole label window is observed."""
    col = EVENT_TARGETS[target]
    X, y, meta = [], [], []
    for code, (dates, matrix) in series.items():
        for t in range(MIN_HISTORY, len(dates) - horizon):
            if not (lo <= dates[t] <= hi) or np.isnan(matrix[t, 0]):
                continue
            label = horizon_label(matrix, t, horizon, col)
            if label is None:
                continue
            X.append(cached_features(code, matrix, t))
            y.append(label)
            meta.append((code, dates[t]))
    return np.array(X), np.array(y), meta


def climatology(train_meta, y_train, meta_eval):
    rates = {}
    for code in {c for c, _ in train_meta}:
        mask = np.array([c == code for c, _ in train_meta])
        rates[code] = float(y_train[mask].mean())
    return np.array([rates.get(c, float(y_train.mean())) for c, _ in meta_eval])


def score(y, p) -> dict:
    p = np.clip(p, 1e-4, 1 - 1e-4)
    out = {"brier": float(brier_score_loss(y, p)), "log_loss": float(log_loss(y, p, labels=[0, 1])), "n": int(len(y)),
           "positives": int(y.sum())}
    out["auc"] = float(roc_auc_score(y, p)) if 0 < y.sum() < len(y) else None
    return out


def fit(X, y, c: float):
    scaler = StandardScaler().fit(X)
    model = LogisticRegression(C=c, max_iter=2000).fit(scaler.transform(X), y)
    return scaler, model


def reliability(y, p, bins=(0, 0.05, 0.2, 0.4, 0.6, 0.8, 1.0001)):
    rows = []
    for lo, hi in zip(bins, bins[1:]):
        m = (p >= lo) & (p < hi)
        if m.sum():
            rows.append({"from": lo, "to": min(hi, 1.0), "n": int(m.sum()), "mean_forecast": float(p[m].mean()),
                         "observed": float(y[m].mean())})
    return rows


def export_trees(model: HistGradientBoostingRegressor) -> dict:
    """Plain-array copy of the fitted trees so the backend can predict with numpy only."""
    trees = []
    for stage in model._predictors:
        nodes = stage[0].nodes
        trees.append({
            "feature": nodes["feature_idx"].astype(int).tolist(),
            "threshold": [float(v) for v in nodes["num_threshold"]],
            "left": nodes["left"].astype(int).tolist(),
            "right": nodes["right"].astype(int).tolist(),
            "value": [float(v) for v in nodes["value"]],
            "leaf": nodes["is_leaf"].astype(bool).tolist(),
            "nan_left": nodes["missing_go_to_left"].astype(bool).tolist(),
        })
    return {"baseline": float(np.ravel(model._baseline_prediction)[0]), "trees": trees}


def poisson_deviance(y, mu) -> float:
    mu = np.maximum(mu, 1e-3)
    y = np.asarray(y, float)
    term = np.where(y > 0, y * np.log(np.maximum(y, 1e-12) / mu), 0.0)
    return float(np.mean(2.0 * (term - (y - mu))))


def build_seismic(series, lo: date, hi: date):
    """Samples whose next SEISMIC_HORIZON days of total volcanic quakes are all observed."""
    X, y, base7, codes = [], [], [], []
    for code, (dates, matrix) in series.items():
        for t in range(MIN_HISTORY, len(dates) - SEISMIC_HORIZON):
            if not (lo <= dates[t] <= hi):
                continue
            future = matrix[t + 1:t + 1 + SEISMIC_HORIZON, 0]
            recent = matrix[t - 6:t + 1, 0]
            if np.isnan(future).any() or np.isnan(recent).any() or np.isnan(matrix[t - 29:t + 1, 0]).sum() > 5:
                continue
            X.append(cached_features(code, matrix, t))
            y.append(float(future.mean()))
            base7.append(float(recent.mean()))
            codes.append(code)
    return np.array(X), np.array(y), np.array(base7), np.array(codes)


def train_seismic_week(series, test_start: date) -> tuple[dict, dict]:
    """Gradient-boosted Poisson model for the mean daily volcanic quake count over the next 7 days."""
    far_past = date(2000, 1, 1)
    cutoff = test_start - timedelta(days=SEISMIC_HORIZON + 1)
    Xtr, ytr, _, _ = build_seismic(series, far_past, cutoff)
    Xte, yte, b7, codes = build_seismic(series, test_start, date(2100, 1, 1))
    params = dict(loss="poisson", max_depth=3, learning_rate=0.03, max_iter=300, min_samples_leaf=60, random_state=0)
    model = HistGradientBoostingRegressor(**params).fit(Xtr, ytr)
    mu, base = model.predict(Xte), np.maximum(b7, 0.5)
    wins = total = 0
    for code in sorted(set(codes)):
        mask = codes == code
        if mask.sum() < 20:
            continue
        total += 1
        wins += poisson_deviance(yte[mask], mu[mask]) < poisson_deviance(yte[mask], base[mask])
    evaluation = {
        "n": int(len(yte)), "volcanoes": int(total), "volcanoes_won": int(wins),
        "model": {"mae": float(np.mean(np.abs(yte - mu))), "poisson_deviance": poisson_deviance(yte, mu)},
        "mean7": {"mae": float(np.mean(np.abs(yte - base))), "poisson_deviance": poisson_deviance(yte, base)},
        "test_start": test_start.isoformat(),
    }
    evaluation["usable"] = bool(
        evaluation["model"]["poisson_deviance"] < evaluation["mean7"]["poisson_deviance"]
        and evaluation["model"]["mae"] <= evaluation["mean7"]["mae"]
        and total > 0 and wins / total >= 0.6)
    # Final model: refit on every labelled day, then prove the numpy replay matches scikit-learn.
    Xall, yall, _, _ = build_seismic(series, far_past, date(2100, 1, 1))
    final = HistGradientBoostingRegressor(**params).fit(Xall, yall)
    exported = export_trees(final)
    ensemble = TreeEnsemble(exported)
    sample = Xall[:: max(1, len(Xall) // 400)][:400]
    replay = np.array([ensemble.rate(row) for row in sample])
    parity = float(np.max(np.abs(replay - final.predict(sample)) / np.maximum(final.predict(sample), 1e-6)))
    if parity > 1e-6:
        raise SystemExit(f"Replay numpy tidak sama dengan scikit-learn (selisih relatif {parity:.2e}); artefak tidak disimpan.")
    evaluation["numpy_parity_max_rel_diff"] = parity
    return {"usable": evaluation["usable"], "model": exported, "horizon_days": SEISMIC_HORIZON, "evaluation": evaluation}, evaluation


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--test-start", default="2026-07-01")
    ap.add_argument("--tune-start", default="2026-03-01")
    ap.add_argument("--artifacts-dir", type=Path, default=ARTIFACTS)
    args = ap.parse_args()
    test_start, tune_start = date.fromisoformat(args.test_start), date.fromisoformat(args.tune_start)

    say("== Pelatihan model peluang letusan (eksperimen) ==")
    series = load_matrices(os.environ["DATABASE_URL"])
    last_day = max(dates[-1] for dates, _ in series.values())
    say(f"Data: {len(series)} gunung api, sampai {last_day}")
    far_past = date(2000, 1, 1)
    report: dict = {"targets": {}}
    spec: dict = {"horizons": list(HORIZONS), "features": FEATURE_NAMES, "targets": {}}

    for target, col in EVENT_TARGETS.items():
        train_event_days = {}
        for code, (dates, matrix) in series.items():
            mask = np.array([d < test_start for d in dates])
            train_event_days[code] = int(np.nansum(matrix[mask, col] > 0))
        eligible = {c for c, n in train_event_days.items() if n >= MIN_TRAIN_EVENT_DAYS}
        say(f"\n[{target}] gunung dengan >= {MIN_TRAIN_EVENT_DAYS} hari kejadian sebelum {test_start}: {', '.join(sorted(eligible)) or '-'}")
        if not eligible:
            continue
        sub = {c: series[c] for c in eligible}
        report["targets"][target] = {"volcanoes": sorted(eligible), "horizons": {}}
        spec["targets"][target] = {"volcanoes": {}, "models": {}}

        for horizon in HORIZONS:
            t0 = time.time()
            cutoff = test_start - timedelta(days=horizon + 1)
            Xtr, ytr, mtr = build(sub, target, horizon, far_past, cutoff)
            Xte, yte, mte = build(sub, target, horizon, test_start, date(2100, 1, 1))
            if len(yte) < 30 or ytr.sum() < 5:
                say(f"  H={horizon:>2}: data uji/latih belum cukup, dilewati")
                continue
            tune_cut = tune_start - timedelta(days=horizon + 1)
            Xa, ya, ma = build(sub, target, horizon, far_past, tune_cut)
            Xv, yv, mv = build(sub, target, horizon, tune_start, cutoff)
            best_c, best_b = 0.1, 9.0
            for c in (0.003, 0.01, 0.03, 0.1, 0.3, 1.0):
                if ya.sum() < 3 or len(yv) < 20:
                    break
                sc, lr = fit(Xa, ya, c)
                b = brier_score_loss(yv, lr.predict_proba(sc.transform(Xv))[:, 1])
                if b < best_b:
                    best_c, best_b = c, b
            scaler, lr = fit(Xtr, ytr, best_c)
            p_lr = lr.predict_proba(scaler.transform(Xte))[:, 1]
            gbm = HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=150, random_state=0).fit(Xtr, ytr)
            p_gb = gbm.predict_proba(Xte)[:, 1]
            p_cl = climatology(mtr, ytr, mte)
            res = {"C": best_c, "logistic": score(yte, p_lr), "gradient_boosting": score(yte, p_gb),
                   "climatology": score(yte, p_cl), "reliability": reliability(yte, p_lr)}
            bs_cl = res["climatology"]["brier"]
            for key in ("logistic", "gradient_boosting"):
                res[key]["brier_skill_vs_climatology"] = 1 - res[key]["brier"] / bs_cl if bs_cl > 0 else None
            codes_te = np.array([c for c, _ in mte])
            per_volcano = {}
            for code in sorted(set(codes_te)):
                m = codes_te == code
                if 0 < yte[m].sum() < m.sum():
                    s_lr, s_cl = score(yte[m], p_lr[m]), score(yte[m], p_cl[m])
                    per_volcano[code] = {"logistic": s_lr, "climatology": s_cl,
                                         "brier_skill_vs_climatology": 1 - s_lr["brier"] / s_cl["brier"]}
            res["per_volcano"] = per_volcano
            mixed = np.isin(codes_te, list(per_volcano))
            if mixed.sum() >= 30:
                s_lr, s_cl = score(yte[mixed], p_lr[mixed]), score(yte[mixed], p_cl[mixed])
                res["nontrivial"] = {"volcanoes": sorted(per_volcano), "logistic": s_lr, "climatology": s_cl,
                                     "brier_skill_vs_climatology": 1 - s_lr["brier"] / s_cl["brier"]}
            skill_check = res.get("nontrivial", {}).get("brier_skill_vs_climatology", res["logistic"]["brier_skill_vs_climatology"])
            res["usable"] = bool(skill_check is not None and skill_check > 0)
            report["targets"][target]["horizons"][str(horizon)] = res
            nt = res.get("nontrivial")
            say(f"        gunung dengan hari kejadian dan non-kejadian di data uji: {', '.join(sorted(per_volcano)) or '-'}"
                + (f" | skill vs klimatologi={nt['brier_skill_vs_climatology']:+.3f} AUC={nt['logistic']['auc']}" if nt else "")
                + f" | dipakai di aplikasi: {'YA' if res['usable'] else 'TIDAK'}")
            say(f"  H={horizon:>2}: C={best_c:<5} Brier logit={res['logistic']['brier']:.4f} gbm={res['gradient_boosting']['brier']:.4f} "
                f"climatology={bs_cl:.4f}  skill(logit)={res['logistic']['brier_skill_vs_climatology']:+.3f}  "
                f"AUC logit={res['logistic']['auc'] if res['logistic']['auc'] is None else round(res['logistic']['auc'], 3)}  "
                f"uji n={res['logistic']['n']} positif={res['logistic']['positives']}  ({time.time() - t0:.0f} dtk)")

            # Final model: refit on every labelled day.
            Xall, yall, mall = build(sub, target, horizon, far_past, date(2100, 1, 1))
            sc, lr = fit(Xall, yall, best_c)
            spec["targets"][target]["models"][str(horizon)] = {
                "C": best_c, "usable": res["usable"], "mean": sc.mean_.tolist(), "scale": sc.scale_.tolist(),
                "coef": lr.coef_[0].tolist(), "intercept": float(lr.intercept_[0])}
            if horizon == HORIZONS[0]:
                for code in eligible:
                    mask = np.array([c == code for c, _ in mall])
                    spec["targets"][target]["volcanoes"][code] = {"event_rate_1d": float(yall[mask].mean()), "days": int(mask.sum())}

    say("\n[gempa vulkanik 7 hari ke depan] gradient boosting Poisson, rata-rata jumlah gempa per hari")
    t0 = time.time()
    spec["seismic7"], report["seismic7"] = train_seismic_week(series, test_start)
    ev = report["seismic7"]
    say(f"  uji sejak {test_start}: n={ev['n']} | MAE model {ev['model']['mae']:.3f} vs rata-rata 7 hari {ev['mean7']['mae']:.3f} | "
        f"Deviance {ev['model']['poisson_deviance']:.3f} vs {ev['mean7']['poisson_deviance']:.3f} | "
        f"lebih baik di {ev['volcanoes_won']} dari {ev['volcanoes']} gunung | dipakai di aplikasi: {'YA' if ev['usable'] else 'TIDAK'} ({time.time() - t0:.0f} dtk)")

    stamp = datetime.now(timezone.utc).isoformat()
    spec.update({"trained_at": stamp, "data_until": last_day.isoformat(), "test_start": test_start.isoformat()})
    report.update({"trained_at": stamp, "data_until": last_day.isoformat(), "test_start": test_start.isoformat(),
                   "n_volcanoes": len(series)})
    spec["evaluation"] = report["targets"]
    args.artifacts_dir.mkdir(parents=True, exist_ok=True)
    (args.artifacts_dir / "eruption_model.json").write_text(json.dumps(spec, separators=(",", ":")), encoding="utf-8")
    (args.artifacts_dir / "eruption_metrics.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    say(f"\nTersimpan di {args.artifacts_dir}")


if __name__ == "__main__":
    main()
