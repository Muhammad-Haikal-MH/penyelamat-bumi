import math
import unittest

import numpy as np

from lstm_numpy import LstmModel, count_interval
from seismic import classify, parse_counts, volcanic_total


class SeismicParseTests(unittest.TestCase):
    def test_counts_by_type_exclude_tectonic_from_the_volcanic_total(self):
        lines = [
            "1 kali gempa Hybrid/Fase Banyak dengan amplitudo 3.9 mm, S-P 1.7 detik dan lama gempa 21.0 detik. ",
            "2 kali gempa Tektonik Jauh dengan amplitudo 7.8 mm, S-P 13.0 detik dan lama gempa 76.0-131.0 detik. ",
            "23 kali gempa Hembusan dengan amplitudo 3.9-19.5 mm dan lama gempa 21.0-47.0 detik. ",
            "38 kali gempa Guguran dengan amplitudo 3.9-19.5 mm dan lama gempa 32.0-89.0 detik. ",
        ]
        counts = parse_counts(lines)
        self.assertEqual(counts, {"hybrid": 1, "tektonik_jauh": 2, "hembusan": 23, "guguran": 38})
        self.assertEqual(volcanic_total(counts), 62)

    def test_empty_and_nil_reports(self):
        self.assertEqual(parse_counts(None), {})
        self.assertEqual(parse_counts(["- Kegempaan nihil"]), {})
        self.assertEqual(volcanic_total({}), 0)

    def test_label_classification(self):
        self.assertEqual(classify("Tornillo"), "low_frequency")
        self.assertEqual(classify("Harmonik"), "tremor")
        self.assertEqual(classify("Getaran Banjir"), "banjir")
        self.assertEqual(classify("Letusan/Erupsi"), "erupsi")
        self.assertEqual(classify("Vulkanik Dalam"), "vulkanik_dalam")
        self.assertEqual(volcanic_total({"banjir": 5, "hembusan": 2}), 2)


class CountIntervalTests(unittest.TestCase):
    def test_poisson_interval_contains_the_mean_and_widens_with_dispersion(self):
        low, high = count_interval(10, 1.0)
        self.assertLessEqual(low, 10)
        self.assertGreaterEqual(high, 10)
        wide_low, wide_high = count_interval(10, 4.0)
        self.assertLess(wide_low, low + 1)
        self.assertGreater(wide_high - wide_low, high - low)

    def test_small_rate_has_zero_lower_bound(self):
        self.assertEqual(count_interval(0.3, 1.0)[0], 0)


class NumpyLstmTests(unittest.TestCase):
    def test_forward_matches_a_hand_computed_single_step(self):
        hidden = 2
        weights = {
            "lstm.weight_ih_l0": np.zeros((4 * hidden, 1)), "lstm.weight_hh_l0": np.zeros((4 * hidden, hidden)),
            "lstm.bias_ih_l0": np.zeros(4 * hidden), "lstm.bias_hh_l0": np.zeros(4 * hidden),
            "head.0.weight": np.zeros((hidden, hidden + 1)), "head.0.bias": np.zeros(hidden),
            "head.2.weight": np.zeros((1, hidden)), "head.2.bias": np.array([math.log(2.0)]),
        }
        model = LstmModel(weights, {"hidden": hidden})
        window = np.full((14, 1), 3.5)
        expected = math.exp(math.log(3.5 + 0.5)) * 2.0
        self.assertAlmostEqual(model.rate(window, 1.0), expected, places=9)


if __name__ == "__main__":
    unittest.main()
