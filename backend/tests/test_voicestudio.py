import base64
import os
import struct
import unittest
from unittest import mock

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

import voicestudio


def wav_bytes(samples: int = 800) -> bytes:
    data = b"\x00\x00" * samples
    header = b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 8000, 16000, 2, 16)
    return header + b"data" + struct.pack("<I", len(data)) + data


def client_with(env: dict, handler):
    app = FastAPI()
    app.include_router(voicestudio.router)
    real = httpx.Client

    def fake_client(*args, **kwargs):
        kwargs.pop("transport", None)
        return real(*args, transport=httpx.MockTransport(handler), **kwargs)

    voicestudio._cache.clear()
    voicestudio._cache_size = 0
    patches = [mock.patch.dict(os.environ, env, clear=False), mock.patch("voicestudio.httpx.Client", fake_client)]
    for patch in patches:
        patch.start()
    return TestClient(app), patches


class VoiceStudioTests(unittest.TestCase):
    def tearDown(self):
        for patch in getattr(self, "patches", []):
            patch.stop()

    def use(self, env, handler):
        client, self.patches = client_with(env, handler)
        return client

    def test_unconfigured_reports_unavailable_and_narrate_is_503(self):
        client = self.use({"VOICESTUDIO_BASE_URL": ""}, lambda r: httpx.Response(500))
        self.assertFalse(client.get("/api/tts/status").json()["available"])
        self.assertEqual(client.post("/api/tts/narrate", json={"text": "Halo"}).status_code, 503)

    def test_non_local_host_is_rejected(self):
        client = self.use({"VOICESTUDIO_BASE_URL": "http://example.com"}, lambda r: httpx.Response(200, content=wav_bytes()))
        status = client.get("/api/tts/status").json()
        self.assertFalse(status["available"])
        self.assertEqual(client.post("/api/tts/narrate", json={"text": "Halo"}).status_code, 503)

    def test_audio_response_is_proxied_with_extra_fields_and_cached(self):
        seen = []

        def handler(request):
            seen.append(request)
            return httpx.Response(200, content=wav_bytes(), headers={"content-type": "application/octet-stream"})

        client = self.use({"VOICESTUDIO_BASE_URL": "http://127.0.0.1:5002", "VOICESTUDIO_PATH": "/api/tts",
                           "VOICESTUDIO_EXTRA_JSON": '{"language":"id","speaker":"ayu"}', "VOICESTUDIO_RESPONSE": "audio"}, handler)
        first = client.post("/api/tts/narrate", json={"text": "Gunung Anak Krakatau berstatus Waspada."})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.headers["content-type"], "audio/wav")
        self.assertEqual(first.headers["x-narration-cache"], "miss")
        body = seen[0].content.decode()
        self.assertIn('"speaker":"ayu"', body.replace(" ", ""))
        self.assertIn("Anak Krakatau", body)
        self.assertEqual(seen[0].url.path, "/api/tts")
        second = client.post("/api/tts/narrate", json={"text": "Gunung Anak Krakatau berstatus Waspada."})
        self.assertEqual(second.headers["x-narration-cache"], "hit")
        self.assertEqual(len(seen), 1)

    def test_json_base64_response(self):
        payload = {"result": {"audio": "data:audio/wav;base64," + base64.b64encode(wav_bytes()).decode()}}
        client = self.use({"VOICESTUDIO_BASE_URL": "http://localhost:5002", "VOICESTUDIO_RESPONSE": "json_base64",
                           "VOICESTUDIO_AUDIO_FIELD": "result.audio"}, lambda r: httpx.Response(200, json=payload))
        response = client.post("/api/tts/narrate", json={"text": "Uji"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.content.startswith(b"RIFF"))

    def test_json_url_response_only_follows_local_links(self):
        def handler(request):
            if request.url.path == "/tts":
                return httpx.Response(200, json={"audio": "http://evil.example/a.wav"})
            return httpx.Response(200, content=wav_bytes())

        client = self.use({"VOICESTUDIO_BASE_URL": "http://localhost:5002", "VOICESTUDIO_RESPONSE": "json_url"}, handler)
        self.assertEqual(client.post("/api/tts/narrate", json={"text": "Uji"}).status_code, 503)

    def test_non_audio_and_upstream_errors_become_503(self):
        client = self.use({"VOICESTUDIO_BASE_URL": "http://localhost:5002"}, lambda r: httpx.Response(200, content=b"<html>error</html>", headers={"content-type": "text/html"}))
        self.assertEqual(client.post("/api/tts/narrate", json={"text": "Uji"}).status_code, 503)
        for patch in self.patches:
            patch.stop()
        client = self.use({"VOICESTUDIO_BASE_URL": "http://localhost:5002"}, lambda r: httpx.Response(500))
        self.assertEqual(client.post("/api/tts/narrate", json={"text": "Uji"}).status_code, 503)

    def test_input_limits(self):
        client = self.use({"VOICESTUDIO_BASE_URL": "http://localhost:5002"}, lambda r: httpx.Response(200, content=wav_bytes()))
        self.assertEqual(client.post("/api/tts/narrate", json={"text": ""}).status_code, 422)
        self.assertEqual(client.post("/api/tts/narrate", json={"text": "a" * 1501}).status_code, 422)


if __name__ == "__main__":
    unittest.main()
