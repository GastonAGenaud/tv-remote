// Tests del intérprete de voz (español e inglés).   node --test tests/test_voice.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'static', 'voice.js'), 'utf8'), ctx);
const { parseVoice } = ctx;

const APPS = [
  { id: 'yt', name: 'YouTube' }, { id: 'nf', name: 'Netflix' }, { id: 'dp', name: 'Disney+' },
  { id: 'pv', name: 'Prime Video' }, { id: 'mx', name: 'Max' }, { id: 'atv', name: 'Apple TV' },
];
const cmd = (text) => {
  const c = parseVoice(text, APPS);
  return c && { ...c };
};
const key = (text) => { const c = cmd(text); return c && c.type === 'key' ? `${c.key}x${c.times}` : c; };

test('volumen: nivel exacto y pasos', () => {
  assert.deepEqual(cmd('Volumen 20'), { type: 'volume', level: 20 });
  assert.equal(cmd('poné el volumen en 15').level, 15);
  assert.equal(cmd('volumen a 250').level, 100);
  assert.equal(key('subí el volumen'), 'vol_upx3');
  assert.equal(key('bajá el volumen cinco'), 'vol_downx5');
  assert.equal(key('más fuerte'), 'vol_upx3');
  assert.equal(key('más bajo'), 'vol_downx3');
  assert.equal(key('silencio'), 'mutex1');
});

test('volume: exact level and steps (English)', () => {
  assert.deepEqual(cmd('volume 20'), { type: 'volume', level: 20 });
  assert.equal(cmd('set the volume to 15').level, 15);
  assert.equal(key('volume up'), 'vol_upx3');
  assert.equal(key('turn it up'), 'vol_upx3');
  assert.equal(key('volume down five'), 'vol_downx5');
  assert.equal(key('louder'), 'vol_upx3');
  assert.equal(key('quieter'), 'vol_downx3');
  assert.equal(key('mute'), 'mutex1');
});

test('navegación con repeticiones', () => {
  assert.equal(key('abajo'), 'downx1');
  assert.equal(key('abajo tres veces'), 'downx3');
  assert.equal(key('derecha 2'), 'rightx2');
  assert.equal(key('izquierda'), 'leftx1');
  assert.equal(key('ok'), 'okx1');
  assert.equal(key('atrás'), 'backx1');
  assert.equal(key('inicio'), 'homex1');
  assert.equal(key('menú principal'), 'homex1');
  assert.equal(key('ajustes'), 'menux1');
});

test('navigation with repeats (English)', () => {
  assert.equal(key('down'), 'downx1');
  assert.equal(key('down three times'), 'downx3');
  assert.equal(key('right twice'), 'rightx2');
  assert.equal(key('up'), 'upx1');
  assert.equal(key('select'), 'okx1');
  assert.equal(key('go back'), 'backx1');
  assert.equal(key('home'), 'homex1');
  assert.equal(key('settings'), 'menux1');
  assert.equal(key('exit'), 'exitx1');
});

test('reproducción, canales y encendido', () => {
  assert.equal(key('pausa'), 'pausex1');
  assert.equal(key('para'), 'pausex1');
  assert.equal(key('dale play'), 'playx1');
  assert.equal(key('adelantar'), 'ffx1');
  assert.equal(key('siguiente canal'), 'ch_upx1');
  assert.equal(key('subir canal'), 'ch_upx1');
  assert.equal(key('bajar canal'), 'ch_downx1');
  assert.equal(key('apagá la tele'), 'powerx1');
});

test('playback, channels and power (English)', () => {
  assert.equal(key('pause'), 'pausex1');
  assert.equal(key('resume'), 'playx1');
  assert.equal(key('fast forward'), 'ffx1');
  assert.equal(key('rewind'), 'rewindx1');
  assert.equal(key('next channel'), 'ch_upx1');
  assert.equal(key('channel down'), 'ch_downx1');
  assert.equal(key('turn off the tv'), 'powerx1');
  assert.equal(key('shut down'), 'powerx1');
});

test('apps por nombre y alias, en los dos idiomas', () => {
  assert.deepEqual(cmd('abrí Netflix'), { type: 'launch', id: 'nf', name: 'Netflix' });
  assert.equal(cmd('netflix').id, 'nf');
  assert.equal(cmd('poné Disney').id, 'dp');
  assert.equal(cmd('abrir disney plus').id, 'dp');
  assert.equal(cmd('abrí prime').id, 'pv');
  assert.equal(cmd('poné hbo').id, 'mx');
  assert.equal(cmd('abrí youtube').id, 'yt');
  assert.equal(cmd('open apple tv').id, 'atv');
  assert.equal(cmd('launch netflix').id, 'nf');
  assert.equal(cmd('open youtube').id, 'yt');
});

test('búsqueda en YouTube y texto, en los dos idiomas', () => {
  assert.equal(cmd('buscá música para programar en YouTube').query, 'musica para programar');
  assert.equal(cmd('buscar gatos').query, 'gatos');
  assert.equal(cmd('youtube lofi hip hop').query, 'lofi hip hop');
  assert.equal(cmd('poné boca juniors en youtube').query, 'boca juniors');
  assert.equal(cmd('search lofi on youtube').query, 'lofi');
  assert.equal(cmd('search for cat videos').query, 'cat videos');
  assert.equal(cmd('play queen on youtube').query, 'queen');
  assert.deepEqual(cmd('escribí hola mundo'), { type: 'text', text: 'hola mundo' });
  assert.deepEqual(cmd('type hello world'), { type: 'text', text: 'hello world' });
});

test('lo que no entiende devuelve null', () => {
  for (const t of ['', '   ', 'qué hora es', 'what time is it', 'el volumen', 'maximo', 'paraguas']) assert.equal(cmd(t), null, t);
  assert.equal(parseVoice('netflix'), null); // sin lista de apps no adivina
});
