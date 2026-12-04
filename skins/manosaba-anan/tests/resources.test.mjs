import test from 'node:test';
import assert from 'node:assert/strict';
import { decode } from '../../../scripts/lib/png.mjs';
import { prepare } from '../tools/lib/resources.mjs';

const prepared = prepare();

test('prepared skin includes all eight 60px buttons without production masters', async () => {
  const files = await prepared;
  const names = ['cn', 'en', 'a', 'half', 'full', 'jian', 'fan', 'more'];
  for (const name of names) {
    const bytes = files.get('status_html/assets/button-' + name + '.png');
    assert.ok(bytes, name + ': missing runtime button');
    const image = decode(bytes);
    assert.deepEqual([image.width, image.height], [60, 60]);
  }
  assert.equal([...files.keys()].filter((name) => /status_html\/assets\/button-.*\.png$/.test(name)).length, 8);
  assert.ok(![...files.keys()].some((name) => /masters|glyph_|btn_bg/.test(name)));
});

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

  const h1 = decode(files.get('candidate-h1.png'));
  const v1 = decode(files.get('candidate-v1.png'));
  const v2 = decode(files.get('candidate-v2.png'));
  const pinyinSingle = decode(files.get('pinyin-single.png'));
  const candidateSingle = decode(files.get('candidate-single.png'));
  const preview = decode(files.get('candidate-preview.png'));
  const empty = decode(files.get('empty.png'));
  const status = decode(files.get('status.png'));

  assert.deepEqual([h1.width, h1.height], [136, 128]);
  assert.deepEqual([v1.width, v1.height], [136, 164]);
  assert.deepEqual([v2.width, v2.height], [72, 124]);
  assert.deepEqual([pinyinSingle.width, pinyinSingle.height], [136, 128]);
  assert.deepEqual([candidateSingle.width, candidateSingle.height], [72, 64]);
  assert.deepEqual([preview.width, preview.height], [300, 306]);
  assert.deepEqual([empty.width, empty.height], [184, 168]);
  assert.deepEqual([status.width, status.height], [552, 504]);
  assert.deepEqual(files.get('candidate_html/bridge.js'), files.get('status_html/bridge.js'));

  const ini = files.get('skin.ini').toString('utf16le');
  assert.ok(ini.startsWith('\uFEFF'));
  assert.match(ini, /flash0_width=184/);
  assert.match(ini, /flash0_height=168/);
  assert.doesNotMatch(ini, /certificateh5\s*=/i);
});

test('merged (H1/V1) and split (H2/V2) candidates include tiered bow art, compact pagers, and synchronized character', async () => {
  const files = await prepared;
  const ini = files.get('skin.ini').toString('utf16le');

  for (const name of ['pageup', 'pagedown']) {
    for (const state of ['on', 'hover', 'down', 'off']) {
      const png = decode(files.get(`${name}-${state}.png`));
      assert.deepEqual([png.width, png.height], [14, 16], `${name}-${state}.png`);
    }
  }

  const sectionOf = (name) => ini.split('[Scheme_' + name + ']')[1].split('[')[0];

  const mergedCommon = [
    'layout_horizontal=1,40,80',
    'pageup_display=1',
    'pageup_align=0,29,0,118,0,2,0,2,5,0',
    'pageup=pageup-on.png,pageup-off.png',
    'pageup_hover=pageup-hover.png,pageup-off.png',
    'pageup_down=pageup-down.png,pageup-off.png',
    'pagedown_display=1',
    'pagedown_align=0,29,0,104,0,2,0,2,5,0',
    'pagedown=pagedown-on.png,pagedown-off.png',
    'pagedown_hover=pagedown-hover.png,pagedown-off.png',
    'pagedown_down=pagedown-down.png,pagedown-off.png',
    'flash_cnt=1',
    'flash0=candidate_html',
    'flash0_width=100',
    'flash0_height=102',
    'flash0_html=1'
  ];

  const h1 = sectionOf('H1');
  for (const line of [
    ...mergedCommon,
    'pic=candidate-h1.png',
    'layout_vertical=0,86,36',
    'pinyin_marge=56,5,24,112',
    'zhongwen_marge=0,27,24,138'
  ]) {
    assert.ok(h1.includes(line), `H1: ${line}`);
  }
  assert.ok(!h1.includes('rightmenu'), 'H1: no rightmenu button');
  assert.ok(!h1.includes('separator'), 'H1: no separator button');

  const v1 = sectionOf('V1');
  for (const line of [
    ...mergedCommon,
    'pic=candidate-v1.png',
    'layout_vertical=0,108,48',
    'pinyin_marge=58,6,24,112',
    'zhongwen_marge=0,28,24,138'
  ]) {
    assert.ok(v1.includes(line), `V1: ${line}`);
  }
  assert.ok(!v1.includes('rightmenu'), 'V1: no rightmenu button');
  assert.ok(!v1.includes('separator'), 'V1: no separator button');

  const splitPinyinCommon = [
    'pinyin_pic=pinyin-single.png',
    'pinyin_layout_horizontal=1,40,80',
    'pinyin_layout_vertical=0,96,28',
    'pinyin_marge=84,24,24,112',
    'comp_flash_cnt=1',
    'comp_flash0=candidate_html',
    'comp_flash0_html=1',
    'comp_flash0_align=0,0,0,0,0,2,0,2,5,0',
    'zhongwen_layout_horizontal=1,40,16',
    'zhongwen_marge=20,24,24,48',
    'cand_pageup_display=1',
    'cand_pageup_align=0,26,0,28,0,2,0,2,5,0',
    'cand_pageup=pageup-on.png,pageup-off.png',
    'cand_pageup_hover=pageup-hover.png,pageup-off.png',
    'cand_pageup_down=pageup-down.png,pageup-off.png',
    'cand_pagedown_display=1',
    'cand_pagedown_align=0,26,0,14,0,2,0,2,5,0',
    'cand_pagedown=pagedown-on.png,pagedown-off.png',
    'cand_pagedown_hover=pagedown-hover.png,pagedown-off.png',
    'cand_pagedown_down=pagedown-down.png,pagedown-off.png'
  ];

  const h2 = sectionOf('H2');
  for (const line of [
    ...splitPinyinCommon,
    'zhongwen_pic=candidate-single.png',
    'zhongwen_layout_vertical=0,32,28'
  ]) {
    assert.ok(h2.includes(line), `H2: ${line}`);
  }
  assert.ok(!h2.includes('cand_flash'), 'H2: candidate window has no H5 overlay');
  assert.ok(!h2.includes('rightmenu'), 'H2: no rightmenu button');

  const v2 = sectionOf('V2');
  for (const line of [
    ...splitPinyinCommon,
    'zhongwen_pic=candidate-v2.png',
    'zhongwen_layout_vertical=0,68,48'
  ]) {
    assert.ok(v2.includes(line), `V2: ${line}`);
  }
  assert.ok(!v2.includes('cand_flash'), 'V2: candidate window has no H5 overlay');
  assert.ok(!v2.includes('rightmenu'), 'V2: no rightmenu button');

  assert.ok(![...files.keys()].some((name) => /master|layers\/|decor_.*html|decor-empty/.test(name)));
  for (const name of ['scenes.js', 'animation.js', 'renderer.js', 'scene.css']) {
    assert.deepEqual(files.get('candidate_html/' + name), files.get('status_html/' + name));
  }
});
