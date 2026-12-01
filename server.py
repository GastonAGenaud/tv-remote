#!/usr/bin/env python3
"""Control remoto web para Android TV vía ADB por red. Solo stdlib."""
import argparse
import concurrent.futures as cf
import json
import os
import re
import shlex
import shutil
import socket
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONFIG = Path.home() / ".config" / "tv-remote" / "config.json"

KEYS = {
    "up": 19, "down": 20, "left": 21, "right": 22, "ok": 23,
    "back": 4, "home": 3, "menu": 82, "search": 84, "settings": 176,
    "vol_up": 24, "vol_down": 25, "mute": 164,
    "power": 26, "wake": 224, "sleep": 223, "input": 178,
    "play_pause": 85, "stop": 86, "next": 87, "prev": 88, "rewind": 89, "ff": 90,
    "ch_up": 166, "ch_down": 167, "info": 165, "guide": 172,
    "del": 67, "enter": 66,
}

KNOWN_APPS = {
    "com.google.android.youtube.tv": "YouTube",
    "com.google.android.youtube.tvmusic": "YouTube Music",
    "com.netflix.ninja": "Netflix",
    "com.amazon.amazonvideo.livingroom": "Prime Video",
    "com.disney.disneyplus": "Disney+",
    "com.wbd.stream": "Max",
    "com.hbo.hbonow": "HBO Max",
    "com.spotify.tv.android": "Spotify",
    "com.plexapp.android": "Plex",
    "org.xbmc.kodi": "Kodi",
    "com.google.android.apps.tv.launcherx": "Google TV",
    "com.google.android.tvlauncher": "Inicio",
    "com.android.vending": "Play Store",
    "com.google.android.play.games": "Play Games",
    "com.android.tv.settings": "Ajustes",
    "com.twitch.android.app": "Twitch",
    "tv.pluto.android": "Pluto TV",
    "com.star.plus": "Star+",
    "com.paramount.android.pplus": "Paramount+",
    "com.apple.atve.androidtv.appletv": "Apple TV",
    "ar.tvpublica.cont.ar": "Cont.ar",
    "com.flow.tv": "Flow",
    "com.cablevision.flow": "Flow",
    "com.directv.dtvlatam": "DGO",
    "com.mercadolibre.play": "Mercado Play",
    "com.google.android.youtube.tvkids": "YouTube Kids",
}


def find_adb():
    for c in (os.environ.get("ADB"), shutil.which("adb"),
              str(Path.home() / "Library/Android/sdk/platform-tools/adb")):
        if c and Path(c).exists():
            return c
    raise SystemExit("No encontré adb. Instalalo: brew install android-platform-tools")


ADB = find_adb()


def adb(*args, timeout=10, binary=False):
    r = subprocess.run([ADB, *args], capture_output=True, timeout=timeout)
    out = r.stdout if binary else r.stdout.decode(errors="replace").strip()
    err = r.stderr.decode(errors="replace").strip()
    return r.returncode, out, err


def load_config():
    try:
        return json.loads(CONFIG.read_text())
    except Exception:
        return {}


def save_config(cfg):
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.write_text(json.dumps(cfg, indent=2))


def normalize(host):
    host = host.strip()
    return host if ":" in host else f"{host}:5555"


def local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    finally:
        s.close()


class TV:
    """Una conexión ADB con un shell persistente para mandar teclas rápido."""

    def __init__(self):
        self.serial = load_config().get("serial")
        self.shell = None
        self.lock = threading.Lock()

    # --- conexión ---
    def devices(self):
        _, out, _ = adb("devices")
        res = {}
        for line in out.splitlines()[1:]:
            parts = line.split()
            if len(parts) >= 2:
                res[parts[0]] = parts[1]
        return res

    def state(self):
        if not self.serial:
            return "none"
        return self.devices().get(self.serial, "offline")

    def connect(self, host):
        serial = normalize(host)
        code, out, err = adb("connect", serial, timeout=15)
        msg = out or err
        ok = "connected to" in msg
        if ok:
            self.serial = serial
            self._close_shell()
            cfg = load_config()
            cfg["serial"] = serial
            save_config(cfg)
        return {"ok": ok, "message": msg, "state": self.devices().get(serial, "offline")}

    def pair(self, host, code):
        rc, out, err = adb("pair", host.strip(), code.strip(), timeout=20)
        msg = out or err
        return {"ok": "Successfully paired" in msg, "message": msg}

    def disconnect(self):
        if self.serial:
            adb("disconnect", self.serial)
        self._close_shell()
        return {"ok": True}

    # --- comandos ---
    def _close_shell(self):
        if self.shell:
            try:
                self.shell.kill()
            except Exception:
                pass
        self.shell = None

    def _ensure_shell(self):
        if self.shell and self.shell.poll() is None:
            return
        self.shell = subprocess.Popen(
            [ADB, "-s", self.serial, "shell"],
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )

    def send(self, cmd):
        """Manda un comando al shell persistente (fire-and-forget, baja latencia)."""
        if self.state() != "device":
            raise RuntimeError("La tele no está conectada")
        with self.lock:
            for attempt in (1, 2):
                self._ensure_shell()
                try:
                    self.shell.stdin.write((cmd + "\n").encode())
                    self.shell.stdin.flush()
                    return
                except (BrokenPipeError, OSError):
                    self._close_shell()
                    if attempt == 2:
                        raise

    def run(self, cmd, timeout=10, binary=False):
        if self.state() != "device":
            raise RuntimeError("La tele no está conectada")
        return adb("-s", self.serial, *cmd, timeout=timeout, binary=binary)

    def key(self, name, long=False):
        code = KEYS.get(name)
        if code is None:
            if not str(name).isdigit():
                raise ValueError(f"Tecla desconocida: {name}")
            code = int(name)
        self.send(f"input keyevent {'--longpress ' if long else ''}{code}")

    def text(self, text):
        # input text no soporta espacios literales: van como %s
        safe = text.replace("%", r"\%").replace(" ", "%s")
        self.send(f"input text {shlex.quote(safe)}")

    def info(self):
        _, model, _ = self.run(["shell", "getprop", "ro.product.model"])
        _, name, _ = self.run(["shell", "settings", "get", "global", "device_name"])
        _, power, _ = self.run(["shell", "dumpsys power | grep -m1 mWakefulness="])
        _, focus, _ = self.run(["shell", "dumpsys window | grep -m1 mCurrentFocus"])
        m = re.search(r"\{\S+ \S+ ([\w.]+)/", focus)
        pkg = m.group(1) if m else ""
        return {
            "model": model, "name": name if name != "null" else model,
            "awake": "Awake" in power,
            "app": KNOWN_APPS.get(pkg, pkg),
        }

    def apps(self):
        _, out, _ = self.run(["shell",
                              "cmd package query-activities --brief -a android.intent.action.MAIN "
                              "-c android.intent.category.LEANBACK_LAUNCHER"], timeout=15)
        pkgs = sorted({l.strip().split("/")[0] for l in out.splitlines() if "/" in l})
        if not pkgs:
            _, out, _ = self.run(["shell", "pm list packages -3"])
            pkgs = sorted(l.replace("package:", "").strip() for l in out.splitlines() if l.strip())
        apps = [{"pkg": p, "name": KNOWN_APPS.get(p, p.split(".")[-1].capitalize())} for p in pkgs]
        apps.sort(key=lambda a: (a["pkg"] not in KNOWN_APPS, a["name"].lower()))
        return apps

    def launch(self, pkg):
        if not re.fullmatch(r"[\w.]+", pkg):
            raise ValueError("Paquete inválido")
        self.send(f"monkey -p {pkg} -c android.intent.category.LEANBACK_LAUNCHER 1 >/dev/null 2>&1 "
                  f"|| monkey -p {pkg} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1")

    def screenshot(self):
        _, png, _ = self.run(["exec-out", "screencap", "-p"], timeout=15, binary=True)
        return png


def discover():
    """Escanea la /24 local buscando ADB por red (5555) y el protocolo de Android TV Remote (6466)."""
    base = ".".join(local_ip().split(".")[:3])

    def probe(args):
        host, port = args
        with socket.socket() as s:
            s.settimeout(0.8)
            try:
                s.connect((host, port))
                return host, port
            except OSError:
                return None

    found = {}
    jobs = [(f"{base}.{i}", p) for i in range(1, 255) for p in (5555, 6466)]
    with cf.ThreadPoolExecutor(128) as ex:
        for r in ex.map(probe, jobs):
            if r:
                found.setdefault(r[0], []).append(r[1])
    return [{"host": h, "adb": 5555 in p, "remote_v2": 6466 in p} for h, p in sorted(found.items())]


tv = TV()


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
                st = tv.state()
                data = {"serial": tv.serial, "state": st}
                if st == "device":
                    data.update(tv.info())
                self._json(data)
            elif self.path == "/api/apps":
                self._json(tv.apps())
            elif self.path.startswith("/api/screen.png"):
                png = tv.screenshot()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(png)))
                self.end_headers()
                self.wfile.write(png)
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
                "/api/connect": lambda: tv.connect(b["host"]),
                "/api/pair": lambda: tv.pair(b["host"], b["code"]),
                "/api/disconnect": tv.disconnect,
                "/api/discover": discover,
                "/api/key": lambda: tv.key(b["key"], b.get("long", False)) or {"ok": True},
                "/api/text": lambda: tv.text(b["text"]) or {"ok": True},
                "/api/launch": lambda: tv.launch(b["pkg"]) or {"ok": True},
            }
            if self.path not in routes:
                return self._json({"error": "not found"}, 404)
            self._json(routes[self.path]())
        except Exception as e:
            self._json({"error": str(e)}, 500)


def main():
    ap = argparse.ArgumentParser(description="Control remoto web para Android TV")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--host", default="127.0.0.1",
                    help="0.0.0.0 para usarlo desde el celular (cualquiera en la LAN podrá controlar la tele)")
    args = ap.parse_args()
    if tv.serial:
        print(f"Reconectando a {tv.serial}...", tv.connect(tv.serial)["message"])
    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Control remoto en http://localhost:{args.port}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
