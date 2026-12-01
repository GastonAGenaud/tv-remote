# TV·REMOTE

Control remoto web para teles **Samsung (Tizen)**, con estética de tele de tubo. Corre en tu red,
no necesita la nube ni dependencias: un archivo Python y una página.

![Interfaz de TV·REMOTE](docs/screenshot.jpg)

<img src="docs/screenshot-mobile.jpg" alt="Vista solo control en el celular" width="260">

> A retro CRT-styled web remote for Samsung Tizen TVs. Pure Python stdlib, runs on your LAN,
> ships with a Docker image and a security layer for exposing it over Tailscale.

## Qué hace

- **Control completo**: cruceta, OK, atrás, inicio, salir, volumen, canales, reproducción, fuente, menú.
- **Volumen real**: lee y fija el volumen de la tele (barra en pantalla y deslizador).
- **Apps**: lista las instaladas, las abre y muestra cuál está en primer plano.
- **YouTube**: abre una búsqueda o reproduce un link pegado.
- **Texto**: escribe en la tele cuando hay un teclado de Samsung abierto.
- **Voz**: decí "subí el volumen", "abrí Netflix" o "buscá lofi en YouTube" y lo hace.
- **Encendido**: Wake-on-LAN si la tele lo tiene habilitado.
- **Teclado de la compu**: flechas, Enter, Esc y atajos de una tecla.
- **Tele de tubo**: vidrio curvo, scanlines, haz de barrido, nieve sin señal y efectos de sonido 8-bit (se apagan con `S`).
- **Dos vistas**: *solo control* (la que abre en el celular) o con todos los paneles; la conexión y los atajos quedan detrás de **CONFIG**.
- **Seguro por defecto**: solo escucha en `localhost`; para exponerlo exige contraseña o identidad de Tailscale.

## Arranque rápido

```bash
git clone https://github.com/GastonAGenaud/tv-remote.git
cd tv-remote
python3 server.py
```

Abrí <http://localhost:8765>, tocá **Buscar** y elegí tu tele. La primera vez la tele pregunta si
permitís el control: aceptá con el control físico. Requiere Python 3.9 o superior.

## Con Docker

```bash
cp .env.example .env      # definí TV_REMOTE_TOKEN
mkdir -p data
docker compose up -d --build
```

El contenedor publica solo en `127.0.0.1:8765`. Para usarlo desde otros dispositivos, ponelo detrás
de un proxy con HTTPS: ver [docs/RUNBOOK.md](docs/RUNBOOK.md).

## Configuración

Todo se configura por variables de entorno (o flags equivalentes, ver `python3 server.py --help`).

| Variable | Default | Para qué |
|---|---|---|
| `TV_REMOTE_HOST` | `127.0.0.1` | Interfaz donde escucha. |
| `TV_REMOTE_PORT` | `8765` | Puerto. |
| `TV_REMOTE_TOKEN` | – | Contraseña de acceso a la API. |
| `TV_REMOTE_TAILSCALE_USERS` | – | Logins de Tailscale autorizados (detrás de `tailscale serve`). |
| `TV_REMOTE_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Nombres aceptados en la cabecera `Host`. |
| `TV_REMOTE_BASE_PATH` | – | Prefijo si se publica en una subruta. |
| `TV_REMOTE_SUBNET` | /24 local | Subred donde buscar teles. |
| `TV_REMOTE_NAME` | `TV Remote` | Nombre que muestra la tele al pedir permiso. |
| `TV_REMOTE_CONFIG` | `~/.config/tv-remote/config.json` | Dónde guarda IP, token y huella de la tele. |

Si `TV_REMOTE_HOST` no es local y no hay contraseña ni usuarios de Tailscale, el server se niega a arrancar.

## Atajos

| Tecla | Acción |
|---|---|
| `← ↑ → ↓` / `Enter` | navegar / OK |
| `Esc` o `Backspace` | atrás |
| `H` / `X` / `O` | inicio / salir / opciones |
| `+` `-` `M` | volumen / silencio |
| `Espacio` `,` `.` | play-pausa / retroceder / adelantar |
| `P` | encender / apagar |
| `T` / `Y` | escribir texto / buscar en YouTube |
| `V` | hablar un comando |
| `S` | sonido sí / no |

## En el celular

Abrí la misma URL desde el teléfono (conectado a tu red privada, por ejemplo con Tailscale). Arranca
en **solo control**: nada más que el control, con botones grandes. Tres botones arriba:

| Botón | Hace |
|---|---|
| `VER TODO` / `SOLO CONTROL` | alterna entre el control solo y la vista con pantalla, voz, texto y apps |
| `SONIDO ON` / `OFF` | silencia los efectos de sonido |
| `CONFIG` | abre conexión con la tele, acceso y atajos |

Se puede instalar como app: en el menú del navegador, *Agregar a pantalla de inicio*.

## Comandos de voz

Tocá **VOZ** o la tecla `V` y hablá. Entiende español; algunos ejemplos:

| Decís | Hace |
|---|---|
| "subí el volumen", "más bajo", "bajá el volumen cinco" | sube o baja (3 pasos si no decís cuántos) |
| "volumen 20", "poné el volumen en 15" | fija el nivel exacto |
| "silencio" | silencia |
| "abrí Netflix", "poné Disney", "YouTube" | abre la app |
| "buscá lofi en YouTube", "buscar gatos" | busca en YouTube |
| "pausa", "dale play", "adelantar", "retroceder" | reproducción |
| "arriba", "abajo tres veces", "ok", "atrás", "inicio" | navegación |
| "siguiente canal", "fuente", "ajustes" | canales, entrada, menú |
| "apagá la tele" | apaga |
| "escribí hola mundo" | escribe en un teclado abierto |

Usa el reconocimiento de voz del navegador (Chrome, Edge o Safari; Firefox no lo trae). Necesita
HTTPS o `localhost`, permiso de micrófono e internet: **en Chrome el audio se manda a Google para
transcribirlo**, solo mientras el botón está en rojo. La frase se interpreta en tu navegador
(`static/voice.js`) y al server solo llega la acción.

## Compatibilidad

Probado en una Samsung AU7000 (Tizen, 2021). Debería funcionar en teles Samsung de 2016 en adelante
que expongan el puerto 8002. Límites conocidos:

- Samsung no permite ver la pantalla de la tele por red.
- Escribir texto solo funciona con el teclado de Samsung; YouTube y Netflix usan el suyo.
- La lista de apps sale de un catálogo de IDs conocidos (`KNOWN_APPS` en `server.py`).
- Wake-on-LAN necesita estar en la misma red de capa 2 que la tele (no funciona desde Docker en modo bridge).

## Documentación

- [Implementación](docs/IMPLEMENTATION.md): arquitectura y protocolos de la tele.
- [Seguridad](docs/SECURITY.md): modelo de amenazas y controles.
- [Runbook](docs/RUNBOOK.md): despliegue, operación y diagnóstico.

## Tests

```bash
python3 -m unittest discover -s tests -v   # server
node --test tests/test_voice.js            # intérprete de voz
```

## Créditos

Hecho por **Gaston Genaud** · [gastongenaud.com](https://gastongenaud.com) · Licencia [MIT](LICENSE).

No está afiliado a Samsung. Samsung y Tizen son marcas de sus respectivos dueños.
