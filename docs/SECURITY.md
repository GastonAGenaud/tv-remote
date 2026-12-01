[English](en/SECURITY.md)

# Seguridad

Quien llega a esta API maneja tu tele: enciende, cambia el volumen, abre apps. El diseño parte de
que **nadie más que vos** debería llegar.

## Modelo de amenazas

| Amenaza | Ejemplo | Control |
|---|---|---|
| Alguien en tu red abre la interfaz | Invitado en el WiFi | Escucha solo en `127.0.0.1`; para exponerla exige contraseña o identidad de Tailscale. |
| Una web maliciosa usa tu navegador contra `localhost` | CSRF desde cualquier página | Cabecera `X-TV-Remote` + JSON (fuerzan un preflight CORS que nunca se responde) y chequeo de `Origin`. |
| DNS rebinding | Dominio ajeno que resuelve a `127.0.0.1` | Lista de `Host` permitidos. |
| Fuerza bruta de la contraseña | Script probando claves | Bloqueo por IP tras 8 fallos por minuto, comparación en tiempo constante. |
| Usar el puente para llegar a otros equipos | `connect` a una IP pública o al router | Solo IPv4 privadas, sin loopback ni link-local; `discover` limitado a una subred privada chica. |
| Inyección en comandos a la tele | Teclas o IDs armados | Listas cerradas y expresiones regulares para teclas y `appId`; límites de largo. |
| Suplantar la tele | Otro equipo toma su IP | Huella SHA-256 del certificado fijada en la primera conexión; si cambia, no conecta. |
| Robo del token de la tele | Lectura del archivo de configuración | Archivo con permisos `600`, fuera del repo (`data/` y `.env` ignorados). |
| XSS o clickjacking | Contenido inyectado, página embebida | CSP sin scripts ni estilos en línea, `frame-ancestors 'self'`, `X-Frame-Options`, `nosniff`. |
| Agotamiento de recursos | Conexiones colgadas, cuerpos enormes | Timeout de socket de 20 s, cuerpo máximo de 4 KB. |
| Fuga de información | Trazas de error, versión de Python | Errores internos genéricos al cliente; cabecera `Server` sin versión. |

## Cambiar el puerto, ¿sirve?

Poco. Cambiar el puerto solo esquiva escaneos automáticos de puertos conocidos: es oscuridad, no
seguridad. Un escaneo completo lo encuentra en segundos. Usalo si querés menos ruido, pero las
defensas reales son, en orden:

1. **No exponerlo**: dejarlo en `127.0.0.1` y llegar por una red privada (Tailscale, WireGuard).
2. **Autenticación**: contraseña larga o identidad de Tailscale.
3. **HTTPS**: que lo dé el proxy (`tailscale serve` lo hace solo).

Nunca lo publiques en internet con un port-forward del router ni con Tailscale Funnel.

## Formas de acceso

| Escenario | Configuración |
|---|---|
| Solo en esta compu | Nada: default. |
| Desde tu tailnet | Contenedor en `127.0.0.1` + `tailscale serve` + `TV_REMOTE_TAILSCALE_USERS`. |
| Desde la red local | `TV_REMOTE_HOST=0.0.0.0` + `TV_REMOTE_TOKEN` + `TV_REMOTE_ALLOWED_HOSTS`. Sin HTTPS: la contraseña viaja en claro por tu LAN. |

### Identidad de Tailscale

`tailscale serve` agrega la cabecera `Tailscale-User-Login` con el usuario del tailnet que hace el
pedido. Con `TV_REMOTE_TAILSCALE_USERS` el puente solo acepta esos logins. La cabecera es confiable
únicamente si el puente no es alcanzable por otro camino: por eso Docker publica solo en
`127.0.0.1`. Cualquier proceso de esa misma máquina puede falsificarla; si eso te preocupa, sumá
`TV_REMOTE_TOKEN` como segunda capa.

### Contraseña

Se manda en `Authorization: Bearer` y el navegador la guarda en `localStorage`. Usá una de al menos
24 caracteres aleatorios. Para rotarla, cambiá `TV_REMOTE_TOKEN` y reiniciá.

## Micrófono

La cabecera `Permissions-Policy` habilita el micrófono solo para la propia página (`microphone=(self)`);
cámara y ubicación siguen bloqueadas. El micrófono se abre únicamente al tocar **VOZ** y el navegador
pide permiso la primera vez. El reconocimiento es del navegador: en Chrome el audio viaja a Google.
Si eso no te sirve, no uses el botón: el resto funciona igual. Embebido en otra página, el `iframe`
necesita `allow="microphone"`.

## Lo que este proyecto no resuelve

- Los protocolos de la tele (8001, 8080, 9197) no tienen autenticación: cualquiera en tu red local
  ya puede abrir apps o cambiar el volumen sin pasar por este puente. Si eso importa, poné la tele
  en una VLAN o red de invitados separada y dejá que solo el puente llegue a ella.
- El certificado de la tele es autofirmado: la primera conexión confía en lo que responde esa IP.
- El contenedor corre sin privilegios, con sistema de archivos de solo lectura y sin capabilities,
  pero comparte el kernel del host.

## Reportar un problema

Escribí a través de <https://gastongenaud.com> antes de publicar detalles.
