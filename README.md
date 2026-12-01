# TV·REMOTE

**English** · [Español](README.es.md)

A web remote for **Samsung (Tizen) TVs** dressed as a wooden CRT television. It runs on your own
network, needs no cloud and no dependencies: one Python file and a web page.

![TV·REMOTE demo](docs/media/demo-en.gif)

**Tutorial videos:** [1-minute walkthrough](docs/media/tutorial-en.mp4) ·
[phone remote](docs/media/tutorial-mobile.mp4) · [en español](docs/media/tutorial-es.mp4)

## What it does

- **Full remote**: d-pad, OK, back, home, exit, volume, channels, playback, source, menu.
- **Two views**: the *TV* (wooden cabinet driven by its knobs and buttons) and the *remote only* (the default on phones).
- **Real volume**: reads and sets the TV's actual volume, shown as an on-screen banner.
- **Apps**: lists the installed ones, opens them and shows which is in the foreground.
- **YouTube**: opens a search or plays a pasted link.
- **Voice**: say "volume up", "open Netflix" or "search lofi on YouTube", in English or Spanish.
- **Typing**: sends text when a Samsung keyboard is open on the TV.
- **Power**: turns the TV off, and on through Wake-on-LAN when the TV allows it.
- **Retro**: curved glass, scanlines, snow when there is no signal, CRT power-off, 8-bit sounds and seven color themes.
- **English and Spanish**: interface, server messages and voice commands.
- **Safe by default**: listens on `localhost` only; exposing it requires a password or a Tailscale identity.

## What you need

| | |
|---|---|
| TV | A Samsung smart TV running Tizen (2016 or newer), on the same network as the computer running TV·REMOTE. |
| Developer mode | **Not required.** TV·REMOTE uses the same remote-control channel as Samsung's own phone app. (The TV used for testing happened to have developer mode on; nothing here depends on it.) |
| First connection | The TV shows a prompt asking to allow the device. Choose **Allow** with the physical remote. It only asks once. |
| Optional TV settings | *Power On with Mobile* (Settings → General → Network → Expert Settings) to power the TV on from here. If your model has *IP Remote* in that same menu, turn it on. |
| Computer | Python 3.9+ or Docker. Nothing to install with `pip`. |

## Try it locally

```bash
git clone https://github.com/GastonAGenaud/tv-remote.git
cd tv-remote
python3 server.py
```

Open <http://localhost:8765>, press **CONFIG**, then **Search**, and pick your TV.

No TV at hand? Open <http://localhost:8765/?demo> to play with a simulated one.

## Run it on your own server

To use it from your phone or any other device, run it on a machine that stays on (a home server, a
Raspberry Pi, a NAS) inside the same network as the TV:

```bash
cp .env.example .env      # set TV_REMOTE_TOKEN
mkdir -p data
docker compose up -d --build
```

The container only publishes on `127.0.0.1:8765`. Put it behind HTTPS on a private network; the
[runbook](docs/en/RUNBOOK.md) walks through doing it with Tailscale so only you can reach it.

## FAQ

**Can I use a hosted version (Vercel, Netlify, any public site) to control my TV?**
No. A server on the internet cannot reach a TV that lives on your private network, and you should
not open your TV to the internet. TV·REMOTE is self-hosted by design. A hosted copy can only run in
demo mode, with a simulated TV.

**Is it safe to run?**
It listens on `localhost` only unless you say otherwise, and it refuses to start on a public
interface without a password or an allowed-user list. It also blocks requests coming from other
websites, limits password guessing, only talks to private IP addresses and pins the TV's
certificate. Details and what it does *not* protect against: [SECURITY](docs/en/SECURITY.md).

**Do I have to enable developer options on the TV?**
No. You only accept the on-screen prompt the first time.

**Can it show what is on the TV?**
No. Samsung does not expose the picture over the network. TV·REMOTE shows the TV's state instead:
power, volume and foreground app.

**Can I use it from my phone?**
Yes, once it runs on a server in your network. On a phone it opens in the remote-only view, and it
can be installed from the browser menu with *Add to Home Screen*.

**Does voice work everywhere?**
It uses the browser's speech recognition: Chrome, Edge or Safari, over HTTPS or `localhost`. In
Chrome the audio goes to Google for transcription, only while the button is red.

## Views and controls

| Button | Does |
|---|---|
| `REMOTE ONLY` / `SHOW ALL` | switches between the remote and the wooden TV with its panels |
| speaker | mutes the sound effects (`S`) |
| `CONFIG` | connection, requirements and keyboard shortcuts |
| `ES` / `EN` | switches the language |

On the cabinet: the two round buttons change the volume, the **CH** knob changes channel (right half
next, left half previous; the mouse wheel works too), the **COLOR** knob cycles the seven themes,
the black switch mutes the TV and the red one powers it.

## Voice commands

Press **VOICE** or the `V` key and speak.

| Say | Does |
|---|---|
| "volume up", "louder", "volume down five" | steps the volume (3 steps unless you say how many) |
| "volume 20", "set the volume to 15" | sets the exact level |
| "mute" | mutes |
| "open Netflix", "launch Disney", "YouTube" | opens the app |
| "search lofi on YouTube", "search for cat videos" | searches YouTube |
| "pause", "resume", "fast forward", "rewind" | playback |
| "up", "down three times", "select", "go back", "home" | navigation |
| "next channel", "source", "settings" | channels, input, menu |
| "turn off the TV" | powers off |
| "type hello world" | types into an open keyboard |

The Spanish equivalents work at the same time ("subí el volumen", "abrí Netflix", "buscá lofi en
YouTube"). The phrase is interpreted in your browser (`static/voice.js`); only the resulting action
reaches the server.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `← ↑ → ↓` / `Enter` | navigate / OK |
| `Esc` or `Backspace` | back |
| `H` / `X` / `O` | home / exit / options |
| `+` `-` `M` | volume / mute |
| `Space` `,` `.` | play-pause / rewind / fast-forward |
| `P` | power on / off |
| `T` / `Y` | type text / search YouTube |
| `V` | speak a command |
| `S` | sound on / off |

## Configuration

Everything is set through environment variables (or the matching flags, see `python3 server.py --help`).

| Variable | Default | Purpose |
|---|---|---|
| `TV_REMOTE_HOST` | `127.0.0.1` | Interface to listen on. |
| `TV_REMOTE_PORT` | `8765` | Port. |
| `TV_REMOTE_TOKEN` | – | Access password for the API. |
| `TV_REMOTE_TAILSCALE_USERS` | – | Tailscale logins allowed in (behind `tailscale serve`). |
| `TV_REMOTE_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Names accepted in the `Host` header. |
| `TV_REMOTE_BASE_PATH` | – | Prefix when published under a sub-path. |
| `TV_REMOTE_SUBNET` | local /24 | Subnet searched for TVs. |
| `TV_REMOTE_NAME` | `TV Remote` | Name the TV shows when asking for permission. |
| `TV_REMOTE_CONFIG` | `~/.config/tv-remote/config.json` | Where the TV's IP, token and certificate fingerprint are kept. |

If `TV_REMOTE_HOST` is not local and there is neither a password nor a Tailscale user list, the server refuses to start.

## Compatibility and limits

Tested on a Samsung AU7000 (Tizen, 2021). It should work on Samsung TVs from 2016 on that expose port 8002.

- Typing only works with Samsung's keyboard; YouTube and Netflix use their own.
- The app list comes from a catalog of known IDs (`KNOWN_APPS` in `server.py`).
- Wake-on-LAN needs to be on the same layer-2 network as the TV (it does not work from Docker in bridge mode).
- The tutorial videos were recorded in demo mode, so they show a simulated TV and have no sound.

## Documentation

- [Implementation](docs/en/IMPLEMENTATION.md): architecture and the TV's protocols.
- [Security](docs/en/SECURITY.md): threat model and controls.
- [Runbook](docs/en/RUNBOOK.md): deployment, operation and troubleshooting.

## Tests

```bash
python3 -m unittest discover -s tests -v   # server
node --test tests/test_voice.js            # voice commands, both languages
node --test tests/test_i18n.js             # translations
```

## Credits

Made by **Gaston Genaud** · [gastongenaud.com](https://gastongenaud.com) · [MIT](LICENSE) license.

Not affiliated with Samsung. Samsung and Tizen are trademarks of their respective owners.
