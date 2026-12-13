"""Train a Poisson LSTM that forecasts next-day volcanic earthquake counts.

Data: `seismic_daily` in PostgreSQL (MAGMA VAR daily reports). Split is strictly
chronological. Weights are exported as .npz so the backend can run inference
with numpy only.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import psycopg
import torch
from dotenv import load_dotenv
from torch import nn

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'backend'))
from lstm_numpy import LstmModel, count_interval  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS = Path(__file__).resolve().parent / "artifacts"
load_dotenv(ROOT / "backend" / ".env")

WINDOW = 14
HIDDEN = 32
CHANNELS = ("total", "eruptive", "hembusan", "vulkanik", "lp_hybrid", "tremor")
GROUPS = {
    "eruptive": ("erupsi", "awan_panas", "guguran"),
    "hembusan": ("hembusan",),
    "vulkanik": ("vulkanik_dalam", "vulkanik_dangkal"),
    "lp_hybrid": ("hybrid", "low_frequency"),
    "tremor": ("tremor",),
}


def load_series(dsn: str, min_days: int) -> dict[str, tuple[list[date], np.ndarray]]:
    with psycopg.connect(dsn) as db:
        rows = db.execute(
            "SELECT volcano_code, day, total_volcanic, counts FROM seismic_daily "
            "WHERE right(notice_number, 4) = '2400' ORDER BY volcano_code, day"
        ).fetchall()
    per: dict[str, dict[date, np.ndarray]] = {}
    for code, day, total, counts in rows:
        vec = [float(total)] + [float(sum(counts.get(k, 0) for k in GROUPS[name])) for name in CHANNELS[1:]]
        per.setdefault(code, {})[day] = np.array(vec, dtype=np.float32)
    series = {}
    for code, days in per.items():
        if len(days) < min_days:
            continue
        first, last = min(days), max(days)
        dates = [first + timedelta(days=i) for i in range((last - first).days + 1)]
        feats = np.full((len(dates), len(CHANNELS)), np.nan, dtype=np.float32)
        for i, d in enumerate(dates):
            if d in days:
                feats[i] = days[d]
        series[code] = (dates, feats)
    return series


def make_windows(series, static, lo: date, hi: date, window_days: int, match_days: int):
    X, S, Y, base7, last, meta = [], [], [], [], [], []
    for code, (dates, feats) in series.items():
        for t in range(match_days, len(dates)):
            if not (lo <= dates[t] <= hi):
                continue
            window = feats[t - window_days:t]
            if np.isnan(feats[t - match_days:t]).any() or np.isnan(feats[t, 0]):
                continue
            X.append(np.log1p(window))
            S.append(static[code])
            Y.append(feats[t, 0])
            base7.append(window[-7:, 0].mean())
            last.append(window[-1, 0])
            meta.append((code, dates[t]))
    return (np.array(X, dtype=np.float32), np.array(S, dtype=np.float32), np.array(Y, dtype=np.float32),
            np.array(base7, dtype=np.float32), np.array(last, dtype=np.float32), meta)


class PoissonLSTM(nn.Module):
    def __init__(self, n_in: int, hidden: int):
        super().__init__()
        self.lstm = nn.LSTM(n_in, hidden, batch_first=True)
        self.head = nn.Sequential(nn.Linear(hidden + 1, hidden), nn.Tanh(), nn.Linear(hidden, 1))

    def forward(self, x, static, offset):
        out, _ = self.lstm(x)
        h = out[:, -1]
        return offset + self.head(torch.cat([h, static], dim=1)).squeeze(1)


def poisson_deviance(y: np.ndarray, mu: np.ndarray) -> float:
    mu = np.maximum(mu, 1e-6)
    term = np.where(y > 0, y * np.log(np.maximum(y, 1e-12) / mu), 0.0)
    return float(np.mean(2.0 * (term - (y - mu))))


def metrics(y, mu) -> dict:
    return {"mae": float(np.mean(np.abs(y - mu))), "poisson_deviance": poisson_deviance(y, mu), "n": int(len(y))}


def intervals(mu: np.ndarray, dispersion: float, level: float = 0.8):
    pairs = [count_interval(float(m), dispersion, level) for m in mu]
    return np.array([p[0] for p in pairs]), np.array([p[1] for p in pairs])


def train_one(seed, Xtr, Str, Ytr, Otr, Xva, Sva, Yva, Ova, epochs, lr):
    torch.manual_seed(seed)
    np.random.seed(seed)
    model = PoissonLSTM(Xtr.shape[2], HIDDEN)
    opt = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=1e-5)
    loss_fn = nn.PoissonNLLLoss(log_input=True, full=False)
    tx, ts, ty, to = map(torch.tensor, (Xtr, Str[:, None], Ytr, Otr))
    vx, vs, vy, vo = map(torch.tensor, (Xva, Sva[:, None], Yva, Ova))
    best, best_state, patience = math.inf, None, 0
    for epoch in range(epochs):
        model.train()
        order = torch.randperm(len(tx))
        for i in range(0, len(order), 128):
            idx = order[i:i + 128]
            opt.zero_grad()
            loss = loss_fn(model(tx[idx], ts[idx], to[idx]), ty[idx])
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
        model.eval()
        with torch.no_grad():
            mu = torch.exp(model(vx, vs, vo)).numpy()
        dev = poisson_deviance(Yva, mu)
        print(f"  seed {seed} epoch {epoch + 1:>3}/{epochs}  loss={loss.item():.4f}  val_deviance={dev:.4f}  terbaik={min(best, dev):.4f}", flush=True)
        if dev < best - 1e-4:
            best, patience = dev, 0
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
        else:
            patience += 1
            if patience >= 12:
                break
    model.load_state_dict(best_state)
    return model, best


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--min-days", type=int, default=120)
    p.add_argument("--val-start", default="2026-08-01")
    p.add_argument("--test-start", default="2026-10-01")
    p.add_argument("--epochs", type=int, default=80)
    p.add_argument("--lr", type=float, default=2e-3)
    p.add_argument("--seeds", type=int, default=3)
    p.add_argument("--window-days", type=int, default=WINDOW)
    p.add_argument("--evaluation-history-days", type=int)
    p.add_argument("--artifacts-dir", type=Path, default=ARTIFACTS)
    args = p.parse_args()
    window_days = args.window_days
    evaluation_days = args.evaluation_history_days or window_days
    if not 7 <= window_days <= evaluation_days:
        p.error("--window-days minimal 7 dan tidak boleh melebihi --evaluation-history-days")

    series = load_series(os.environ["DATABASE_URL"], args.min_days)
    val_start, test_start = date.fromisoformat(args.val_start), date.fromisoformat(args.test_start)
    train_means = {}
    for code, (dates, feats) in series.items():
        mask = np.array([d < val_start for d in dates]) & ~np.isnan(feats[:, 0])
        train_means[code] = float(feats[mask, 0].mean()) if mask.any() else 0.0
    static = {c: np.log1p(m) for c, m in train_means.items()}
    far_past, far_future = date(2000, 1, 1), date(2100, 1, 1)
    sets = {
        "train": make_windows(series, static, far_past, val_start - timedelta(days=1), window_days, window_days),
        "val": make_windows(series, static, val_start, test_start - timedelta(days=1), window_days, evaluation_days),
        "test": make_windows(series, static, test_start, far_future, window_days, evaluation_days),
    }
    for name, s in sets.items():
        print(f"{name}: {len(s[2])} jendela dari {len(series)} gunung api", flush=True)
    if min(len(s[2]) for s in sets.values()) < 50:
        raise SystemExit("Data belum cukup untuk membagi train/val/test; kumpulkan lebih banyak data.")

    offset = lambda base7: np.log(base7 + 0.5).astype(np.float32)
    (Xtr, Str, Ytr, Btr, Ltr, _), (Xva, Sva, Yva, Bva, Lva, _), (Xte, Ste, Yte, Bte, Lte, Mte) = (
        sets["train"], sets["val"], sets["test"])

    runs = []
    for seed in range(args.seeds):
        t0 = time.time()
        model, val_dev = train_one(seed, Xtr, Str, Ytr, offset(Btr), Xva, Sva, Yva, offset(Bva), args.epochs, args.lr)
        with torch.no_grad():
            mu = torch.exp(model(torch.tensor(Xte), torch.tensor(Ste[:, None]), torch.tensor(offset(Bte)))).numpy()
        runs.append({"seed": seed, "val_deviance": val_dev, "test": metrics(Yte, mu), "model": model, "mu": mu})
        print(f"seed {seed}: val_dev={val_dev:.4f} test={runs[-1]['test']} ({time.time() - t0:.0f}s)", flush=True)

    best = min(runs, key=lambda r: r["val_deviance"])
    mu = best["mu"]
    with torch.no_grad():
        mu_val = torch.exp(best["model"](torch.tensor(Xva), torch.tensor(Sva[:, None]), torch.tensor(offset(Bva)))).numpy()
    dispersion = float(max(1.0, np.mean((Yva - mu_val) ** 2 / np.maximum(mu_val, 1e-6))))
    lo_p, hi_p = intervals(mu, 1.0)
    lo, hi = intervals(mu, dispersion)
    per_volcano = {}
    for code in sorted({m[0] for m in Mte}):
        idx = np.array([m[0] == code for m in Mte])
        per_volcano[code] = {
            "lstm": metrics(Yte[idx], mu[idx]),
            "persistence": metrics(Yte[idx], np.maximum(Lte[idx], 0.5)),
            "mean7": metrics(Yte[idx], np.maximum(Bte[idx], 0.5)),
        }
    result = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "window_days": window_days, "evaluation_history_days": evaluation_days,
        "hidden": HIDDEN, "channels": list(CHANNELS),
        "split": {"val_start": args.val_start, "test_start": args.test_start},
        "volcanoes": sorted(series), "sizes": {k: int(len(v[2])) for k, v in sets.items()},
        "test": {
            "lstm": metrics(Yte, mu),
            "persistence": metrics(Yte, np.maximum(Lte, 0.5)),
            "mean7": metrics(Yte, np.maximum(Bte, 0.5)),
            "interval80_coverage": float(np.mean((Yte >= lo) & (Yte <= hi))),
            "interval80_coverage_poisson": float(np.mean((Yte >= lo_p) & (Yte <= hi_p))),
            "dispersion": dispersion,
        },
        "seeds": [{"seed": r["seed"], "val_deviance": r["val_deviance"], "test": r["test"]} for r in runs],
        "per_volcano": per_volcano,
    }

    sd = {k: v.numpy() for k, v in best["model"].state_dict().items()}
    numpy_model = LstmModel(sd, {"hidden": HIDDEN})
    check = min(60, len(Yte))
    numpy_rates = np.array([numpy_model.rate(np.expm1(Xte[i]), float(Ste[i])) for i in range(check)])
    parity = float(np.max(np.abs(numpy_rates - mu[:check]) / np.maximum(mu[:check], 1e-6)))
    print(f"Paritas numpy vs PyTorch (maks selisih relatif): {parity:.2e}")
    if parity > 1e-3:
        raise SystemExit("Inferensi numpy tidak sama dengan PyTorch; artefak tidak disimpan.")
    result["numpy_parity_max_rel_diff"] = parity
    output = args.artifacts_dir
    output.mkdir(parents=True, exist_ok=True)
    np.savez(output / "lstm_poisson.npz", **sd)
    (output / "lstm_config.json").write_text(json.dumps({
        "window": window_days, "hidden": HIDDEN, "channels": list(CHANNELS), "groups": GROUPS,
        "static": {c: float(v) for c, v in static.items()},
        "dispersion": dispersion,
    }, indent=1), encoding="utf-8")
    (output / "metrics.json").write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")
    t = result["test"]
    print("\nTEST  LSTM        MAE=%.3f  Dev=%.3f" % (t["lstm"]["mae"], t["lstm"]["poisson_deviance"]))
    print("TEST  persistence MAE=%.3f  Dev=%.3f" % (t["persistence"]["mae"], t["persistence"]["poisson_deviance"]))
    print("TEST  mean7       MAE=%.3f  Dev=%.3f" % (t["mean7"]["mae"], t["mean7"]["poisson_deviance"]))
    print("Cakupan interval 80%%: terkalibrasi %.3f | Poisson murni %.3f | dispersi %.2f" % (t["interval80_coverage"], t["interval80_coverage_poisson"], t["dispersion"]))


if __name__ == "__main__":
    main()
