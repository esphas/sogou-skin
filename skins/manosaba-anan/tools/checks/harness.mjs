import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectChrome, sleep, waitFor } from '../../../../scripts/lib/cdp.mjs';

export { sleep, waitFor };

export const skinRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const defaultPreviewUrl = 'http://127.0.0.1:4174/';

export async function createHarness(options = {}) {
  const browser = await connectChrome(options.port);
  const { call, evaluate, exceptions, badRequests, close } = browser;
  const results = [];

  const inside = (expression) =>
    evaluate(
      `(()=>{const w=document.getElementById('skin-frame').contentWindow,d=w.document;return (${expression});})()`
    );

  const skinData = () => inside('({...d.getElementById("skin").dataset})');
  const followerData = () =>
    evaluate('({...document.getElementById("candidate-frame").contentDocument.body.dataset})');

  const send = (action, extra = {}) =>
    evaluate(
      `document.getElementById('skin-frame').contentWindow.postMessage(${JSON.stringify({
        source: 'sogou-starter-preview',
        action,
        ...extra
      })},location.origin)`
    );

  const waitForSkinReady = (label = 'status ready') =>
    waitFor(
      () =>
        evaluate(
          "document.getElementById('skin-frame')?.contentDocument?.getElementById('skin')?.dataset.ready==='true'"
        ),
      label
    );

  const waitForAllReady = (label = 'both asset sets') =>
    waitFor(
      () =>
        evaluate(
          "document.getElementById('skin-frame')?.contentDocument?.getElementById('skin')?.dataset.ready==='true'&&document.getElementById('candidate-frame')?.contentDocument?.body.dataset.ready==='true'"
        ),
      label
    );

  const clearUiSettings = () =>
    inside(
      "Object.keys(w.localStorage).filter(k=>k.indexOf('sogou-starter.ui_')===0).forEach(k=>w.localStorage.removeItem(k))"
    );

  async function reset() {
    await send('pause', { value: false });
    await inside('w.ImeControlResumeAnimate()');
    await send('reset');
    await sleep(60);
  }

  async function check(name, fn) {
    await fn();
    results.push({ name, pass: true });
    console.log('PASS ' + name);
  }

  async function ensureVerificationDir() {
    const dir = path.join(skinRoot, 'verification');
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }

  async function saveJson(filename, payload) {
    const dir = await ensureVerificationDir();
    await fs.writeFile(path.join(dir, filename), JSON.stringify(payload, null, 2));
  }

  async function saveScreenshot(filename, clip) {
    const dir = await ensureVerificationDir();
    const params = clip ? { format: 'png', clip } : { format: 'png', captureBeyondViewport: true };
    const image = await call('Page.captureScreenshot', params);
    await fs.writeFile(path.join(dir, filename), Buffer.from(image.data, 'base64'));
  }

  return {
    call,
    evaluate,
    exceptions,
    badRequests,
    close,
    results,
    inside,
    skinData,
    followerData,
    send,
    waitForSkinReady,
    waitForAllReady,
    clearUiSettings,
    reset,
    check,
    saveJson,
    saveScreenshot
  };
}
