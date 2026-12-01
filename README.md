# tv-remote

Control remoto web para Android TV / Google TV, desde la compu, vía ADB por red.

```bash
python3 server.py            # http://localhost:8765
python3 server.py --host 0.0.0.0   # usarlo también desde el celular (cualquiera en la LAN controla la tele)
```

Requisitos: `adb` (Android SDK o `brew install android-platform-tools`) y Python 3. Sin dependencias.

## Primera vez en la tele
1. Ajustes → Sistema → Acerca de → 7 toques en *Compilación del SO*.
2. Opciones de desarrollador → *Depuración USB* (y *Depuración por red* si aparece).
3. En la web: **Buscar** o escribir la IP → **Conectar** → en la tele, *Permitir siempre*.

La última tele queda en `~/.config/tv-remote/config.json` y se reconecta sola.

## Qué hace
- D-pad, OK, atrás, inicio, volumen (mantener = repetir), play/pausa, power, entrada, ajustes.
- Atajos de teclado (flechas, Enter, Esc, H, +/−, M, Espacio, P, T, S).
- Escribir texto en buscadores, abrir apps instaladas, ver la pantalla en vivo (`screencap`).

Las teclas van por un `adb shell` persistente para bajar la latencia.
