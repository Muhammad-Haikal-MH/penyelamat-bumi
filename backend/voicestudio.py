"""Server-side adapter for a LOCAL VoiceStudio text-to-speech API.

The exact VoiceStudio contract is configured through environment variables so
it can be matched without code changes (see .env.example). The adapter only
talks to loopback/private-LAN hosts, never follows redirects, bounds input and
output sizes, and the frontend falls back to browser TTS when it is unavailable.
"""

from __future__ import annotations

import base64
import hashlib
import ipaddress
import json
import os
import re
import threading
from collections import OrderedDict
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from tts_text import normalize

router = APIRouter(prefix="/api/tts", tags=["tts"])

MAX_TEXT_CHARS = 1500
MAX_AUDIO_BYTES = 15 * 1024 * 1024
CACHE_ITEMS = 24
CACHE_BYTES = 40 * 1024 * 1024
AUDIO_TYPES = {"audio/wav", "audio/x-wav", "audio/wave", "audio/mpeg", "audio/mp3", "audio/ogg", "audio/webm", "audio/flac"}
_cache: "OrderedDict[str, tuple[bytes, str]]" = OrderedDict()
_cache_size = 0
_lock = threading.Lock()
_slots = threading.BoundedSemaphore(2)


class Config:
    def __init__(self) -> None:
        self.base_url = os.getenv("VOICESTUDIO_BASE_URL", "").strip().rstrip("/")
        self.path = "/" + os.getenv("VOICESTUDIO_PATH", "/tts").strip().lstrip("/")
        self.method = os.getenv("VOICESTUDIO_METHOD", "POST").strip().upper()
        self.text_field = os.getenv("VOICESTUDIO_TEXT_FIELD", "text").strip()
        self.send_as = os.getenv("VOICESTUDIO_SEND_AS", "json").strip().lower()  # json | form | query
        self.response_mode = os.getenv("VOICESTUDIO_RESPONSE", "audio").strip().lower()  # audio | json_base64 | json_url
        self.audio_field = os.getenv("VOICESTUDIO_AUDIO_FIELD", "audio").strip()
        self.api_key = os.getenv("VOICESTUDIO_API_KEY", "").strip()
        self.api_key_header = os.getenv("VOICESTUDIO_API_KEY_HEADER", "Authorization").strip()
        self.timeout = float(os.getenv("VOICESTUDIO_TIMEOUT_SECONDS", "60"))
        self.normalize = os.getenv("VOICESTUDIO_NORMALIZE_TEXT", "true").strip().lower() not in {"0", "false", "no"}
        extra = os.getenv("VOICESTUDIO_EXTRA_JSON", "").strip()
        try:
            parsed = json.loads(extra) if extra else {}
        except json.JSONDecodeError:
            parsed = {}
        self.extra = parsed if isinstance(parsed, dict) else {}
        self.problem = self._validate()

    def _validate(self) -> str | None:
        if not self.base_url:
            return "VOICESTUDIO_BASE_URL belum diatur"
        parsed = urlparse(self.base_url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            return "VOICESTUDIO_BASE_URL tidak valid"
        if not _is_local_host(parsed.hostname):
            return "VOICESTUDIO_BASE_URL harus mengarah ke mesin lokal atau jaringan privat"
        if self.method not in {"POST", "GET"} or self.send_as not in {"json", "form", "query"}:
            return "VOICESTUDIO_METHOD atau VOICESTUDIO_SEND_AS tidak valid"
        if self.response_mode not in {"audio", "json_base64", "json_url"}:
            return "VOICESTUDIO_RESPONSE tidak valid"
        return None

    @property
    def enabled(self) -> bool:
        return self.problem is None


def _is_local_host(host: str) -> bool:
    if host in {"localhost", "host.docker.internal"}:
        return True
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return False
    return address.is_loopback or address.is_private


def _clean(text: str) -> str:
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _remember(key: str, audio: bytes, content_type: str) -> None:
    global _cache_size
    with _lock:
        if key in _cache:
            _cache_size -= len(_cache.pop(key)[0])
        _cache[key] = (audio, content_type)
        _cache_size += len(audio)
        while _cache and (len(_cache) > CACHE_ITEMS or _cache_size > CACHE_BYTES):
            _, (old, _type) = _cache.popitem(last=False)
            _cache_size -= len(old)


def _recall(key: str):
    with _lock:
        item = _cache.get(key)
        if item:
            _cache.move_to_end(key)
        return item


class NarrateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS)


def _request(config: Config, text: str) -> tuple[bytes, str]:
    headers = {"Accept": "audio/*, application/json"}
    if config.api_key:
        headers[config.api_key_header] = config.api_key if config.api_key_header.lower() != "authorization" else f"Bearer {config.api_key}"
    payload = {**config.extra, config.text_field: text}
    kwargs: dict = {"headers": headers}
    if config.send_as == "json":
        kwargs["json"] = payload
    elif config.send_as == "form":
        kwargs["data"] = {k: str(v) for k, v in payload.items()}
    else:
        kwargs["params"] = {k: str(v) for k, v in payload.items()}
    url = config.base_url + config.path
    with httpx.Client(timeout=config.timeout, follow_redirects=False) as client:
        response = client.request(config.method, url, **kwargs)
        response.raise_for_status()
        content_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
        if config.response_mode == "audio":
            return response.content, content_type
        body = response.json()
        node = body
        for part in config.audio_field.split("."):
            node = node.get(part) if isinstance(node, dict) else None
        if not isinstance(node, str) or not node:
            raise ValueError("Respons VoiceStudio tidak memuat bidang audio yang dikonfigurasi")
        if config.response_mode == "json_base64":
            if "," in node and node.startswith("data:"):
                head, node = node.split(",", 1)
                content_type = head[5:].split(";")[0] or content_type
            return base64.b64decode(node, validate=False), content_type
        follow = urlparse(node if "://" in node else config.base_url + "/" + node.lstrip("/"))
        if not follow.hostname or not _is_local_host(follow.hostname):
            raise ValueError("Tautan audio VoiceStudio bukan alamat lokal")
        audio = client.get(follow.geturl(), headers=headers)
        audio.raise_for_status()
        return audio.content, audio.headers.get("content-type", "").split(";")[0].strip().lower()


def _sniff(audio: bytes) -> str | None:
    if audio[:4] == b"RIFF" and audio[8:12] == b"WAVE":
        return "audio/wav"
    if audio[:3] == b"ID3" or audio[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"):
        return "audio/mpeg"
    if audio[:4] == b"OggS":
        return "audio/ogg"
    if audio[:4] == b"fLaC":
        return "audio/flac"
    return None


@router.get("/status")
def status() -> dict:
    config = Config()
    return {
        "available": config.enabled,
        "engine": "VoiceStudio (lokal)" if config.enabled else None,
        "detail": None if config.enabled else config.problem,
        "fallback": "Suara browser (Web Speech API) dipakai bila VoiceStudio tidak tersedia.",
    }


@router.post("/narrate")
def narrate(request: NarrateRequest) -> Response:
    config = Config()
    if not config.enabled:
        raise HTTPException(status_code=503, detail="VoiceStudio belum dikonfigurasi")
    text = _clean(request.text)
    if config.normalize:
        text = normalize(text)
    if not text:
        raise HTTPException(status_code=422, detail="Teks narasi kosong")
    key = hashlib.sha256(f"{config.base_url}{config.path}|{json.dumps(config.extra, sort_keys=True)}|{text}".encode()).hexdigest()
    cached = _recall(key)
    if cached:
        return Response(cached[0], media_type=cached[1], headers={"Cache-Control": "no-store", "X-Narration-Cache": "hit"})
    if not _slots.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="VoiceStudio sedang memproses narasi lain; coba lagi sebentar")
    try:
        audio, content_type = _request(config, text)
    except (httpx.HTTPError, ValueError, json.JSONDecodeError):
        raise HTTPException(status_code=503, detail="VoiceStudio tidak dapat dijangkau atau membalas format tak dikenal") from None
    finally:
        _slots.release()
    if not audio or len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=503, detail="Audio VoiceStudio kosong atau terlalu besar")
    detected = _sniff(audio)
    media_type = detected or (content_type if content_type in AUDIO_TYPES else None)
    if media_type is None:
        raise HTTPException(status_code=503, detail="Respons VoiceStudio bukan berkas audio")
    _remember(key, audio, media_type)
    return Response(audio, media_type=media_type, headers={"Cache-Control": "no-store", "X-Narration-Cache": "miss"})
