#!/usr/bin/env python3
"""Control remoto web para teles Samsung (Tizen) por red. Solo stdlib."""
import argparse
import base64
import collections
import concurrent.futures as cf
import json
import os
import re
import socket
import ssl
import struct
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, urlencode

HERE = Path(__file__).resolve().parent
CONFIG = Path.home() / ".config" / "tv-remote" / "config.json"
CLIENT_NAME = "Control PC"

KEYS = {
    "up": "KEY_UP", "down": "KEY_DOWN", "left": "KEY_LEFT", "right": "KEY_RIGHT", "ok": "KEY_ENTER",
    "back": "KEY_RETURN", "home": "KEY_HOME", "exit": "KEY_EXIT", "menu": "KEY_MENU", "tools": "KEY_TOOLS",
    "vol_up": "KEY_VOLUP", "vol_down": "KEY_VOLDOWN", "mute": "KEY_MUTE",
    "power": "KEY_POWER", "input": "KEY_SOURCE", "info": "KEY_INFO", "guide": "KEY_GUIDE",
    "ch_up": "KEY_CHUP", "ch_down": "KEY_CHDOWN",
    "play": "KEY_PLAY", "pause": "KEY_PAUSE", "stop": "KEY_STOP", "rewind": "KEY_REWIND", "ff": "KEY_FF",
    **{str(n): f"KEY_{n}" for n in range(10)},
}

# appIds de Samsung Tizen (se filtran por los que están instalados)
KNOWN_APPS = {
    "111299001912": "YouTube",
    "3201907018807": "Netflix",
    "3201910019365": "Prime Video",
    "3201901017640": "Disney+",
    "3201601007230": "Max",
    "3201606009684": "Spotify",
    "3201807016597": "Apple TV",
    "3201512006963": "Plex",
    "3201908019041": "Apple Music",
    "3201710015037": "Google Play Movies",
    "3202203026841": "Paramount+",
    "3201911019505": "Pluto TV",
    "3201909019175": "Mercado Play",
    "3201710015016": "Twitch",
    "3202011022131": "Star+",
    "3201812017479": "Crunchyroll",
    "3201505002690": "Kodi",
    "org.tizen.browser": "Internet",
    "3201907018784": "Facebook Watch",
    "11101200001": "Netflix (legacy)",
    "111477001142": "Universal Guide",
}


def load_config():
    try:
        return json.loads(CONFIG.read_text())
    except Exception:
        return {}


def save_config(cfg):
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.write_text(json.dumps(cfg, indent=2))
    CONFIG.chmod(0o600)


def local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    finally:
        s.close()


def http_json(url, method="GET", timeout=3):
    req = urllib.request.Request(url, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read()
        return json.loads(body) if body else {}


class WebSocket:
    """Cliente WebSocket mínimo (texto, sin fragmentación) sobre TLS sin verificar: la tele usa certificado propio."""

    def __init__(self, host, port, path, timeout=10):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        raw = socket.create_connection((host, port), timeout=timeout)
        self.sock = ctx.wrap_socket(raw, server_hostname=host)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((
            f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        resp = b""
        while b"\r\n\r\n" not in resp:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise ConnectionError("La tele cerró la conexión en el handshake")
            resp += chunk
        head, self.buf = resp.split(b"\r\n\r\n", 1)
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise ConnectionError(head.split(b"\r\n")[0].decode(errors="replace"))
        self.sock.settimeout(None)
        self.wlock = threading.Lock()

    def _frame(self, opcode, data):
        hdr = bytearray([0x80 | opcode])
        n = len(data)
        if n < 126:
            hdr.append(0x80 | n)
        elif n < 65536:
            hdr += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            hdr += bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        with self.wlock:
            self.sock.sendall(bytes(hdr) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def send(self, obj):
        self._frame(0x1, json.dumps(obj).encode())

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError("conexión cerrada")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self):
        parts = b""
        while True:
            b1, b2 = self._read(2)
            op, n = b1 & 0x0F, b2 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            mask = self._read(4) if b2 & 0x80 else None
            data = self._read(n)
            if mask:
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
            if op == 0x8:
                raise ConnectionError("la tele cerró la conexión")
            if op == 0x9:
                self._frame(0xA, data)
                continue
            if op == 0xA:
                continue
            parts += data
            if b1 & 0x80:
                return json.loads(parts.decode(errors="replace"))

    def close(self):
        try:
            self._frame(0x8, b"")
            self.sock.close()
        except Exception:
            pass


class SamsungTV:
    def __init__(self):
        cfg = load_config()
        self.host = cfg.get("host")
        self.token = cfg.get("token")
        self.mac = cfg.get("mac")
        self.ws = None
        self.state = "none"  # none | connecting | connected | denied | offline
        self.lock = threading.Lock()
        self.waiters = {}
        self.playing = False
        self.events = collections.deque(maxlen=30)  # últimos eventos de la tele, para depurar
        self.ime = None  # None = sin campo de texto activo; str = contenido actual

    # --- conexión ---
    def connect(self, host=None, wait=30):
        with self.lock:
            if host and host != self.host:
                self.host, self.token = host.strip(), None
            if not self.host:
                raise RuntimeError("Falta la IP de la tele")
            self._close()
            try:
                info = http_json(f"http://{self.host}:8001/api/v2/")["device"]
                self.mac = info.get("wifiMac") or self.mac
            except Exception:
                pass
            name = base64.b64encode(CLIENT_NAME.encode()).decode()
            path = f"/api/v2/channels/samsung.remote.control?name={quote(name)}"
            if self.token:
                path += f"&token={self.token}"
            self.state = "connecting"
            try:
                ws = WebSocket(self.host, 8002, path)
            except OSError as e:
                self.state = "offline"
                return {"ok": False, "message": f"No pude abrir la conexión: {e}"}
            # La primera vez la tele muestra "Permitir"; esperamos la respuesta.
            ws.sock.settimeout(wait)
            try:
                msg = ws.recv()
            except Exception:
                ws.close()
                self.state = "offline"
                return {"ok": False, "message": "La tele no respondió (¿aceptaste el permiso?)"}
            ws.sock.settimeout(None)
            event = msg.get("event")
            if event != "ms.channel.connect":
                ws.close()
                self.state = "denied" if event == "ms.channel.unauthorized" else "offline"
                return {"ok": False, "message": "La tele rechazó la conexión. Revisá Ajustes → General → "
                                                "Administrador de dispositivos externos → Administrador de conexión."}
            self.token = msg.get("data", {}).get("token") or self.token
            self.ws = ws
            self.state = "connected"
            save_config({"host": self.host, "token": self.token, "mac": self.mac})
            threading.Thread(target=self._reader, args=(ws,), daemon=True).start()
            return {"ok": True, "message": f"Conectado a {self.host}"}

    def _reader(self, ws):
        try:
            while True:
                msg = ws.recv()
                ev = msg.get("event")
                self.events.append({"t": round(time.time(), 1), "event": ev, "data": str(msg.get("data"))[:200]})
                # La tele avisa cuándo hay un campo de texto activo y qué contiene.
                if ev == "ms.remote.imeStart":
                    self.ime = ""
                elif ev == "ms.remote.imeUpdate":
                    try:
                        self.ime = base64.b64decode(msg.get("data", "")).decode(errors="replace")
                    except Exception:
                        pass
                elif ev in ("ms.remote.imeEnd", "ms.remote.imeDone"):
                    self.ime = None
                if ev in self.waiters:
                    self.waiters.pop(ev).set_result(msg)
        except Exception:
            if self.ws is ws:
                self.ws = None
                self.state = "offline"

    def _close(self):
        if self.ws:
            self.ws.close()
        self.ws = None

    def disconnect(self):
        with self.lock:
            self._close()
            self.state = "none"
        return {"ok": True}

    def _send(self, obj):
        for attempt in (1, 2):
            if not self.ws and self.host and self.token:
                self.connect(wait=5)
            if not self.ws:
                raise RuntimeError("La tele no está conectada")
            try:
                self.ws.send(obj)
                return
            except OSError:
                self.ws = None
                if attempt == 2:
                    raise

    # --- comandos ---
    def _remote(self, cmd, data, kind="SendRemoteKey"):
        self._send({"method": "ms.remote.control", "params": {
            "Cmd": cmd, "DataOfCmd": data, "Option": "false", "TypeOfRemote": kind}})

    def key(self, name, long=False):
        if name == "play_pause":
            self.playing = not self.playing
            name = "play" if self.playing else "pause"
        if name == "power" and not self.reachable():
            return self.wake()
        code = KEYS.get(name) or (name if str(name).startswith("KEY_") else None)
        if not code:
            raise ValueError(f"Tecla desconocida: {name}")
        if long:
            self._remote("Press", code)
            time.sleep(1.2)
            self._remote("Release", code)
        else:
            self._remote("Click", code)
        return {"ok": True}

    def text(self, text):
        self._remote(base64.b64encode(text.encode()).decode(), "base64", "SendInputString")
        self._remote("", "", "SendInputEnd")
        return {"ok": True}

    def reachable(self):
        try:
            return http_json(f"http://{self.host}:8001/api/v2/", timeout=1.5)["device"].get("PowerState") == "on"
        except Exception:
            return False

    def wake(self):
        if not self.mac:
            raise RuntimeError("No conozco la MAC de la tele para encenderla")
        mac = bytes.fromhex(self.mac.replace(":", ""))
        packet = b"\xff" * 6 + mac * 16
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            bcast = ".".join(local_ip().split(".")[:3]) + ".255"
            for _ in range(3):
                for target in (bcast, "255.255.255.255"):
                    s.sendto(packet, (target, 9))
        return {"ok": True, "message": "Mandé Wake-on-LAN. Requiere 'Encender con dispositivo móvil' activado en la tele."}

    def info(self):
        try:
            d = http_json(f"http://{self.host}:8001/api/v2/", timeout=2)["device"]
        except Exception:
            return {"power": "off"}
        return {"name": d.get("name"), "model": d.get("modelName"), "power": d.get("PowerState", "on")}

    def apps(self):
        found = {}
        # 1) La tele puede listar sus apps instaladas por el canal (no todas las versiones lo hacen).
        try:
            fut = cf.Future()
            self.waiters["ed.installedApp.get"] = fut
            self._send({"method": "ms.channel.emit", "params": {"event": "ed.installedApp.get", "to": "host"}})
            for a in fut.result(timeout=4).get("data", {}).get("data", []):
                found[a["appId"]] = a.get("name") or a["appId"]
        except Exception:
            self.waiters.pop("ed.installedApp.get", None)

        # 2) Sumamos las conocidas que respondan como instaladas.
        def probe(app_id):
            try:
                http_json(f"http://{self.host}:8001/api/v2/applications/{app_id}", timeout=3)
                return app_id
            except Exception:
                return None

        with cf.ThreadPoolExecutor(16) as ex:
            for app_id in ex.map(probe, [a for a in KNOWN_APPS if a not in found]):
                if app_id:
                    found[app_id] = KNOWN_APPS[app_id]
        apps = [{"id": k, "name": KNOWN_APPS.get(k, v)} for k, v in found.items()]
        apps.sort(key=lambda a: (a["id"] not in KNOWN_APPS, a["name"].lower()))
        return apps

    def launch(self, app_id):
        if not app_id.replace(".", "").isalnum():
            raise ValueError("appId inválido")
        try:
            http_json(f"http://{self.host}:8001/api/v2/applications/{app_id}", method="POST", timeout=4)
        except Exception:
            self._send({"method": "ms.channel.emit", "params": {
                "event": "ed.apps.launch", "to": "host",
                "data": {"appId": app_id, "action_type": "DEEP_LINK"}}})
        return {"ok": True}


    def youtube(self, query):
        """Abre YouTube con una búsqueda, o reproduce un video si es un link (DIAL, puerto 8080)."""
        query = query.strip()
        if not query:
            raise ValueError("Falta la búsqueda")
        m = re.search(r"(?:youtu\.be/|[?&]v=|/shorts/|/live/)([\w-]{11})", query)
        params = {"v": m.group(1)} if m else {"launch": "voice", "va": "search", "vq": query}
        req = urllib.request.Request(
            f"http://{self.host}:8080/ws/apps/YouTube", data=urlencode(params).encode(), method="POST",
            # Sin Origin la tele responde 403.
            headers={"Content-Type": "text/plain; charset=utf-8", "Origin": "https://www.youtube.com"})
        with urllib.request.urlopen(req, timeout=8):
            pass
        return {"ok": True, "mode": "video" if m else "search"}

def discover():
    """Busca teles Samsung en la /24 local (API REST en el puerto 8001)."""
    base = ".".join(local_ip().split(".")[:3])

    def probe(host):
        try:
            d = http_json(f"http://{host}:8001/api/v2/", timeout=1.2)["device"]
            return {"host": host, "name": d.get("name"), "model": d.get("modelName")}
        except Exception:
            return None

    with cf.ThreadPoolExecutor(128) as ex:
        return [r for r in ex.map(probe, [f"{base}.{i}" for i in range(1, 255)]) if r]


tv = SamsungTV()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def do_GET(self):
        try:
            if self.path in ("/", "/index.html"):
                body = (HERE / "index.html").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            elif self.path == "/api/status":
                data = {"host": tv.host, "state": tv.state, "ime": tv.ime}
                if tv.host:
                    data.update(tv.info())
                self._json(data)
            elif self.path == "/api/events":
                self._json(list(tv.events))
            elif self.path == "/api/apps":
                self._json(tv.apps())
            else:
                self._json({"error": "not found"}, 404)
        except Exception as e:
            self._json({"error": str(e)}, 500)

    def do_POST(self):
        # Header custom: un sitio ajeno no puede mandarlo sin preflight CORS (que no respondemos).
        if self.headers.get("X-TV-Remote") != "1":
            return self._json({"error": "forbidden"}, 403)
        try:
            b = self._body()
            routes = {
                "/api/connect": lambda: tv.connect(b.get("host")),
                "/api/disconnect": tv.disconnect,
                "/api/discover": discover,
                "/api/key": lambda: tv.key(b["key"], b.get("long", False)),
                "/api/text": lambda: tv.text(b["text"]),
                "/api/launch": lambda: tv.launch(b["id"]),
                "/api/youtube": lambda: tv.youtube(b["query"]),
                "/api/wake": tv.wake,
            }
            if self.path not in routes:
                return self._json({"error": "not found"}, 404)
            self._json(routes[self.path]())
        except Exception as e:
            self._json({"error": str(e)}, 500)


def main():
    ap = argparse.ArgumentParser(description="Control remoto web para teles Samsung")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--host", default="127.0.0.1",
                    help="0.0.0.0 para usarlo desde el celular (cualquiera en la LAN podrá controlar la tele)")
    args = ap.parse_args()
    if tv.host and tv.token:
        print(f"Reconectando a {tv.host}...", tv.connect(wait=5)["message"])
    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Control remoto en http://localhost:{args.port}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
