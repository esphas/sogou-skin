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
  waitForSkinReady,
  clearUiSettings,
  check,
  saveJson,
  saveScreenshot,
  close
} = harness;

const click = (id) => inside(`d.getElementById(${JSON.stringify(id)}).click()`);
const clickSetting = (key) => inside(`d.querySelector('[data-setting="${key}"]').click()`);

async function shotSkinFrame(name) {
  const rect = await evaluate(
    "(()=>{const r=document.getElementById('skin-frame').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:3}})()"
  );
  await saveScreenshot(name + '.png', rect);
}

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1200,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false
  });
  await call('Page.navigate', { url: process.argv[2] || defaultPreviewUrl });
  await waitForSkinReady('parent loaded');
  await clearUiSettings();
  await call('Page.reload', { ignoreCache: true });
  await waitForSkinReady();

  await check('four circular controls replace the entire bottom bar', async () => {
    const result = await inside(
      "({old:d.querySelectorAll('nav,#mood,#theme,#motion,#manager').length,order:[...d.querySelectorAll('.status-button')].map(b=>b.id),body:[d.body.offsetWidth,d.body.offsetHeight],z:[w.getComputedStyle(d.getElementById('status-controls')).zIndex,w.getComputedStyle(d.getElementById('pet')).zIndex]})"
    );
    assert.equal(result.old, 0);
    assert.deepEqual(result.order, ['language', 'width-mode', 'script-mode', 'more']);
    assert.deepEqual(result.body, [184, 168]);
    assert.ok(Number(result.z[0]) < Number(result.z[1]));
    await shotSkinFrame('anan-v07-controls');
  });

  await check('opaque character blocks covered button pixels; exposed circle switches mode', async () => {
    const points = await inside(`(()=>{
      const b=d.getElementById('language'),br=b.getBoundingClientRect();
      const img=d.getElementById('character'),r=img.getBoundingClientRect();
      const c=d.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      const g=c.getContext('2d');g.drawImage(img,0,0);
      const pixels=g.getImageData(0,0,c.width,c.height).data;
      let covered,exposed;
      for(let y=br.top+2;y<br.bottom-2;y++)for(let x=br.left+2;x<br.right-2;x++){
        if((x-(br.left+br.width/2))**2+(y-(br.top+br.height/2))**2>(br.width/2-2)**2)continue;
        const sx=Math.floor((x-r.left)*c.width/r.width),sy=Math.floor((y-r.top)*c.height/r.height);
        const alpha=sx<0||sy<0||sx>=c.width||sy>=c.height?0:pixels[(sy*c.width+sx)*4+3];
        if(alpha>=32&&!covered)covered={x,y};
        if(alpha===0&&!exposed)exposed={x,y};
      }
      w.__buttonCalls=[];
      const original=w.SkinHost.button;
      w.SkinHost.button=name=>{w.__buttonCalls.push(name);original(name);};
      return {covered,exposed};
    })()`);
    assert.ok(points.covered && points.exposed, 'button must be partially occluded');

    for (const [kind, point] of Object.entries(points)) {
      await inside(
        `d.getElementById('language').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:${point.x},clientY:${point.y}}))`
      );
      assert.equal(await inside('w.__buttonCalls.length'), kind === 'covered' ? 0 : 1);
    }
    assert.equal(await inside("d.querySelector('#language span').textContent"), '英');
    await inside("w.ImeStatusChange('cn')");
  });

  await check('half/full and simplified/traditional follow confirmed mode feedback', async () => {
    await click('width-mode');
    await click('script-mode');
    assert.deepEqual(
      await inside(
        "[d.querySelector('#width-mode span').textContent,d.querySelector('#script-mode span').textContent]"
      ),
      ['全', '繁']
    );
    await inside("w.ImeStatusChange('half'),w.ImeStatusChange('jian')");
    assert.deepEqual(
      await inside(
        "[d.querySelector('#width-mode span').textContent,d.querySelector('#script-mode span').textContent]"
      ),
      ['半', '简']
    );
  });

  await check('compact settings panel and all five rows fit inside host viewport', async () => {
    await click('more');
    const bounds = await inside(
      "(()=>{const p=d.getElementById('settings-panel').getBoundingClientRect(),rows=[...d.querySelectorAll('[data-setting]')].map(n=>n.getBoundingClientRect().bottom);return {hidden:d.getElementById('settings-panel').hidden,bottom:p.bottom,last:Math.max(...rows),height:d.body.offsetHeight,count:rows.length}})()"
    );
    assert.equal(bounds.hidden, false);
    assert.equal(bounds.count, 5);
    assert.ok(bounds.bottom <= bounds.height);
    assert.ok(bounds.last <= bounds.bottom);
    await shotSkinFrame('anan-v07-settings');
  });

  await check('animations stay enabled despite obsolete saved preference and reduced-motion media', async () => {
    await inside("w.localStorage.setItem('sogou-starter.ui_animations','0')");
    await call('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
    });
    await call('Page.reload', { ignoreCache: true });
    await waitForSkinReady();
    assert.equal(await inside("d.querySelectorAll('#animations,[data-setting=animations]').length"), 0);

    await inside("w.ImeStringChange('comp','test'),w.ImeStatusChange('compshow'),w.ImeKey('Down,A')");
    await sleep(150);
    const frames = new Set();
    for (let i = 0; i < 5; i++) {
      frames.add(await inside("d.getElementById('skin').dataset.frame"));
      await sleep(70);
    }
    assert.ok(frames.size > 1);
    assert.equal(await inside("d.getElementById('skin').dataset.reduced"), 'false');

    await call('Emulation.setEmulatedMedia', { features: [] });
    await click('more');
  });

  await check('default size is large and toggles cleanly to small (80%)', async () => {
    const initial = await inside(
      "({size:d.getElementById('skin').dataset.size,image:d.getElementById('character').getBoundingClientRect().width,button:d.getElementById('more').getBoundingClientRect().width,hide:[...d.querySelectorAll('.status-button')].map(b=>b.dataset.autoHide)})"
    );
    assert.equal(initial.size, 'large');
    assert.ok(Math.abs(initial.button - 30) < 0.01);
    assert.deepEqual(initial.hide, ['false', 'true', 'true', 'true']);

    await clickSetting('size');
    const small = await inside(
      "({image:d.getElementById('character').getBoundingClientRect().width,button:d.getElementById('more').getBoundingClientRect().width})"
    );
    assert.ok(Math.abs(small.image / initial.image - 0.8) < 0.001);
    assert.ok(Math.abs(small.button - 24) < 0.01);
  });

  await check('four auto-hide settings delay hiding by 1s and fade with pointer hover and menu visibility', async () => {
    await clickSetting('hide_language');
    await click('close-settings');
    await inside("d.getElementById('scene').dispatchEvent(new w.MouseEvent('mouseleave'))");
    const opacity = () =>
      inside("[...d.querySelectorAll('.status-button')].map(b=>w.getComputedStyle(b).opacity)");
    assert.equal(await inside("d.getElementById('skin').dataset.controlsVisible"), 'true');
    assert.deepEqual(await opacity(), ['1', '1', '1', '1']);

    await sleep(1350);
    assert.equal(await inside("d.getElementById('skin').dataset.controlsVisible"), 'false');
    assert.deepEqual(await opacity(), ['0', '0', '0', '0']);

    await inside(
      "(()=>{const r=d.getElementById('character').getBoundingClientRect();d.getElementById('scene').dispatchEvent(new w.MouseEvent('mousemove',{clientX:r.left+r.width/2,clientY:r.top+r.height/2}));})()"
    );
    assert.equal(await inside("d.getElementById('skin').dataset.controlsVisible"), 'true');
    await sleep(300);
    assert.deepEqual(await opacity(), ['1', '1', '1', '1']);

    await inside(
      "d.getElementById('scene').dispatchEvent(new w.MouseEvent('mouseleave')),d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Tab',bubbles:true})),d.getElementById('language').focus()"
    );
    await sleep(1350);
    assert.deepEqual(await opacity(), ['0', '0', '0', '0']);

    await click('more');
    await click('close-settings');
    assert.equal(await inside("d.getElementById('settings-panel').hidden"), true);
  });

  await check('settings survive reload independently', async () => {
    await call('Page.reload', { ignoreCache: true });
    await waitForSkinReady();
    const stored = await inside(
      "({size:d.getElementById('skin').dataset.size,hide:[...d.querySelectorAll('.status-button')].map(b=>b.dataset.autoHide)})"
    );
    assert.deepEqual(stored, { size: 'small', hide: ['true', 'true', 'true', 'true'] });
  });

  assert.deepEqual(exceptions, []);
  assert.deepEqual(badRequests, []);
  await saveJson('anan-v07-controls-results.json', {
    date: new Date().toISOString(),
    results,
    exceptions,
    badRequests
  });
} finally {
  await call('Emulation.setFocusEmulationEnabled', { enabled: false });
  close();
}
