import test from 'node:test';
import assert from 'node:assert/strict';
import '../skin/status_html/scenes.js';
import '../skin/status_html/animation.js';
import '../skin/status_html/state.js';

const createState = () => globalThis.SkinState.create({ now: 0, seed: 1, thinkCycles: [100, 100] });

test('default waiting alternates finite thinking with rest while composition stays active', () => {
  const s = SkinState.create({ now: 0, seed: 42 });
  s.composition(true, 0);
  const entries = [];
  let previous = '';

  for (let now = 100; now <= 60000; now += 100) {
    const view = s.view(now);
    assert.equal(view.group, 'input');
    if (view.state !== previous) {
      entries.push(view.state);
      previous = view.state;
    }
  }

  assert.ok(entries.filter((state) => state === 'think').length >= 3);
  assert.ok(entries.filter((state) => state === 'rest').length >= 3);
  assert.ok(!entries.some((state) => ['idle', 'sleepy', 'closing'].includes(state)));
});

test('think loop count and wait range are independently configurable', () => {
  const s = SkinState.create({ now: 0, seed: 1, thinkCycles: [1, 1], waitAgain: [4000, 4000] });
  s.composition(true, 0);
  assert.equal(s.view(5320).state, 'think');
  assert.equal(s.view(7920).state, 'think_exit');
  assert.equal(s.view(8100).state, 'rest');
  assert.equal(s.view(12099).state, 'rest');
  assert.equal(s.view(12100).state, 'think_enter');
  s.key('Down', 'A', 12150);
  assert.equal(s.view(12330).state, 'write');
});

test('one-hour active-composition jump resolves fully before the next event', () => {
  const s = SkinState.create({ now: 0, seed: 1 });
  const dense = SkinState.create({ now: 0, seed: 1 });
  s.composition(true, 0);
  dense.composition(true, 0);
  for (let time = 1000; time <= 3600000; time += 1000) dense.view(time);

  const first = s.view(3600000);
  assert.deepEqual(first, dense.view(3600000));
  assert.deepEqual(s.view(3600000), first);

  s.key('Down', 'A', 3600000);
  assert.equal(s.view(3600180).state, 'write');
  assert.deepEqual(s.view(3600180), s.view(3600180));
});

test('free idle never thinks, rests after inactivity and hover leaves to normal', () => {
  const s = createState();
  assert.equal(s.view(44999).state, 'idle');
  assert.equal(s.view(45000).state, 'sleepy');
  s.hover(true, 45100);
  assert.equal(s.view(45100).state, 'happy');
  s.hover(false, 45200);
  assert.equal(s.view(45200).state, 'idle');
});

test('direct English typing opens, continues without restart, then closes', () => {
  const s = createState();
  s.key('Down', 'A', 100);
  assert.equal(s.view(100).state, 'opening');
  assert.equal(s.view(190).frame, 'write_00.png');
  s.key('Continue', 'A', 300);
  assert.equal(s.view(300).frame, 'write_01.png');
  assert.equal(s.view(950).state, 'rest');
  assert.equal(s.view(1950).state, 'closing');
  assert.equal(s.view(2050).state, 'idle');
});

test('composition keeps book open and idle thinking never becomes free rest', () => {
  const s = createState();
  s.composition(true, 0);
  s.key('Down', 'N', 1);
  assert.equal(s.view(700).state, 'rest');
  assert.equal(s.view(32000).state, 'think');
  assert.equal(s.view(200000).state, 'think');
  s.hover(true, 200001);
  assert.equal(s.view(200001).state, 'think');
});

test('composition alone opens book and repeated updates do not reset think timing', () => {
  const s = createState();
  s.composition(true, 0);
  assert.equal(s.view(90).state, 'rest');
  s.composition(true, 4900);
  assert.equal(s.view(5400).state, 'think');
});

test('typing preempts thinking within 180ms, repeated key does not restart exit', () => {
  const s = createState();
  s.composition(true, 0);
  s.view(31000);
  s.key('Down', 'A', 31000);
  s.key('Continue', 'A', 31100);
  assert.equal(s.view(31180).state, 'write');
});

test('composition end closes thinking, but recent direct typing remains input', () => {
  const s = createState();
  s.composition(true, 0);
  s.view(31000);
  s.composition(false, 31001);
  assert.equal(s.view(31181).state, 'closing');
  assert.equal(s.view(31281).state, 'idle');

  const t = createState();
  t.composition(true, 0);
  t.key('Down', 'Space', 100);
  t.composition(false, 110);
  assert.equal(t.view(200).state, 'write');
});

test('hover cannot change any input-mode pose to happy and character click action is removed', () => {
  const s = createState();
  assert.equal(s.click, undefined);
  s.composition(true, 0);
  s.view(100);
  s.hover(true, 150);
  assert.equal(s.view(300).state, 'rest');
  s.key('Down', 'A', 400);
  assert.equal(s.view(500).state, 'write');
});

test('pause freezes frames and decorative snapshots and resume respects active composition', () => {
  const s = createState();
  s.composition(true, 0);
  s.key('Down', 'A', 0);
  s.pause(true, 200);
  const snap = s.view(200);
  assert.equal(snap.paused, true);
  assert.deepEqual(s.view(50000), snap);
  s.pause(false, 50000);
  assert.equal(s.view(50000).state, 'rest');
});

test('reduced motion holds representative frames and all manifest names are safe', () => {
  const s = createState();
  s.composition(true, 0);
  assert.equal(s.view(30100, true).frame, s.view(30200, true).frame);
  s.key('Down', 'A', 31000);
  assert.equal(s.view(31200, true).frame, 'write_02.png');

  const list = globalThis.SkinState.frames;
  assert.equal(list.length, 23);
  assert.equal(new Set(list).size, 23);
  for (const frame of list) assert.match(frame, /^[a-z_]+\d*\.png$/);
});

test('control and navigation keys never trigger writing; Backspace and Enter do', () => {
  const controlKeys = [
    'Ctrl', 'Control', 'Alt', 'Shift', 'Tab', 'Caps Lock', 'CapsLock',
    'LWin', 'Meta', 'ArrowLeft', 'Home', 'Delete', 'Escape', 'F1', 'F12',
    'NumLock', 'PrintScreen'
  ];
  for (const key of controlKeys) {
    const s = createState();
    s.key('Down', key, 0);
    assert.equal(s.view(100).state, 'idle', key);
  }

  for (const key of ['Backspace', 'Back', 'Enter', 'Return', 'Space', 'a', '1', '。']) {
    const s = createState();
    s.key('Down', key, 0);
    assert.equal(s.view(100).state, 'write', key);
  }
});

test('Ctrl/Alt shortcuts are filtered, modifier release and Shift typing work', () => {
  const s = createState();
  s.key('Down', 'Control', 0);
  s.key('Down', 'A', 10);
  assert.equal(s.view(110).state, 'idle');
  s.key('Up', 'Control', 120);
  s.key('Down', 'A', 130);
  assert.equal(s.view(230).state, 'write');

  const t = createState();
  t.key('Down', 'Shift', 0);
  t.key('Down', 'A', 10);
  assert.equal(t.view(110).state, 'write');

  const u = createState();
  u.key('Down', 'Alt', 0);
  u.key('Down', 'F', 10);
  assert.equal(u.view(100).state, 'idle');

  const v = createState();
  v.key('Down', 'Control', 0);
  v.key('Down', 'Backspace', 10);
  assert.equal(v.view(110).state, 'write');
});

test('new composition during think exit cancels closing without resetting exit progress', () => {
  const s = createState();
  s.composition(true, 0);
  s.view(31000);
  s.composition(false, 31000);
  s.composition(true, 31050);
  assert.equal(s.view(31179).state, 'think_exit');
  assert.equal(s.view(31180).state, 'rest');
  assert.equal(s.view(32000).composition, true);
  assert.equal(s.view(32000).state, 'rest');
  assert.equal(s.view(200000).state, 'think');
});

test('default composition thinking starts 5 seconds after last writing key, control keys do not postpone it', () => {
  const s = createState();
  s.composition(true, 0);
  s.key('Down', 'A', 1000);
  s.key('Down', 'Tab', 5500);
  assert.equal(s.view(5999).state, 'rest');
  assert.equal(s.view(6000).state, 'think_enter');
  assert.equal(s.view(6320).state, 'think');
});
