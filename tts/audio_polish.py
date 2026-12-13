"""Audio clean-up that makes per-sentence neural TTS sound like one continuous take."""

from __future__ import annotations

import numpy as np

TARGET_RMS_DBFS = -17.0
PEAK_LIMIT = 0.89  # about -1 dBFS


def to_float(pcm16: bytes) -> np.ndarray:
    return np.frombuffer(pcm16, dtype="<i2").astype(np.float32) / 32768.0


def to_pcm16(samples: np.ndarray) -> bytes:
    return (np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2").tobytes()


def trim_silence(samples: np.ndarray, rate: int, threshold_db: float = -46.0, keep_ms: float = 45.0) -> np.ndarray:
    """Cut leading/trailing near-silence but keep a short natural margin."""
    if samples.size == 0:
        return samples
    window = max(1, int(rate * 0.01))
    usable = (samples.size // window) * window
    if usable == 0:
        return samples
    frames = samples[:usable].reshape(-1, window)
    level = 20 * np.log10(np.sqrt(np.mean(frames ** 2, axis=1)) + 1e-9)
    voiced = np.where(level > threshold_db)[0]
    if voiced.size == 0:
        return samples
    keep = int(rate * keep_ms / 1000)
    start = max(0, voiced[0] * window - keep)
    end = min(samples.size, (voiced[-1] + 1) * window + keep)
    return samples[start:end]


def fade(samples: np.ndarray, rate: int, in_ms: float = 12.0, out_ms: float = 40.0) -> np.ndarray:
    out = samples.copy()
    n_in, n_out = int(rate * in_ms / 1000), int(rate * out_ms / 1000)
    if n_in > 0 and out.size > n_in:
        out[:n_in] *= np.linspace(0.0, 1.0, n_in, dtype=np.float32)
    if n_out > 0 and out.size > n_out:
        out[-n_out:] *= np.linspace(1.0, 0.0, n_out, dtype=np.float32)
    return out


def high_pass(samples: np.ndarray, rate: int, cutoff_hz: float = 70.0) -> np.ndarray:
    """Remove DC and rumble with a smooth FFT ramp (fast, no phase-distorting recursion)."""
    if samples.size < 16:
        return samples
    spectrum = np.fft.rfft(samples)
    freqs = np.fft.rfftfreq(samples.size, 1.0 / rate)
    gain = np.clip((freqs - cutoff_hz * 0.5) / (cutoff_hz * 0.5), 0.0, 1.0)
    gain = gain * gain * (3 - 2 * gain)
    return np.fft.irfft(spectrum * gain, n=samples.size).astype(np.float32)


def room_tone(rate: int, seconds: float, level_db: float = -64.0, seed: int = 7) -> np.ndarray:
    """Very quiet, slightly low-passed noise so pauses are not dead digital silence."""
    count = int(rate * seconds)
    if count <= 0:
        return np.zeros(0, dtype=np.float32)
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(count).astype(np.float32)
    kernel = np.ones(6, dtype=np.float32) / 6.0
    noise = np.convolve(noise, kernel, mode="same")
    noise *= 10 ** (level_db / 20) / (np.std(noise) + 1e-9)
    return noise


def crossfade_join(parts: list[np.ndarray], rate: int, overlap_ms: float = 8.0) -> np.ndarray:
    if not parts:
        return np.zeros(0, dtype=np.float32)
    overlap = int(rate * overlap_ms / 1000)
    result = parts[0]
    for part in parts[1:]:
        if overlap > 0 and result.size > overlap and part.size > overlap:
            ramp = np.linspace(0.0, 1.0, overlap, dtype=np.float32)
            blended = result[-overlap:] * (1 - ramp) + part[:overlap] * ramp
            result = np.concatenate([result[:-overlap], blended, part[overlap:]])
        else:
            result = np.concatenate([result, part])
    return result


def normalize_loudness(samples: np.ndarray, target_dbfs: float = TARGET_RMS_DBFS) -> np.ndarray:
    if samples.size == 0:
        return samples
    active = samples[np.abs(samples) > 0.01]
    rms = np.sqrt(np.mean(active ** 2)) if active.size else np.sqrt(np.mean(samples ** 2))
    if rms < 1e-6:
        return samples
    gain = 10 ** (target_dbfs / 20) / rms
    scaled = samples * min(gain, 8.0)
    # Soft limiter: transparent below the knee, rounds peaks instead of clipping.
    knee = 0.7
    over = np.abs(scaled) > knee
    scaled[over] = np.sign(scaled[over]) * (knee + (PEAK_LIMIT - knee) * np.tanh((np.abs(scaled[over]) - knee) / (PEAK_LIMIT - knee)))
    return scaled


def assemble(sentences: list[np.ndarray], pauses_s: list[float], rate: int) -> np.ndarray:
    """Join polished sentences with room-tone pauses between them."""
    pieces: list[np.ndarray] = []
    for index, sentence in enumerate(sentences):
        pieces.append(fade(trim_silence(sentence, rate), rate))
        if index < len(sentences) - 1:
            pieces.append(room_tone(rate, pauses_s[index], seed=index + 1))
    joined = crossfade_join(pieces, rate)
    return normalize_loudness(high_pass(joined, rate))
