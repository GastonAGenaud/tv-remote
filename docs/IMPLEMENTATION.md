[English](en/IMPLEMENTATION.md)

# Implementación

## Arquitectura

```
navegador ──HTTP──▶ server.py ──┬─ WSS  :8002  teclas, texto, eventos de teclado
 (static/)          (stdlib)    ├─ HTTP :8001  info del equipo, apps
                                ├─ HTTP :8080  DIAL (YouTube)
                                ├─ HTTP :9197  UPnP (volumen)
                                └─ UDP  :9     Wake-on-LAN
```

Un navegador no puede abrir sockets hacia la tele (certificado autofirmado, CORS, redes privadas),
así que un proceso local hace de puente: sirve la interfaz y traduce pedidos HTTP a los protocolos
de la tele. Todo vive en `server.py` y usa solo la biblioteca estándar de Python.

| Archivo | Rol |
|---|---|
| `server.py` | Puente: servidor HTTP, cliente WebSocket, capa de seguridad. |
| `static/index.html` | Estructura de la interfaz. |
| `static/style.css` | Estética de tele de tubo (scanlines, fósforo, pixel art). |
| `static/app.js` | Lógica: teclas, estado, íconos 8×8, estática de pantalla, sonido, voz. |
| `static/voice.js` | Intérprete de comandos de voz: frase → acción. Sin DOM. |
| `tests/test_server.py` | Tests de la capa HTTP con una tele falsa. |
| `tests/test_voice.js` | Tests del intérprete de voz (Node). |

## Protocolos de la tele

### Control remoto: WebSocket en 8002

```
wss://<tele>:8002/api/v2/channels/samsung.remote.control?name=<base64 nombre>&token=<token>
```

1. Sin token, la tele muestra un aviso para permitir el dispositivo.
2. Al aceptar manda `ms.channel.connect` con `data.token`. Se guarda y se reutiliza.
3. Si se rechaza manda `ms.channel.unauthorized`.

Tecla:

```json
{"method": "ms.remote.control",
 "params": {"Cmd": "Click", "DataOfCmd": "KEY_VOLUP", "Option": "false", "TypeOfRemote": "SendRemoteKey"}}
```

`Cmd` puede ser `Click`, o `Press` seguido de `Release` para una pulsación larga. El mapa de
nombres a códigos `KEY_*` está en `KEYS`.

Texto (solo con el teclado de Samsung abierto): `TypeOfRemote: "SendInputString"`, `Cmd` con el texto
en base64 y `DataOfCmd: "base64"`, seguido de `SendInputEnd`. La tele avisa el estado del teclado con
los eventos `ms.remote.imeStart`, `ms.remote.imeUpdate` y `ms.remote.imeEnd`; la interfaz los usa
para indicar cuándo se puede escribir.

El cliente WebSocket está implementado a mano (`WebSocket` en `server.py`): handshake HTTP, frames
de texto enmascarados, ping/pong y fragmentación. Evita depender de un paquete externo.

### Info y apps: REST en 8001

- `GET /api/v2/` → nombre, modelo, `PowerState`, `wifiMac`.
- `GET /api/v2/applications/<appId>` → 200 si la app está instalada; `visible: true` si está en primer plano.
- `POST /api/v2/applications/<appId>` → la abre.

Muchos modelos no responden el evento `ed.installedApp.get`, así que la lista de apps combina esa
respuesta con un catálogo de IDs conocidos filtrado por los que la tele reporta instalados.

### YouTube: DIAL en 8080

```
POST http://<tele>:8080/ws/apps/YouTube
Origin: https://www.youtube.com
Content-Type: text/plain

launch=voice&va=search&vq=<búsqueda>      (o v=<id de video>)
```

Sin la cabecera `Origin` la tele responde 403. Es el camino para buscar en YouTube, cuyo teclado
propio ignora el canal de texto.

### Volumen: UPnP RenderingControl en 9197

SOAP sobre `http://<tele>:9197/upnp/control/RenderingControl1`, acciones `GetVolume`, `GetMute` y
`SetVolume`. Permite mostrar el nivel real y fijar un valor exacto.

### Encendido: Wake-on-LAN

Paquete mágico UDP al puerto 9 con la MAC de la tele (se aprende en la primera conexión). Requiere
*Encender con dispositivo móvil* activo y estar en la misma red de capa 2.

## API del puente

Todas bajo `/api/`. Las `POST` requieren `X-TV-Remote: 1` y cuerpo JSON.

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `status` | – | estado, nombre, encendido, volumen, teclado activo |
| GET | `apps` | – | `[{id, name}]` |
| GET | `events` | – | últimos eventos de la tele (depuración) |
| POST | `connect` | `{host}` | `{ok, message}` |
| POST | `disconnect` / `forget` | `{}` | `{ok}` |
| POST | `discover` | `{}` | `[{host, name, model}]` |
| POST | `key` | `{key, long?}` | `{ok}` |
| POST | `text` | `{text}` | `{ok}` |
| POST | `launch` | `{id}` | `{ok}` |
| POST | `youtube` | `{query}` | `{ok, mode}` |
| POST | `volume` | `{level}` | `{ok, volume}` |
| POST | `wake` | `{}` | `{ok, message}` |

Errores: `400` entrada inválida, `401` falta contraseña, `403` host/origen/usuario no permitido,
`409` la tele no está disponible, `429` demasiados intentos.

## Interfaz

- Rutas relativas (`api/...`, `static/...`) para poder publicarse en una subruta.
- Dos vistas en `body[data-view]`: `control` (solo el control, default bajo 860 px) y `full`. La elección se guarda en `localStorage`. La configuración (`#config`) está oculta y se abre sola si no hay tele elegida, si fue rechazada o si falta la contraseña.
- `static/manifest.webmanifest` permite instalarla como app en el teléfono.
- Sin scripts ni estilos en línea, para que la política de contenido (CSP) sea estricta.
- Los íconos son mapas de 8×8 dibujados como rectángulos SVG (`ICONS` en `app.js`).
- La curvatura del tubo es un `clip-path: polygon()` con bordes parabólicos (profundidad en `--bx` y `--by`).
- La estática de la pantalla es un `canvas` de 160×90 escalado con `image-rendering: pixelated`.
- Los sonidos se sintetizan con Web Audio (`SFX` en `app.js`): osciladores y ruido filtrado, sin archivos de audio. El contexto se crea recién con el primer gesto del usuario, como exige el navegador.
- Respeta `prefers-reduced-motion`: sin animación de encendido, parpadeo ni estática animada.

## Voz

1. `SpeechRecognition` del navegador transcribe (`es-AR`, o el idioma del navegador si es español).
2. `parseVoice(frase, apps)` en `voice.js` normaliza (minúsculas, sin acentos) y devuelve una acción:
   `{type: "key", key, times}`, `{type: "volume", level}`, `{type: "launch", id}`,
   `{type: "youtube", query}` o `{type: "text", text}`. Si no entiende, `null`.
3. `runVoice` en `app.js` la ejecuta con las mismas llamadas a la API que los botones.

El orden de las reglas importa: búsquedas y texto primero, después volumen, apps y por último
teclas sueltas. Para sumar frases, agregá una entrada a `KEYS` o un alias a `ALIASES` y su caso en
`tests/test_voice.js`.

## Idiomas, temas y modo demo

- **Idiomas** (`static/i18n.js`): un diccionario con las mismas claves en español e inglés. El HTML
  marca qué traducir con `data-i18n`, `data-i18n-html`, `data-i18n-ph`, `data-i18n-title` y
  `data-i18n-aria`. El idioma inicial sale del navegador y la elección se guarda en `localStorage`.
  La interfaz manda `X-Lang` en cada pedido y el server responde en ese idioma (`MESSAGES` y `tr()`
  en `server.py`). `tests/test_i18n.js` verifica que no falte ninguna clave.
- **Temas**: cada tema pisa las variables de color en `body[data-theme]` (`style.css`). Para sumar
  uno: un bloque de variables, su nombre en `THEMES` (`app.js`) y su texto `theme.<nombre>` en el diccionario.
- **Vistas**: `body[data-view]` vale `full` (la tele, que se maneja con el panel) o `control` (solo
  el control remoto, sin gabinete; default bajo 860 px).
- **Modo demo**: con `?demo` en la URL, o cuando la página está alojada sin API detrás, `app.js`
  reemplaza las llamadas al server por una tele simulada (`demoApi`). Sirve para mostrar el proyecto
  en un hosting público y para grabar tutoriales sin tocar una tele real.
- **Tipografía**: las dos fuentes pixel se usan solo en múltiplos de su grilla (8 px y 16 px), sin
  ligaduras ni suavizado, para que no se deformen las letras.
- **Seguro de repetición**: mantener apretado un botón repite hasta 15 veces y se corta al soltar en
  cualquier parte, al perder el foco la ventana o al ocultarse la pestaña.

## Agregar otra marca de tele

`SamsungTV` es la única clase que conoce el protocolo. Para otra marca alcanza con una clase que
exponga los mismos métodos (`connect`, `key`, `text`, `apps`, `launch`, `info`, `discover`,
`set_volume`, `wake`, `youtube`) y pasarla a `make_handler`.
