import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
      '/skin/candidate-shared.png',
      '/skin/candidate.png',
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
