[Español](../RUNBOOK.md)

# Runbook

Deployment, operation and troubleshooting.

## Deployment with Docker and Tailscale

It leaves the remote reachable only from your tailnet, with HTTPS, on a subpath of the host.

```bash
git clone https://github.com/GastonAGenaud/tv-remote.git && cd tv-remote
cp .env.example .env
mkdir -p data
```

In `.env`:

```bash
TV_REMOTE_TAILSCALE_USERS=your-login@example.com
TV_REMOTE_ALLOWED_HOSTS=your-host.your-tailnet.ts.net
TV_REMOTE_SUBNET=192.168.1.0/24
```

```bash
docker compose up -d --build
curl -s http://127.0.0.1:8765/healthz          # ok
sudo tailscale serve --bg --set-path /tv-remote http://127.0.0.1:8765
```

Open `https://your-host.your-tailnet.ts.net/tv-remote/` (with the trailing slash), type the TV's IP
and accept the permission prompt on screen.

Host requirements: reach the TV over the network (`curl http://<tv>:8001/api/v2/`) and `./data`
must be writable by UID 1000.

## Operation

| Task | Command |
|---|---|
| Check status | `docker compose ps` · `curl -s http://127.0.0.1:8765/healthz` |
| View logs | `docker compose logs -f --tail 50` |
| Update | `git pull && docker compose up -d --build` |
| Restart | `docker compose restart` |
| Remove the subpath | `sudo tailscale serve --set-path /tv-remote off` |
| Rotate password | change `TV_REMOTE_TOKEN` in `.env` and `docker compose up -d` |
| Pair the TV again | **Forget this TV** button, or delete `data/config.json` and restart |
| Run tests | `python3 -m unittest discover -s tests -v` |

The logs mark rejected hosts, unauthorized users and wrong passwords with `WARN`.

## Troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| "host not allowed" | The name you are using to get in is not on the list | Add it to `TV_REMOTE_ALLOWED_HOSTS` and restart. |
| "your Tailscale user is not authorized" | Login outside `TV_REMOTE_TAILSCALE_USERS`, or you are getting in without going through `tailscale serve` | Check the variable; get in through the `https://…ts.net` URL. |
| Asks for the password on every visit | The browser does not keep `localStorage` (private mode) | Use a normal window. |
| "too many attempts" | Brute-force lockout | Wait one minute. |
| It does not open on the phone | The phone is not on the private network | Connect it to Tailscale (or to the same network) and open the `https://…ts.net/tv-remote/` URL. |
| I cannot see where to connect the TV | The configuration is hidden | **CONFIG** button, top right. |
| Page without styles on the subpath | The trailing slash is missing from the URL | Go to `/tv-remote/`. |
| "Could not open the connection" | TV off, on another network, or the host cannot reach it | `curl http://<tv>:8001/api/v2/` from the host. |
| "The TV did not respond" | The on-screen prompt was not accepted | Reconnect and accept with the physical remote. |
| "The TV rejected the connection" | The device was left denied | Settings → General → External Device Manager → Device Connect Manager → Device List. |
| "The TV certificate changed" | TV reset or update, or another device on its IP | Verify the IP; if it is your TV, **Forget** and reconnect. |
| The keys do nothing | The TV closed the channel when it turned off | Reload; the bridge reconnects by itself with the saved token. |
| It does not power on from the interface | Wake-on-LAN does not arrive (Docker bridge, WSL, another VLAN) or is disabled | Enable *Power On with Mobile*; run the server outside Docker or with `network_mode: host`. |
| The volume is not shown | UPnP port 9197 does not respond | Use the VOL buttons; the bar is optional. |
| An app does not appear | Its ID is not in the catalog | Add it to `KNOWN_APPS` in `server.py`. |
| The text does not arrive | The app uses its own keyboard (YouTube, Netflix) | Use the YouTube field, or navigate with the arrows. |

## Backup

The only thing with state is `data/config.json` (the TV's IP, token and fingerprint). Losing it only means
accepting the permission prompt on the TV again.

## Uninstall

```bash
sudo tailscale serve --set-path /tv-remote off
docker compose down --rmi local
rm -rf data .env
```

On the TV: Settings → General → External Device Manager → Device Connect Manager → Device List, and
remove the remote.
