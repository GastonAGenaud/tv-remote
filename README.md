# tv-remote

Control remoto web para teles Samsung (Tizen), desde la compu, por la red local.

```bash
python3 server.py            # http://localhost:8765
python3 server.py --host 0.0.0.0   # usarlo también desde el celular (cualquiera en la LAN controla la tele)
```

Requisitos: Python 3. Sin dependencias.

## Cómo funciona
- La tele expone un WebSocket en `wss://IP:8002/api/v2/channels/samsung.remote.control`.
- La primera conexión muestra un aviso en la tele ("Control PC"): al aceptar devuelve un token.
- IP, token y MAC quedan en `~/.config/tv-remote/config.json`; después reconecta solo.
- Info y apps salen de la API REST `http://IP:8001/api/v2/`.

## Qué hace
- Flechas, OK, atrás, inicio, salir, volumen y canales (mantener = repetir), play/pausa, fuente, menú.
- Atajos de teclado (flechas, Enter, Esc, H, +/−, M, Espacio, P, T, X, O).
- Escribir texto cuando hay un teclado abierto en la tele.
- Abrir apps instaladas (lista de appIds conocidos filtrada por lo instalado).
- Encender por Wake-on-LAN: requiere *Encender con dispositivo móvil* activado en la tele.

## Si la tele rechaza la conexión
Ajustes → General → Administrador de dispositivos externos → Administrador de conexión de
dispositivos → Lista de dispositivos, y habilitar "Control PC".
