import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decode } from '../../../scripts/lib/png.mjs';
import { prepare } from '../tools/lib/resources.mjs';

test('preview server serves art but rejects encoded Windows traversal', async () => {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('../tools/serve.mjs', import.meta.url)), '0'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  try {
    const url = await new Promise((resolve, reject) => {
      let text = '';
      const timeout = setTimeout(() => reject(new Error('server startup timeout')), 10000);
      child.on('error', reject);
      child.stdout.on('data', (chunk) => {
        text += chunk;
        const match = text.match(/Preview: (http:\/\/127\.0\.0\.1:\d+)/);
        if (match) {
          clearTimeout(timeout);
          resolve(match[1]);
        }
      });
    });

    assert.equal((await fetch(url + '/skin/status_html/frames/rest_00.png')).status, 200);

    const prepared = await prepare();
    for (const name of ['cn', 'en', 'a', 'half', 'full', 'jian', 'fan', 'more']) {
      const response = await fetch(url + '/skin/status_html/assets/button-' + name + '.png');
      assert.equal(response.status, 200, name + ': missing runtime button route');
      assert.equal(response.headers.get('Content-Type'), 'image/png');
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.deepEqual(bytes, prepared.get('status_html/assets/button-' + name + '.png'));
      const image = decode(bytes);
      assert.deepEqual([image.width, image.height], [60, 60]);
    }

    for (const path of [
      '/skin/%2e%2e%5cpackage.json',
      '/preview/%2e%2e%5cpackage.json',
      '/skin/status_html/frames/..%5capp.js'
    ]) {
      assert.equal((await fetch(url + path)).status, 403);
    }

    for (const script of ['state.js', 'bridge.js']) {
      const leader = await fetch(url + '/skin/status_html/' + script);
      const follower = await fetch(url + '/skin/candidate_html/' + script);
      assert.equal(follower.status, 200);
      assert.equal(await follower.text(), await leader.text());
    }

    for (const resource of [
      '/',
      '/skin/candidate-h1.png',
      '/skin/candidate-v1.png',
      '/skin/candidate-v2.png',
      '/skin/pinyin-single.png',
      '/skin/candidate-single.png',
      '/skin/pageup-on.png',
      '/skin/pageup-hover.png',
      '/skin/pageup-down.png',
      '/skin/pageup-off.png',
      '/skin/pagedown-on.png',
      '/skin/pagedown-hover.png',
      '/skin/pagedown-down.png',
      '/skin/pagedown-off.png',
      '/skin/candidate_html/frames/rest_00.png',
      '/preview/candidate-background.js'
    ]) {
      const response = await fetch(url + resource);
      assert.equal(response.status, 200, resource);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      if (resource.endsWith('.js')) {
        assert.match(response.headers.get('Content-Type'), /javascript/);
      }
    }

    for (const resource of [
      '/package.json',
      '/skin/candidate_html/frames/status_idle.png',
      '/skin/status_html/frames/unknown.png',
      '/preview/missing.js'
    ]) {
      assert.equal((await fetch(url + resource)).status, 404, resource);
    }

    assert.equal((await fetch(url + '/favicon.ico')).status, 204);
    assert.equal((await fetch(url + '/preview/%FF')).status, 400);
  } finally {
    child.kill();
  }
});
