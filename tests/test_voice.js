// Tests del intérprete de voz.   node --test tests/test_voice.js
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
  assert.deepEqual(cmd('Volumen 20'), { type: 'volume', level: 20, label: 'VOLUMEN 20' });
  assert.equal(cmd('poné el volumen en 15').level, 15);
  assert.equal(cmd('volumen a 250').level, 100);
  assert.equal(key('subí el volumen'), 'vol_upx3');
  assert.equal(key('bajá el volumen cinco'), 'vol_downx5');
  assert.equal(key('más fuerte'), 'vol_upx3');
  assert.equal(key('más bajo'), 'vol_downx3');
  assert.equal(key('silencio'), 'mutex1');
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

test('apps por nombre y alias', () => {
  assert.equal(cmd('abrí Netflix').id, 'nf');
  assert.equal(cmd('netflix').id, 'nf');
  assert.equal(cmd('poné Disney').id, 'dp');
  assert.equal(cmd('abrir disney plus').id, 'dp');
  assert.equal(cmd('abrí prime').id, 'pv');
  assert.equal(cmd('poné hbo').id, 'mx');
  assert.equal(cmd('abrí youtube').id, 'yt');
  assert.equal(cmd('abrir apple tv').id, 'atv');
});

test('búsqueda en YouTube y texto', () => {
  assert.equal(cmd('buscá música para programar en YouTube').query, 'musica para programar');
  assert.equal(cmd('buscar gatos').query, 'gatos');
  assert.equal(cmd('youtube lofi hip hop').query, 'lofi hip hop');
  assert.equal(cmd('poné boca juniors en youtube').query, 'boca juniors');
  assert.deepEqual(cmd('escribí hola mundo'), { type: 'text', text: 'hola mundo', label: 'TEXTO: HOLA MUNDO' });
});

test('lo que no entiende devuelve null', () => {
  for (const t of ['', '   ', 'qué hora es', 'el volumen', 'maximo', 'paraguas']) assert.equal(cmd(t), null, t);
  assert.equal(parseVoice('netflix'), null); // sin lista de apps no adivina
});
