import pg from 'pg';
import { StartupError, markStartupStage } from './startup-errors.js';

export const schemaSQL = `
  CREATE TABLE IF NOT EXISTS participants (
    id TEXT PRIMARY KEY,
    photos JSONB NOT NULL CHECK (jsonb_typeof(photos) = 'array' AND jsonb_array_length(photos) = 3),
    created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS trials (
    participant_id TEXT NOT NULL REFERENCES participants(id),
    round SMALLINT NOT NULL CHECK (round BETWEEN 1 AND 3),
    viewed_at BIGINT,
    description TEXT CHECK (description IS NULL OR char_length(description) BETWEEN 1 AND 3000),
    submitted_at BIGINT,
    PRIMARY KEY (participant_id, round)
  );
  CREATE TABLE IF NOT EXISTS admin_sessions (id TEXT PRIMARY KEY, expires BIGINT NOT NULL);
  CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, hits INTEGER NOT NULL, reset_at BIGINT NOT NULL);
  CREATE INDEX IF NOT EXISTS admin_sessions_expiry ON admin_sessions (expires);
  CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits (reset_at);
`;

export function createDatabase({ connectionString = process.env.DATABASE_URL, pool } = {}) {
  if (!pool) {
    if (!connectionString || !connectionString.trim()) throw new StartupError('DATABASE_URL_MISSING');
    try {
      const url = new URL(connectionString);
      if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname || url.pathname === '/') throw new Error();
    } catch { throw new StartupError('DATABASE_URL_INVALID'); }
  }
  const databasePool = pool || new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 10000,
  });
  databasePool.on('error', error => console.error('Idle PostgreSQL connection error:', error.code || 'connection failed'));
  let ready;
  const database = {
    pool: databasePool,
    query: (sql, values) => databasePool.query(sql, values),
    async transaction(callback) {
      let client;
      try { client = await databasePool.connect(); }
      catch (error) { throw markStartupStage(error, 'database_connection'); }
      try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
    initialize() {
      if (!ready) {
        ready = database.transaction(async client => {
          // Serialize first-time setup across cold starts and processes.
          await client.query("SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':good-look-schema-v1'))");
          await client.query(schemaSQL);
        }).catch(error => { ready = undefined; throw markStartupStage(error, 'database_schema'); });
      }
      return ready;
    },
    close: () => databasePool.end(),
  };
  return database;
}

// A shared store keeps limits consistent across Vercel function instances.
export class PostgresRateLimitStore {
  constructor(db, prefix) { this.db = db; this.prefix = prefix; this.localKeys = false; }
  init({ windowMs }) { this.windowMs = windowMs; }
  async increment(key) {
    const time = Date.now();
    const { rows: [row] } = await this.db.query(`
      INSERT INTO rate_limits (key, hits, reset_at) VALUES ($1, 1, $2)
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE WHEN rate_limits.reset_at <= $3 THEN 1 ELSE rate_limits.hits + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at <= $3 THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
      RETURNING hits, reset_at`, [this.prefix + key, time + this.windowMs, time]);
    return { totalHits: row.hits, resetTime: new Date(Number(row.reset_at)) };
  }
  async decrement(key) { await this.db.query('UPDATE rate_limits SET hits = GREATEST(0, hits - 1) WHERE key = $1', [this.prefix + key]); }
  async resetKey(key) { await this.db.query('DELETE FROM rate_limits WHERE key = $1', [this.prefix + key]); }
}
