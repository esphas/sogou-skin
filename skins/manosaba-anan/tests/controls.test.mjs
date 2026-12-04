import test from 'node:test';
import assert from 'node:assert/strict';
import '../skin/status_html/controls.js';

function createControls() {
  const commands = [];
  const writes = [];
  const pending = {};
  const host = {
    button: (name) => commands.push(name),
    setConfig: (key, value) => writes.push([key, value]),
    getConfig: (key, cb) => {
      pending[key] = cb;
    }
  };
  return { model: SkinControls.create(host, () => {}), commands, writes, pending };
}

test('language indicator shows A for Caps Lock and follows later language states', () => {
  const span = {};
  const button = {
    dataset: { mode: 'language' },
    querySelector: () => span,
    addEventListener() {}
  };
  const inert = { addEventListener() {}, dataset: {} };
  const panel = { ...inert, querySelectorAll: () => [] };
  const skin = { dataset: {}, querySelectorAll: () => [button], addEventListener() {} };
  const previousDocument = globalThis.document;
  const previousListener = globalThis.addEventListener;

  globalThis.document = {
    getElementById: (id) => (id === 'settings-panel' ? panel : inert),
    addEventListener() {}
  };
  globalThis.addEventListener = () => {};

  try {
    const { model } = createControls();
    const ui = SkinControls.mount(skin, model, () => {});
    for (const [state, label] of [
      ['cn', '中'],
      ['a', 'A'],
      ['en', '英'],
      ['a', 'A'],
      ['cn', '中']
    ]) {
      model.status(state);
      ui.render();
      assert.equal(span.textContent, label);
    }
  } finally {
    if (previousDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = previousDocument;
    }
    if (previousListener === undefined) {
      delete globalThis.addEventListener;
    } else {
      globalThis.addEventListener = previousListener;
    }
  }
});

test('independent confirmed states choose correct target commands', () => {
  const { model, commands } = createControls();
  model.toggleMode('language');
  model.toggleMode('width');
  model.toggleMode('script');
  assert.deepEqual(commands, ['en', 'full', 'fan']);
  assert.deepEqual(model.modes, { language: 'cn', width: 'half', script: 'jian' });

  model.status('en');
  model.status('full');
  model.status('fan');
  model.toggleMode('language');
  model.toggleMode('width');
  model.toggleMode('script');
  assert.deepEqual(commands.slice(3), ['cn', 'half', 'jian']);

  model.status('compshow');
  assert.equal(model.modes.width, 'full');
});

test('late config reads cannot overwrite freshly chosen settings', () => {
  const { model, pending, writes } = createControls();
  model.load();
  model.set('hide_script', true);
  pending.ui_hide_script('0');
  assert.equal(model.settings.hide_script, true);

  model.set('size', 'small');
  pending.ui_size('large');
  assert.equal(model.settings.size, 'small');

  pending.ui_hide_language('1');
  assert.equal(model.settings.hide_language, true);

  pending.ui_hide_more('garbage');
  assert.equal(model.settings.hide_more, false);
  assert.deepEqual(writes, [
    ['ui_hide_script', '1'],
    ['ui_size', 'small']
  ]);
});

test('removed animation preference is neither read nor written', () => {
  const { model, pending, writes } = createControls();
  model.load();
  assert.equal('animations' in model.settings, false);
  assert.equal('ui_animations' in pending, false);
  model.set('animations', false);
  assert.deepEqual(writes, []);
});
