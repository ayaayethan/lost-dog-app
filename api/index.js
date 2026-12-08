import { attachDatabasePool } from '@vercel/functions';
import { createApp } from '../server/app.js';
import { createDatabase } from '../server/database.js';
import { startupDiagnostic, markStartupStage } from '../server/startup-errors.js';

let application;
export default async function handler(req, res) {
  try {
    if (!application) {
      application = (async () => {
        const database = createDatabase();
        try {
          try { attachDatabasePool(database.pool); }
          catch (error) { throw markStartupStage(error, 'database_pool'); }
          return await createApp({ database });
        }
        catch (error) { await database.close(); throw error; }
      })().catch(error => { application = undefined; throw error; });
    }
    const { app } = await application;
    return app(req, res);
  } catch (error) {
    console.error('API initialization failed:', JSON.stringify(startupDiagnostic(error)));
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: 'The service could not start. Please try again or contact the study team.' });
  }
}
