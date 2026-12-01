'use strict';
// tv-remote · interfaz. Rutas relativas para poder publicarse en una subruta (ej. /tv-remote/).

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = 'tv-remote-token';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Fuentes pixel: se cargan sin bloquear el primer dibujado; si no hay internet queda la monoespaciada del sistema.
const fonts = document.createElement('link');
fonts.rel = 'stylesheet';
fonts.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap';
document.head.append(fonts);

// ---------- íconos pixel art (8×8) ----------
const flipV = (rows) => [...rows].reverse();
const flipH = (rows) => rows.map((r) => [...r].reverse().join(''));
const transpose = (rows) => rows.map((_, x) => rows.map((r) => r[x]).join(''));
const UP = ['........', '...##...', '..####..', '.######.', '########', '........', '........', '........'];
const CHEV = ['........', '...##...', '..####..', '.##..##.', '##....##', '........', '........', '........'];
const REW = ['........', '...#...#', '..##..##', '.###.###', '.###.###', '..##..##', '...#...#', '........'];
const ICONS = {
  up: UP, down: flipV(UP), left: transpose(UP), right: flipH(transpose(UP)),
  chevup: CHEV, chevdown: flipV(CHEV), rewind: REW, ff: flipH(REW),
  power: ['...##...', '.#.##.#.', '#..##..#', '#..##..#', '#......#', '#......#', '.#....#.', '..####..'],
  input: ['########', '#......#', '#..#...#', '#.####.#', '#..#...#', '#......#', '########', '..####..'],
  menu: ['........', '#####.##', '........', '##.#####', '........', '####.###', '........', '........'],
  back: ['..#.....', '.##.....', '#######.', '.##...#.', '..#...#.', '......#.', '..#####.', '........'],
  home: ['...##...', '..####..', '.######.', '########', '.######.', '.##..##.', '.##..##.', '........'],
  exit: ['##....##', '.##..##.', '..####..', '...##...', '..####..', '.##..##.', '##....##', '........'],
  plus: ['........', '...##...', '...##...', '.######.', '.######.', '...##...', '...##...', '........'],
  minus: ['........', '........', '........', '.######.', '.######.', '........', '........', '........'],
  playpause: ['........', '#...#.#.', '##..#.#.', '###.#.#.', '###.#.#.', '##..#.#.', '#...#.#.', '........'],
  mute: ['...#....', '..##....', '####.#.#', '####..#.', '####.#.#', '..##....', '...#....', '........'],
  tools: ['........', '#.#####.', '........', '#.#####.', '........', '#.#####.', '........', '........'],
  info: ['...##...', '...##...', '........', '..###...', '...##...', '...##...', '..####..', '........'],
  instagram: ['.######.', '#.....##', '#.####.#', '#.#..#.#', '#.#..#.#', '#.####.#', '#......#', '.######.'],
  globe: ['..####..', '.#.##.#.', '#..##..#', '########', '########', '#..##..#', '.#.##.#.', '..####..'],
  mic: ['..####..', '..####..', '..####..', '#.####.#', '#.####.#', '.######.', '...##...', '..####..'],
};
const SVG = 'http://www.w3.org/2000/svg';
function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 8 8');
  svg.setAttribute('aria-hidden', 'true');
  ICONS[name].forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '#') return;
    const r = document.createElementNS(SVG, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1);
    svg.append(r);
  }));
  return svg;
}
document.querySelectorAll('[data-icon]').forEach((b) => b.prepend(icon(b.dataset.icon)));

// ---------- sonido: efectos 8-bit sintetizados (sin archivos de audio) ----------
const SFX_KEY = 'tv-remote-sfx';
let sfxOn = localStorage.getItem(SFX_KEY) !== 'off';
let actx = null;
// El navegador solo deja arrancar el audio tras un gesto: `gesture` lo crea, el resto solo lo usa si ya existe.
function audio(gesture) {
  if (!sfxOn) return null;
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!gesture || !AC) return null;
    actx = new AC();
  }
  if (actx.state === 'suspended') { if (!gesture) return null; actx.resume(); }
  return actx;
}
function tone(freq, dur, o = {}, gesture = false) {
  const a = audio(gesture);
  if (!a) return;
  const t = a.currentTime + (o.delay || 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = o.type || 'square';
  osc.frequency.setValueAtTime(freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(o.gain || 0.045, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function hiss(dur, gain = 0.04, gesture = false) {
  const a = audio(gesture);
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  const band = a.createBiquadFilter();
  const g = a.createGain();
  src.buffer = buf;
  band.type = 'bandpass'; band.frequency.value = 3200; band.Q.value = 0.6;
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(band).connect(g).connect(a.destination);
  src.start();
}
const SFX = {
  nav: (g) => tone(660, 0.035, {}, g),
  ok: (g) => { tone(880, 0.05, {}, g); tone(1320, 0.09, { delay: 0.05 }, g); },
  back: (g) => tone(440, 0.08, { to: 220 }, g),
  volUp: (g) => tone(990, 0.04, { type: 'triangle', gain: 0.08 }, g),
  volDown: (g) => tone(700, 0.04, { type: 'triangle', gain: 0.08 }, g),
  mute: (g) => tone(300, 0.09, { to: 150 }, g),
  power: (g) => { tone(120, 0.45, { type: 'sawtooth', to: 40, gain: 0.06 }, g); hiss(0.35, 0.05, g); },
  channel: (g) => { hiss(0.22, 0.05, g); tone(520, 0.05, { delay: 0.16 }, g); },
  media: (g) => tone(784, 0.05, { type: 'triangle', gain: 0.07 }, g),
  send: (g) => { tone(523, 0.05, {}, g); tone(659, 0.05, { delay: 0.05 }, g); tone(784, 0.09, { delay: 0.1 }, g); },
  // encendido de tubo: golpe grave, silbido que sube y nieve
  tubeOn: (g) => { tone(70, 0.14, { type: 'sine', gain: 0.22 }, g); tone(1800, 0.7, { type: 'sine', to: 14000, gain: 0.01, delay: 0.04 }, g); hiss(0.45, 0.03, g); },
  tubeOff: (g) => { tone(900, 0.3, { type: 'sine', to: 60, gain: 0.05 }, g); hiss(0.2, 0.03, g); },
  listen: (g) => { tone(520, 0.06, { type: 'triangle', gain: 0.08 }, g); tone(1040, 0.1, { type: 'triangle', gain: 0.08, delay: 0.07 }, g); },
  error: (g) => { tone(150, 0.12, { type: 'sawtooth', gain: 0.06 }, g); tone(110, 0.2, { type: 'sawtooth', gain: 0.06, delay: 0.12 }, g); },
};
const KEY_SFX = {
  up: 'nav', down: 'nav', left: 'nav', right: 'nav', ok: 'ok', back: 'back', exit: 'back', home: 'ok',
  vol_up: 'volUp', vol_down: 'volDown', mute: 'mute', power: 'power', input: 'channel', ch_up: 'channel', ch_down: 'channel',
  play_pause: 'media', rewind: 'media', ff: 'media',
};
function setSfx(on) {
  sfxOn = on;
  localStorage.setItem(SFX_KEY, on ? 'on' : 'off');
  $('sfx').textContent = on ? 'SONIDO ON' : 'SONIDO OFF';
  $('sfx').setAttribute('aria-pressed', String(on));
  if (on) SFX.ok(true);
}

// ---------- API ----------
let token = localStorage.getItem(TOKEN_KEY) || '';
async function api(path, body) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const opts = { headers };
  if (body !== undefined) {
    opts.method = 'POST';
    opts.body = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
    headers['X-TV-Remote'] = '1';
  }
  const r = await fetch(path, opts);
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) {
    $('loginCard').hidden = false;
    setConfig(true);
    if (token) { token = ''; localStorage.removeItem(TOKEN_KEY); }
  }
  if (!r.ok || data.error) throw Object.assign(new Error(data.error || r.statusText), { status: r.status });
  return data;
}
function say(text, err = false) {
  $('msg').textContent = text || '';
  $('msg').className = 'msg' + (err ? ' err' : '');
  if (err && text) SFX.error();
}

// ---------- pantalla: estática y OSD ----------
const KEY_LABELS = {
  up: '▲', down: '▼', left: '◀', right: '▶', ok: 'OK', back: 'ATRAS', home: 'INICIO', exit: 'SALIR',
  menu: 'MENU', tools: 'OPCIONES', vol_up: 'VOL +', vol_down: 'VOL -', mute: 'MUTE', power: 'POWER',
  input: 'FUENTE', info: 'INFO', ch_up: 'CH +', ch_down: 'CH -', play_pause: 'PLAY/PAUSA', play: 'PLAY', pause: 'PAUSA', rewind: '<<', ff: '>>',
};
const canvas = $('static');
const ctx = canvas.getContext('2d');
const noise = ctx.createImageData(canvas.width, canvas.height);
let connected = false;
let lastNoise = 0;
function drawNoise(ts) {
  if (!connected && ts - lastNoise > 70) {
    lastNoise = ts;
    const d = noise.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    // banda brillante que rueda y un par de líneas de arrastre, como una señal sin sincronismo
    const w = canvas.width;
    const band = Math.floor((ts / 28) % canvas.height);
    for (let y = band; y < Math.min(band + 7, canvas.height); y++) {
      for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.min(255, d[i] + 90); }
    }
    for (let n = 0; n < 2; n++) {
      const y = Math.floor(Math.random() * canvas.height);
      for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.random() < 0.5 ? 0 : 255; }
    }
    ctx.putImageData(noise, 0, 0);
  }
  if (!REDUCED) requestAnimationFrame(drawNoise);
}
drawNoise(100);

const bar = $('volBar');
for (let i = 0; i < 20; i++) bar.append(document.createElement('i'));
function showVolume(level, muted) {
  const known = typeof level === 'number';
  $('osdVol').hidden = !known;
  $('volume').disabled = !known;
  if (!known) return;
  [...bar.children].forEach((b, i) => b.classList.toggle('on', i < Math.round(level / 5)));
  bar.classList.toggle('muted', !!muted);
  $('osdVolLabel').textContent = muted ? 'MUTE' : 'VOL';
  $('volNum').textContent = String(level).padStart(2, '0');
  if (document.activeElement !== $('volume')) $('volume').value = level;
}
let osdTimer;
function osdKey(key) {
  $('osdKey').textContent = KEY_LABELS[key] || '';
  $('osdKey').classList.remove('pop');
  void $('osdKey').offsetWidth; // reinicia la animación
  $('osdKey').classList.add('pop');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => { $('osdKey').textContent = ''; }, 1200);
  $('ir').classList.add('on');
  setTimeout(() => $('ir').classList.remove('on'), 120);
}

// ---------- teclas ----------
let volTimer;
function tune() {
  const el = $('screen');
  el.classList.remove('tune');
  void el.offsetWidth;
  el.classList.add('tune');
  setTimeout(() => el.classList.remove('tune'), 600);
}
async function press(key, long = false) {
  osdKey(key);
  (SFX[KEY_SFX[key]] || SFX.nav)(true);
  if (KEY_SFX[key] === 'channel') tune();
  try {
    const r = await api('api/key', { key, long });
    if (r.message) say(r.message);
    if (/^(vol_|mute)/.test(key)) { clearTimeout(volTimer); volTimer = setTimeout(refresh, 450); }
  } catch (e) { say(e.message, true); }
}
function flash(key) {
  document.querySelectorAll(`[data-key="${key}"]`).forEach((b) => {
    b.classList.add('flash');
    setTimeout(() => b.classList.remove('flash'), 120);
  });
}
// Click simple; los data-repeat repiten mientras se mantienen apretados.
document.querySelectorAll('[data-key]').forEach((b) => {
  let hold, rep;
  const stop = () => { clearTimeout(hold); clearInterval(rep); };
  b.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    press(b.dataset.key);
    if (b.hasAttribute('data-repeat')) {
      stop();
      hold = setTimeout(() => { rep = setInterval(() => press(b.dataset.key), 180); }, 400);
    }
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
  // Enter/Espacio con foco en el botón (accesibilidad de teclado).
  b.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); flash(b.dataset.key); press(b.dataset.key); }
  });
});

const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok',
  Escape: 'back', Backspace: 'back', h: 'home', '+': 'vol_up', '=': 'vol_up', '-': 'vol_down',
  m: 'mute', x: 'exit', o: 'tools', ' ': 'play_pause', ',': 'rewind', '.': 'ff', p: 'power',
};
document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SUMMARY'].includes(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  // Enter o Espacio sobre un botón con foco lo activan a él, no mandan OK/pausa a la tele.
  if (e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 't') { e.preventDefault(); $('text').focus(); return; }
  if (k === 'y') { e.preventDefault(); $('yt').focus(); return; }
  if (k === 's') { setSfx(!sfxOn); return; }
  if (k === 'v') { e.preventDefault(); toggleVoice(); return; }
  const key = KEYMAP[k];
  if (!key) return;
  e.preventDefault();
  flash(key);
  press(key);
});

// ---------- estado ----------
const STATE_TEXT = {
  connecting: 'Esperando que aceptes en la tele…', denied: 'La tele rechazó la conexión',
  offline: 'Sin conexión con la tele', none: 'Abrí CONFIG y conectá la tele',
  cert_changed: 'El certificado de la tele cambió: tocá Olvidar y reconectá',
};
let lastApp;
function signal(now) {
  if (now === connected) return;
  const el = $('screen');
  if (now) { SFX.tubeOn(); tune(); }
  else if (connected) { SFX.tubeOff(); el.classList.add('off'); setTimeout(() => el.classList.remove('off'), 450); }
  connected = now;
}
async function refresh() {
  let s;
  try {
    s = await api('api/status');
  } catch (e) {
    signal(false);
    $('dot').className = 'dot none';
    $('screen').classList.remove('on');
    $('standby').classList.remove('on');
    $('osdChannel').textContent = e.status === 401 ? 'BLOQUEADO' : 'SIN SEÑAL';
    $('osdName').textContent = '';
    $('osdApp').textContent = '';
    $('tvDetail').textContent = e.status === 401 ? 'Ingresá la contraseña de acceso' : (e.status ? e.message : 'El server no responde');
    showVolume(null);
    return;
  }
  $('loginCard').hidden = true;
  signal(s.state === 'connected' && s.power === 'on');
  if (connected && lastApp !== undefined && s.app !== lastApp) tune();
  lastApp = connected ? s.app : undefined;
  $('dot').className = 'dot ' + (s.state === 'connected' ? 'device' : s.state === 'connecting' ? 'unauthorized' : 'offline');
  if (s.host && !$('host').value && document.activeElement !== $('host')) $('host').value = s.host;
  $('tvName').textContent = s.name || (s.host ? 'Samsung TV' : 'Sin tele conectada');
  const parts = [s.power === 'on' ? 'encendida' : s.power ? 'apagada' : null, connected ? (s.app || 'TV / HDMI') : null,
    connected && typeof s.volume === 'number' ? (s.muted ? 'MUTE' : 'VOL ' + s.volume) : null].filter(Boolean);
  // Sin tele elegida, o rechazada: la configuración se abre sola una vez.
  if ((!s.host || s.state === 'denied' || s.state === 'cert_changed') && !cfgTouched) setConfig(true);
  $('tvDetail').textContent = s.state === 'connected' ? parts.join(' · ') : STATE_TEXT[s.state] || s.state;
  $('screen').classList.toggle('on', connected);
  $('standby').classList.toggle('on', connected);
  $('osdChannel').textContent = connected ? 'AV 1' : s.state === 'connected' ? 'STANDBY' : 'SIN SEÑAL';
  $('osdName').textContent = connected ? (s.name || 'SAMSUNG TV').toUpperCase() : '';
  $('osdApp').textContent = connected ? (s.app ? '▶ ' + s.app.toUpperCase() : 'TV / HDMI') : '';
  showVolume(connected ? s.volume : null, s.muted);
  const typing = s.ime !== null && s.ime !== undefined;
  $('text').placeholder = typing ? 'Teclado abierto en la tele: escribí acá' : 'Con un teclado abierto en la tele (T)';
  $('text').classList.toggle('typing', typing);
  if (s.version) $('version').textContent = 'v' + s.version;
}

// ---------- acciones ----------
$('login').onclick = async () => {
  token = $('token').value.trim();
  if (!token) return;
  try {
    await api('api/status');
    localStorage.setItem(TOKEN_KEY, token);
    $('token').value = '';
    SFX.send(true);
    say('Acceso concedido.');
    refresh();
  } catch (e) { say(e.message, true); }
};
$('token').addEventListener('keydown', (e) => e.key === 'Enter' && $('login').click());

$('connect').onclick = async () => {
  const host = $('host').value.trim();
  if (!host) return say('Escribí la IP de la tele o tocá Buscar.', true);
  say('Conectando… si es la primera vez, aceptá el permiso en la tele.');
  $('connect').disabled = true;
  try { const r = await api('api/connect', { host }); say(r.message, !r.ok); }
  catch (e) { say(e.message, true); }
  $('connect').disabled = false;
  refresh();
};
$('host').addEventListener('keydown', (e) => e.key === 'Enter' && $('connect').click());

$('discover').onclick = async () => {
  say('Buscando en la red (unos segundos)…');
  $('found').replaceChildren();
  $('discover').disabled = true;
  try {
    const list = await api('api/discover', {});
    if (!list.length) say('No encontré teles Samsung. ¿Está encendida y en la misma red?', true);
    else say(`Encontré ${list.length}. Tocá una para conectar.`);
    for (const d of list) {
      const b = document.createElement('button');
      const tag = document.createElement('span');
      tag.className = 'tag'; tag.textContent = d.host;
      b.append(d.name || d.host, tag);
      b.onclick = () => { $('host').value = d.host; $('connect').click(); };
      $('found').append(b);
    }
  } catch (e) { say(e.message, true); }
  $('discover').disabled = false;
};

$('forget').onclick = async () => {
  if (!confirm('¿Olvidar esta tele? Vas a tener que volver a aceptar el permiso en pantalla.')) return;
  try { await api('api/forget', {}); $('host').value = ''; say('Tele olvidada.'); } catch (e) { say(e.message, true); }
  refresh();
};

$('sendText').onclick = async () => {
  const text = $('text').value;
  if (!text) return;
  SFX.send(true);
  try { await api('api/text', { text }); $('text').value = ''; } catch (e) { say(e.message, true); }
};
$('sendYt').onclick = async () => {
  const query = $('yt').value.trim();
  if (!query) return;
  SFX.send(true);
  try {
    const r = await api('api/youtube', { query });
    say(r.mode === 'video' ? 'Reproduciendo en YouTube.' : `Buscando "${query}" en YouTube.`);
    $('yt').value = '';
  } catch (e) { say(e.message, true); }
};
for (const [input, button] of [['text', 'sendText'], ['yt', 'sendYt']]) {
  $(input).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $(button).click();
    if (e.key === 'Escape') $(input).blur();
  });
}

$('volume').addEventListener('input', () => showVolume(Number($('volume').value), false));
$('volume').addEventListener('change', async () => {
  try { await api('api/volume', { level: Number($('volume').value) }); } catch (e) { say(e.message, true); }
  $('volume').blur();
  refresh();
});

$('loadApps').onclick = async () => {
  const hint = document.createElement('span');
  hint.className = 'hint left'; hint.textContent = 'Cargando…';
  $('apps').replaceChildren(hint);
  try {
    const apps = await api('api/apps');
    appsCache = apps;
    $('apps').replaceChildren(...apps.map((a) => {
      const b = document.createElement('button');
      b.textContent = a.name; b.title = a.id;
      b.onclick = () => { SFX.send(true); tune(); return api('api/launch', { id: a.id }).then(() => say(`Abriendo ${a.name}.`)).catch((e) => say(e.message, true)); };
      return b;
    }));
    if (!apps.length) { hint.textContent = 'La tele no informó apps.'; $('apps').replaceChildren(hint); }
  } catch (e) { hint.textContent = 'No pude cargar las apps.'; say(e.message, true); }
};

// ---------- voz ----------
// El reconocimiento lo hace el navegador (Web Speech API); voice.js traduce la frase a una acción.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let listening = false;
let appsCache = null;
async function knownApps() {
  if (!appsCache) {
    try { appsCache = await api('api/apps'); } catch (e) { return []; }
  }
  return appsCache;
}
function voiceLine(text, heard = false) {
  $('voiceLine').textContent = text;
  $('voiceLine').classList.toggle('heard', heard);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function runVoice(text) {
  const cmd = parseVoice(text, await knownApps());
  if (!cmd) {
    voiceLine(`No entendí: "${text}"`);
    SFX.error();
    return null;
  }
  voiceLine(`${text} → ${cmd.label}`, true);
  try {
    if (cmd.type === 'key') {
      for (let i = 0; i < cmd.times; i++) { flash(cmd.key); await press(cmd.key); if (i < cmd.times - 1) await wait(220); }
    } else if (cmd.type === 'volume') {
      SFX.send(); await api('api/volume', { level: cmd.level }); refresh();
    } else if (cmd.type === 'launch') {
      SFX.send(); tune(); await api('api/launch', { id: cmd.id });
    } else if (cmd.type === 'youtube') {
      SFX.send(); tune(); await api('api/youtube', { query: cmd.query });
    } else if (cmd.type === 'text') {
      SFX.send(); await api('api/text', { text: cmd.text });
    }
  } catch (e) { say(e.message, true); }
  return cmd;
}
const VOICE_ERRORS = {
  'not-allowed': 'Permití el micrófono para este sitio y probá de nuevo.',
  'service-not-allowed': 'El navegador bloqueó el reconocimiento de voz.',
  'no-speech': 'No escuché nada.',
  'audio-capture': 'No encuentro un micrófono.',
  network: 'El reconocimiento de voz necesita internet.',
};
function toggleVoice() {
  if (!SR) return voiceLine('Este navegador no reconoce voz. Usá Chrome, Edge o Safari.');
  if (listening) return rec.stop();
  let finalText = '';
  rec = new SR();
  rec.lang = (navigator.language || '').startsWith('es') ? navigator.language : 'es-AR';
  rec.interimResults = true;
  rec.continuous = false;
  rec.onstart = () => {
    listening = true;
    $('voice').classList.add('live');
    $('voice').setAttribute('aria-pressed', 'true');
    voiceLine('Escuchando…');
  };
  rec.onresult = (e) => {
    let interim = '';
    for (let i = 0; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
      else interim += e.results[i][0].transcript;
    }
    voiceLine(finalText || interim, true);
  };
  rec.onerror = (e) => { if (e.error !== 'aborted') { voiceLine(VOICE_ERRORS[e.error] || `Error de voz: ${e.error}`); SFX.error(); } };
  rec.onend = () => {
    listening = false;
    $('voice').classList.remove('live');
    $('voice').setAttribute('aria-pressed', 'false');
    if (finalText.trim()) runVoice(finalText.trim());
  };
  SFX.listen(true);
  try { rec.start(); } catch (e) { voiceLine('No pude iniciar el micrófono.'); }
}
$('voice').onclick = toggleVoice;
if (!SR) { $('voice').disabled = true; $('voice').title = 'Este navegador no reconoce voz (usá Chrome, Edge o Safari)'; }

$('sfx').onclick = () => setSfx(!sfxOn);
$('sfx').textContent = sfxOn ? 'SONIDO ON' : 'SONIDO OFF';
$('sfx').setAttribute('aria-pressed', String(sfxOn));
// arranque escalonado de las piezas
document.querySelectorAll('.remote, .card').forEach((el, i) => el.style.setProperty('--i', i));

// ---------- vistas ----------
// "control": solo el control (default en celular). "full": control + pantalla, voz, texto y apps.
const VIEW_KEY = 'tv-remote-view';
function setView(view, save = true) {
  document.body.dataset.view = view;
  $('viewBtn').textContent = view === 'control' ? 'VER TODO' : 'SOLO CONTROL';
  if (save) localStorage.setItem(VIEW_KEY, view);
}
let cfgTouched = false;
function setConfig(open) {
  $('config').hidden = !open;
  $('cfgBtn').setAttribute('aria-expanded', String(open));
}
$('viewBtn').onclick = () => { SFX.nav(true); setView(document.body.dataset.view === 'control' ? 'full' : 'control'); };
$('cfgBtn').onclick = () => { SFX.nav(true); cfgTouched = true; setConfig($('config').hidden); };
setView(localStorage.getItem(VIEW_KEY) || (matchMedia('(max-width: 860px)').matches ? 'control' : 'full'), false);

function tick() {
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
tick();
setInterval(tick, 15000);
refresh();
setInterval(refresh, 5000);
