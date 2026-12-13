import unittest

import numpy as np

from eruption_model import CHANNELS, EVENT_TARGETS, EruptionModel, TreeEnsemble, crossing_window, features, horizon_label


def matrix(days=120, eruption_days=()):
    m = np.zeros((days, len(CHANNELS)))
    for d in eruption_days:
        m[d, CHANNELS.index("erupsi")] = 1
    return m


class EruptionModelTest(unittest.TestCase):
    def test_features_use_only_past_days(self):
        base = matrix(eruption_days=[100])
        future_change = base.copy()
        future_change[100:, :] = 50
        self.assertTrue(np.allclose(features(base, 90), features(future_change, 90)))

    def test_label_requires_fully_observed_window(self):
        m = matrix(eruption_days=[52])
        col = CHANNELS.index("erupsi")
        self.assertEqual(horizon_label(m, 50, 3, col), 1.0)
        self.assertEqual(horizon_label(m, 40, 3, col), 0.0)
        self.assertIsNone(horizon_label(m, 118, 5, col))
        m[42, col] = np.nan
        self.assertIsNone(horizon_label(m, 40, 3, col))

    def test_probabilities_never_decrease_with_horizon(self):
        n = len(features(matrix(), 99))
        spec = {"horizons": [1, 3, 7], "targets": {"erupsi": {"volcanoes": {"X": {}}, "models": {
            "1": {"mean": [0] * n, "scale": [1] * n, "coef": [0.1] * n, "intercept": 0.5},
            "3": {"mean": [0] * n, "scale": [1] * n, "coef": [0.0] * n, "intercept": -1.0},
            "7": {"mean": [0] * n, "scale": [1] * n, "coef": [0.0] * n, "intercept": -2.0}}}}}
        probs = EruptionModel(spec).probabilities(matrix(), "erupsi")
        self.assertEqual(probs, sorted(probs))

    def test_crossing_window(self):
        self.assertEqual(crossing_window((1, 3, 7, 14), [0.1, 0.3, 0.6, 0.8]), (4, 7))
        self.assertEqual(crossing_window((1, 3), [0.6, 0.7]), (1, 1))
        self.assertIsNone(crossing_window((1, 3), [0.1, 0.2]))


    def test_tree_ensemble_replays_a_known_poisson_model(self):
        tree = {"feature": [0, 0, 0], "threshold": [0.5, 0.0, 0.0], "left": [1, 0, 0], "right": [2, 0, 0],
                "value": [0.0, -0.2, 0.3], "leaf": [False, True, True], "nan_left": [True, False, False]}
        model = TreeEnsemble({"baseline": float(np.log(10.0)), "trees": [tree, tree]})
        self.assertAlmostEqual(model.rate(np.array([0.2])), 10.0 * np.exp(-0.4))
        self.assertAlmostEqual(model.rate(np.array([0.9])), 10.0 * np.exp(0.6))
        self.assertAlmostEqual(model.rate(np.array([np.nan])), 10.0 * np.exp(-0.4))

    def test_seismic_week_is_off_unless_it_passed_evaluation(self):
        self.assertIsNone(EruptionModel({"horizons": [1], "targets": {}, "seismic7": {"usable": False}}).seismic7)
        self.assertIsNone(EruptionModel({"horizons": [1], "targets": {}}).seismic_rate(matrix()))

    def test_all_event_targets_map_to_real_channels(self):
        self.assertTrue(all(0 < index < len(CHANNELS) for index in EVENT_TARGETS.values()))
        self.assertEqual(len(features(matrix(), 99)), 4 * len(CHANNELS) + 5 * len(EVENT_TARGETS))


if __name__ == "__main__":
    unittest.main()
