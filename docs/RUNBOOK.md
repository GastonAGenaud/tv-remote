[English](en/RUNBOOK.md)

# Runbook

Despliegue, operación y diagnóstico.

## Despliegue con Docker y Tailscale

Deja el control accesible solo desde tu tailnet, con HTTPS, en una subruta del host.

```bash
git clone https://github.com/GastonAGenaud/tv-remote.git && cd tv-remote
cp .env.example .env
mkdir -p data
```

En `.env`:

```bash
TV_REMOTE_TAILSCALE_USERS=tu-login@ejemplo.com
TV_REMOTE_ALLOWED_HOSTS=tu-host.tu-tailnet.ts.net
TV_REMOTE_SUBNET=192.168.1.0/24
```

```bash
docker compose up -d --build
curl -s http://127.0.0.1:8765/healthz          # ok
sudo tailscale serve --bg --set-path /tv-remote http://127.0.0.1:8765
```

Abrí `https://tu-host.tu-tailnet.ts.net/tv-remote/` (con la barra final), escribí la IP de la tele
y aceptá el permiso en pantalla.

Requisitos del host: llegar a la tele por red (`curl http://<tele>:8001/api/v2/`) y que `./data`
sea escribible por el UID 1000.

## Operación

| Tarea | Comando |
|---|---|
| Ver estado | `docker compose ps` · `curl -s http://127.0.0.1:8765/healthz` |
| Ver logs | `docker compose logs -f --tail 50` |
| Actualizar | `git pull && docker compose up -d --build` |
| Reiniciar | `docker compose restart` |
| Quitar la subruta | `sudo tailscale serve --set-path /tv-remote off` |
| Rotar contraseña | cambiar `TV_REMOTE_TOKEN` en `.env` y `docker compose up -d` |
| Volver a vincular la tele | botón **Olvidar esta tele**, o borrar `data/config.json` y reiniciar |
| Correr tests | `python3 -m unittest discover -s tests -v` |

Los logs marcan con `WARN` los hosts rechazados, usuarios no autorizados y contraseñas incorrectas.

## Diagnóstico

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| "host no permitido" | El nombre con el que entrás no está en la lista | Agregarlo a `TV_REMOTE_ALLOWED_HOSTS` y reiniciar. |
| "tu usuario de Tailscale no está autorizado" | Login fuera de `TV_REMOTE_TAILSCALE_USERS`, o entrás sin pasar por `tailscale serve` | Revisar la variable; entrar por la URL `https://…ts.net`. |
| Pide contraseña en cada visita | El navegador no guarda `localStorage` (modo privado) | Usar una ventana normal. |
| "demasiados intentos" | Bloqueo por fuerza bruta | Esperar un minuto. |
| En el celular no abre | El teléfono no está en la red privada | Conectarlo a Tailscale (o a la misma red) y abrir la URL `https://…ts.net/tv-remote/`. |
| No veo dónde conectar la tele | La configuración está oculta | Botón **CONFIG**, arriba a la derecha. |
| Página sin estilos en la subruta | Falta la barra final en la URL | Entrar a `/tv-remote/`. |
| "No pude abrir la conexión" | Tele apagada, en otra red, o el host no llega | `curl http://<tele>:8001/api/v2/` desde el host. |
| "La tele no respondió" | No se aceptó el aviso en pantalla | Reconectar y aceptar con el control físico. |
| "La tele rechazó la conexión" | El dispositivo quedó denegado | Ajustes → General → Administrador de dispositivos externos → Administrador de conexión de dispositivos → Lista de dispositivos. |
| "El certificado de la tele cambió" | Reset o actualización de la tele, u otro equipo en su IP | Verificar la IP; si es tu tele, **Olvidar** y reconectar. |
| Las teclas no hacen nada | La tele cerró el canal al apagarse | Recargar; el puente reconecta solo con el token guardado. |
| No enciende desde la interfaz | Wake-on-LAN no llega (Docker bridge, WSL, otra VLAN) o está deshabilitado | Activar *Encender con dispositivo móvil*; correr el server fuera de Docker o con `network_mode: host`. |
| El volumen no se muestra | El puerto UPnP 9197 no responde | Usar los botones VOL; la barra es opcional. |
| No aparece una app | Su ID no está en el catálogo | Agregarlo a `KNOWN_APPS` en `server.py`. |
| El texto no llega | La app usa su propio teclado (YouTube, Netflix) | Usar el campo de YouTube, o navegar con las flechas. |

## Copia de seguridad

Lo único con estado es `data/config.json` (IP, token y huella de la tele). Perderlo solo obliga a
aceptar de nuevo el permiso en la tele.

## Desinstalar

```bash
sudo tailscale serve --set-path /tv-remote off
docker compose down --rmi local
rm -rf data .env
```

En la tele: Ajustes → General → Administrador de dispositivos externos → Administrador de conexión de dispositivos → Lista de dispositivos, y
quitar el control.
