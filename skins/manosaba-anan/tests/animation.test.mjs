import test from 'node:test';
import assert from 'node:assert/strict';
import '../skin/status_html/scenes.js';
import '../skin/status_html/animation.js';

test('blink scheduler samples changing gaps reproducibly with a seed', () => {
  const a = SkinAnimation.create({ seed: 42 });
  const b = SkinAnimation.create({ seed: 42 });
  a.enter('idle', 0);
  b.enter('idle', 0);
  const starts = [];
  let blinking = false;

  for (let t = 0; t < 40000; t += 10) {
    const frame = a.frame(t, false);
    assert.equal(frame, b.frame(t, false));
    const next = frame.indexOf('blink') >= 0;
    if (next && !blinking) starts.push(t);
    blinking = next;
  }

  assert.ok(starts.length >= 5);
  const gaps = starts.slice(1).map((time, i) => time - starts[i]);
  assert.ok(gaps.every((gap) => gap >= 3240 && gap <= 6740));
  assert.ok(new Set(gaps).size > 2);
});

test('typing cadence changes speed smoothly without resetting phase', () => {
  const p = SkinAnimation.create({ seed: 1 });
  p.enter('write', 0);
  p.key(0);
  const initial = p.speed();
  for (let time = 60; time <= 600; time += 60) p.key(time);
  assert.ok(p.speed() < initial);
  assert.ok(p.speed() >= 60);

  const frame = p.frame(620, false);
  assert.match(frame, /write_/);
  p.key(620);
  assert.equal(p.frame(620, false), frame);
  assert.equal(p.frame(620, true), 'write_02.png');
});

test('effects fade across states and reduced motion removes travel', () => {
  const p = SkinAnimation.create({ seed: 1 });
  p.enter('think', 0);
  const first = p.effects(1, false);
  const full = p.effects(600, false);
  assert.ok(first.length && full.length);
  assert.ok(first[0].opacity < full[0].opacity);

  p.enter('rest', 600);
  assert.ok(p.effects(700, false).length);
  assert.equal(p.effects(1000, false).length, 0);

  p.enter('happy', 2000);
  assert.deepEqual(p.effects(2400, true), p.effects(3000, true));
});

test('rapid scene changes retain outgoing opacity until its fade completes', () => {
  const p = SkinAnimation.create({ seed: 1 });
  p.enter('happy', 0);
  const before = p.effects(33, false).find((e) => e.id === 'greeting').opacity;
  p.enter('opening', 33);
  assert.equal(p.effects(33, false).find((e) => e.id === 'greeting').opacity, before);

  p.enter('write', 123);
  assert.ok(p.effects(123, false).some((e) => e.id === 'greeting'));
  assert.ok(!p.effects(284, false).some((e) => e.id === 'greeting'));

  p.enter('happy', 1000);
  const stable = p.effects(1300, false);
  p.enter('happy', 1300);
  assert.deepEqual(p.effects(1300, false), stable);
});
