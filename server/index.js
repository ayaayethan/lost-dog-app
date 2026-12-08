import { createApp } from './app.js';
try {
  const { app, db } = await createApp();
  const server = app.listen(process.env.PORT || 3001, '0.0.0.0', () => console.log(`Good Look server listening on port ${process.env.PORT || 3001}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    server.close(async () => { await db.close(); process.exit(0); });
  });
} catch (error) {
  // Connection URLs can contain credentials; don't log raw driver messages.
  if (error.message.startsWith('Set ')) console.error(error.message);
  else console.error('Could not start the API. Check that PostgreSQL is running and DATABASE_URL is correct.', error.code || error.name);
  process.exit(1);
}
