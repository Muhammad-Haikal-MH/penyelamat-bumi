"""Local text-to-speech service for SuaraBumi using the Piper Indonesian voice.

Runs on loopback only. POST /tts {"text": "..."} returns audio/wav.
Voice model: rhasspy/piper-voices id_ID-news_tts-medium. Its training data is
CC BY-NC-SA 4.0 (non-commercial); see docs/panduan-voicestudio.md before reuse.
"""

from __future__ import annotations

import argparse
import io
import json
import re
import struct
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import warnings

warnings.filterwarnings("ignore", category=DeprecationWarning)
import numpy as np  # noqa: E402
from piper import PiperVoice, SynthesisConfig  # noqa: E402

from audio_polish import assemble, to_float, to_pcm16  # noqa: E402

MAX_BODY = 8 * 1024
MAX_CHARS = 1600
_SENTENCES = re.compile(r"(?<=[.!?])\s+|\n+")


def split_sentences(text: str) -> list[str]:
    parts = [p.strip() for p in _SENTENCES.split(text) if p and p.strip()]
    merged: list[str] = []
    for part in parts:
        if merged and len(merged[-1]) < 25:
            merged[-1] = merged[-1] + " " + part
        else:
            merged.append(part)
    return merged


class Engine:
    def __init__(self, model: Path, length_scale: float, noise_scale: float, noise_w: float,
                 sentence_pause: float, comma_pause: float):
        self.voice = PiperVoice.load(str(model))
        self.rate = self.voice.config.sample_rate
        self.config = SynthesisConfig(length_scale=length_scale, noise_scale=noise_scale, noise_w_scale=noise_w)
        self.sentence_pause = sentence_pause
        self.comma_pause = comma_pause
        self.lock = threading.Lock()

    def synthesize(self, text: str) -> bytes:
        sentences = split_sentences(text)
        rendered: list[np.ndarray] = []
        pauses: list[float] = []
        with self.lock:
            for index, sentence in enumerate(sentences):
                pcm = bytearray()
                for chunk in self.voice.synthesize(sentence, syn_config=self.config):
                    pcm.extend(chunk.audio_int16_bytes)
                rendered.append(to_float(bytes(pcm)))
                ends_open = sentence.rstrip().endswith((",", ";", ":"))
                pauses.append(self.comma_pause if ends_open else self.sentence_pause)
        audio = assemble(rendered, pauses[:-1], self.rate)
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(self.rate)
            wav.writeframes(to_pcm16(audio))
        return buffer.getvalue()


def make_handler(engine: Engine):
    class Handler(BaseHTTPRequestHandler):
        def _reply(self, status: int, body: bytes, content_type: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self._reply(200, b'{"status":"ok","engine":"piper","voice":"id_ID-news_tts-medium"}', "application/json")
            else:
                self._reply(404, b'{"detail":"not found"}', "application/json")

        def do_POST(self):
            if self.path != "/tts":
                return self._reply(404, b'{"detail":"not found"}', "application/json")
            try:
                length = int(self.headers.get("content-length", 0))
                if not 0 < length <= MAX_BODY:
                    return self._reply(413, b'{"detail":"body size"}', "application/json")
                text = str(json.loads(self.rfile.read(length)).get("text", "")).strip()
            except (ValueError, json.JSONDecodeError):
                return self._reply(400, b'{"detail":"invalid json"}', "application/json")
            if not text or len(text) > MAX_CHARS:
                return self._reply(422, b'{"detail":"text length"}', "application/json")
            try:
                audio = engine.synthesize(text)
            except Exception:
                return self._reply(500, b'{"detail":"synthesis failed"}', "application/json")
            self._reply(200, audio, "audio/wav")

        def log_message(self, *args):
            pass

    return Handler


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, default=root / "data" / "models" / "piper-id" / "id_ID-news_tts-medium.onnx")
    parser.add_argument("--port", type=int, default=5002)
    parser.add_argument("--length-scale", type=float, default=1.05, help="Lebih besar = lebih lambat")
    parser.add_argument("--noise-scale", type=float, default=0.6, help="Variasi nada (ekspresi)")
    parser.add_argument("--noise-w", type=float, default=0.45, help="Variasi durasi (irama)")
    parser.add_argument("--sentence-pause", type=float, default=0.32)
    parser.add_argument("--comma-pause", type=float, default=0.16)
    args = parser.parse_args()

    engine = Engine(args.model, args.length_scale, args.noise_scale, args.noise_w, args.sentence_pause, args.comma_pause)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(engine))
    print(f"Piper TTS siap di http://127.0.0.1:{args.port} (hanya lokal)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
