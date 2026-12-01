'use strict';
// tv-remote · interfaz. Rutas relativas para poder publicarse en una subruta (ej. /tv-remote/).

const $ = (id) => document.getElementById(id);
const t = I18N.t;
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
  sound: ['...#....', '..##.#..', '####..#.', '####..#.', '####..#.', '..##.#..', '...#....', '........'],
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
function paintSfx() {
  $('sfx').replaceChildren(icon(sfxOn ? 'sound' : 'mute'));
  $('sfx').title = t(sfxOn ? 'sfx.on' : 'sfx.off');
  $('sfx').setAttribute('aria-label', $('sfx').title);
  $('sfx').setAttribute('aria-pressed', String(sfxOn));
}
function setSfx(on) {
  sfxOn = on;
  localStorage.setItem(SFX_KEY, on ? 'on' : 'off');
  paintSfx();
  if (on) SFX.ok(true);
}

// ---------- API ----------
let token = localStorage.getItem(TOKEN_KEY) || '';
// ---------- modo demo: una tele simulada, sin server ni tele real ----------
// Se activa con ?demo en la URL, o solo cuando la página está alojada como archivos estáticos
// (por ejemplo en un hosting público), donde no hay API a la que llamarle.
let demo = new URLSearchParams(location.search).has('demo');
const DEMO_APPS = [['111299001912', 'YouTube'], ['3201907018807', 'Netflix'], ['3201910019365', 'Prime Video'], ['3201901017640', 'Disney+'],
  ['3201606009684', 'Spotify'], ['3201807016597', 'Apple TV'], ['3201601007230', 'Max']];
const fakeTv = { host: '192.168.1.50', state: 'connected', ime: null, version: 'demo', user: null, name: 'Samsung TV (demo)', model: 'DEMO', power: 'on', volume: 27, muted: false, app: 'YouTube' };
function demoApi(path, body = {}) {
  const tv = fakeTv;
  const ok = { ok: true };
  switch (path) {
    case 'api/status': return tv.power === 'on' ? { ...tv } : { ...tv, volume: undefined, app: undefined };
    case 'api/apps': return DEMO_APPS.map(([id, name]) => ({ id, name }));
    case 'api/key': {
      const k = body.key;
      if (k === 'power') tv.power = tv.power === 'on' ? 'off' : 'on';
      else if (tv.power !== 'on') return ok;
      else if (k === 'vol_up') { tv.volume = Math.min(100, tv.volume + 1); tv.muted = false; }
      else if (k === 'vol_down') { tv.volume = Math.max(0, tv.volume - 1); tv.muted = false; }
      else if (k === 'mute') tv.muted = !tv.muted;
      else if (k === 'home' || k === 'exit') tv.app = null;
      return ok;
    }
    case 'api/volume': tv.volume = Math.max(0, Math.min(100, Number(body.level) || 0)); tv.muted = false; return { ...ok, volume: tv.volume };
    case 'api/launch': tv.app = (DEMO_APPS.find(([id]) => id === body.id) || [])[1] || tv.app; return ok;
    case 'api/youtube': tv.app = 'YouTube'; return { ...ok, mode: /youtu\.?be|[?&]v=/.test(body.query || '') ? 'video' : 'search' };
    case 'api/connect': tv.state = 'connected'; return { ...ok, message: t('demo.connected') };
    case 'api/discover': return [{ host: tv.host, name: tv.name, model: tv.model }];
    case 'api/wake': tv.power = 'on'; return ok;
    default: return ok; // text, forget, disconnect, events
  }
}
function enterDemo() {
  demo = true;
  document.body.dataset.demo = '';
  say(t('demo.banner'));
}

async function api(path, body) {
  if (demo) return demoApi(path, body);
  const headers = { 'X-Lang': I18N.lang }; // el server responde en este idioma
  if (token) headers.Authorization = `Bearer ${token}`;
  const opts = { headers };
  if (body !== undefined) {
    opts.method = 'POST';
    opts.body = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
    headers['X-TV-Remote'] = '1';
  }
  const r = await fetch(path, opts);
  // Sin API detrás (archivos estáticos): 404 o HTML en vez de JSON → tele simulada.
  if (path === 'api/status' && (r.status === 404 || r.status === 405 || !(r.headers.get('Content-Type') || '').includes('json'))) {
    enterDemo();
    return demoApi(path, body);
  }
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
const KEY_SYMBOLS = { up: '▲', down: '▼', left: '◀', right: '▶', ok: 'OK', vol_up: 'VOL +', vol_down: 'VOL -', ch_up: 'CH +', ch_down: 'CH -', rewind: '<<', ff: '>>' };
const keyLabel = (key) => KEY_SYMBOLS[key] || (t('key.' + key) === 'key.' + key ? '' : t('key.' + key));
const canvas = $('static');
const ctx = canvas.getContext('2d');
const noise = ctx.createImageData(canvas.width, canvas.height);
const tube = $('tube');
let connected = false;
let lastNoise = 0;
// La nieve cubre toda la pantalla: fija cuando no hay señal, y un instante al sintonizar.
function drawNoise(ts) {
  if ((!connected || tube.classList.contains('tune')) && ts - lastNoise > 70) {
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
let lastVolume;
let volTimerOsd;
function showVolume(level, muted) {
  const known = typeof level === 'number';
  $('volume').disabled = !known;
  $('volCard').textContent = known ? (muted ? 'MUTE' : String(level).padStart(2, '0')) : '--';
  if (!known) { $('osdVol').hidden = true; lastVolume = undefined; return; }
  [...bar.children].forEach((b, i) => b.classList.toggle('on', i < Math.round(level / 5)));
  bar.classList.toggle('muted', !!muted);
  $('osdVolLabel').textContent = muted ? 'MUTE' : 'VOL';
  $('volNum').textContent = String(level).padStart(2, '0');
  if (document.activeElement !== $('volume')) $('volume').value = level;
  // el cartel de volumen aparece solo cuando cambia, y se va solo
  const sig = `${level}/${!!muted}`;
  if (lastVolume !== undefined && sig !== lastVolume) {
    $('osdVol').hidden = false;
    clearTimeout(volTimerOsd);
    volTimerOsd = setTimeout(() => { $('osdVol').hidden = true; }, 2600);
  }
  lastVolume = sig;
}
let osdTimer;
function osdKey(key) {
  $('osdKey').textContent = keyLabel(key);
  $('osdKey').classList.remove('pop');
  void $('osdKey').offsetWidth; // reinicia la animación
  $('osdKey').classList.add('pop');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => { $('osdKey').textContent = ''; }, 1200);
  flashIR();
}
// El LED infrarrojo destella 150 ms con cada botón del control y cada atajo de teclado.
let irTimer;
function flashIR() {
  $('ir').classList.add('on');
  clearTimeout(irTimer);
  irTimer = setTimeout(() => $('ir').classList.remove('on'), 150);
}
document.querySelector('.remote').addEventListener('pointerdown', (e) => { if (e.target.closest('button')) flashIR(); });

// ---------- teclas ----------
let volTimer;
// Apagado de tubo: la imagen se aplasta a una línea, después a un punto, y queda el vidrio oscuro.
function powerOff() {
  tube.classList.add('off');
  setTimeout(() => { tube.classList.remove('off', 'on'); tube.classList.add('standby'); }, 640);
  setTimeout(refresh, 2500);
}
function tune() {
  tube.classList.remove('tune');
  void tube.offsetWidth;
  tube.classList.add('tune');
  setTimeout(() => tube.classList.remove('tune'), 600);
}
async function press(key, long = false) {
  osdKey(key);
  (SFX[KEY_SFX[key]] || SFX.nav)(true);
  if (KEY_SFX[key] === 'channel') tune();
  if (key === 'power' && connected) powerOff();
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
// Seguro: una sola repetición activa en toda la página, con tope, que se corta al soltar en cualquier
// lado, al perder el foco la ventana o al ocultarse la pestaña. Así una tecla nunca queda "pegada".
const MAX_REPEATS = 15;
let holdTimer, repeatTimer;
function stopRepeat() { clearTimeout(holdTimer); clearInterval(repeatTimer); }
['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, stopRepeat, true));
window.addEventListener('blur', stopRepeat);
document.addEventListener('visibilitychange', stopRepeat);
document.querySelectorAll('[data-key]').forEach((b) => {
  b.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    stopRepeat();
    press(b.dataset.key);
    if (b.hasAttribute('data-repeat')) {
      holdTimer = setTimeout(() => {
        let n = 0;
        repeatTimer = setInterval(() => { if (++n > MAX_REPEATS) return stopRepeat(); press(b.dataset.key); }, 180);
      }, 400);
    }
  });
  b.addEventListener('pointerleave', stopRepeat);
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
  if ('tysv'.includes(k)) flashIR();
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
let lastApp;
function signal(now) {
  if (now === connected) return;
  if (now) { SFX.tubeOn(); tune(); }
  else if (connected) SFX.tubeOff();
  connected = now;
}
async function refresh() {
  let s;
  try {
    s = await api('api/status');
  } catch (e) {
    signal(false);
    $('dot').className = 'dot none';
    tube.classList.remove('on', 'standby');
    $('standby').classList.remove('on');
    $('tvName').textContent = t('status.none');
    $('tvDetail').textContent = e.status === 401 ? t('state.locked') : (e.status ? e.message : t('state.noserver'));
    showVolume(null);
    return;
  }
  $('loginCard').hidden = true;
  signal(s.state === 'connected' && s.power === 'on');
  if (connected && lastApp !== undefined && s.app !== lastApp) tune();
  lastApp = connected ? s.app : undefined;
  $('dot').className = 'dot ' + (s.state === 'connected' ? 'device' : s.state === 'connecting' ? 'unauthorized' : 'offline');
  if (s.host && !$('host').value && document.activeElement !== $('host')) $('host').value = s.host;
  $('tvName').textContent = s.name || (s.host ? 'Samsung TV' : t('status.none'));
  const parts = [s.power === 'on' ? t('power.on') : s.power ? t('power.off') : null, connected ? (s.app || t('osd.live')) : null,
    connected && typeof s.volume === 'number' ? (s.muted ? 'MUTE' : 'VOL ' + s.volume) : null].filter(Boolean);
  // Sin tele elegida, o rechazada: la configuración se abre sola una vez.
  if ((!s.host || s.state === 'denied' || s.state === 'cert_changed') && !cfgTouched) setConfig(true);
  $('tvDetail').textContent = s.state === 'connected' ? parts.join(' · ') : t('state.' + s.state);
  tube.classList.toggle('on', connected);
  tube.classList.toggle('standby', !connected && !!s.host && s.power !== 'on' && s.state === 'connected');
  $('standby').classList.toggle('on', connected);
  showVolume(connected ? s.volume : null, s.muted);
  const typing = s.ime !== null && s.ime !== undefined;
  $('text').placeholder = t(typing ? 'write.ph.live' : 'write.ph');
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
    say(t('login.ok'));
    refresh();
  } catch (e) { say(e.message, true); }
};
$('token').addEventListener('keydown', (e) => e.key === 'Enter' && $('login').click());

$('connect').onclick = async () => {
  const host = $('host').value.trim();
  if (!host) return say(t('conn.missing'), true);
  say(t('conn.connecting'));
  $('connect').disabled = true;
  try { const r = await api('api/connect', { host }); say(r.message, !r.ok); }
  catch (e) { say(e.message, true); }
  $('connect').disabled = false;
  refresh();
};
$('host').addEventListener('keydown', (e) => e.key === 'Enter' && $('connect').click());

$('discover').onclick = async () => {
  say(t('disc.searching'));
  $('found').replaceChildren();
  $('discover').disabled = true;
  try {
    const list = await api('api/discover', {});
    if (!list.length) say(t('disc.none'), true);
    else say(t('disc.found', { n: list.length }));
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
  if (!confirm(t('forget.confirm'))) return;
  try { await api('api/forget', {}); $('host').value = ''; say(t('forget.done')); } catch (e) { say(e.message, true); }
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
    say(r.mode === 'video' ? t('yt.play') : t('yt.search', { q: query }));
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
  hint.className = 'hint left'; hint.textContent = t('apps.loading');
  $('apps').replaceChildren(hint);
  try {
    const apps = await api('api/apps');
    appsCache = apps;
    $('apps').replaceChildren(...apps.map((a) => {
      const b = document.createElement('button');
      const key = document.createElement('span');
      const name = document.createElement('span');
      // iniciales como ícono: "Prime Video" → PV, "Disney+" → D+
      key.className = 'app-key'; key.textContent = a.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() + (a.name.endsWith('+') ? '+' : '');
      name.className = 'app-name'; name.textContent = a.name;
      b.className = 'app'; b.title = a.name; b.append(key, name);
      b.onclick = () => { SFX.send(true); tune(); return api('api/launch', { id: a.id }).then(() => say(t('apps.opening', { name: a.name }))).catch((e) => say(e.message, true)); };
      return b;
    }));
    if (!apps.length) { hint.textContent = t('apps.none'); $('apps').replaceChildren(hint); }
  } catch (e) { hint.textContent = t('apps.fail'); say(e.message, true); }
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
function voiceLabel(cmd) {
  if (cmd.type === 'key') return keyLabel(cmd.key) + (cmd.times > 1 ? ` x${cmd.times}` : '');
  if (cmd.type === 'volume') return t('voice.volume', { n: cmd.level });
  if (cmd.type === 'launch') return t('voice.open', { name: cmd.name.toUpperCase() });
  if (cmd.type === 'youtube') return `YOUTUBE: ${cmd.query.toUpperCase()}`;
  return t('voice.text', { text: cmd.text.toUpperCase() });
}
async function runVoice(text) {
  const cmd = parseVoice(text, await knownApps());
  if (!cmd) {
    voiceLine(t('voice.unknown', { text }));
    SFX.error();
    return null;
  }
  voiceLine(`${text} → ${voiceLabel(cmd)}`, true);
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
function toggleVoice() {
  if (!SR) return voiceLine(t('voice.unsupported'));
  if (listening) return rec.stop();
  let finalText = '';
  rec = new SR();
  // se escucha en el idioma de la interfaz (el intérprete entiende los dos)
  const nav = navigator.language || '';
  rec.lang = nav.toLowerCase().startsWith(I18N.lang) ? nav : (I18N.lang === 'es' ? 'es-AR' : 'en-US');
  rec.interimResults = true;
  rec.continuous = false;
  rec.onstart = () => {
    listening = true;
    $('voice').classList.add('live');
    $('voice').setAttribute('aria-pressed', 'true');
    voiceLine(t('voice.listening'));
  };
  rec.onresult = (e) => {
    let interim = '';
    for (let i = 0; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
      else interim += e.results[i][0].transcript;
    }
    voiceLine(finalText || interim, true);
  };
  rec.onerror = (e) => { if (e.error !== 'aborted') { voiceLine(t('voice.err.' + e.error) === 'voice.err.' + e.error ? t('voice.error', { code: e.error }) : t('voice.err.' + e.error)); SFX.error(); } };
  rec.onend = () => {
    listening = false;
    $('voice').classList.remove('live');
    $('voice').setAttribute('aria-pressed', 'false');
    if (finalText.trim()) runVoice(finalText.trim());
  };
  SFX.listen(true);
  try { rec.start(); } catch (e) { voiceLine(t('voice.nostart')); }
}
$('voice').onclick = toggleVoice;
if (!SR) $('voice').disabled = true;

$('sfx').onclick = () => setSfx(!sfxOn);
paintSfx();
// arranque escalonado de las piezas
document.querySelectorAll('.remote, .card').forEach((el, i) => el.style.setProperty('--i', i));

// ---------- vistas ----------
// "control": solo el control (default en celular). "full": control + pantalla, voz, texto y apps.
const VIEW_KEY = 'tv-remote-view';
function setView(view, save = true) {
  document.body.dataset.view = view;
  $('viewBtn').textContent = t(view === 'control' ? 'view.full' : 'view.control');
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

// ---------- perillas del gabinete ----------
// Giran en los dos sentidos: mitad derecha (o rueda arriba, o flecha derecha) avanza; mitad izquierda retrocede.
function knob(el, onStep) {
  const step = (dir) => { flashIR(); onStep(dir); };
  el.addEventListener('click', (e) => {
    const r = el.getBoundingClientRect();
    // e.detail === 0: click de teclado (Enter/Espacio), sin posición → avanza
    step(e.detail !== 0 && e.clientX - r.left < r.width / 2 ? -1 : 1);
  });
  let wheelAt = 0;
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (Date.now() - wheelAt < 220) return; // un paso por gesto, no uno por evento
    wheelAt = Date.now();
    step(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation(); // que la flecha no llegue además a la tele
    step(dir);
  });
}
let chTurns = 0;
knob($('knobCh'), (dir) => {
  chTurns += dir;
  $('knobCh').style.setProperty('--rot', `${chTurns * 30}deg`);
  const key = dir > 0 ? 'ch_up' : 'ch_down';
  flash(key);
  press(key);
});
const THEME_KEY = 'tv-remote-theme';
const THEMES = ['green', 'amber', 'mono', 'ice', 'laser', 'synth', 'pocket'];
let themeTurns = 0; // vueltas acumuladas: el tema es themeTurns módulo la cantidad de temas
function paintTheme(save) {
  const n = THEMES.length;
  const name = THEMES[((themeTurns % n) + n) % n];
  document.body.dataset.theme = name;
  $('knobTheme').style.setProperty('--rot', `${themeTurns * (360 / n)}deg`);
  $('knobTheme').title = t('knob.theme', { name: t('theme.' + name) });
  $('knobTheme').setAttribute('aria-label', $('knobTheme').title);
  if (save) localStorage.setItem(THEME_KEY, name);
}
function setTheme(name, save = true) {
  const i = Math.max(0, THEMES.indexOf(name));
  const n = THEMES.length;
  themeTurns += i - (((themeTurns % n) + n) % n); // el camino corto desde la posición actual
  paintTheme(save);
}
knob($('knobTheme'), (dir) => {
  themeTurns += dir;
  paintTheme(true);
  say(t('knob.theme', { name: t('theme.' + document.body.dataset.theme) }));
  SFX.channel(true);
  tune();
});
setTheme(localStorage.getItem(THEME_KEY) || 'green', false);

// ---------- idioma ----------
function relabel() {
  $('langBtn').textContent = I18N.lang.toUpperCase();
  paintSfx();
  setView(document.body.dataset.view, false);
  setTheme(document.body.dataset.theme, false);
  refresh();
}
$('langBtn').onclick = () => { SFX.nav(true); I18N.setLang(I18N.lang === 'es' ? 'en' : 'es'); };
I18N.onChange(relabel);
I18N.apply();
$('langBtn').textContent = I18N.lang.toUpperCase();

function tick() {
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
tick();
setInterval(tick, 15000);
if (demo) enterDemo();
refresh();
setInterval(refresh, demo ? 1500 : 5000);
