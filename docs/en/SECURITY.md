[Español](../SECURITY.md)

# Security

Whoever reaches this API controls your TV: powers it on, changes the volume, opens apps. The design
assumes that **nobody but you** should reach it.

## Threat model

| Threat | Example | Control |
|---|---|---|
| Someone on your network opens the interface | Guest on the WiFi | Listens only on `127.0.0.1`; to expose it, it requires a password or Tailscale identity. |
| A malicious website uses your browser against `localhost` | CSRF from any page | `X-TV-Remote` header + JSON (they force a CORS preflight that is never answered) and `Origin` check. |
| DNS rebinding | Third-party domain that resolves to `127.0.0.1` | List of allowed `Host` values. |
| Password brute force | Script trying passwords | Per-IP lockout after 8 failures per minute, constant-time comparison. |
| Using the bridge to reach other devices | `connect` to a public IP or to the router | Private IPv4 only, no loopback or link-local; `discover` limited to a small private subnet. |
| Injection into commands sent to the TV | Crafted keys or IDs | Closed lists and regular expressions for keys and `appId`; length limits. |
| Impersonating the TV | Another device takes its IP | SHA-256 fingerprint of the certificate pinned on the first connection; if it changes, it does not connect. |
| Theft of the TV token | Reading the configuration file | File with `600` permissions, outside the repo (`data/` and `.env` ignored). |
| XSS or clickjacking | Injected content, embedded page | CSP with no inline scripts or styles, `frame-ancestors 'self'`, `X-Frame-Options`, `nosniff`. |
| Resource exhaustion | Hung connections, huge bodies | 20 s socket timeout, 4 KB maximum body. |
| Information leak | Error traces, Python version | Generic internal errors to the client; `Server` header without version. |

## Does changing the port help?

Not much. Changing the port only dodges automated scans of well-known ports: it is obscurity, not
security. A full scan finds it in seconds. Use it if you want less noise, but the
real defenses are, in order:

1. **Do not expose it**: leave it on `127.0.0.1` and reach it over a private network (Tailscale, WireGuard).
2. **Authentication**: a long password or Tailscale identity.
3. **HTTPS**: let the proxy provide it (`tailscale serve` does it by itself).

Never publish it on the internet with a router port-forward or with Tailscale Funnel.

## Access modes

| Scenario | Configuration |
|---|---|
| Only on this computer | Nothing: default. |
| From your tailnet | Container on `127.0.0.1` + `tailscale serve` + `TV_REMOTE_TAILSCALE_USERS`. |
| From the local network | `TV_REMOTE_HOST=0.0.0.0` + `TV_REMOTE_TOKEN` + `TV_REMOTE_ALLOWED_HOSTS`. No HTTPS: the password travels in the clear over your LAN. |

### Tailscale identity

`tailscale serve` adds the `Tailscale-User-Login` header with the tailnet user making the
request. With `TV_REMOTE_TAILSCALE_USERS` the bridge only accepts those logins. The header is trustworthy
only if the bridge is not reachable by any other path: that is why Docker publishes only on
`127.0.0.1`. Any process on that same machine can forge it; if that worries you, add
`TV_REMOTE_TOKEN` as a second layer.

### Password

It is sent in `Authorization: Bearer` and the browser stores it in `localStorage`. Use one with at least
24 random characters. To rotate it, change `TV_REMOTE_TOKEN` and restart.

## Microphone

The `Permissions-Policy` header enables the microphone only for the page itself (`microphone=(self)`);
camera and location remain blocked. The microphone opens only when you tap **VOICE** and the browser
asks for permission the first time. Recognition is done by the browser: in Chrome the audio travels to Google.
If that does not work for you, do not use the button: everything else works the same. Embedded in another page, the `iframe`
needs `allow="microphone"`.

## What this project does not solve

- The TV's protocols (8001, 8080, 9197) have no authentication: anyone on your local network
  can already open apps or change the volume without going through this bridge. If that matters, put the TV
  on a separate VLAN or guest network and let only the bridge reach it.
- The TV's certificate is self-signed: the first connection trusts whatever that IP answers.
- The container runs unprivileged, with a read-only file system and no capabilities,
  but it shares the host's kernel.

## Reporting an issue

Get in touch through <https://gastongenaud.com> before publishing details.
