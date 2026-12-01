#!/usr/bin/env python3
"""tv-remote: control remoto web para teles Samsung (Tizen) por red local.

Solo stdlib. Ver docs/IMPLEMENTATION.md y docs/SECURITY.md.
"""
import argparse
import base64
import collections
import concurrent.futures as cf
import hashlib
import hmac
import ipaddress
import json
import os
import re
import socket
import ssl
import struct
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, urlencode

__version__ = "1.3.0"
HERE = Path(__file__).resolve().parent
STATIC_DIR = HERE / "static"
STATIC = {
    "style.css": "text/css; charset=utf-8",
    "app.js": "text/javascript; charset=utf-8",
    "voice.js": "text/javascript; charset=utf-8",
    "i18n.js": "text/javascript; charset=utf-8",
    "favicon.svg": "image/svg+xml",
    "manifest.webmanifest": "application/manifest+json",
}
MAX_BODY = 4096

KEYS = {
    "up": "KEY_UP", "down": "KEY_DOWN", "left": "KEY_LEFT", "right": "KEY_RIGHT", "ok": "KEY_ENTER",
    "back": "KEY_RETURN", "home": "KEY_HOME", "exit": "KEY_EXIT", "menu": "KEY_MENU", "tools": "KEY_TOOLS",
    "vol_up": "KEY_VOLUP", "vol_down": "KEY_VOLDOWN", "mute": "KEY_MUTE",
    "power": "KEY_POWER", "input": "KEY_SOURCE", "info": "KEY_INFO", "guide": "KEY_GUIDE",
    "ch_up": "KEY_CHUP", "ch_down": "KEY_CHDOWN",
    "play": "KEY_PLAY", "pause": "KEY_PAUSE", "stop": "KEY_STOP", "rewind": "KEY_REWIND", "ff": "KEY_FF",
    **{str(n): f"KEY_{n}" for n in range(10)},
}

# appIds de Samsung Tizen (se muestran solo los instalados)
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
    "3202203026841": "Paramount+",
    "3201911019505": "Pluto TV",
    "3201909019175": "Mercado Play",
    "3201710015016": "Twitch",
    "3202011022131": "Star+",
    "3201812017479": "Crunchyroll",
    "3201505002690": "Kodi",
    "org.tizen.browser": "Internet",
}


# Mensajes para el cliente, en español e inglés. La interfaz manda X-Lang con cada pedido.
MESSAGES = {
    "ip_format": ("Escribí la IP de la tele (ej. 192.168.1.50)", "Enter the TV's IP address (e.g. 192.168.1.50)"),
    "ip_private": ("La tele tiene que ser una IP privada de tu red", "The TV must be a private IP address on your network"),
    "ip_missing": ("Falta la IP de la tele", "The TV's IP address is missing"),
    "tv_unreachable": ("No pude abrir la conexión. ¿La tele está encendida y en la misma red?",
                       "Could not open the connection. Is the TV on and on the same network?"),
    "cert_changed": ("El certificado de la tele cambió desde la última vez. Si la reseteaste o actualizaste, tocá Olvidar y volvé a conectar.",
                     "The TV certificate changed since last time. If you reset or updated it, press Forget and connect again."),
    "tv_silent": ("La tele no respondió. ¿Aceptaste el permiso en pantalla?", "The TV did not respond. Did you accept the prompt on screen?"),
    "tv_timeout": ("El aviso de la tele venció sin aceptarse. Tocá Conectar de nuevo y elegí Permitir con el control físico.",
                   "The TV prompt expired without being accepted. Press Connect again and choose Allow with the physical remote."),
    "tv_denied": ("La tele rechazó la conexión. Habilitá este control en Ajustes → General → Administrador de dispositivos externos.",
                  "The TV rejected the connection. Enable this remote under Settings → General → External Device Manager."),
    "connected": ("Conectado a {host}", "Connected to {host}"),
    "not_connected": ("La tele no está conectada", "The TV is not connected"),
    "link_lost": ("Se cortó la conexión con la tele", "The connection to the TV was lost"),
    "bad_key": ("Tecla desconocida: {key}", "Unknown key: {key}"),
    "bad_text": ("El texto tiene que tener entre 1 y 500 caracteres", "The text must be between 1 and 500 characters"),
    "no_mac": ("No conozco la MAC de la tele: conectala una vez estando encendida", "The TV's MAC address is unknown: connect once while it is on"),
    "wol_sent": ("Mandé Wake-on-LAN. Necesita 'Encender con dispositivo móvil' activo en la tele.",
                 "Wake-on-LAN sent. It needs 'Power On with Mobile' enabled on the TV."),
    "bad_volume": ("El volumen va de 0 a 100", "Volume goes from 0 to 100"),
    "volume_refused": ("La tele no aceptó el cambio de volumen", "The TV did not accept the volume change"),
    "bad_app": ("appId inválido", "Invalid appId"),
    "bad_query": ("La búsqueda tiene que tener entre 1 y 200 caracteres", "The search must be between 1 and 200 characters"),
    "youtube_refused": ("La tele no aceptó abrir YouTube", "The TV did not accept opening YouTube"),
    "bad_subnet": ("La subred tiene que ser privada y de hasta 1024 direcciones", "The subnet must be private and have at most 1024 addresses"),
    "host_denied": ("host no permitido", "host not allowed"),
    "user_denied": ("tu usuario de Tailscale no está autorizado", "your Tailscale user is not authorized"),
    "too_many": ("demasiados intentos, esperá un minuto", "too many attempts, wait a minute"),
    "bad_token": ("falta la contraseña o es incorrecta", "the password is missing or wrong"),
    "origin_denied": ("origen no permitido", "origin not allowed"),
    "internal": ("error interno", "internal error"),
    "not_found": ("no encontrado", "not found"),
    "forbidden": ("prohibido", "forbidden"),
    "bad_length": ("Content-Length inválido", "invalid Content-Length"),
    "too_large": ("pedido demasiado grande", "request too large"),
    "bad_json": ("JSON inválido", "invalid JSON"),
}
_LANG = threading.local()


def tr(code, **kw):
    """Texto del mensaje en el idioma del pedido en curso (español por defecto)."""
    es, en = MESSAGES[code]
    return (en if getattr(_LANG, "value", "es") == "en" else es).format(**kw)


def log(level, msg):
    print(f"{time.strftime('%Y-%m-%dT%H:%M:%S')} {level} {msg}", file=sys.stderr, flush=True)


def env(name, default=None):
    return os.environ.get(f"TV_REMOTE_{name}", default)


def csv(value):
    return [v.strip() for v in (value or "").split(",") if v.strip()]


class Settings:
    def __init__(self, **kw):
        self.host = kw.get("host", "127.0.0.1")
        self.port = int(kw.get("port", 8765))
        self.token = kw.get("token") or None
        self.allowed_hosts = {h.lower() for h in kw.get("allowed_hosts", [])} | {"localhost", "127.0.0.1", "::1"}
        self.tailscale_users = {u.lower() for u in kw.get("tailscale_users", [])}
        self.base_path = (kw.get("base_path") or "").rstrip("/")
        self.subnet = kw.get("subnet") or None
        self.client_name = kw.get("client_name") or "TV Remote"
        self.config_path = Path(kw.get("config_path") or Path.home() / ".config" / "tv-remote" / "config.json")
        self.insecure = bool(kw.get("insecure"))

    @property
    def loopback(self):
        return self.host in ("127.0.0.1", "localhost", "::1")


def load_config(path):
    try:
        return json.loads(Path(path).read_text())
    except Exception:
        return {}


def save_config(path, cfg):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(cfg, indent=2))
    tmp.chmod(0o600)  # guarda el token de la tele
    tmp.replace(path)


def local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    finally:
        s.close()


def tv_address(host):
    """Solo IPs privadas: el server nunca debe usarse para llegar a hosts arbitrarios (SSRF)."""
    try:
        ip = ipaddress.ip_address(str(host).strip())
    except ValueError:
        raise ValueError(tr("ip_format"))
    if ip.version != 4 or not ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_unspecified:
        raise ValueError(tr("ip_private"))
    return str(ip)


def http_json(url, method="GET", timeout=3):
    req = urllib.request.Request(url, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read(1_000_000)
        return json.loads(body) if body else {}


class WebSocket:
    """Cliente WebSocket mínimo sobre TLS. La tele usa un certificado autofirmado: no se valida contra
    una CA, pero se expone su huella para fijarla en la primera conexión (trust on first use)."""

    def __init__(self, host, port, path, timeout=10):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        raw = socket.create_connection((host, port), timeout=timeout)
        self.sock = ctx.wrap_socket(raw, server_hostname=host)
        self.fingerprint = hashlib.sha256(self.sock.getpeercert(binary_form=True)).hexdigest()
        self.wlock = threading.Lock()
        self.buf = b""
        self._path, self._host, self._port = path, host, port

    def handshake(self):
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((
            f"GET {self._path} HTTP/1.1\r\nHost: {self._host}:{self._port}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        resp = b""
        while b"\r\n\r\n" not in resp:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise ConnectionError("La tele cerró la conexión en el handshake")
            resp += chunk
        head, self.buf = resp.split(b"\r\n\r\n", 1)
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise ConnectionError(head.split(b"\r\n")[0].decode(errors="replace"))

    @staticmethod
    def encode_frame(opcode, data, mask):
        hdr = bytearray([0x80 | opcode])
        n = len(data)
        if n < 126:
            hdr.append(0x80 | n)
        elif n < 65536:
            hdr += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            hdr += bytes([0x80 | 127]) + struct.pack(">Q", n)
        return bytes(hdr) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data))

    def _frame(self, opcode, data):
        with self.wlock:
            self.sock.sendall(self.encode_frame(opcode, data, os.urandom(4)))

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
            if n > 4_000_000:
                raise ConnectionError("frame demasiado grande")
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
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


class SamsungTV:
    def __init__(self, settings):
        self.settings = settings
        cfg = load_config(settings.config_path)
        self.host = cfg.get("host")
        self.token = cfg.get("token")
        self.mac = cfg.get("mac")
        self.pin = cfg.get("cert_sha256")
        self.ws = None
        self.state = "none"  # none | connecting | connected | denied | offline | cert_changed
        self.lock = threading.Lock()
        self.waiters = {}
        self.playing = False
        self.ime = None  # None = sin campo de texto activo; str = contenido actual
        self.events = collections.deque(maxlen=30)
        self._info = (0, {})
        self._installed = None  # appIds conocidos que la tele tiene instalados

    def _save(self):
        save_config(self.settings.config_path,
                    {"host": self.host, "token": self.token, "mac": self.mac, "cert_sha256": self.pin})

    # --- conexión ---
    def connect(self, host=None, wait=30):
        with self.lock:
            if host:
                host = tv_address(host)
                if host != self.host:
                    self.host, self.token, self.pin, self.mac = host, None, None, None
                    self._installed = None
            if not self.host:
                raise ValueError(tr("ip_missing"))
            self._close()
            try:
                self.mac = http_json(f"http://{self.host}:8001/api/v2/")["device"].get("wifiMac") or self.mac
            except Exception:
                pass
            name = base64.b64encode(self.settings.client_name.encode()).decode()
            path = f"/api/v2/channels/samsung.remote.control?name={quote(name)}"
            if self.token:
                path += f"&token={quote(str(self.token))}"
            self.state = "connecting"
            try:
                ws = WebSocket(self.host, 8002, path)
            except OSError:
                self.state = "offline"
                return {"ok": False, "message": tr("tv_unreachable")}
            if self.pin and not hmac.compare_digest(self.pin, ws.fingerprint):
                ws.close()
                self.state = "cert_changed"
                log("WARN", f"certificado de {self.host} cambió: esperado {self.pin[:16]}…, recibido {ws.fingerprint[:16]}…")
                return {"ok": False, "message": tr("cert_changed")}
            try:
                ws.handshake()
                # La primera vez la tele muestra "Permitir"; esperamos la respuesta.
                ws.sock.settimeout(wait)
                msg = ws.recv()
            except Exception:
                ws.close()
                self.state = "offline"
                return {"ok": False, "message": tr("tv_silent")}
            ws.sock.settimeout(None)
            event = msg.get("event")
            if event != "ms.channel.connect":
                ws.close()
                log("INFO", f"la tele {self.host} respondió {str(event)[:60]!r} al conectar")
                if event == "ms.channel.timeOut":
                    self.state = "offline"
                    return {"ok": False, "message": tr("tv_timeout")}
                self.state = "denied" if event == "ms.channel.unauthorized" else "offline"
                self.token = None  # un token viejo o de otro equipo no sirve: la próxima vez se pide permiso
                return {"ok": False, "message": tr("tv_denied")}
            self.token = msg.get("data", {}).get("token") or self.token
            self.pin = self.pin or ws.fingerprint
            self.ws, self.state = ws, "connected"
            self._save()
            threading.Thread(target=self._reader, args=(ws,), daemon=True).start()
            return {"ok": True, "message": tr("connected", host=self.host)}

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
                self.ws, self.state, self.ime = None, "offline", None

    def _close(self):
        if self.ws:
            self.ws.close()
        self.ws = None

    def disconnect(self):
        with self.lock:
            self._close()
            self.state = "none"
        return {"ok": True}

    def forget(self):
        """Olvida la tele: borra IP, token y huella del certificado."""
        with self.lock:
            self._close()
            self.host = self.token = self.mac = self.pin = None
            self.state = "none"
            self._save()
        return {"ok": True}

    def _send(self, obj):
        for attempt in (1, 2):
            if not self.ws and self.host and self.token:
                self.connect(wait=5)
            if not self.ws:
                raise RuntimeError(tr("not_connected"))
            try:
                self.ws.send(obj)
                return
            except OSError:
                self.ws = None
                if attempt == 2:
                    raise RuntimeError(tr("link_lost"))

    # --- comandos ---
    def _remote(self, cmd, data, kind="SendRemoteKey"):
        self._send({"method": "ms.remote.control", "params": {
            "Cmd": cmd, "DataOfCmd": data, "Option": "false", "TypeOfRemote": kind}})

    def key(self, name, long=False):
        name = str(name)
        if name == "play_pause":
            self.playing = not self.playing
            name = "play" if self.playing else "pause"
        if name == "power" and not self.reachable():
            return self.wake()
        code = KEYS.get(name) or (name if re.fullmatch(r"KEY_[A-Z0-9_]{1,24}", name) else None)
        if not code:
            raise ValueError(tr("bad_key", key=name[:30]))
        if long:
            self._remote("Press", code)
            time.sleep(1.2)
            self._remote("Release", code)
        else:
            self._remote("Click", code)
        self._info = (0, {})
        return {"ok": True}

    def text(self, text):
        text = str(text)
        if not text or len(text) > 500:
            raise ValueError(tr("bad_text"))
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
            raise RuntimeError(tr("no_mac"))
        packet = b"\xff" * 6 + bytes.fromhex(self.mac.replace(":", "").replace("-", "")) * 16
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            targets = {"255.255.255.255", ".".join(self.host.split(".")[:3]) + ".255"}
            for _ in range(3):
                for target in targets:
                    try:
                        s.sendto(packet, (target, 9))
                    except OSError:
                        pass
        return {"ok": True, "message": tr("wol_sent")}

    def _soap(self, action, args=""):
        ns = "urn:schemas-upnp-org:service:RenderingControl:1"
        body = (f'<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
                f's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:{action} xmlns:u="{ns}">'
                f"<InstanceID>0</InstanceID><Channel>Master</Channel>{args}</u:{action}></s:Body></s:Envelope>")
        req = urllib.request.Request(
            f"http://{self.host}:9197/upnp/control/RenderingControl1", data=body.encode(), method="POST",
            headers={"Content-Type": 'text/xml; charset="utf-8"', "SOAPACTION": f'"{ns}#{action}"'})
        with urllib.request.urlopen(req, timeout=2) as r:
            return r.read(100_000).decode(errors="replace")

    def set_volume(self, level):
        try:
            level = int(level)
        except (TypeError, ValueError):
            raise ValueError(tr("bad_volume"))
        if not 0 <= level <= 100:
            raise ValueError(tr("bad_volume"))
        if not self.host:
            raise RuntimeError(tr("not_connected"))
        try:
            self._soap("SetVolume", f"<DesiredVolume>{level}</DesiredVolume>")
        except OSError:
            raise RuntimeError(tr("volume_refused"))
        self._info = (0, {})
        return {"ok": True, "volume": level}

    def info(self):
        ts, cached = self._info
        if time.time() - ts < 2:
            return cached
        try:
            d = http_json(f"http://{self.host}:8001/api/v2/", timeout=2)["device"]
            data = {"name": d.get("name"), "model": d.get("modelName"), "power": d.get("PowerState", "on")}
        except Exception:
            data = {"power": "off"}
        if data["power"] == "on":
            try:
                m = re.search(r"<CurrentVolume>(\d+)", self._soap("GetVolume"))
                data["volume"] = int(m.group(1)) if m else None
                data["muted"] = "<CurrentMute>1" in self._soap("GetMute")
            except Exception:
                pass
            data["app"] = self.foreground()
        self._info = (time.time(), data)
        return data

    def _app_state(self, app_id):
        try:
            return http_json(f"http://{self.host}:8001/api/v2/applications/{app_id}", timeout=2)
        except Exception:
            return None

    def foreground(self):
        """Nombre de la app que la tele tiene en primer plano, o None (tele en vivo, HDMI, inicio)."""
        with cf.ThreadPoolExecutor(16) as ex:
            if self._installed is None:
                states = dict(zip(KNOWN_APPS, ex.map(self._app_state, KNOWN_APPS)))
                self._installed = [a for a, st in states.items() if st]
            else:
                states = dict(zip(self._installed, ex.map(self._app_state, self._installed)))
        for app_id, st in states.items():
            if st and st.get("visible"):
                return KNOWN_APPS[app_id]
        return None

    def apps(self):
        if not self.host:
            raise RuntimeError(tr("not_connected"))
        found = {}
        # 1) Algunas teles listan sus apps por el canal.
        try:
            fut = cf.Future()
            self.waiters["ed.installedApp.get"] = fut
            self._send({"method": "ms.channel.emit", "params": {"event": "ed.installedApp.get", "to": "host"}})
            for a in fut.result(timeout=2.5).get("data", {}).get("data", []):
                found[str(a["appId"])] = a.get("name") or str(a["appId"])
        except Exception:
            self.waiters.pop("ed.installedApp.get", None)

        # 2) Sumamos las conocidas que la tele reporte como instaladas.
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
        app_id = str(app_id)
        if not re.fullmatch(r"[A-Za-z0-9.]{1,64}", app_id):
            raise ValueError(tr("bad_app"))
        if not self.host:
            raise RuntimeError(tr("not_connected"))
        try:
            http_json(f"http://{self.host}:8001/api/v2/applications/{app_id}", method="POST", timeout=4)
        except Exception:
            self._send({"method": "ms.channel.emit", "params": {
                "event": "ed.apps.launch", "to": "host", "data": {"appId": app_id, "action_type": "DEEP_LINK"}}})
        return {"ok": True}

    def youtube(self, query):
        """Abre YouTube con una búsqueda, o reproduce un video si es un link (DIAL, puerto 8080)."""
        query = str(query).strip()
        if not query or len(query) > 200:
            raise ValueError(tr("bad_query"))
        if not self.host:
            raise RuntimeError(tr("not_connected"))
        m = re.search(r"(?:youtu\.be/|[?&]v=|/shorts/|/live/)([\w-]{11})", query)
        params = {"v": m.group(1)} if m else {"launch": "voice", "va": "search", "vq": query}
        req = urllib.request.Request(
            f"http://{self.host}:8080/ws/apps/YouTube", data=urlencode(params).encode(), method="POST",
            # Sin Origin la tele responde 403.
            headers={"Content-Type": "text/plain; charset=utf-8", "Origin": "https://www.youtube.com"})
        try:
            with urllib.request.urlopen(req, timeout=8):
                pass
        except OSError:
            raise RuntimeError(tr("youtube_refused"))
        return {"ok": True, "mode": "video" if m else "search"}

    def discover(self):
        """Busca teles Samsung (API REST en el puerto 8001) en la subred configurada o en la /24 local."""
        if self.settings.subnet:
            net = ipaddress.ip_network(self.settings.subnet, strict=False)
        else:
            base = self.host or local_ip()
            net = ipaddress.ip_network(".".join(base.split(".")[:3]) + ".0/24")
        if net.num_addresses > 1024 or not net.is_private:
            raise ValueError(tr("bad_subnet"))

        def probe(host):
            try:
                d = http_json(f"http://{host}:8001/api/v2/", timeout=1.2)["device"]
                return {"host": str(host), "name": d.get("name"), "model": d.get("modelName")}
            except Exception:
                return None

        with cf.ThreadPoolExecutor(128) as ex:
            return [r for r in ex.map(probe, net.hosts()) if r]


class Limiter:
    """Frena la fuerza bruta: tras `limit` fallos en `window` segundos, esa IP queda bloqueada."""

    def __init__(self, limit=8, window=60):
        self.limit, self.window = limit, window
        self.fails = collections.defaultdict(collections.deque)
        self.lock = threading.Lock()

    def blocked(self, ip):
        with self.lock:
            q = self.fails[ip]
            while q and time.time() - q[0] > self.window:
                q.popleft()
            if not q:
                self.fails.pop(ip, None)
            return len(q) >= self.limit

    def fail(self, ip):
        with self.lock:
            self.fails[ip].append(time.time())


class Denied(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status, self.message = status, message


SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; "
        "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; "
        "base-uri 'none'; form-action 'none'; frame-ancestors 'self'"),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",  # micrófono: comandos de voz
    "Cache-Control": "no-store",
}


def make_handler(settings, tv, limiter=None):
    limiter = limiter or Limiter()

    class Handler(BaseHTTPRequestHandler):
        server_version = "tv-remote"
        sys_version = ""
        timeout = 20  # corta conexiones colgadas (slowloris)

        def log_message(self, *a):
            pass

        def _send(self, status, body, ctype):
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            for k, v in SECURITY_HEADERS.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _json(self, data, status=200):
            self._send(status, json.dumps(data).encode(), "application/json")

        def _client(self):
            peer = self.client_address[0]
            fwd = self.headers.get("X-Forwarded-For")
            # Solo confiamos en el proxy si corre en esta misma máquina (tailscale serve, nginx local).
            if fwd and ipaddress.ip_address(peer).is_loopback:
                return fwd.split(",")[0].strip()[:64]
            return peer

        def _route(self):
            path = self.path.split("?", 1)[0]
            bp = settings.base_path
            if bp and (path == bp or path.startswith(bp + "/")):
                path = path[len(bp):] or "/"
            return path

        def _check_host(self):
            if "*" in settings.allowed_hosts:
                return
            host = (self.headers.get("Host") or "").strip().lower()
            host = host[1:host.index("]")] if host.startswith("[") and "]" in host else host.split(":")[0]
            if host not in settings.allowed_hosts:
                log("WARN", f"host rechazado: {host[:80]!r} desde {self._client()}")
                raise Denied(403, tr("host_denied"))

        def _check_auth(self):
            ip = self._client()
            if settings.tailscale_users:
                user = (self.headers.get("Tailscale-User-Login") or "").lower()
                if user not in settings.tailscale_users:
                    log("WARN", f"usuario de tailnet rechazado: {user[:80]!r} desde {ip}")
                    raise Denied(403, tr("user_denied"))
            if settings.token:
                if limiter.blocked(ip):
                    raise Denied(429, tr("too_many"))
                auth = self.headers.get("Authorization") or ""
                given = auth[7:] if auth.startswith("Bearer ") else ""
                if not hmac.compare_digest(given.encode(), settings.token.encode()):
                    if given:
                        limiter.fail(ip)
                        log("WARN", f"contraseña incorrecta desde {ip}")
                    raise Denied(401, tr("bad_token"))

        def _check_same_origin(self):
            origin = self.headers.get("Origin")
            if origin and origin.split("://", 1)[-1].lower() != (self.headers.get("Host") or "").lower():
                raise Denied(403, tr("origin_denied"))

        def _handle(self, fn):
            _LANG.value = "en" if (self.headers.get("X-Lang") or "").lower().startswith("en") else "es"
            try:
                self._check_host()
                fn(self._route())
            except Denied as d:
                self._json({"error": d.message}, d.status)
            except ValueError as e:
                self._json({"error": str(e)}, 400)
            except RuntimeError as e:
                self._json({"error": str(e)}, 409)
            except Exception as e:  # nunca filtramos detalles internos al cliente
                log("ERROR", f"{self.command} {self.path[:80]}: {type(e).__name__}: {e}")
                self._json({"error": tr("internal")}, 500)

        def do_GET(self):
            self._handle(self._get)

        def do_POST(self):
            self._handle(self._post)

        def _get(self, path):
            if path in ("/", "/index.html"):
                return self._send(200, (STATIC_DIR / "index.html").read_bytes(), "text/html; charset=utf-8")
            if path.startswith("/static/") and path[8:] in STATIC:
                return self._send(200, (STATIC_DIR / path[8:]).read_bytes(), STATIC[path[8:]])
            if path == "/healthz":
                return self._send(200, b"ok", "text/plain")
            if not path.startswith("/api/"):
                raise Denied(404, tr("not_found"))
            self._check_auth()
            if path == "/api/status":
                data = {"host": tv.host, "state": tv.state, "ime": tv.ime, "version": __version__,
                        "user": self.headers.get("Tailscale-User-Login") if settings.tailscale_users else None}
                if tv.host:
                    data.update(tv.info())
                return self._json(data)
            if path == "/api/apps":
                return self._json(tv.apps())
            if path == "/api/events":
                return self._json(list(tv.events))
            raise Denied(404, tr("not_found"))

        def _post(self, path):
            if not path.startswith("/api/"):
                raise Denied(404, tr("not_found"))
            # Header custom + JSON: un sitio ajeno no puede mandarlos sin preflight CORS (que no respondemos).
            if self.headers.get("X-TV-Remote") != "1":
                raise Denied(403, tr("forbidden"))
            self._check_same_origin()
            self._check_auth()
            try:
                n = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                raise Denied(400, tr("bad_length"))
            if n < 0 or n > MAX_BODY:
                raise Denied(413, tr("too_large"))
            try:
                b = json.loads(self.rfile.read(n) or b"{}")
                if not isinstance(b, dict):
                    raise ValueError
            except ValueError:
                raise Denied(400, tr("bad_json"))
            routes = {
                "/api/connect": lambda: tv.connect(b.get("host")),
                "/api/disconnect": tv.disconnect,
                "/api/forget": tv.forget,
                "/api/discover": tv.discover,
                "/api/key": lambda: tv.key(b.get("key", ""), bool(b.get("long"))),
                "/api/text": lambda: tv.text(b.get("text", "")),
                "/api/launch": lambda: tv.launch(b.get("id", "")),
                "/api/youtube": lambda: tv.youtube(b.get("query", "")),
                "/api/volume": lambda: tv.set_volume(b.get("level", -1)),
                "/api/wake": tv.wake,
            }
            if path not in routes:
                raise Denied(404, tr("not_found"))
            self._json(routes[path]())

    return Handler


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description="Control remoto web para teles Samsung (Tizen)")
    ap.add_argument("--host", default=env("HOST", "127.0.0.1"), help="interfaz donde escuchar (default 127.0.0.1)")
    ap.add_argument("--port", type=int, default=int(env("PORT", "8765")))
    ap.add_argument("--token", default=env("TOKEN"), help="contraseña de acceso (mejor por TV_REMOTE_TOKEN)")
    ap.add_argument("--allowed-hosts", default=env("ALLOWED_HOSTS", ""),
                    help="nombres/IPs extra aceptados en la cabecera Host, separados por coma")
    ap.add_argument("--tailscale-users", default=env("TAILSCALE_USERS", ""),
                    help="logins de Tailscale autorizados (detrás de `tailscale serve`)")
    ap.add_argument("--base-path", default=env("BASE_PATH", ""), help="prefijo si se publica en una subruta")
    ap.add_argument("--subnet", default=env("SUBNET"), help="subred donde buscar teles (ej. 192.168.1.0/24)")
    ap.add_argument("--name", default=env("NAME", "TV Remote"), help="nombre que la tele muestra al pedir permiso")
    ap.add_argument("--config", default=env("CONFIG"), help="archivo donde guardar IP y token de la tele")
    ap.add_argument("--insecure", action="store_true", default=env("INSECURE") == "1",
                    help="permite escuchar fuera de localhost sin contraseña (no recomendado)")
    a = ap.parse_args(argv)
    return Settings(host=a.host, port=a.port, token=a.token, allowed_hosts=csv(a.allowed_hosts),
                    tailscale_users=csv(a.tailscale_users), base_path=a.base_path, subnet=a.subnet,
                    client_name=a.name, config_path=a.config, insecure=a.insecure)


def main():
    settings = parse_args()
    if not settings.loopback and not (settings.token or settings.tailscale_users or settings.insecure):
        raise SystemExit(
            "Escuchar fuera de localhost exige una contraseña: definí TV_REMOTE_TOKEN "
            "(por ejemplo con: python3 -c \"import secrets; print(secrets.token_urlsafe(24))\").")
    if settings.token and len(settings.token) < 16:
        log("WARN", "la contraseña tiene menos de 16 caracteres: usá una más larga")
    tv = SamsungTV(settings)
    if tv.host and tv.token:
        log("INFO", f"reconectando a {tv.host}: {tv.connect(wait=5)['message']}")
    srv = ThreadingHTTPServer((settings.host, settings.port), make_handler(settings, tv))
    srv.daemon_threads = True
    auth = [n for n, on in (("contraseña", settings.token), ("usuarios de Tailscale", settings.tailscale_users)) if on]
    log("INFO", f"tv-remote {__version__} en http://{settings.host}:{settings.port}{settings.base_path}/ "
                f"(acceso: {' + '.join(auth) or 'solo esta máquina'})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
