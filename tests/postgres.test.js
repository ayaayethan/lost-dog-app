import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server/app.js';
import { PostgresRateLimitStore } from '../server/database.js';
import { importSQLite } from '../scripts/import-sqlite.js';
import { testDatabase } from './database-helper.js';

async function listen(app) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}/api` };
}

test('independent API instances share sessions and serialize concurrent submissions', async () => {
  const testDB = await testDatabase();
  const secondDB = testDB.connect();
  let first, second;
  let clock = 10000;
  try {
    const options = { password: 'postgres-test-password', production: false, now: () => clock };
    // Concurrent initialization also exercises the schema setup lock.
    const apps = await Promise.all([
      createApp({ ...options, database: testDB.db }),
      createApp({ ...options, database: secondDB }),
    ]);
    first = await listen(apps[0].app);
    second = await listen(apps[1].app);
    async function request(instance, route, body, cookie = '') {
      return fetch(instance.url + route, {
        ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : {}),
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      });
    }
    const start = await request(first, '/session', {});
    assert.equal(start.status, 200);
    const cookie = start.headers.get('set-cookie').split(';')[0];
    await start.json();
    assert.equal((await (await request(second, '/session', undefined, cookie)).json()).round, 1);
    const view = await request(second, '/view', { round: 1 }, cookie);
    assert.equal(view.status, 200); await view.json();
    clock += 5000;
    const submitted = await Promise.all([
      request(first, '/responses', { round: 1, description: 'First description' }, cookie),
      request(second, '/responses', { round: 1, description: 'Second description' }, cookie),
    ]);
    for (const response of submitted) {
      assert.equal(response.status, 200);
      assert.equal((await response.json()).round, 2);
    }
    const { rows } = await testDB.db.query('SELECT description FROM trials WHERE description IS NOT NULL');
    assert.equal(rows.length, 1);
    assert.ok(['First description', 'Second description'].includes(rows[0].description));
    const login = await request(first, '/admin/login', { password: options.password });
    const adminCookie = login.headers.get('set-cookie').split(';')[0]; await login.json();
    const results = await request(second, '/admin/results', undefined, adminCookie);
    assert.equal(results.status, 200);
    assert.equal((await results.json()).responses.length, 1);
  } finally {
    await Promise.all([first, second].filter(Boolean).map(({ server }) => new Promise(resolve => server.close(resolve))));
    await secondDB.close();
    await testDB.cleanup();
  }
});

test('rate limits are atomic and shared across store instances', async () => {
  const testDB = await testDatabase();
  try {
    await testDB.db.initialize();
    const stores = [new PostgresRateLimitStore(testDB.db, 'test:'), new PostgresRateLimitStore(testDB.db, 'test:')];
    stores.forEach(store => store.init({ windowMs: 60000 }));
    const counts = await Promise.all(Array.from({ length: 20 }, (_, index) => stores[index % 2].increment('visitor')));
    assert.deepEqual(counts.map(result => result.totalHits).sort((a, b) => a - b), Array.from({ length: 20 }, (_, index) => index + 1));
    await testDB.db.query('UPDATE rate_limits SET reset_at = 0');
    assert.equal((await stores[0].increment('visitor')).totalHits, 1);
  } finally { await testDB.cleanup(); }
});

test('SQLite import preserves responses, is repeatable, and rolls back conflicts', async () => {
  const testDB = await testDatabase();
  const sourcePath = path.join(mkdtempSync(path.join(tmpdir(), 'dog-study-import-')), 'source.sqlite');
  const source = new DatabaseSync(sourcePath);
  source.exec(`CREATE TABLE participants (id TEXT PRIMARY KEY, photos TEXT, created_at INTEGER);
    CREATE TABLE trials (participant_id TEXT, round INTEGER, viewed_at INTEGER, description TEXT, submitted_at INTEGER);`);
  source.prepare('INSERT INTO participants VALUES (?, ?, ?)').run('import-test', '["1.png","2.png","3.png"]', 10000);
  source.prepare('INSERT INTO trials VALUES (?, ?, ?, ?, ?)').run('import-test', 1, 10000, 'A black dog', 15000);
  source.close();
  try {
    const result = await importSQLite({ sourcePath, database: testDB.db });
    assert.equal(result.responses, 1);
    assert.equal(result.participantsAdded, 1);
    assert.equal((await importSQLite({ sourcePath, database: testDB.db })).trialsAdded, 0);
    await testDB.db.query("UPDATE trials SET description = 'Updated response'");
    await assert.rejects(importSQLite({ sourcePath, database: testDB.db }), /Conflicting trial data/);
    assert.equal((await testDB.db.query('SELECT description FROM trials')).rows[0].description, 'Updated response');
    const unchanged = new DatabaseSync(sourcePath, { readOnly: true });
    assert.equal(unchanged.prepare('SELECT description FROM trials').get().description, 'A black dog');
    unchanged.close();
  } finally { await testDB.cleanup(); }
});

test('clearing responses requires admin confirmation and atomically clears every dog', async () => {
  const testDB = await testDatabase();
  let instance;
  try {
    const { app } = await createApp({ database: testDB.db, password: 'clear-test-password', production: false });
    instance = await listen(app);
    await testDB.db.query(`INSERT INTO participants (id, photos, created_at) VALUES
      ('clear-one', '["1.png","2.png","3.png"]', 10000),
      ('clear-two', '["4.png","5.png","6.png"]', 10000)`);
    await testDB.db.query(`INSERT INTO trials (participant_id, round, viewed_at, description, submitted_at) VALUES
      ('clear-one', 1, 10000, 'Black lab', 15000),
      ('clear-one', 2, 15000, 'White poodle', 20000),
      ('clear-one', 3, 20000, 'Brown terrier', 25000),
      ('clear-two', 1, 10000, 'Golden dog', 15000),
      ('clear-two', 2, NULL, NULL, NULL),
      ('clear-two', 3, NULL, NULL, NULL)`);
    async function request(route, body, cookie = '', origin) {
      const response = await fetch(instance.url + route, {
        ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : {}),
        headers: { Cookie: cookie, 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
      });
      return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }
    const confirmation = { confirmation: 'clear-all-responses' };
    assert.equal((await request('/admin/responses/clear', confirmation)).status, 401);
    const login = await request('/admin/login', { password: 'clear-test-password' });
    const cookie = login.cookie;
    assert.equal((await request('/admin/responses/clear', {}, cookie)).status, 400);
    assert.equal((await request('/admin/responses/clear', confirmation, cookie, 'https://unrelated.example')).status, 403);
    assert.equal((await request('/admin/results', undefined, cookie)).data.totals.responses, 4);

    // Simulate a database error after deleting trials; the transaction must
    // restore those responses instead of leaving a partially cleared study.
    await testDB.db.query(`CREATE FUNCTION block_test_delete() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'test deletion blocked'; END $$;
      CREATE TRIGGER block_test_delete BEFORE DELETE ON participants FOR EACH ROW EXECUTE FUNCTION block_test_delete();`);
    assert.equal((await request('/admin/responses/clear', confirmation, cookie)).status, 500);
    assert.equal((await request('/admin/results', undefined, cookie)).data.totals.responses, 4);
    await testDB.db.query('DROP TRIGGER block_test_delete ON participants; DROP FUNCTION block_test_delete()');

    const cleared = await request('/admin/responses/clear?photo=1.png', confirmation, cookie);
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.deletedResponses, 4);
    const results = await request('/admin/results', undefined, cookie);
    assert.equal(results.status, 200); // Admin stays signed in.
    assert.deepEqual(results.data.totals, { responses: 0, participants: 0, completed: 0 });
    assert.deepEqual(results.data.responses, []);
    assert.deepEqual(results.data.summary, []);
    assert.ok(results.data.categoryBreakdown.every(row => row.responseCount === 0 && row.responsePercentage === 0));
    assert.equal((await testDB.db.query('SELECT COUNT(*)::int AS count FROM trials')).rows[0].count, 0);
    assert.equal((await request('/session', undefined, 'participant=clear-one')).data.stage, 'welcome');
    assert.equal((await request('/admin/responses/clear', confirmation, cookie)).data.deletedResponses, 0);
    const newStudy = await request('/session', {});
    assert.equal(newStudy.status, 200);
    assert.equal(newStudy.data.round, 1);
  } finally {
    if (instance) await new Promise(resolve => instance.server.close(resolve));
    await testDB.cleanup();
  }
});
