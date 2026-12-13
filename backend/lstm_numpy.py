"""Numpy-only inference for the Poisson LSTM exported by ai/train_lstm.py."""

from __future__ import annotations

import math

import numpy as np


class LstmModel:
    def __init__(self, weights: dict[str, np.ndarray], config: dict):
        self.config = config
        self.w_ih, self.w_hh = weights["lstm.weight_ih_l0"], weights["lstm.weight_hh_l0"]
        self.b = weights["lstm.bias_ih_l0"] + weights["lstm.bias_hh_l0"]
        self.h1_w, self.h1_b = weights["head.0.weight"], weights["head.0.bias"]
        self.h2_w, self.h2_b = weights["head.2.weight"], weights["head.2.bias"]
        self.hidden = int(config["hidden"])

    def log_rate(self, window: np.ndarray, static: float) -> float:
        """window: [W, F] raw (non-log) counts, channel 0 is the daily total."""
        x = np.log1p(window.astype(np.float64))
        h = np.zeros(self.hidden)
        c = np.zeros(self.hidden)
        sigmoid = lambda z: 1.0 / (1.0 + np.exp(-z))
        for step in x:
            gates = self.w_ih @ step + self.w_hh @ h + self.b
            i, f, g, o = np.split(gates, 4)
            c = sigmoid(f) * c + sigmoid(i) * np.tanh(g)
            h = sigmoid(o) * np.tanh(c)
        z = np.tanh(self.h1_w @ np.concatenate([h, [static]]) + self.h1_b)
        offset = math.log(float(window[-7:, 0].mean()) + 0.5)
        return offset + float((self.h2_w @ z + self.h2_b)[0])

    def rate(self, window: np.ndarray, static: float) -> float:
        return math.exp(self.log_rate(window, static))


def count_interval(mean: float, dispersion: float = 1.0, level: float = 0.8) -> tuple[int, int]:
    """Central interval for a count with variance = dispersion * mean.

    dispersion <= 1 gives a Poisson interval; larger values use a negative binomial.
    """
    tail = (1 - level) / 2
    mean = max(float(mean), 1e-9)
    if dispersion <= 1.01:
        pmf, step = math.exp(-mean), lambda k, p: p * mean / (k + 1)
    else:
        prob = 1.0 / dispersion
        size = mean / (dispersion - 1.0)
        pmf = prob ** size
        step = lambda k, p: p * (k + size) / (k + 1) * (1.0 - prob)
    cdf, low = 0.0, None
    for k in range(200_000):
        cdf += pmf
        if low is None and cdf >= tail:
            low = k
        if cdf >= 1 - tail:
            return (low if low is not None else 0), k
        pmf = step(k, pmf)
    return (low or 0), 200_000
