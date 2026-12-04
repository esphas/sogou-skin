import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../skin/status_html/bridge.js', import.meta.url), 'utf8');

function createHost() {
  const calls = [];
  const context = {
    __ssrMeta__: {},
    external: { FsCommand: (...args) => calls.push(args) },
    encodeURIComponent,
    decodeURIComponent,
    btoa,
    atob
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { c: context, calls };
}

test('mode buttons send documented target values and await native status confirmation', () => {
  const { c, calls } = createHost();
  const seen = [];
  c.SkinHost.onStatus = (value) => seen.push(value);

  for (const name of ['cn', 'en', 'full', 'half', 'jian', 'fan']) {
    c.SkinHost.button(name);
  }
  assert.deepEqual(
    calls.map((call) => call[1]),
    ['cn', 'en', 'full', 'half', 'jian', 'fan']
  );
  assert.deepEqual(seen, []);

  c.SkinHost.button('not-a-button');
  assert.equal(calls.length, 6);

  c.ImeStatusChange('FULL');
  assert.deepEqual(seen, ['full']);
});

test('native key and status payloads reach handlers', () => {
  const { c, calls } = createHost();
  const keys = [];
  const states = [];
  c.SkinHost.onKey = (...args) => keys.push(args);
  c.SkinHost.onStatus = (state) => states.push(state);
  c.SkinHost.start();

  c.ImeKey('Down,Space');
  c.ImeKey('invalid');
  c.ImeKey(null);
  c.ImeStatusInit('CN');
  c.ImeStatusChange('EN');

  assert.deepEqual(keys, [['Down', 'Space']]);
  assert.deepEqual(states, ['cn', 'en']);
  assert.ok(calls.some((args) => args[0] === 'fi_add_ime_observer' && args[1] === 'Key,,'));
});

test('configuration roundtrip uses host namespace and URI encoding', () => {
  const { c, calls } = createHost();
  let result;
  c.SkinHost.getConfig('theme', (value) => {
    result = value;
  });
  c.SkinHost.setConfig('theme', '蓝 色');

  assert.ok(
    calls.some((args) => args[0] === 'fi_set_var' && args[1] === 'this.theme=%E8%93%9D%20%E8%89%B2')
  );
  c.ImeSetKeyValue('this.theme', '%E8%93%9D%20%E8%89%B2');
  assert.equal(result, '蓝 色');
  assert.doesNotThrow(() => c.ImeSetKeyValue('missing', '%invalid'));
});

test('composition and visible candidates are independent; output cannot clear partial composition', () => {
  const { c } = createHost();
  const events = [];
  c.SkinHost.onComposition = (active, details) => events.push({ active, ...details });

  c.ImeStringChange('comp', 'private-input');
  assert.equal(events.at(-1).active, true);
  c.ImeStatusChange('comphide');
  assert.equal(events.at(-1).active, true);
  c.ImeStringChange('output', 'committed-part');
  assert.equal(c.SkinHost.compositionState().active, true);
  c.ImeStringChange('comp', '');
  assert.equal(events.at(-1).active, false);

  c.ImeStatusChange('compshow');
  assert.equal(events.at(-1).active, true);
  c.ImeStringChange('firstcand', 'anything');
  c.ImeStringChange('compread', 'anything');
  c.ImeStatusChange('comphide');
  assert.equal(events.at(-1).active, false);

  const serialized = JSON.stringify(events);
  assert.ok(!serialized.includes('private-input'));
  assert.ok(!serialized.includes('committed-part'));
});

test('global event wire format matches shipped SDK and safely rejects malformed data', () => {
  const { c, calls } = createHost();
  const seen = [];
  c.SkinHost.onGlobal('anan_frame_v1', (data) => seen.push(data.frame));
  c.SkinHost.start();

  assert.ok(
    calls.some((args) => args[0] === 'fi_register_func' && args[1] === 'ImeTriggerGlobalEvent')
  );
  c.SkinHost.broadcast('anan_frame_v1', { frame: 'rest_00.png' });

  const wire = calls.findLast((args) => args[0] === 'fi_call_func')[1];
  assert.ok(wire.startsWith('ImeTriggerGlobalEvent,'));
  c.ImeTriggerGlobalEvent(wire.split(',')[1]);
  assert.deepEqual(seen, ['rest_00.png']);

  for (const value of ['not-base64', '!!!!', btoa('null'), btoa('%invalid')]) {
    assert.doesNotThrow(() => c.ImeTriggerGlobalEvent(value));
  }
});
