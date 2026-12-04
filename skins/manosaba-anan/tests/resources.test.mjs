import test from 'node:test';
import assert from 'node:assert/strict';
import { decode } from '../../../scripts/lib/png.mjs';
import { prepare } from '../tools/lib/resources.mjs';

const prepared = prepare();

test('open skin preparation supplies compact role frames and matching host dimensions', async () => {
  const files = await prepared;
  const statusFrames = [...files.keys()].filter((name) => name.startsWith('status_html/frames/'));
  assert.equal(statusFrames.length, 23);
  for (const name of statusFrames) {
    const png = decode(files.get(name));
    assert.deepEqual([png.width, png.height], [296, 328]);
  }

  const candidateFrames = [...files.keys()].filter((name) =>
    name.startsWith('candidate_html/frames/')
  );
  assert.equal(candidateFrames.length, 17);
  for (const name of candidateFrames) {
    const png = decode(files.get(name));
    assert.deepEqual([png.width, png.height], [296, 312]);
  }

  const shared = decode(files.get('candidate-shared.png'));
  const preview = decode(files.get('candidate-preview.png'));
  const empty = decode(files.get('empty.png'));
  const status = decode(files.get('status.png'));

  assert.deepEqual([shared.width, shared.height], [136, 128]);
  assert.deepEqual([preview.width, preview.height], [100, 102]);
  assert.deepEqual([empty.width, empty.height], [184, 168]);
  assert.deepEqual([status.width, status.height], [184, 168]);
  assert.deepEqual(files.get('candidate_html/bridge.js'), files.get('status_html/bridge.js'));

  const ini = files.get('skin.ini').toString('utf16le');
  assert.ok(ini.startsWith('\uFEFF'));
  assert.match(ini, /flash0_width=184/);
  assert.match(ini, /flash0_height=168/);
  assert.doesNotMatch(ini, /certificateh5\s*=/i);
});

test('horizontal and vertical merged candidates share art, margins and synchronized character', async () => {
  const files = await prepared;
  const ini = files.get('skin.ini').toString('utf16le');
  const expectedLines = [
    'pic=candidate-shared.png',
    'layout_horizontal=1,40,80',
    'layout_vertical=0,92,28',
    'pinyin_marge=60,0,24,112',
    'zhongwen_marge=0,28,24,112',
    'flash0=candidate_html',
    'flash0_width=100',
    'flash0_height=102',
    'flash0_html=1'
  ];

  for (const name of ['H1', 'V1']) {
    const section = ini.split('[Scheme_' + name + ']')[1].split('[')[0];
    for (const line of expectedLines) {
      assert.ok(section.includes(line), `${name}: ${line}`);
    }
  }

  assert.ok(![...files.keys()].some((name) => /master|layers\//.test(name)));
  assert.equal([...files.keys()].filter((name) => name.includes('/decor/')).length, 6);
  for (const name of ['scenes.js', 'animation.js', 'renderer.js', 'scene.css']) {
    assert.deepEqual(files.get('candidate_html/' + name), files.get('status_html/' + name));
  }
});
