'use strict';
// Textos de la interfaz en español e inglés. El HTML marca qué traducir con data-i18n (texto),
// data-i18n-html (texto con marcas), data-i18n-ph (placeholder), data-i18n-title y data-i18n-aria.
(function (root) {
  const DICT = {
    es: {
      'doc.title': 'TV Remote · control retro para Samsung TV',
      'view.title': 'Cambiar entre solo el control y la vista con todos los paneles',
      'view.full': 'VER TODO', 'view.control': 'SOLO CONTROL',
      'sfx.on': 'Sonido activado: tocá para silenciar (S)', 'sfx.off': 'Sonido silenciado: tocá para activar (S)',
      'cfg.title': 'Conexión, requisitos y atajos', 'cfg.aria': 'Configuración', 'lang.title': 'Cambiar idioma (English)',
      'status.none': 'Sin tele conectada',
      'demo.banner': 'Modo demo: tele simulada. Para controlar la tuya, instalalo en tu red (ver el README).',
      'demo.connected': 'Conectado a la tele simulada',
      'login.h': 'Acceso', 'login.p': 'Este control está protegido. Escribí la contraseña de acceso.',
      'login.ph': 'Contraseña', 'login.btn': 'Entrar', 'login.ok': 'Acceso concedido.',
      'conn.h': 'Conexión', 'conn.ph': 'IP de la tele (ej. 192.168.1.50)', 'conn.connect': 'Conectar', 'conn.search': 'Buscar',
      'conn.missing': 'Escribí la IP de la tele o tocá Buscar.',
      'conn.connecting': 'Conectando… si es la primera vez, aceptá el permiso en la tele.',
      'disc.searching': 'Buscando en la red (unos segundos)…',
      'disc.none': 'No encontré teles Samsung. ¿Está encendida y en la misma red?',
      'disc.found': 'Encontré {n}. Tocá una para conectar.',
      'help.sum': 'Requisitos y ayuda',
      'help.1': '<b>No hace falta el modo desarrollador.</b> Alcanza con que la tele y este equipo estén en la misma red.',
      'help.2': 'La primera vez la tele pregunta si permitís este control: elegí <i>Permitir</i> con el control físico.',
      'help.3': 'Si lo rechazaste: Ajustes → General → Administrador de dispositivos externos → Administrador de conexión de dispositivos → Lista de dispositivos.',
      'help.4': 'Para prenderla desde acá: Ajustes → General → Red → Configuración de experto → <i>Encender con dispositivo móvil</i>.',
      'help.5': 'Si tu modelo tiene <i>IP remoto</i> en Configuración de experto, activalo.',
      'forget.btn': 'Olvidar esta tele', 'forget.done': 'Tele olvidada.',
      'forget.confirm': '¿Olvidar esta tele? Vas a tener que volver a aceptar el permiso en pantalla.',
      'keys.h': 'Atajos de teclado', 'keys.nav': 'navegar', 'keys.back': 'atrás', 'keys.home': 'inicio',
      'keys.vol': 'volumen / silencio', 'keys.media': 'play-pausa / retroceder / adelantar', 'keys.power': 'encender / apagar',
      'keys.type': 'escribir texto / buscar en YouTube', 'keys.exit': 'salir / opciones', 'keys.voice': 'hablar un comando',
      'keys.sfx': 'sonido sí / no', 'keys.space': 'Espacio',
      'remote.aria': 'Control remoto', 'remote.hint': 'FLECHAS · ENTER · ESC', 'voice.btn': 'VOZ', 'voice.title': 'Hablar (V)',
      'btn.power': 'Encender o apagar (P)', 'btn.input': 'Entrada / fuente', 'btn.menu': 'Ajustes / menú',
      'btn.up': 'Arriba', 'btn.left': 'Izquierda', 'btn.right': 'Derecha', 'btn.down': 'Abajo',
      'btn.back': 'Atrás (Backspace / Esc)', 'btn.home': 'Inicio (H)', 'btn.exit': 'Salir (X)',
      'btn.volup': 'Subir volumen (+)', 'btn.voldown': 'Bajar volumen (−)', 'btn.chup': 'Canal siguiente', 'btn.chdown': 'Canal anterior',
      'btn.rewind': 'Retroceder (,)', 'btn.play': 'Play / pausa (Espacio)', 'btn.ff': 'Adelantar (.)',
      'btn.mute': 'Silencio (M)', 'btn.tools': 'Opciones (O)',
      'vol.h': 'Volumen',
      'voice.h': 'Voz', 'voice.idle': 'Tocá <b>VOZ</b> o la tecla <kbd>V</kbd> y decí un comando.',
      'voice.examples': '"subí el volumen" · "volumen 20" · "abrí Netflix" · "buscá lofi en YouTube" · "pausa" · "abajo tres veces" · "apagá la tele"',
      'voice.listening': 'Escuchando…', 'voice.unknown': 'No entendí: "{text}"',
      'voice.unsupported': 'Este navegador no reconoce voz. Usá Chrome, Edge o Safari.',
      'voice.nostart': 'No pude iniciar el micrófono.', 'voice.error': 'Error de voz: {code}',
      'voice.err.not-allowed': 'Permití el micrófono para este sitio y probá de nuevo.',
      'voice.err.service-not-allowed': 'El navegador bloqueó el reconocimiento de voz.',
      'voice.err.no-speech': 'No escuché nada.', 'voice.err.audio-capture': 'No encuentro un micrófono.',
      'voice.err.network': 'El reconocimiento de voz necesita internet.',
      'voice.open': 'ABRIR {name}', 'voice.text': 'TEXTO: {text}', 'voice.volume': 'VOLUMEN {n}',
      'write.h': 'Escribir en la tele', 'write.ph': 'Con un teclado abierto en la tele (T)',
      'write.ph.live': 'Teclado abierto en la tele: escribí acá', 'write.send': 'Enviar',
      'yt.ph': 'Buscar en YouTube o pegar un link (Y)', 'yt.play': 'Reproduciendo en YouTube.', 'yt.search': 'Buscando "{q}" en YouTube.',
      'apps.load': 'Cargar', 'apps.hint': 'Conectá la tele y tocá Cargar.', 'apps.loading': 'Cargando…',
      'apps.none': 'La tele no informó apps.', 'apps.fail': 'No pude cargar las apps.', 'apps.opening': 'Abriendo {name}.',
      'credits.by': 'Desarrollado por', 'credits.aria': 'Desarrollado por Gaston Genaud, gastongenaud.com',
      'knob.ch': 'Canal: mitad derecha siguiente, mitad izquierda anterior', 'knob.theme': 'Color de pantalla: {name} (derecha siguiente, izquierda anterior)',
      'theme.green': 'fósforo verde', 'theme.amber': 'ámbar retro', 'theme.mono': 'monocromo blanco', 'theme.ice': 'azul hielo',
      'theme.laser': 'rojo láser', 'theme.synth': 'neón synthwave', 'theme.pocket': 'portátil del 89',
      'state.connecting': 'Esperando que aceptes en la tele…', 'state.denied': 'La tele rechazó la conexión',
      'state.offline': 'Sin conexión con la tele', 'state.none': 'Abrí CONFIG y conectá la tele',
      'state.cert_changed': 'El certificado de la tele cambió: tocá Olvidar y reconectá',
      'state.locked': 'Ingresá la contraseña de acceso', 'state.noserver': 'El server no responde',
      'osd.nosignal': 'SIN SEÑAL', 'osd.locked': 'BLOQUEADO', 'osd.standby': 'STANDBY', 'osd.live': 'TV / HDMI',
      'power.on': 'encendida', 'power.off': 'apagada',
      'key.back': 'ATRAS', 'key.home': 'INICIO', 'key.exit': 'SALIR', 'key.menu': 'MENU', 'key.tools': 'OPCIONES', 'key.mute': 'MUTE',
      'key.power': 'POWER', 'key.input': 'FUENTE', 'key.info': 'INFO', 'key.play_pause': 'PLAY/PAUSA', 'key.play': 'PLAY', 'key.pause': 'PAUSA',
    },
    en: {
      'doc.title': 'TV Remote · retro remote for Samsung TVs',
      'view.title': 'Switch between the remote only and the view with every panel',
      'view.full': 'SHOW ALL', 'view.control': 'REMOTE ONLY',
      'sfx.on': 'Sound on: click to mute (S)', 'sfx.off': 'Sound muted: click to unmute (S)',
      'cfg.title': 'Connection, requirements and shortcuts', 'cfg.aria': 'Settings', 'lang.title': 'Change language (Español)',
      'status.none': 'No TV connected',
      'demo.banner': 'Demo mode: simulated TV. To control yours, install it on your own network (see the README).',
      'demo.connected': 'Connected to the simulated TV',
      'login.h': 'Access', 'login.p': 'This remote is protected. Enter the access password.',
      'login.ph': 'Password', 'login.btn': 'Sign in', 'login.ok': 'Access granted.',
      'conn.h': 'Connection', 'conn.ph': 'TV IP address (e.g. 192.168.1.50)', 'conn.connect': 'Connect', 'conn.search': 'Search',
      'conn.missing': "Enter the TV's IP address or press Search.",
      'conn.connecting': 'Connecting… the first time, accept the prompt on the TV.',
      'disc.searching': 'Searching the network (a few seconds)…',
      'disc.none': 'No Samsung TVs found. Is it on and on the same network?',
      'disc.found': 'Found {n}. Pick one to connect.',
      'help.sum': 'Requirements and help',
      'help.1': '<b>Developer mode is not required.</b> The TV and this computer only need to be on the same network.',
      'help.2': 'The first time, the TV asks whether to allow this remote: choose <i>Allow</i> with the physical remote.',
      'help.3': 'If you denied it: Settings → General → External Device Manager → Device Connect Manager → Device List.',
      'help.4': 'To power it on from here: Settings → General → Network → Expert Settings → <i>Power On with Mobile</i>.',
      'help.5': 'If your model has <i>IP Remote</i> under Expert Settings, turn it on.',
      'forget.btn': 'Forget this TV', 'forget.done': 'TV forgotten.',
      'forget.confirm': 'Forget this TV? You will have to accept the prompt on screen again.',
      'keys.h': 'Keyboard shortcuts', 'keys.nav': 'navigate', 'keys.back': 'back', 'keys.home': 'home',
      'keys.vol': 'volume / mute', 'keys.media': 'play-pause / rewind / fast-forward', 'keys.power': 'power on / off',
      'keys.type': 'type text / search YouTube', 'keys.exit': 'exit / options', 'keys.voice': 'speak a command',
      'keys.sfx': 'sound on / off', 'keys.space': 'Space',
      'remote.aria': 'Remote control', 'remote.hint': 'ARROWS · ENTER · ESC', 'voice.btn': 'VOICE', 'voice.title': 'Speak (V)',
      'btn.power': 'Power on or off (P)', 'btn.input': 'Input / source', 'btn.menu': 'Settings / menu',
      'btn.up': 'Up', 'btn.left': 'Left', 'btn.right': 'Right', 'btn.down': 'Down',
      'btn.back': 'Back (Backspace / Esc)', 'btn.home': 'Home (H)', 'btn.exit': 'Exit (X)',
      'btn.volup': 'Volume up (+)', 'btn.voldown': 'Volume down (−)', 'btn.chup': 'Next channel', 'btn.chdown': 'Previous channel',
      'btn.rewind': 'Rewind (,)', 'btn.play': 'Play / pause (Space)', 'btn.ff': 'Fast-forward (.)',
      'btn.mute': 'Mute (M)', 'btn.tools': 'Options (O)',
      'vol.h': 'Volume',
      'voice.h': 'Voice', 'voice.idle': 'Press <b>VOICE</b> or the <kbd>V</kbd> key and say a command.',
      'voice.examples': '"volume up" · "volume 20" · "open Netflix" · "search lofi on YouTube" · "pause" · "down three times" · "turn off the TV"',
      'voice.listening': 'Listening…', 'voice.unknown': 'I didn\'t get that: "{text}"',
      'voice.unsupported': 'This browser has no speech recognition. Use Chrome, Edge or Safari.',
      'voice.nostart': 'Could not start the microphone.', 'voice.error': 'Voice error: {code}',
      'voice.err.not-allowed': 'Allow the microphone for this site and try again.',
      'voice.err.service-not-allowed': 'The browser blocked speech recognition.',
      'voice.err.no-speech': 'I heard nothing.', 'voice.err.audio-capture': 'No microphone found.',
      'voice.err.network': 'Speech recognition needs an internet connection.',
      'voice.open': 'OPEN {name}', 'voice.text': 'TEXT: {text}', 'voice.volume': 'VOLUME {n}',
      'write.h': 'Type on the TV', 'write.ph': 'With a keyboard open on the TV (T)',
      'write.ph.live': 'Keyboard open on the TV: type here', 'write.send': 'Send',
      'yt.ph': 'Search YouTube or paste a link (Y)', 'yt.play': 'Playing on YouTube.', 'yt.search': 'Searching "{q}" on YouTube.',
      'apps.load': 'Load', 'apps.hint': 'Connect the TV and press Load.', 'apps.loading': 'Loading…',
      'apps.none': 'The TV reported no apps.', 'apps.fail': 'Could not load the apps.', 'apps.opening': 'Opening {name}.',
      'credits.by': 'Developed by', 'credits.aria': 'Developed by Gaston Genaud, gastongenaud.com',
      'knob.ch': 'Channel: right half next, left half previous', 'knob.theme': 'Screen color: {name} (right next, left previous)',
      'theme.green': 'green phosphor', 'theme.amber': 'retro amber', 'theme.mono': 'white monochrome', 'theme.ice': 'ice blue',
      'theme.laser': 'laser red', 'theme.synth': 'synthwave neon', 'theme.pocket': "'89 handheld",
      'state.connecting': 'Waiting for you to accept on the TV…', 'state.denied': 'The TV rejected the connection',
      'state.offline': 'No connection to the TV', 'state.none': 'Open CONFIG and connect the TV',
      'state.cert_changed': 'The TV certificate changed: press Forget and reconnect',
      'state.locked': 'Enter the access password', 'state.noserver': 'The server is not responding',
      'osd.nosignal': 'NO SIGNAL', 'osd.locked': 'LOCKED', 'osd.standby': 'STANDBY', 'osd.live': 'TV / HDMI',
      'power.on': 'on', 'power.off': 'off',
      'key.back': 'BACK', 'key.home': 'HOME', 'key.exit': 'EXIT', 'key.menu': 'MENU', 'key.tools': 'OPTIONS', 'key.mute': 'MUTE',
      'key.power': 'POWER', 'key.input': 'SOURCE', 'key.info': 'INFO', 'key.play_pause': 'PLAY/PAUSE', 'key.play': 'PLAY', 'key.pause': 'PAUSE',
    },
  };

  const KEY = 'tv-remote-lang';
  const listeners = [];
  let lang = localStorage.getItem(KEY);
  if (!DICT[lang]) lang = (navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en';

  function t(key, vars) {
    let s = DICT[lang][key] ?? DICT.es[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  }
  function apply() {
    document.documentElement.lang = lang;
    document.title = t('doc.title');
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    // data-i18n-html: solo textos de este diccionario (confiables), con <b>, <i> o <kbd>.
    document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  }
  function setLang(next) {
    if (!DICT[next]) return;
    lang = next;
    localStorage.setItem(KEY, next);
    apply();
    listeners.forEach((fn) => fn(next));
  }

  root.I18N = {
    t, apply, setLang,
    onChange: (fn) => listeners.push(fn),
    get lang() { return lang; },
    get keys() { return { es: Object.keys(DICT.es), en: Object.keys(DICT.en) }; },
  };
})(window);
