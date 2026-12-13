"""Feature builder and numpy-only inference for the experimental weekly outlook models.

Trained offline by ai/train_eruption.py: logistic regressions for event chances and a gradient-boosted
Poisson model for the 7-day volcanic earthquake rate, all on MAGMA VAR daily counts.
Shared by training and serving so both compute identical features. It estimates the
statistical chance that MAGMA will record an eruption / pyroclastic-flow event within the
next N days. It never changes or reinterprets the official volcano status.
"""

from __future__ import annotations

import numpy as np

CHANNELS = ("total", "erupsi", "awan_panas", "guguran", "hembusan", "vulkanik", "lp_hybrid", "tremor", "banjir")
# Event type -> channel index. "banjir" is the flood (lahar) vibration count in MAGMA reports.
EVENT_TARGETS = {"erupsi": 1, "awan_panas": 2, "guguran": 3, "hembusan": 4, "tremor": 7, "banjir": 8}
SEISMIC_HORIZON = 7
HORIZONS = (1, 3, 7, 14, 30)
MIN_HISTORY = 30
_GROUPS = {
    "total": None,
    "erupsi": ("erupsi",),
    "awan_panas": ("awan_panas",),
    "guguran": ("guguran",),
    "hembusan": ("hembusan",),
    "vulkanik": ("vulkanik_dalam", "vulkanik_dangkal"),
    "lp_hybrid": ("hybrid", "low_frequency"),
    "tremor": ("tremor",),
    "banjir": ("banjir",),
}
FEATURE_NAMES = (
    [f"{c}:{k}" for c in CHANNELS for k in ("mean3", "mean7", "mean30", "anomali")]
    + [f"{e}:{k}" for e in EVENT_TARGETS for k in ("frac7", "frac30", "frac90", "frac180", "hari_sejak")]
)


def day_vector(counts: dict, total: int) -> list[float]:
    row = [float(total)]
    for name in CHANNELS[1:]:
        row.append(float(sum(counts.get(kind, 0) for kind in _GROUPS[name])))
    return row


def _mean(column: np.ndarray, lo: int, hi: int) -> float:
    seg = column[max(0, lo):hi + 1]
    seg = seg[~np.isnan(seg)]
    return float(seg.mean()) if len(seg) else 0.0


def features(matrix: np.ndarray, t: int) -> np.ndarray:
    """Features at day index t using only days <= t. matrix: [T, len(CHANNELS)] raw counts, NaN = missing."""
    out: list[float] = []
    for c in range(len(CHANNELS)):
        col = matrix[:, c]
        m3, m7, m30 = _mean(col, t - 2, t), _mean(col, t - 6, t), _mean(col, t - 29, t)
        baseline = _mean(col, t - 60, t - 8)
        out += [np.log1p(m3), np.log1p(m7), np.log1p(m30), np.log1p(m7) - np.log1p(baseline)]
    for col_index in EVENT_TARGETS.values():
        ev = np.where(np.isnan(matrix[:, col_index]), 0.0, (matrix[:, col_index] > 0).astype(float))
        out += [_mean(ev, t - 6, t), _mean(ev, t - 29, t), _mean(ev, t - 89, t), _mean(ev, t - 179, t)]
        hits = np.flatnonzero(ev[:t + 1])
        since = t - int(hits[-1]) if len(hits) else 180
        out.append(np.log1p(min(since, 180)))
    return np.array(out, dtype=np.float64)


def horizon_label(matrix: np.ndarray, t: int, horizon: int, col_index: int) -> float | None:
    """1.0 if the event is recorded on any of days t+1..t+horizon; None if the window is not fully observed."""
    future = matrix[t + 1:t + 1 + horizon, col_index]
    if len(future) < horizon:
        return None
    if (future[~np.isnan(future)] > 0).any():
        return 1.0
    return None if np.isnan(future).any() else 0.0


class EruptionModel:
    def __init__(self, spec: dict):
        self.spec = spec
        self.horizons = tuple(spec["horizons"])

    @property
    def seismic7(self) -> dict | None:
        spec = self.spec.get("seismic7")
        return spec if spec and spec.get("usable") else None

    def seismic_rate(self, matrix: np.ndarray) -> float | None:
        spec = self.seismic7
        if spec is None:
            return None
        if getattr(self, "_ensemble", None) is None:
            self._ensemble = TreeEnsemble(spec["model"])
        return self._ensemble.rate(features(matrix, len(matrix) - 1))

    def covers(self, target: str, code: str) -> bool:
        return code in self.spec["targets"].get(target, {}).get("volcanoes", {})

    def probabilities(self, matrix: np.ndarray, target: str) -> list[float]:
        x = features(matrix, len(matrix) - 1)
        probs = []
        for horizon in self.horizons:
            m = self.spec["targets"][target]["models"][str(horizon)]
            z = (x - np.array(m["mean"])) / np.array(m["scale"])
            logit = float(z @ np.array(m["coef"]) + m["intercept"])
            probs.append(1.0 / (1.0 + np.exp(-logit)))
        return [float(p) for p in np.maximum.accumulate(probs)]


def crossing_window(horizons: tuple[int, ...], probs: list[float], level: float = 0.5) -> tuple[int, int] | None:
    """Bracket (days_low, days_high) in which the cumulative probability first reaches `level`."""
    previous_day = 0
    for day, p in zip(horizons, probs):
        if p >= level:
            return previous_day + 1, day
        previous_day = day
    return None


class TreeEnsemble:
    """Numpy replay of a scikit-learn HistGradientBoostingRegressor(loss="poisson") exported by ai/train_eruption.py."""

    def __init__(self, spec: dict):
        self.baseline = float(spec["baseline"])
        self.trees = [
            {k: np.asarray(tree[k]) for k in ("feature", "threshold", "left", "right", "value", "leaf", "nan_left")}
            for tree in spec["trees"]
        ]

    def rate(self, x: np.ndarray) -> float:
        raw = self.baseline
        for tree in self.trees:
            node = 0
            while not tree["leaf"][node]:
                value = x[int(tree["feature"][node])]
                go_left = bool(tree["nan_left"][node]) if np.isnan(value) else value <= tree["threshold"][node]
                node = int(tree["left"][node] if go_left else tree["right"][node])
            raw += float(tree["value"][node])
        return float(np.exp(raw))
