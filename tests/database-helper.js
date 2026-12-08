import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { createDatabase } from '../server/database.js';

export const testConnectionString = process.env.TEST_DATABASE_URL || 'postgresql://study:local-only-study-password@127.0.0.1:5433/dog_study';
export async function testDatabase() {
  const schema = `test_${randomBytes(12).toString('hex')}`;
  const control = new pg.Pool({ connectionString: testConnectionString, connectionTimeoutMillis: 5000 });
  try { await control.query(`CREATE SCHEMA "${schema}"`); }
  catch (error) { await control.end(); throw error; }
  function connect() {
    return createDatabase({ pool: new pg.Pool({
      connectionString: testConnectionString, options: `-c search_path=${schema}`,
      max: 5, connectionTimeoutMillis: 5000,
    }) });
  }
  const db = connect();
  return {
    db, connect, schema,
    async cleanup() {
      await db.close();
      await control.query(`DROP SCHEMA "${schema}" CASCADE`);
      await control.end();
    },
  };
}
