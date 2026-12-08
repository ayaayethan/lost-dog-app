import { attachDatabasePool } from '@vercel/functions';
import { createApp } from '../server/app.js';
import { createDatabase } from '../server/database.js';

let application;
export default async function handler(req, res) {
  try {
    if (!application) {
      application = (async () => {
        const database = createDatabase();
        attachDatabasePool(database.pool);
        try { return await createApp({ database }); }
        catch (error) { await database.close(); throw error; }
      })().catch(error => { application = undefined; throw error; });
    }
    const { app } = await application;
    return app(req, res);
  } catch (error) {
    console.error('API initialization failed:', error.code || error.name);
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: 'The database is temporarily unavailable. Please try again.' });
  }
}
