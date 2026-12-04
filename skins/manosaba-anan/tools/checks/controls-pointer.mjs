import assert from 'node:assert/strict';
import { createHarness, defaultPreviewUrl } from './harness.mjs';

const harness = await createHarness();
const { call, exceptions, inside, waitForSkinReady, saveJson, close } = harness;

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Page.navigate', { url: process.argv[2] || defaultPreviewUrl });
  await waitForSkinReady('skin ready');

  const buttons = await inside(
    "[...d.querySelectorAll('button')].map(b=>({id:b.id||b.dataset.setting,tabIndex:b.tabIndex}))"
  );
  assert.equal(buttons.length, 11);
  assert.ok(
    buttons.every((button) => button.tabIndex === -1),
    'all indicator buttons must be excluded from Tab order'
  );

  const behavior = await inside(`(()=>{
    const before=d.activeElement;
    d.getElementById('more').click();
    const noAutofocus=d.activeElement===before;
    const panel=d.getElementById('settings-panel');
    const key=new w.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});
    d.dispatchEvent(key);
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    const ignoresKeyboard=!key.defaultPrevented&&!panel.hidden;
    d.getElementById('close-settings').click();
    const closes=panel.hidden;
    const click=new w.MouseEvent('mousedown',{bubbles:true,cancelable:true});
    d.getElementById('language').dispatchEvent(click);
    return {noAutofocus,ignoresKeyboard,closes,preventsMouseFocus:click.defaultPrevented};
  })()`);
  assert.deepEqual(behavior, {
    noAutofocus: true,
    ignoresKeyboard: true,
    closes: true,
    preventsMouseFocus: true
  });

  const styles = await inside(
    "(()=>{d.getElementById('more').click();return [...d.querySelectorAll('button')].map(b=>{b.focus();const s=w.getComputedStyle(b);return {id:b.id||b.dataset.setting,outline:s.outlineStyle,shadow:s.boxShadow};});})()"
  );
  assert.ok(styles.every((style) => style.outline === 'none' && style.shadow === 'none'));
  assert.deepEqual(exceptions, []);

  await saveJson('pointer-controls-results.json', { buttons, behavior, styles, exceptions });
  console.log(
    'PASS: pointer-only controls, no autofocus or key interception, all 11 controls have no focus ring'
  );
} finally {
  await call('Emulation.setFocusEmulationEnabled', { enabled: false });
  close();
}
