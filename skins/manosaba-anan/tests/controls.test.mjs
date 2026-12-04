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

test('mode indicators retain labels and expose every confirmed image state', () => {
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
    for (const [kind, state, label] of [
      ['language', 'cn', '中'],
      ['language', 'a', 'A'],
      ['language', 'en', '英'],
      ['language', 'a', 'A'],
      ['language', 'cn', '中'],
      ['width', 'half', '半'],
      ['width', 'full', '全'],
      ['script', 'jian', '简'],
      ['script', 'fan', '繁']
    ]) {
      button.dataset.mode = kind;
      model.status(state);
      ui.render();
      assert.equal(span.textContent, label);
      assert.equal(button.dataset.state, state);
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

test('default settings use large size and auto-hide all indicators except language', () => {
  const { model } = createControls();
  assert.deepEqual(model.settings, {
    size: 'large',
    hide_language: false,
    hide_width: true,
    hide_script: true,
    hide_more: true
  });
});

test('late config reads cannot overwrite freshly chosen settings', () => {
  const { model, pending, writes } = createControls();
  model.load();
  model.set('hide_script', false);
  pending.ui_hide_script('1');
  assert.equal(model.settings.hide_script, false);

  model.set('size', 'small');
  pending.ui_size('large');
  assert.equal(model.settings.size, 'small');

  pending.ui_hide_language('1');
  assert.equal(model.settings.hide_language, true);

  pending.ui_hide_more('garbage');
  assert.equal(model.settings.hide_more, true);
  assert.deepEqual(writes, [
    ['ui_hide_script', '0'],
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

test('auto-hide delays hiding by 1 second after pointer leaves and cancels on re-enter', () => {
  const listeners = {};
  const makeNode = (id) => ({
    id,
    dataset: {},
    hidden: true,
    contains: () => false,
    querySelector: () => ({}),
    querySelectorAll: () => [],
    addEventListener(type, fn) {
      listeners[id + ':' + type] = fn;
    }
  });
  const more = makeNode('more');
  const close = makeNode('close-settings');
  const panel = makeNode('settings-panel');
  const skin = { dataset: {}, querySelectorAll: () => [], addEventListener() {} };
  const previousDocument = globalThis.document;
  const previousListener = globalThis.addEventListener;

  globalThis.document = {
    getElementById: (id) =>
      id === 'settings-panel' ? panel : id === 'more' ? more : id === 'close-settings' ? close : makeNode(id),
    addEventListener() {}
  };
  globalThis.addEventListener = () => {};

  const timers = new Map();
  let nextId = 1;
  let scheduledDelays = [];
  const fakeSetTimeout = (fn, ms) => {
    const id = nextId++;
    scheduledDelays.push(ms);
    timers.set(id, fn);
    return id;
  };
  const fakeClearTimeout = (id) => {
    timers.delete(id);
  };
  const flushTimers = () => {
    for (const [id, fn] of [...timers.entries()]) {
      timers.delete(id);
      fn();
    }
  };

  try {
    const { model } = createControls();
    const ui = SkinControls.mount(skin, model, () => {}, {
      setTimeout: fakeSetTimeout,
      clearTimeout: fakeClearTimeout
    });

    // Initially hidden without waiting when pointer is outside.
    assert.equal(skin.dataset.controlsVisible, 'false');
    assert.equal(timers.size, 0);

    // Entering immediately shows controls.
    ui.hover(true);
    assert.equal(skin.dataset.controlsVisible, 'true');

    // Leaving keeps controls visible for 1000ms; repeated hover(false) does not reset timer.
    ui.hover(false);
    assert.equal(skin.dataset.controlsVisible, 'true');
    assert.deepEqual(scheduledDelays, [1000]);
    ui.hover(false);
    assert.deepEqual(scheduledDelays, [1000]);

    // Re-entering before 1000ms cancels the hide timer.
    ui.hover(true);
    assert.equal(timers.size, 0);
    assert.equal(skin.dataset.controlsVisible, 'true');

    // Leaving and waiting 1000ms hides controls.
    ui.hover(false);
    assert.equal(skin.dataset.controlsVisible, 'true');
    flushTimers();
    assert.equal(skin.dataset.controlsVisible, 'false');

    // Opening and closing settings panel also waits 1000ms before hiding.
    listeners['more:click']();
    assert.equal(skin.dataset.controlsVisible, 'true');
    listeners['close-settings:click']();
    assert.equal(skin.dataset.controlsVisible, 'true');
    assert.equal(timers.size, 1);
    flushTimers();
    assert.equal(skin.dataset.controlsVisible, 'false');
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
