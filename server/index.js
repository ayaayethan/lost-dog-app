import { createApp } from './app.js';
import { startupDiagnostic } from './startup-errors.js';
try {
  const { app, db } = await createApp();
  const server = app.listen(process.env.PORT || 3001, '0.0.0.0', () => console.log(`Good Look server listening on port ${process.env.PORT || 3001}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    server.close(async () => { await db.close(); process.exit(0); });
  });
} catch (error) {
  console.error('API initialization failed:', JSON.stringify(startupDiagnostic(error)));
  process.exit(1);
}
