'use strict';
// Intérprete de comandos de voz: frase → acción. Entiende español e inglés a la vez, sin importar
// el idioma de la interfaz. No toca el DOM, así se puede testear con Node (tests/test_voice.js).
// Devuelve null si no entiende.
(function (root) {
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\+/g, ' plus ').replace(/[.,;:!?¿¡"'“”]/g, ' ').replace(/\s+/g, ' ').trim();

  const NUM = {
    un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
    one: 1, once: 1, two: 2, twice: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  const NUM_RE = new RegExp(`\\b(\\d{1,3}|${Object.keys(NUM).join('|')})\\b`);
  const number = (t) => {
    const m = t.match(NUM_RE);
    return m ? (NUM[m[1]] ?? parseInt(m[1], 10)) : null;
  };
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  const UP = /\b(subi|subir|sube|subile|subime|aumenta|aumentar|mas fuerte|mas alto|mas volumen|volumen arriba|volume up|louder|turn (it )?up|turn up the volume|increase|raise)\b/;
  const DOWN = /\b(baja|bajar|bajale|bajame|reduci|reducir|mas bajo|mas despacio|menos volumen|volumen abajo|volume down|quieter|softer|turn (it )?down|turn down the volume|decrease|lower)\b/;

  // Orden importa: lo más específico primero.
  const KEYS = [
    [/\b(silencio|silenciar|silencia|mute|unmute|mutear|mutea|callate|sin sonido|silence)\b/, 'mute'],
    [/\b(canal siguiente|siguiente canal|subir canal|canal mas|next channel|channel up)\b/, 'ch_up'],
    [/\b(canal anterior|anterior canal|bajar canal|canal menos|previous channel|last channel|channel down)\b/, 'ch_down'],
    [/\b(apaga|apagar|apagala|apagalo|prende|prender|prendela|encende|encender|encendela|turn off|turn on|switch off|switch on|shut down|power off|power on|power)\b/, 'power'],
    [/\b(pausa|pausar|pausalo|pausala|frena|frenar|detener|detene|pause|stop)\b|^(para|parar)$/, 'pause'],
    [/\b(play|reproducir|reproduci|continuar|continua|seguir|segui|reanudar|reanuda|resume|continue)\b/, 'play'],
    [/\b(adelantar|adelanta|avanzar|avanza|fast forward|forward|skip)\b/, 'ff'],
    [/\b(retroceder|retrocede|rebobinar|rebobina|rewind)\b/, 'rewind'],
    [/\b(inicio|home|menu principal|pantalla principal|main menu)\b/, 'home'],
    [/\b(atras|volver|volve|regresar|regresa|go back|back|return)\b/, 'back'],
    [/\b(salir|sali|cerrar|cerra|exit|close|quit)\b/, 'exit'],
    [/\b(fuente|entrada|hdmi|source|input)\b/, 'input'],
    [/\b(ajustes|configuracion|menu|settings)\b/, 'menu'],
    [/\b(informacion|info|information)\b/, 'info'],
    [/\b(arriba|up)\b/, 'up', true],
    [/\b(abajo|down)\b/, 'down', true],
    [/\b(izquierda|left)\b/, 'left', true],
    [/\b(derecha|right)\b/, 'right', true],
    [/\b(ok|okay|okey|aceptar|acepta|entrar|entra|enter|seleccionar|selecciona|elegir|elegi|dale|select|confirm)\b/, 'ok'],
  ];

  // "Disney+" también se dice "disney" o "disney plus"; "Prime Video", "prime"; "Max", "hbo".
  const ALIASES = { max: ['hbo', 'hbo max'], 'prime video': ['prime', 'amazon', 'amazon prime'], internet: ['navegador', 'browser'] };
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

    // "buscá gatos en youtube", "search cats on youtube", "youtube gatos", "buscar gatos"
    if ((m = t.match(/^(?:busca|buscar|buscame|pone|poner|poneme|reproduci|reproducir)\s+(.+?)\s+en (?:el )?youtube$/))
      || (m = t.match(/^(?:search for|search|find|look up|play|put on)\s+(.+?)\s+on youtube$/))
      || (m = t.match(/^(?:busca|buscar|buscame)(?: en (?:el )?youtube)?\s+(.+)$/))
      || (m = t.match(/^(?:search youtube for|search for|search|find|look up)\s+(.+)$/))
      || (m = t.match(/^youtube\s+(.+)$/))) {
      return { type: 'youtube', query: m[1] };
    }
    // "escribí hola mundo", "type hello world"
    if ((m = t.match(/^(?:escribi|escribir|escribime|tipea|tipear|type|write)\s+(.+)$/))) {
      return { type: 'text', text: m[1] };
    }
    // volumen: "volumen 20", "set the volume to 15", "subí el volumen", "volume down five"
    const channel = /\b(canal|channel)\b/.test(t); // "subir canal" no es volumen
    const up = !channel && UP.test(t);
    const down = !channel && DOWN.test(t);
    if (/\b(volumen|volume)\b/.test(t) || up || down) {
      const n = number(t.replace(/\b(mas|turn it|turn)\b/g, ''));
      if (up || down) return { type: 'key', key: up ? 'vol_up' : 'vol_down', times: clamp(n ?? 3, 1, 20) };
      if (n !== null) return { type: 'volume', level: clamp(n, 0, 100) };
    }
    // "abrí netflix", "open disney", "netflix"
    const app = findApp(t, apps);
    if (app) return { type: 'launch', id: app.id, name: String(app.name) };

    for (const [re, key, repeatable] of KEYS) {
      if (re.test(t)) return { type: 'key', key, times: repeatable ? clamp(number(t) ?? 1, 1, 10) : 1 };
    }
    return null;
  }

  root.parseVoice = parseVoice;
})(typeof window !== 'undefined' ? window : globalThis);
