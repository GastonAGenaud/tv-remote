[Español](../IMPLEMENTATION.md)

# Implementation

## Architecture

```
browser ──HTTP──▶ server.py ──┬─ WSS  :8002  keys, text, keyboard events
(static/)         (stdlib)    ├─ HTTP :8001  device info, apps
                              ├─ HTTP :8080  DIAL (YouTube)
                              ├─ HTTP :9197  UPnP (volume)
                              └─ UDP  :9     Wake-on-LAN
```

A browser cannot open sockets to the TV (self-signed certificate, CORS, private networks),
so a local process acts as a bridge: it serves the interface and translates HTTP requests into the
TV's protocols. Everything lives in `server.py` and uses only the Python standard library.

| File | Role |
|---|---|
| `server.py` | Bridge: HTTP server, WebSocket client, security layer. |
| `static/index.html` | Interface structure. |
| `static/style.css` | CRT TV look (scanlines, phosphor, pixel art). |
| `static/app.js` | Logic: keys, state, 8×8 icons, screen static, sound, voice. |
| `static/voice.js` | Voice command interpreter: phrase → action. No DOM. |
| `tests/test_server.py` | Tests for the HTTP layer with a fake TV. |
| `tests/test_voice.js` | Tests for the voice interpreter (Node). |

## TV protocols

### Remote control: WebSocket on 8002

```
wss://<tv>:8002/api/v2/channels/samsung.remote.control?name=<base64 name>&token=<token>
```

1. Without a token, the TV shows a prompt to allow the device.
2. On acceptance it sends `ms.channel.connect` with `data.token`. It is saved and reused.
3. If it is rejected it sends `ms.channel.unauthorized`.

Key:

```json
{"method": "ms.remote.control",
 "params": {"Cmd": "Click", "DataOfCmd": "KEY_VOLUP", "Option": "false", "TypeOfRemote": "SendRemoteKey"}}
```

`Cmd` can be `Click`, or `Press` followed by `Release` for a long press. The map of
names to `KEY_*` codes is in `KEYS`.

Text (only with the Samsung keyboard open): `TypeOfRemote: "SendInputString"`, `Cmd` with the text
in base64 and `DataOfCmd: "base64"`, followed by `SendInputEnd`. The TV reports the keyboard state with
the events `ms.remote.imeStart`, `ms.remote.imeUpdate` and `ms.remote.imeEnd`; the interface uses them
to indicate when typing is possible.

The WebSocket client is implemented by hand (`WebSocket` in `server.py`): HTTP handshake, masked
text frames, ping/pong and fragmentation. It avoids depending on an external package.

### Info and apps: REST on 8001

- `GET /api/v2/` → name, model, `PowerState`, `wifiMac`.
- `GET /api/v2/applications/<appId>` → 200 if the app is installed; `visible: true` if it is in the foreground.
- `POST /api/v2/applications/<appId>` → opens it.

Many models do not answer the `ed.installedApp.get` event, so the app list combines that
response with a catalog of known IDs filtered by the ones the TV reports as installed.

### YouTube: DIAL on 8080

```
POST http://<tv>:8080/ws/apps/YouTube
Origin: https://www.youtube.com
Content-Type: text/plain

launch=voice&va=search&vq=<search query>      (or v=<video id>)
```

Without the `Origin` header the TV responds with 403. This is the way to search on YouTube, whose
own keyboard ignores the text channel.

### Volume: UPnP RenderingControl on 9197

SOAP over `http://<tv>:9197/upnp/control/RenderingControl1`, actions `GetVolume`, `GetMute` and
`SetVolume`. It makes it possible to show the real level and set an exact value.

### Power on: Wake-on-LAN

UDP magic packet to port 9 with the TV's MAC address (learned on the first connection). It requires
*Power On with Mobile* to be enabled and being on the same layer 2 network.

## Bridge API

All under `/api/`. `POST` requests require `X-TV-Remote: 1` and a JSON body.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `status` | – | state, name, power, volume, active keyboard |
| GET | `apps` | – | `[{id, name}]` |
| GET | `events` | – | latest events from the TV (debugging) |
| POST | `connect` | `{host}` | `{ok, message}` |
| POST | `disconnect` / `forget` | `{}` | `{ok}` |
| POST | `discover` | `{}` | `[{host, name, model}]` |
| POST | `key` | `{key, long?}` | `{ok}` |
| POST | `text` | `{text}` | `{ok}` |
| POST | `launch` | `{id}` | `{ok}` |
| POST | `youtube` | `{query}` | `{ok, mode}` |
| POST | `volume` | `{level}` | `{ok, volume}` |
| POST | `wake` | `{}` | `{ok, message}` |

Errors: `400` invalid input, `401` password missing, `403` host/origin/user not allowed,
`409` the TV is not available, `429` too many attempts.

## Interface

- Relative paths (`api/...`, `static/...`) so it can be published under a subpath.
- Two views in `body[data-view]`: `control` (the remote only, default below 860 px) and `full`. The choice is saved in `localStorage`. The configuration (`#config`) is hidden and opens by itself if no TV is chosen, if it was rejected or if the password is missing.
- `static/manifest.webmanifest` allows installing it as an app on the phone.
- No inline scripts or styles, so that the content security policy (CSP) can be strict.
- The icons are 8×8 maps drawn as SVG rectangles (`ICONS` in `app.js`).
- The tube curvature is a `clip-path: polygon()` with parabolic edges (depth in `--bx` and `--by`).
- The screen static is a 160×90 `canvas` scaled with `image-rendering: pixelated`.
- The sounds are synthesized with Web Audio (`SFX` in `app.js`): oscillators and filtered noise, no audio files. The context is created only on the first user gesture, as the browser requires.
- It respects `prefers-reduced-motion`: no power-on animation, flicker or animated static.

## Voice

1. The browser's `SpeechRecognition` transcribes (`es-AR`, or the browser's language if it is Spanish).
2. `parseVoice(phrase, apps)` in `voice.js` normalizes (lowercase, no accents) and returns an action:
   `{type: "key", key, times}`, `{type: "volume", level}`, `{type: "launch", id}`,
   `{type: "youtube", query}` or `{type: "text", text}`. If it does not understand, `null`.
3. `runVoice` in `app.js` executes it with the same API calls as the buttons.

The order of the rules matters: searches and text first, then volume, apps and finally
single keys. To add phrases, add an entry to `KEYS` or an alias to `ALIASES` and its case in
`tests/test_voice.js`.

## Languages, themes and demo mode

- **Languages** (`static/i18n.js`): one dictionary with the same keys in Spanish and English. The
  HTML marks what to translate with `data-i18n`, `data-i18n-html`, `data-i18n-ph`, `data-i18n-title`
  and `data-i18n-aria`. The initial language comes from the browser and the choice is kept in
  `localStorage`. The interface sends `X-Lang` with every request and the server answers in that
  language (`MESSAGES` and `tr()` in `server.py`). `tests/test_i18n.js` checks that no key is missing.
- **Themes**: each theme overrides the color variables on `body[data-theme]` (`style.css`). To add
  one: a block of variables, its name in `THEMES` (`app.js`) and its `theme.<name>` text in the dictionary.
- **Views**: `body[data-view]` is `full` (the TV, driven from its panel) or `control` (the remote
  only, without the cabinet; the default under 860 px).
- **Demo mode**: with `?demo` in the URL, or when the page is hosted with no API behind it, `app.js`
  replaces the server calls with a simulated TV (`demoApi`). It is there to show the project on a
  public host and to record tutorials without touching a real TV.
- **Typography**: both pixel fonts are used only at multiples of their grid (8 px and 16 px), with
  no ligatures and no smoothing, so letters keep their shape.
- **Repeat guard**: holding a button repeats at most 15 times and stops when the pointer is released
  anywhere, when the window loses focus or when the tab is hidden.

## Adding another TV brand

`SamsungTV` is the only class that knows the protocol. For another brand, all it takes is a class that
exposes the same methods (`connect`, `key`, `text`, `apps`, `launch`, `info`, `discover`,
`set_volume`, `wake`, `youtube`) and passing it to `make_handler`.
