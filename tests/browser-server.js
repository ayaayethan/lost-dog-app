import { createApp } from '../server/app.js';
import { testDatabase } from './database-helper.js';
const testDB = await testDatabase();
try {
  const { app } = await createApp({ database: testDB.db, password: 'browser-test-password', production: false });
  const server = app.listen(4173, '127.0.0.1');
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    server.close(async () => { await testDB.cleanup(); process.exit(0); });
  });
} catch (error) {
  await testDB.cleanup();
  throw error;
}
