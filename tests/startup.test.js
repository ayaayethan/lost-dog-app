import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/index.js';
import { createDatabase } from '../server/database.js';
import { createApp } from '../server/app.js';
import { startupDiagnostic } from '../server/startup-errors.js';

test('configuration errors identify missing or malformed settings', async () => {
  assert.throws(() => createDatabase({ connectionString: '' }), { code: 'DATABASE_URL_MISSING' });
  for (const value of ['https://example.com/study', "psql 'postgresql://user:secret@example.com/study'", 'DATABASE_URL=postgresql://user:secret@example.com/study']) {
    assert.throws(() => createDatabase({ connectionString: value }), { code: 'DATABASE_URL_INVALID' });
  }
  await assert.rejects(createApp({ password: '' }), { code: 'ADMIN_PASSWORD_MISSING' });
  await assert.rejects(createApp({ password: 'short' }), { code: 'ADMIN_PASSWORD_TOO_SHORT' });
});

test('diagnostics provide guidance without exposing raw messages or credentials', () => {
  for (const [code, message, expected] of [
    [undefined, 'Connection terminated due to connection timeout PRIVATE_SECRET', 'DATABASE_CONNECTION_TIMEOUT'],
    ['28P01', 'Authentication failed PRIVATE_SECRET', '28P01'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'certificate failure PRIVATE_SECRET', 'DATABASE_TLS_ERROR'],
    ['ENOENT', 'Cannot read /PRIVATE_SECRET/photos', 'ENOENT'],
    [undefined, 'Unknown failure PRIVATE_SECRET', 'UNKNOWN_STARTUP_ERROR'],
  ]) {
    const error = new Error(message);
    if (code) error.code = code;
    const diagnostic = startupDiagnostic(error);
    assert.equal(diagnostic.code, expected);
    assert.ok(!JSON.stringify(diagnostic).includes('PRIVATE_SECRET'));
  }
});

test('Vercel logs a specific configuration error and retries failed initialization', async t => {
  const originalURL = process.env.DATABASE_URL;
  const originalPassword = process.env.ADMIN_PASSWORD;
  const logging = t.mock.method(console, 'error', () => {});
  const response = () => ({
    setHeader() {},
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; },
  });
  try {
    delete process.env.DATABASE_URL;
    const first = response();
    await handler({}, first);
    assert.equal(first.statusCode, 503);
    assert.equal(JSON.parse(logging.mock.calls.at(-1).arguments[1]).code, 'DATABASE_URL_MISSING');
    process.env.DATABASE_URL = 'postgresql://test:PRIVATE_SECRET@db.invalid/study';
    delete process.env.ADMIN_PASSWORD;
    const second = response();
    await handler({}, second);
    assert.equal(second.statusCode, 503);
    assert.equal(JSON.parse(logging.mock.calls.at(-1).arguments[1]).code, 'ADMIN_PASSWORD_MISSING');
    assert.ok(!JSON.stringify(logging.mock.calls).includes('PRIVATE_SECRET'));
    assert.ok(!JSON.stringify(second.body).includes('PRIVATE_SECRET'));
  } finally {
    if (originalURL === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = originalURL;
    if (originalPassword === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = originalPassword;
  }
});
