import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from './database-helper.js';
import { createApp } from '../server/app.js';
import { extractTraits, summarize } from '../server/traits.js';

const password = 'test-only-long-password';
test('study, validation, idempotency, persistence, protected admin, and summaries', async () => {
  let clock = 10000;
  const testDB = await testDatabase();
  const { app, db } = await createApp({ database: testDB.db, password, now: () => clock, production: false });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  let participant = '';
  let admin = '';
  async function request(route, body, cookie = participant, extra = {}) {
    const response = await fetch(base + route, { ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Cookie: cookie, ...extra } } : { headers: { Cookie: cookie, ...extra } }) });
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], data: await response.json() };
  }
  try {
    assert.equal((await request('/admin/results')).status, 401);
    assert.equal((await request('/session')).data.stage, 'welcome');
    const started = await request('/session', {}); participant = started.cookie;
    assert.equal(started.data.round, 1);
    assert.equal((await request('/responses', { round: 1, description: 'dog' })).status, 409);
    const seen = new Set();
    for (let round = 1; round <= 3; round++) {
      const current = await request('/session');
      assert.equal(current.data.round, round); seen.add(current.data.photo.id);
      assert.equal((await request('/session', {})).data.round, round);
      await request('/view', { round });
      assert.equal((await request('/responses', { round, description: 'dog' })).status, 409);
      clock += 5000;
      assert.equal((await request('/session')).data.photo.url, undefined);
      assert.equal((await request('/responses', { round, description: '  ' })).status, 400);
      const response = await request('/responses', { round, description: 'Black and white lab with short fur and floppy ears.' });
      assert.equal(response.status, 200);
      assert.equal(response.data.stage, round === 3 ? 'complete' : 'viewing');
      assert.equal((await request('/responses', { round, description: 'duplicate' })).status, 200);
    }
    assert.equal(seen.size, 3);
    assert.equal((await request('/session')).data.stage, 'complete');
    assert.equal((await request('/admin/login', { password: 'wrong' })).status, 401);
    const login = await request('/admin/login', { password }); admin = login.cookie;
    assert.ok(admin.includes('admin='));
    const results = (await request('/admin/results', undefined, admin)).data;
    assert.equal(results.responses.length, 3);
    assert.equal(results.totals.completed, 1);
    assert.equal(results.summary.find(t => t.label === 'Black').percentage, 100);
    assert.equal(results.categoryBreakdown.find(row => row.category === 'Color').responsePercentage, 100);
    assert.equal(results.categoryBreakdown.find(row => row.category === 'Color').responseCount, 3);
    assert.equal(results.categoryBreakdown.length, 8);
    assert.equal(results.categoryBreakdown.find(row => row.category === 'Ears').responseCount, 3);
    assert.equal(results.categoryBreakdown.find(row => row.category === 'Other features').responseCount, 0);
    const filtered = await request(`/admin/results?photo=${encodeURIComponent([...seen][0])}`, undefined, admin);
    assert.equal(filtered.data.responses.length, 1);
    assert.deepEqual(filtered.data.categoryBreakdown, results.categoryBreakdown);
    const reset = await request('/session/reset', {});
    assert.equal(reset.status, 200);
    participant = reset.cookie;
    assert.equal((await request('/session')).data.stage, 'welcome');
    const restarted = await request('/session', {});
    participant = restarted.cookie;
    assert.equal(restarted.data.round, 1);
    assert.equal(restarted.data.stage, 'viewing');
    assert.equal((await request('/admin/results', undefined, admin)).data.responses.length, 3);

    assert.equal((await request('/session', {}, participant, { Origin: 'https://evil.example' })).status, 403);
    await request('/admin/logout', {}, admin);
    assert.equal((await request('/admin/results', undefined, admin)).status, 401);
    assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM trials WHERE description IS NOT NULL')).rows[0].count, 3);
  } finally { await new Promise(resolve => server.close(resolve)); await testDB.cleanup(); }
});
test('traits count each response once, keep denominator, and avoid obvious negations', () => {
  assert.deepEqual(extractTraits('not black, white with short fur').map(t => t.label).sort(), ['Short', 'White']);
  const summary = summarize([{ description: 'black black lab' }, { description: 'I cannot remember' }]);
  assert.equal(summary.find(t => t.label === 'Black').count, 1);
  assert.equal(summary.find(t => t.label === 'Black').percentage, 50);
  assert.deepEqual(summarize([]), []);
});

test('responses and sessions survive a new connection pool', async () => {
  const testDB = await testDatabase();
  let second;
  try {
    await testDB.db.initialize();
    await testDB.db.query('INSERT INTO participants VALUES ($1, $2, $3)', ['test-participant', '["1.png","2.png","3.png"]', 10000]);
    await testDB.db.query('INSERT INTO trials VALUES ($1, $2, $3, $4, $5)', ['test-participant', 1, 10000, 'A brown dog', 15000]);
    second = await createApp({ database: testDB.connect(), password });
    assert.equal((await second.db.query('SELECT description FROM trials')).rows[0].description, 'A brown dog');
    assert.deepEqual((await second.db.query('SELECT photos FROM participants')).rows[0].photos, ['1.png', '2.png', '3.png']);
  } finally {
    await second?.db.close();
    await testDB.cleanup();
  }
});
