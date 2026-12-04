import http from 'node:http';
import assert from 'node:assert/strict';
import { createHarness, defaultPreviewUrl, sleep, waitFor } from './harness.mjs';

// Delay only the parent module until both iframe load events have already fired.
// Pause the host before releasing the parent to expose a missed handshake.
const upstream = process.argv[2] || defaultPreviewUrl;
let releaseModule;
const gate = new Promise((resolve) => {
  releaseModule = resolve;
});

const proxy = http.createServer(async (request, response) => {
  try {
    if (request.url === '/preview/preview.js') await gate;
    const source = await fetch(new URL(request.url, upstream));
    response.writeHead(source.status, {
      'Content-Type': source.headers.get('Content-Type') || 'application/octet-stream'
    });
    response.end(Buffer.from(await source.arrayBuffer()));
  } catch (error) {
    response.writeHead(502);
    response.end(error.message);
  }
});

await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve));

let harness;
try {
  harness = await createHarness();
  const { call, evaluate, exceptions } = harness;
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Page.navigate', { url: 'http://127.0.0.1:' + proxy.address().port + '/' });
  await waitFor(
    () =>
      evaluate(
        "['skin-frame','candidate-frame'].every(id => document.getElementById(id)?.contentDocument?.querySelector('[data-ready=\"true\"]'))"
      ),
    'iframes ready before parent module'
  );

  await evaluate("document.getElementById('skin-frame').contentWindow.ImeControlStopAnimate()");
  await sleep(150);
  releaseModule();

  await waitFor(
    () => evaluate("document.querySelectorAll('#gallery figure').length === 23"),
    'parent module loaded'
  );
  await sleep(200);
  const readout = await evaluate("document.getElementById('assets').textContent");
  assert.match(readout, /23 \/ 23 · 就绪/);
  assert.deepEqual(exceptions, []);
  console.log('PASS late parent module synchronizes already-loaded paused frames');
} finally {
  releaseModule();
  if (harness) {
    await harness.call('Page.navigate', { url: 'about:blank' });
    harness.close();
  }
  proxy.closeAllConnections();
  await new Promise((resolve) => proxy.close(resolve));
}
