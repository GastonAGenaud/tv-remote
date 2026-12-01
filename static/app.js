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
document.querySelectorAll('[data-icon]').forEach((b) => b.append(icon(b.dataset.icon)));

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
    if (token) { token = ''; localStorage.removeItem(TOKEN_KEY); }
  }
  if (!r.ok || data.error) throw Object.assign(new Error(data.error || r.statusText), { status: r.status });
  return data;
}
function say(text, err = false) {
  $('msg').textContent = text || '';
  $('msg').className = 'msg' + (err ? ' err' : '');
}

// ---------- pantalla: estática y OSD ----------
const KEY_LABELS = {
  up: '▲', down: '▼', left: '◀', right: '▶', ok: 'OK', back: 'ATRAS', home: 'INICIO', exit: 'SALIR',
  menu: 'MENU', tools: 'OPCIONES', vol_up: 'VOL +', vol_down: 'VOL -', mute: 'MUTE', power: 'POWER',
  input: 'FUENTE', info: 'INFO', ch_up: 'CH +', ch_down: 'CH -', play_pause: 'PLAY/PAUSA', rewind: '<<', ff: '>>',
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
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => { $('osdKey').textContent = ''; }, 1200);
  $('ir').classList.add('on');
  setTimeout(() => $('ir').classList.remove('on'), 120);
}

// ---------- teclas ----------
let volTimer;
async function press(key, long = false) {
  osdKey(key);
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
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 't') { e.preventDefault(); $('text').focus(); return; }
  if (k === 'y') { e.preventDefault(); $('yt').focus(); return; }
  const key = KEYMAP[k];
  if (!key) return;
  e.preventDefault();
  flash(key);
  press(key);
});

// ---------- estado ----------
const STATE_TEXT = {
  connecting: 'Esperando que aceptes en la tele…', denied: 'La tele rechazó la conexión',
  offline: 'Sin conexión con la tele', none: 'Escribí la IP o tocá Buscar',
  cert_changed: 'El certificado de la tele cambió: tocá Olvidar y reconectá',
};
async function refresh() {
  let s;
  try {
    s = await api('api/status');
  } catch (e) {
    connected = false;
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
  connected = s.state === 'connected' && s.power === 'on';
  $('dot').className = 'dot ' + (s.state === 'connected' ? 'device' : s.state === 'connecting' ? 'unauthorized' : 'offline');
  if (s.host && !$('host').value && document.activeElement !== $('host')) $('host').value = s.host;
  $('tvName').textContent = s.name || (s.host ? 'Samsung TV' : 'Sin tele conectada');
  const parts = [s.host, s.model, s.power === 'on' ? 'encendida' : s.power ? 'apagada' : null].filter(Boolean);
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
  try { await api('api/text', { text }); $('text').value = ''; } catch (e) { say(e.message, true); }
};
$('sendYt').onclick = async () => {
  const query = $('yt').value.trim();
  if (!query) return;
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
    $('apps').replaceChildren(...apps.map((a) => {
      const b = document.createElement('button');
      b.textContent = a.name; b.title = a.id;
      b.onclick = () => api('api/launch', { id: a.id }).then(() => say(`Abriendo ${a.name}.`)).catch((e) => say(e.message, true));
      return b;
    }));
    if (!apps.length) { hint.textContent = 'La tele no informó apps.'; $('apps').replaceChildren(hint); }
  } catch (e) { hint.textContent = 'No pude cargar las apps.'; say(e.message, true); }
};

function tick() {
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
tick();
setInterval(tick, 15000);
refresh();
setInterval(refresh, 5000);
