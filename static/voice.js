'use strict';
// Intérprete de comandos de voz: texto → acción. No toca el DOM, así se puede testear con Node
// (tests/test_voice.js). Devuelve null si no entiende.
(function (root) {
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\+/g, ' plus ').replace(/[.,;:!?¿¡"'“”]/g, ' ').replace(/\s+/g, ' ').trim();

  const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
  const NUM_RE = /\b(\d{1,3}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/;
  const number = (t) => {
    const m = t.match(NUM_RE);
    return m ? (NUM[m[1]] ?? parseInt(m[1], 10)) : null;
  };
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  const UP = /\b(subi|subir|sube|subile|subime|aumenta|aumentar|mas fuerte|mas alto|mas volumen|volumen arriba)\b/;
  const DOWN = /\b(baja|bajar|bajale|bajame|reduci|reducir|mas bajo|mas despacio|menos volumen|volumen abajo)\b/;

  // Orden importa: lo más específico primero.
  const KEYS = [
    [/\b(silencio|silenciar|silencia|mute|mutear|mutea|callate|sin sonido)\b/, 'mute', 'SILENCIO'],
    [/\b(canal siguiente|siguiente canal|subir canal|canal mas)\b/, 'ch_up', 'CANAL +'],
    [/\b(canal anterior|anterior canal|bajar canal|canal menos)\b/, 'ch_down', 'CANAL -'],
    [/\b(pausa|pausar|pausalo|pausala|frena|frenar|detener|detene)\b|^(para|parar)$/, 'pause', 'PAUSA'],
    [/\b(play|reproducir|reproduci|continuar|continua|seguir|segui|reanudar|reanuda)\b/, 'play', 'PLAY'],
    [/\b(adelantar|adelanta|avanzar|avanza)\b/, 'ff', 'ADELANTAR'],
    [/\b(retroceder|retrocede|rebobinar|rebobina)\b/, 'rewind', 'RETROCEDER'],
    [/\b(apaga|apagar|apagala|apagalo|prende|prender|prendela|encende|encender|encendela)\b/, 'power', 'POWER'],
    [/\b(inicio|home|menu principal|pantalla principal)\b/, 'home', 'INICIO'],
    [/\b(atras|volver|volve|regresar|regresa)\b/, 'back', 'ATRAS'],
    [/\b(salir|sali|cerrar|cerra)\b/, 'exit', 'SALIR'],
    [/\b(fuente|entrada|hdmi)\b/, 'input', 'FUENTE'],
    [/\b(ajustes|configuracion|menu)\b/, 'menu', 'MENU'],
    [/\b(informacion|info)\b/, 'info', 'INFO'],
    [/\barriba\b/, 'up', 'ARRIBA', true],
    [/\babajo\b/, 'down', 'ABAJO', true],
    [/\bizquierda\b/, 'left', 'IZQUIERDA', true],
    [/\bderecha\b/, 'right', 'DERECHA', true],
    [/\b(ok|okay|okey|aceptar|acepta|entrar|entra|enter|seleccionar|selecciona|elegir|elegi|dale)\b/, 'ok', 'OK'],
  ];

  // "Disney+" también se dice "disney" o "disney plus"; "Prime Video", "prime"; "Max", "hbo".
  const ALIASES = { max: ['hbo', 'hbo max'], 'prime video': ['prime', 'amazon', 'amazon prime'], internet: ['navegador'] };
  function appNames(name) {
    const n = norm(name);
    const first = n.split(' ')[0];
    return [...new Set([n, n.replace(/ plus$/, ''), ...(first.length >= 4 ? [first] : []), ...(ALIASES[n] || [])])];
  }
  function findApp(t, apps) {
    let best = null;
    for (const app of apps) {
      for (const name of appNames(app.name)) {
        const re = new RegExp(`(^|\\s)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\s)`);
        if (re.test(t) && (!best || name.length > best.len)) best = { app, len: name.length };
      }
    }
    return best && best.app;
  }

  function parseVoice(raw, apps = []) {
    const t = norm(raw);
    if (!t) return null;
    let m;

    // "buscá gatos en youtube", "youtube gatos", "buscar gatos"
    if ((m = t.match(/^(?:busca|buscar|buscame|pone|poner|poneme|reproduci|reproducir)\s+(.+?)\s+en (?:el )?youtube$/))
      || (m = t.match(/^(?:busca|buscar|buscame)(?: en (?:el )?youtube)?\s+(.+)$/))
      || (m = t.match(/^youtube\s+(.+)$/))) {
      return { type: 'youtube', query: m[1], label: `YOUTUBE: ${m[1].toUpperCase()}` };
    }
    // "escribí hola mundo"
    if ((m = t.match(/^(?:escribi|escribir|escribime|tipea|tipear)\s+(.+)$/))) {
      return { type: 'text', text: m[1], label: `TEXTO: ${m[1].toUpperCase()}` };
    }
    // volumen: "volumen 20", "poné el volumen en 15", "subí el volumen", "bajá 5"
    const channel = /\bcanal\b/.test(t); // "subir canal" no es volumen
    const up = !channel && UP.test(t);
    const down = !channel && DOWN.test(t);
    if (/\bvolumen\b/.test(t) || up || down) {
      const n = number(t.replace(/\bmas\b/g, ''));
      if (up || down) {
        const times = clamp(n ?? 3, 1, 20);
        return { type: 'key', key: up ? 'vol_up' : 'vol_down', times, label: `VOL ${up ? '+' : '-'}${times}` };
      }
      if (n !== null) return { type: 'volume', level: clamp(n, 0, 100), label: `VOLUMEN ${clamp(n, 0, 100)}` };
    }
    // "abrí netflix", "poné disney", "netflix"
    const app = findApp(t, apps);
    if (app) return { type: 'launch', id: app.id, label: `ABRIR ${String(app.name).toUpperCase()}` };

    for (const [re, key, label, repeatable] of KEYS) {
      if (!re.test(t)) continue;
      const times = repeatable ? clamp(number(t) ?? 1, 1, 10) : 1;
      return { type: 'key', key, times, label: times > 1 ? `${label} x${times}` : label };
    }
    return null;
  }

  root.parseVoice = parseVoice;
})(typeof window !== 'undefined' ? window : globalThis);
