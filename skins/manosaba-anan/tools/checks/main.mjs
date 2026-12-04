import assert from 'node:assert/strict';
import { createHarness, defaultPreviewUrl, sleep } from './harness.mjs';

const harness = await createHarness();
const {
  call,
  evaluate,
  exceptions,
  badRequests,
  results,
  inside,
  skinData,
  followerData,
  send,
  waitForAllReady,
  clearUiSettings,
  reset,
  check,
  saveJson,
  saveScreenshot,
  close
} = harness;

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Network.setCacheDisabled', { cacheDisabled: true });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1200,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false
  });
  await call('Page.navigate', { url: process.argv[2] || defaultPreviewUrl });
  await waitForAllReady('both asset sets');
  await clearUiSettings();
  await call('Page.reload', { ignoreCache: true });
  await waitForAllReady('fresh default settings');
  await reset();

  await check('assets, alpha hit mask and no focus border', async () => {
    assert.equal((await skinData()).loaded, '23');
    assert.equal((await skinData()).hit, 'alpha');
    const focusInfo = await inside(
      "(()=>{const p=d.getElementById('pet');p.focus();const s=w.getComputedStyle(p);return {outline:s.outlineStyle,shadow:s.boxShadow,focus:d.activeElement===p}})()"
    );
    assert.equal(focusInfo.focus, true);
    assert.equal(focusInfo.outline, 'none');
    assert.equal(focusInfo.shadow, 'none');
  });

  await check('control keys ignored; editing keys and Shift letters write', async () => {
    const ignored = ['Control', 'Alt', 'Shift', 'Tab', 'CapsLock', 'Meta', 'ArrowLeft', 'Escape', 'F12'];
    for (const key of ignored) {
      await send('key', { key });
      await sleep(25);
      assert.equal((await skinData()).state, 'idle', key);
      await send('key', { key, type: 'Up' });
    }
    await send('key', { key: 'Control' });
    await send('key', { key: 'a' });
    await sleep(120);
    assert.equal((await skinData()).state, 'idle');
    await send('key', { key: 'Control', type: 'Up' });

    for (const key of ['Backspace', 'Enter']) {
      await send('key', { key });
      await sleep(140);
      assert.equal((await skinData()).state, 'write', key);
      await reset();
    }
    await send('key', { key: 'Shift' });
    await send('key', { key: 'A' });
    await sleep(140);
    assert.equal((await skinData()).state, 'write');
    await reset();
  });

  await check('free idle never thinks', async () => {
    await send('advance', { ms: 6000 });
    await sleep(60);
    assert.equal((await skinData()).state, 'idle');
    await send('advance', { ms: 120000 });
    await sleep(60);
    assert.equal((await skinData()).state, 'sleepy');
    await reset();
  });

  await check('hover uses opaque pixels', async () => {
    const move = (x, y) =>
      inside(
        `(()=>{const p=d.getElementById('scene'),r=d.getElementById('character').getBoundingClientRect();p.dispatchEvent(new w.MouseEvent('mousemove',{clientX:r.left+${x},clientY:r.top+${y}}));})()`
      );
    await move(1, 1);
    assert.equal((await skinData()).state, 'idle');
    await move(74, 80);
    assert.equal((await skinData()).state, 'happy');
    await move(1, 1);
    assert.equal((await skinData()).state, 'idle');
  });

  await check('composition survives window hiding and partial output; ends on empty comp', async () => {
    await inside("w.ImeStringChange('comp','test'),w.ImeStatusChange('compshow')");
    await sleep(140);
    assert.equal((await skinData()).state, 'rest');

    await inside("w.ImeStatusChange('comphide'),w.ImeStringChange('output','partial')");
    await sleep(80);
    assert.equal((await skinData()).composition, 'true');

    await send('advance', { ms: 6000 });
    await sleep(80);
    assert.equal((await skinData()).state, 'think');

    await send('advance', { ms: 120000 });
    await sleep(80);
    assert.equal((await skinData()).group, 'input');

    await inside("w.ImeStringChange('comp',''),w.ImeStatusChange('comphide')");
    await sleep(340);
    assert.equal((await skinData()).state, 'idle');
  });

  await check('default 5 second composition wait and resumed hover', async () => {
    await reset();
    await inside("w.ImeStringChange('comp','test')");
    await send('advance', { ms: 4000 });
    await sleep(60);
    assert.equal((await skinData()).state, 'rest');
    await send('advance', { ms: 1500 });
    await sleep(60);
    assert.equal((await skinData()).state, 'think');
    await reset();

    const moveCenter = () =>
      inside(
        "(()=>{const p=d.getElementById('scene'),r=d.getElementById('character').getBoundingClientRect();p.dispatchEvent(new w.MouseEvent('mousemove',{clientX:r.left+74,clientY:r.top+80}));})()"
      );
    await moveCenter();
    assert.equal((await skinData()).state, 'happy');
    await send('pause', { value: true });
    await sleep(50);
    await send('pause', { value: false });
    await sleep(50);
    await moveCenter();
    assert.equal((await skinData()).state, 'happy');
    await reset();
  });

  await check('candidate visibility alone retains input mode', async () => {
    await inside("w.ImeStatusChange('compshow')");
    await sleep(140);
    assert.equal((await skinData()).state, 'rest');
    await inside("w.ImeStringChange('comp','')");
    assert.equal((await skinData()).composition, 'true');
    await reset();
  });

  await check('continuous typing advances and direct typing eventually closes', async () => {
    await send('key', { key: 'a' });
    await sleep(170);
    const seen = new Set();
    for (let i = 0; i < 7; i++) {
      await send('key', { key: 'a', repeat: true });
      await sleep(80);
      seen.add((await skinData()).frame);
    }
    assert.ok(seen.size >= 4);
    await sleep(700);
    assert.equal((await skinData()).state, 'rest');
    await sleep(1150);
    assert.equal((await skinData()).state, 'idle');
  });

  await check('candidate follows exact leader frame; active composition survives status pause', async () => {
    await inside("w.ImeStringChange('comp','test'),w.ImeStatusChange('compshow'),w.ImeControlStopAnimate()");
    await sleep(160);
    assert.equal((await skinData()).paused, 'false');

    await send('key', { key: 'a' });
    await sleep(220);
    await send('pause', { value: true });
    await sleep(80);
    assert.equal((await followerData()).sync, 'received');
    const leader = await skinData();
    assert.equal((await followerData()).frame, leader.frame);
    await sleep(300);
    assert.equal((await followerData()).frame, leader.frame);

    await send('pause', { value: false });
    await send('advance', { ms: 6000 });
    await sleep(400);
    assert.equal((await skinData()).state, 'think');
    await send('key', { key: 'Backspace' });
    await sleep(230);
    assert.equal((await skinData()).state, 'write');
    await send('pause', { value: true });
    await sleep(100);
    assert.equal((await followerData()).frame, (await skinData()).frame);
  });

  await check('candidate uses fixed-size right aligned character', async () => {
    const rect = await evaluate(
      "(()=>{const c=document.getElementById('candidate-preview').getBoundingClientRect(),f=document.getElementById('candidate-frame').getBoundingClientRect();return {right:c.right,fright:f.right,width:f.width,height:f.height}})()"
    );
    assert.equal(rect.width, 100);
    assert.equal(rect.height, 102);
    assert.ok(Math.abs(rect.right - rect.fright) < 2);
  });

  await check('transparent candidate body fits two text rows and grows with candidates', async () => {
    const rows = await evaluate(`(()=>{
      const c=document.getElementById('candidate-preview'),t=c.querySelector('.candidate-text'),line=t.lastElementChild,old=line.innerHTML;
      const sizes=[];
      for(const text of ['1.你  2.呢  3.泥',Array.from({length:9},(_,i)=>(i+1)+'.测试候选词').join('  ')]){
        line.textContent=text;
        const r=c.getBoundingClientRect(),a=t.getBoundingClientRect(),f=document.getElementById('candidate-frame').getBoundingClientRect();
        sizes.push({width:r.width,height:r.height,textTop:a.top-r.top,textBottom:a.bottom-r.top,textRight:a.right-r.left,frameTop:f.top-r.top,slice:getComputedStyle(c).borderImageSlice});
      }
      line.innerHTML=old;
      return sizes;
    })()`);
    assert.ok(rows[1].width > rows[0].width);
    for (const row of rows) {
      assert.equal(row.height, 128);
      assert.equal(row.textTop, 60);
      assert.equal(row.textBottom, 100);
      assert.ok(row.textRight <= row.width - 112);
      assert.equal(row.frameTop, 26);
      assert.equal(row.slice, '100%');
    }
  });

  await check('vertical candidate expands paper while follower size and phase remain fixed', async () => {
    await evaluate(
      "(()=>{const s=document.getElementById('candidate-layout');s.value='vertical';s.dispatchEvent(new Event('change'));})()"
    );
    await sleep(100);
    const v = await evaluate(`(()=>{
      const c=document.getElementById('candidate-preview'),f=document.getElementById('candidate-frame');
      const r=c.getBoundingClientRect(),a=f.getBoundingClientRect();
      const img=f.contentDocument.getElementById('character'),s=f.contentWindow.getComputedStyle(img);
      return {
        height:r.height,rows:c.querySelectorAll('.candidate-text>div>span').length,
        frame:[a.width,a.height],bottom:r.bottom-a.bottom,
        image:[s.width,s.height,s.top],
        canvas:[c.querySelector('canvas').width,c.querySelector('canvas').height],
        size:[r.width,r.height]
      };
    })()`);
    assert.ok(v.height > 220);
    assert.equal(v.rows, 9);
    assert.deepEqual(v.frame, [100, 102]);
    assert.equal(v.bottom, 0);
    assert.deepEqual(v.image, ['92.5px', '97.5px', '2.25px']);
    assert.deepEqual(v.canvas, v.size);
    assert.equal((await followerData()).frame, (await skinData()).frame);
  });

  await check('compact viewports and exact effect synchronization', async () => {
    const size = await inside(
      "({body:[d.body.offsetWidth,d.body.offsetHeight],image:[d.getElementById('character').naturalWidth,d.getElementById('character').naturalHeight]})"
    );
    assert.deepEqual(size, { body: [184, 168], image: [296, 328] });

    await reset();
    await inside("w.ImeStringChange('comp','test'),w.ImeStatusChange('compshow')");
    for (let i = 0; i < 8; i++) {
      await send('key', { key: 'A', repeat: true });
      await sleep(65);
    }
    assert.ok(Number((await skinData()).writingFrameMs) < 110);

    await send('pause', { value: true });
    await sleep(100);
    const leader = await skinData();
    const peer = await followerData();
    assert.equal(peer.frame, leader.frame);
    assert.equal(peer.effects, leader.effects);
    assert.ok(JSON.parse(leader.effects).some((effect) => effect.asset === 'charm_star5.png'));
    await sleep(200);
    assert.equal((await skinData()).effects, leader.effects);
  });

  await check('decoration pixels stay inside both role viewports', async () => {
    for (const id of ['skin-frame', 'candidate-frame']) {
      const bounds = await evaluate(
        `(()=>{const d=document.getElementById('${id}').contentDocument;return [...d.querySelectorAll('.decor-piece')].map(n=>{const r=n.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,w:d.body.offsetWidth,h:d.body.offsetHeight}})})()`
      );
      assert.ok(bounds.length);
      for (const rect of bounds) {
        assert.ok(rect.left >= 0 && rect.top >= 0 && rect.right <= rect.w && rect.bottom <= rect.h);
      }
    }
  });

  assert.deepEqual(exceptions, []);
  assert.deepEqual(badRequests, []);
  await saveScreenshot('anan-v07-preview.png');
  await saveJson('anan-v07-browser-results.json', {
    date: new Date().toISOString(),
    results,
    exceptions,
    badRequests
  });
  await reset();
} finally {
  close();
}
