"""Tests de la capa HTTP y de las validaciones. No necesitan una tele: usan una falsa.

    python3 -m unittest discover -s tests -v
"""
import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402


class FakeTV:
    host = "192.168.1.50"
    state = "connected"
    ime = None
    events = []

    def __init__(self):
        self.keys = []

    def info(self):
        return {"name": "Fake TV", "power": "on", "volume": 10, "muted": False}

    def key(self, name, long=False):
        if name not in server.KEYS:
            raise ValueError("Tecla desconocida")
        self.keys.append(name)
        return {"ok": True}

    def connect(self, host=None):
        return {"ok": True, "message": server.tv_address(host)}

    def __getattr__(self, name):  # el resto de las acciones no se ejercita acá
        return lambda *a, **k: {"ok": True}


class HttpCase(unittest.TestCase):
    settings = {}

    def setUp(self):
        self.tv = FakeTV()
        self.limiter = server.Limiter(limit=3, window=60)
        handler = server.make_handler(server.Settings(**self.settings), self.tv, self.limiter)
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()

    def call(self, path, body=None, headers=None, csrf=True):
        h = {"Host": "localhost"}
        if body is not None and csrf:
            h["X-TV-Remote"] = "1"
        h.update(headers or {})
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)


class OpenLocalTests(HttpCase):
    def test_serves_page_with_security_headers(self):
        status, body, headers = self.call("/")
        self.assertEqual(status, 200)
        self.assertIn(b"TV Remote", body)
        self.assertIn("frame-ancestors 'self'", headers["Content-Security-Policy"])
        self.assertIn("manifest-src 'self'", headers["Content-Security-Policy"])
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertIn("microphone=(self)", headers["Permissions-Policy"])  # voz: solo esta página
        self.assertIn("camera=()", headers["Permissions-Policy"])
        self.assertNotIn("Python", headers.get("Server", ""))

    def test_status(self):
        status, body, _ = self.call("/api/status")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["volume"], 10)

    def test_rejects_unknown_host_header(self):
        """DNS rebinding: un dominio ajeno que resuelve a 127.0.0.1 no puede usar la API."""
        self.assertEqual(self.call("/api/status", headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(self.call("/", headers={"Host": "evil.example"})[0], 403)

    def test_post_requires_custom_header(self):
        self.assertEqual(self.call("/api/key", {"key": "up"}, csrf=False)[0], 403)
        self.assertEqual(self.tv.keys, [])

    def test_post_rejects_cross_origin(self):
        self.assertEqual(self.call("/api/key", {"key": "up"}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.call("/api/key", {"key": "up"}, {"Origin": "http://localhost"})[0], 200)

    def test_messages_follow_the_requested_language(self):
        es = json.loads(self.call("/api/connect", {"host": "8.8.8.8"})[1])["error"]
        en = json.loads(self.call("/api/connect", {"host": "8.8.8.8"}, {"X-Lang": "en"})[1])["error"]
        self.assertIn("IP privada", es)
        self.assertIn("private IP", en)
        self.assertEqual(json.loads(self.call("/api/nope", headers={"X-Lang": "en-US"})[1])["error"], "not found")

    def test_key_validation(self):
        self.assertEqual(self.call("/api/key", {"key": "up"})[0], 200)
        self.assertEqual(self.call("/api/key", {"key": "; rm -rf /"})[0], 400)
        self.assertEqual(self.tv.keys, ["up"])

    def test_connect_only_private_addresses(self):
        self.assertEqual(self.call("/api/connect", {"host": "192.168.1.50"})[0], 200)
        for bad in ("8.8.8.8", "127.0.0.1", "example.com", "169.254.1.1", "192.168.1.50/../x"):
            self.assertEqual(self.call("/api/connect", {"host": bad})[0], 400, bad)

    def test_body_limits_and_bad_json(self):
        self.assertEqual(self.call("/api/key", {"key": "x" * 5000})[0], 413)
        status, _, _ = self.call("/api/key", headers={"X-TV-Remote": "1"}, body=["up"])
        self.assertEqual(status, 400)

    def test_static_whitelist(self):
        self.assertEqual(self.call("/static/app.js")[0], 200)
        self.assertEqual(self.call("/static/voice.js")[0], 200)
        self.assertEqual(self.call("/static/i18n.js")[0], 200)
        status, body, headers = self.call("/static/manifest.webmanifest")
        self.assertEqual((status, headers["Content-Type"]), (200, "application/manifest+json"))
        self.assertEqual(json.loads(body)["display"], "standalone")
        self.assertEqual(self.call("/static/../server.py")[0], 404)
        self.assertEqual(self.call("/server.py")[0], 404)


class TokenTests(HttpCase):
    settings = {"token": "s3cret-token-0123456789"}

    def auth(self, token):
        return {"Authorization": f"Bearer {token}"}

    def test_api_requires_token(self):
        self.assertEqual(self.call("/api/status")[0], 401)
        self.assertEqual(self.call("/api/status", headers=self.auth("nope"))[0], 401)
        self.assertEqual(self.call("/api/status", headers=self.auth(self.settings["token"]))[0], 200)
        self.assertEqual(self.call("/api/key", {"key": "up"})[0], 401)

    def test_page_is_public_but_has_no_secrets(self):
        status, body, _ = self.call("/")
        self.assertEqual(status, 200)
        self.assertNotIn(self.settings["token"].encode(), body)

    def test_bruteforce_is_blocked(self):
        for _ in range(3):
            self.assertEqual(self.call("/api/status", headers=self.auth("guess"))[0], 401)
        self.assertEqual(self.call("/api/status", headers=self.auth("guess"))[0], 429)
        # bloqueada la IP, ni la contraseña correcta pasa hasta que venza la ventana
        self.assertEqual(self.call("/api/status", headers=self.auth(self.settings["token"]))[0], 429)


class TailscaleTests(HttpCase):
    settings = {"tailscale_users": ["me@example.com"], "base_path": "/tv-remote"}

    def test_only_listed_users(self):
        self.assertEqual(self.call("/api/status")[0], 403)
        self.assertEqual(self.call("/api/status", headers={"Tailscale-User-Login": "other@example.com"})[0], 403)
        self.assertEqual(self.call("/api/status", headers={"Tailscale-User-Login": "Me@Example.com"})[0], 200)

    def test_base_path_is_stripped(self):
        self.assertEqual(self.call("/tv-remote/")[0], 200)
        self.assertEqual(self.call("/tv-remote/static/style.css")[0], 200)
        self.assertEqual(self.call("/tv-remote/api/status", headers={"Tailscale-User-Login": "me@example.com"})[0], 200)


class UnitTests(unittest.TestCase):
    def test_tv_address(self):
        self.assertEqual(server.tv_address(" 10.0.0.7 "), "10.0.0.7")
        for bad in ("1.1.1.1", "localhost", "0.0.0.0", "::1", ""):
            with self.assertRaises(ValueError):
                server.tv_address(bad)

    def test_frame_encoding_is_masked(self):
        frame = server.WebSocket.encode_frame(0x1, b"hola", b"\x01\x02\x03\x04")
        self.assertEqual(frame[0], 0x81)
        self.assertEqual(frame[1], 0x80 | 4)
        self.assertEqual(frame[2:6], b"\x01\x02\x03\x04")
        self.assertEqual(bytes(b ^ (i % 4 + 1) for i, b in enumerate(frame[6:])), b"hola")
        self.assertEqual(server.WebSocket.encode_frame(0x1, b"x" * 300, b"\0" * 4)[1], 0x80 | 126)

    def test_config_is_private(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "sub" / "config.json"
            server.save_config(path, {"token": "t"})
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            self.assertEqual(server.load_config(path), {"token": "t"})

    def test_youtube_link_detection(self):
        tv = server.SamsungTV(server.Settings(config_path="/nonexistent/config.json"))
        with self.assertRaises(RuntimeError):  # sin tele configurada no sale ningún pedido
            tv.youtube("https://youtu.be/dQw4w9WgXcQ")
        with self.assertRaises(ValueError):
            tv.youtube("x" * 201)

    def test_refuses_public_bind_without_auth(self):
        s = server.Settings(host="0.0.0.0")
        self.assertFalse(s.loopback)
        self.assertFalse(s.token or s.tailscale_users or s.insecure)


if __name__ == "__main__":
    unittest.main()
