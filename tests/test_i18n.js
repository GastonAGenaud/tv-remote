// El diccionario tiene las mismas claves en los dos idiomas y cubre todo lo que usan el HTML y el JS.
//   node --test tests/test_i18n.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'static', f), 'utf8');
function load(language, stored) {
  const store = new Map(stored ? [['tv-remote-lang', stored]] : []);
  const window = {};
  vm.runInNewContext(read('i18n.js'), {
    window, navigator: { language },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    document: { documentElement: {}, querySelectorAll: () => [] },
  });
  return window.I18N;
}

test('mismas claves en español e inglés', () => {
  const { es, en } = load('es-AR').keys;
  assert.deepEqual([...es].sort(), [...en].sort());
});

test('el idioma sale del navegador y la elección guardada gana', () => {
  assert.equal(load('es-AR').lang, 'es');
  assert.equal(load('en-US').lang, 'en');
  assert.equal(load('pt-BR').lang, 'en');
  assert.equal(load('en-US', 'es').lang, 'es');
  const i = load('es-AR');
  i.setLang('en');
  assert.equal(i.t('conn.connect'), 'Connect');
  assert.equal(i.t('disc.found', { n: 2 }), 'Found 2. Pick one to connect.');
  assert.equal(i.t('no.existe'), 'no.existe');
});

test('toda clave usada en el HTML y el JS existe', () => {
  const known = new Set(load('es-AR').keys.es);
  const used = new Set();
  for (const m of read('index.html').matchAll(/data-i18n(?:-html|-ph|-title|-aria)?="([^"]+)"/g)) used.add(m[1]);
  for (const m of read('app.js').matchAll(/\bt\('([a-z_]+\.[a-zA-Z0-9_.-]+)'/g)) used.add(m[1]);
  const missing = [...used].filter((k) => !known.has(k) && !k.endsWith('.'));
  assert.deepEqual(missing, []);
  assert.ok(used.size > 60);
});
