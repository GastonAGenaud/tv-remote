# TV·REMOTE

[English](README.md) · **Español**

Un control remoto web para teles **Samsung (Tizen)** con forma de televisor de tubo con gabinete de
madera. Corre en tu propia red, sin nube y sin dependencias: un archivo Python y una página.

![Demo de TV·REMOTE](docs/media/demo-es.gif)

**Videos tutoriales:** [recorrido de 1 minuto](docs/media/tutorial-es.mp4) ·
[control en el celular](docs/media/tutorial-mobile.mp4) · [in English](docs/media/tutorial-en.mp4)

## Qué hace

- **Control completo**: cruceta, OK, atrás, inicio, salir, volumen, canales, reproducción, fuente, menú.
- **Dos vistas**: la *tele* (gabinete de madera que se maneja con sus perillas y botones) y *solo control* (la que abre en el celular).
- **Volumen real**: lee y fija el volumen de la tele, y lo muestra como un cartel sobre la pantalla.
- **Apps**: lista las instaladas, las abre y muestra cuál está en primer plano.
- **YouTube**: abre una búsqueda o reproduce un link pegado.
- **Voz**: decí "subí el volumen", "abrí Netflix" o "buscá lofi en YouTube", en español o en inglés.
- **Texto**: escribe en la tele cuando hay un teclado de Samsung abierto.
- **Encendido**: apaga la tele, y la prende por Wake-on-LAN si la tele lo permite.
- **Retro**: vidrio curvo, scanlines, nieve cuando no hay señal, apagado de tubo, sonidos 8-bit y siete temas de color.
- **Español e inglés**: interfaz, mensajes del server y comandos de voz.
- **Seguro por defecto**: solo escucha en `localhost`; para exponerlo exige contraseña o identidad de Tailscale.

## Qué necesitás

| | |
|---|---|
| Tele | Una Samsung smart con Tizen (2016 en adelante), en la misma red que la compu donde corre TV·REMOTE. |
| Modo desarrollador | **No hace falta.** TV·REMOTE usa el mismo canal de control remoto que la app de Samsung para el celular. (La tele usada en las pruebas tenía el modo desarrollador activo; nada de esto depende de eso.) |
| Primera conexión | La tele muestra un aviso preguntando si permitís el dispositivo. Elegí **Permitir** con el control físico. Lo pide una sola vez. |
| Ajustes opcionales en la tele | *Encender con dispositivo móvil* (Ajustes → General → Red → Configuración de experto) para prenderla desde acá. Si tu modelo tiene *IP remoto* en ese mismo menú, activalo. |
| Compu | Python 3.9 o superior, o Docker. No hay nada que instalar con `pip`. |

## Probarlo en tu compu

```bash
git clone https://github.com/GastonAGenaud/tv-remote.git
cd tv-remote
python3 server.py
```

Abrí <http://localhost:8765>, tocá **CONFIG**, después **Buscar**, y elegí tu tele.

¿No tenés una tele a mano? Abrí <http://localhost:8765/?demo> y probalo con una simulada.

## Instalarlo en tu propio server

Para usarlo desde el celular o cualquier otro dispositivo, corrélo en una máquina que quede prendida
(un server casero, una Raspberry Pi, un NAS) dentro de la misma red que la tele:

```bash
cp .env.example .env      # definí TV_REMOTE_TOKEN
mkdir -p data
docker compose up -d --build
```

El contenedor publica solo en `127.0.0.1:8765`. Ponelo detrás de HTTPS en una red privada; el
[runbook](docs/RUNBOOK.md) explica cómo hacerlo con Tailscale para que solo vos puedas entrar.

## Preguntas frecuentes

**¿Puedo usar una versión alojada (Vercel, Netlify, cualquier sitio público) para controlar mi tele?**
No. Un server en internet no llega a una tele que está en tu red privada, y no conviene abrir la
tele a internet. TV·REMOTE es autohospedado por diseño. Una copia alojada solo puede correr en modo
demo, con una tele simulada.

**¿Es seguro usarlo?**
Solo escucha en `localhost` salvo que le digas otra cosa, y se niega a arrancar en una interfaz
pública sin contraseña o sin lista de usuarios permitidos. Además bloquea pedidos que vengan de
otros sitios web, limita los intentos de contraseña, solo habla con IPs privadas y fija el
certificado de la tele. El detalle, y lo que *no* cubre: [SEGURIDAD](docs/SECURITY.md).

**¿Tengo que activar las opciones de desarrollador en la tele?**
No. Solo aceptás el aviso en pantalla la primera vez.

**¿Puede mostrar lo que se ve en la tele?**
No. Samsung no entrega la imagen por red. TV·REMOTE muestra el estado de la tele: encendido,
volumen y app en primer plano.

**¿Lo puedo usar desde el celular?**
Sí, una vez que corre en un server de tu red. En el celular abre en la vista solo control, y se
puede instalar desde el menú del navegador con *Agregar a pantalla de inicio*.

**¿La voz funciona en todos lados?**
Usa el reconocimiento de voz del navegador: Chrome, Edge o Safari, con HTTPS o en `localhost`. En
Chrome el audio va a Google para transcribirlo, solo mientras el botón está en rojo.

## Vistas y controles

| Botón | Hace |
|---|---|
| `SOLO CONTROL` / `VER TODO` | alterna entre el control y la tele de madera con sus paneles |
| parlante | silencia los efectos de sonido (`S`) |
| `CONFIG` | conexión, requisitos y atajos de teclado |
| `ES` / `EN` | cambia el idioma |

En el gabinete: los dos botones redondos cambian el volumen, la perilla **CH** cambia de canal
(mitad derecha siguiente, mitad izquierda anterior; también con la rueda del mouse), la perilla
**COLOR** recorre los siete temas, la llave negra silencia la tele y la roja la enciende o apaga.

## Comandos de voz

Tocá **VOZ** o la tecla `V` y hablá.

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

Los equivalentes en inglés funcionan a la vez ("volume up", "open Netflix", "search lofi on
YouTube"). La frase se interpreta en tu navegador (`static/voice.js`); al server solo llega la acción.

## Atajos de teclado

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
| `TV_REMOTE_CONFIG` | `~/.config/tv-remote/config.json` | Dónde guarda IP, token y huella del certificado de la tele. |

Si `TV_REMOTE_HOST` no es local y no hay contraseña ni usuarios de Tailscale, el server se niega a arrancar.

## Compatibilidad y límites

Probado en una Samsung AU7000 (Tizen, 2021). Debería funcionar en teles Samsung de 2016 en adelante
que expongan el puerto 8002.

- Escribir texto solo funciona con el teclado de Samsung; YouTube y Netflix usan el suyo.
- La lista de apps sale de un catálogo de IDs conocidos (`KNOWN_APPS` en `server.py`).
- Wake-on-LAN necesita estar en la misma red de capa 2 que la tele (no funciona desde Docker en modo bridge).
- Los videos tutoriales se grabaron en modo demo: muestran una tele simulada y no tienen sonido.

## Documentación

- [Implementación](docs/IMPLEMENTATION.md): arquitectura y protocolos de la tele.
- [Seguridad](docs/SECURITY.md): modelo de amenazas y controles.
- [Runbook](docs/RUNBOOK.md): despliegue, operación y diagnóstico.

## Tests

```bash
python3 -m unittest discover -s tests -v   # server
node --test tests/test_voice.js            # comandos de voz, los dos idiomas
node --test tests/test_i18n.js             # traducciones
```

## Créditos

Hecho por **Gaston Genaud** · [gastongenaud.com](https://gastongenaud.com) · Licencia [MIT](LICENSE).

No está afiliado a Samsung. Samsung y Tizen son marcas de sus respectivos dueños.
