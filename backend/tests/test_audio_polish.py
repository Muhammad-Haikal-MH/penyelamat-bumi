import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tts"))
from audio_polish import assemble, crossfade_join, fade, high_pass, normalize_loudness, room_tone, trim_silence  # noqa: E402

RATE = 22050


def tone(seconds, freq=220.0, amp=0.3):
    t = np.arange(int(RATE * seconds)) / RATE
    return (amp * np.sin(2 * np.pi * freq * t)).astype(np.float32)


class AudioPolishTests(unittest.TestCase):
    def test_trim_silence_removes_dead_air_but_keeps_a_margin(self):
        padded = np.concatenate([np.zeros(RATE), tone(0.5), np.zeros(RATE)])
        trimmed = trim_silence(padded, RATE)
        self.assertLess(trimmed.size, RATE)
        self.assertGreater(trimmed.size, int(RATE * 0.5))

    def test_fade_starts_and_ends_at_zero(self):
        faded = fade(tone(0.5), RATE)
        self.assertAlmostEqual(float(faded[0]), 0.0, places=5)
        self.assertAlmostEqual(float(faded[-1]), 0.0, places=3)

    def test_high_pass_removes_dc_offset(self):
        shifted = tone(1.0) + 0.2
        self.assertLess(abs(float(np.mean(high_pass(shifted, RATE)))), 0.01)

    def test_loudness_is_normalised_and_never_clips(self):
        for amplitude in (0.02, 0.3, 0.95):
            out = normalize_loudness(tone(1.0, amp=amplitude))
            self.assertLessEqual(float(np.max(np.abs(out))), 0.9)
            rms = 20 * np.log10(np.sqrt(np.mean(out ** 2)))
            self.assertGreater(rms, -26)

    def test_room_tone_is_quiet_but_not_digital_silence(self):
        pause = room_tone(RATE, 0.5)
        peak = float(np.max(np.abs(pause)))
        self.assertGreater(peak, 0.0)
        self.assertLess(peak, 0.01)

    def test_crossfade_join_has_no_click_at_the_seam(self):
        joined = crossfade_join([tone(0.3), tone(0.3, freq=330.0)], RATE)
        self.assertLess(float(np.max(np.abs(np.diff(joined)))), 0.2)

    def test_assemble_adds_the_requested_pause(self):
        out = assemble([tone(0.4), tone(0.4)], [0.3], RATE)
        self.assertGreater(out.size / RATE, 1.0)
        self.assertLessEqual(float(np.max(np.abs(out))), 0.9)


if __name__ == "__main__":
    unittest.main()
