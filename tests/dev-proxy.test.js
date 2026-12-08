import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import config from '../vite.config.js';
import { testDatabase } from './database-helper.js';
import { createApp } from '../server/app.js';

test('Vite accepts local browser POSTs while rejecting cross-origin POSTs', async () => {
  const testDB = await testDatabase();
  const { app } = await createApp({
    database: testDB.db,
    password: 'dev-proxy-test-password',
    production: false,
  });
  const backend = app.listen(0, '127.0.0.1');
  await new Promise(resolve => backend.once('listening', resolve));
  const target = `http://127.0.0.1:${backend.address().port}`;
  // Use the configured proxy behavior, substituting only an available API port.
  // Vite interprets shorthand string targets as changeOrigin: true.
  const proxy = Object.fromEntries(Object.entries(config.server.proxy).map(([route, option]) => [
    route,
    typeof option === 'string' ? { target, changeOrigin: true } : { ...option, target },
  ]));
  let vite;
  try {
    vite = await createServer({
      ...config,
      configFile: false,
      logLevel: 'silent',
      server: { host: '127.0.0.1', port: 0, proxy, watch: null },
    });
    await vite.listen();
    const port = vite.httpServer.address().port;
    const host = `127.0.0.1:${port}`;
    const post = (route, body, origin = `http://${host}`, cookie = '') => fetch(
      `http://127.0.0.1:${port}/api${route}`,
      {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify(body),
      },
    );
    const started = await post('/session', {});
    assert.equal(started.status, 200);
    assert.equal((await started.json()).stage, 'viewing');
    const cookie = started.headers.get('set-cookie').split(';')[0];
    const viewed = await post('/view', { round: 1 }, `http://${host}`, cookie);
    assert.equal(viewed.status, 200);
    assert.ok((await viewed.json()).remaining > 0);
    const login = await post('/admin/login', { password: 'dev-proxy-test-password' });
    assert.equal(login.status, 200);
    await login.json();
    const rejected = await post('/session', {}, 'https://unrelated.example');
    assert.equal(rejected.status, 403);
    assert.equal((await rejected.json()).error, 'Cross-origin request rejected.');
  } finally {
    await vite?.close();
    await new Promise(resolve => backend.close(resolve));
    await testDB.cleanup();
  }
});
