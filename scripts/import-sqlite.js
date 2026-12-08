import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createDatabase } from '../server/database.js';

export async function importSQLite({ sourcePath, database }) {
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    source.exec('BEGIN');
    const participants = source.prepare('SELECT * FROM participants').all();
    const trials = source.prepare('SELECT * FROM trials').all();
    await database.initialize();
    return await database.transaction(async client => {
      let participantsAdded = 0;
      let trialsAdded = 0;
      for (const participant of participants) {
        const photos = JSON.parse(participant.photos);
        const inserted = await client.query(`INSERT INTO participants (id, photos, created_at)
          VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [participant.id, JSON.stringify(photos), participant.created_at]);
        if (inserted.rowCount) participantsAdded++;
        else {
          const { rows: [existing] } = await client.query('SELECT * FROM participants WHERE id = $1', [participant.id]);
          if (JSON.stringify(existing.photos) !== JSON.stringify(photos) || Number(existing.created_at) !== participant.created_at) {
            throw new Error('Conflicting participant data. Import rolled back; no existing records were overwritten.');
          }
        }
      }
      for (const trial of trials) {
        const values = [trial.participant_id, trial.round, trial.viewed_at, trial.description, trial.submitted_at];
        const inserted = await client.query(`INSERT INTO trials (participant_id, round, viewed_at, description, submitted_at)
          VALUES ($1, $2, $3, $4, $5) ON CONFLICT (participant_id, round) DO NOTHING RETURNING round`, values);
        if (inserted.rowCount) trialsAdded++;
        else {
          const { rows: [existing] } = await client.query('SELECT * FROM trials WHERE participant_id = $1 AND round = $2', values.slice(0, 2));
          if (['viewed_at', 'description', 'submitted_at'].some(key => String(existing[key]) !== String(trial[key]))) {
            throw new Error('Conflicting trial data. Import rolled back; no existing records were overwritten.');
          }
        }
      }
      return { participantsAdded, trialsAdded, responses: trials.filter(trial => trial.description !== null).length };
    });
  } finally { source.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let database;
  try {
    database = createDatabase();
    const result = await importSQLite({ sourcePath: process.argv[2] || './data/responses.sqlite', database });
    console.log(`Import complete: ${result.participantsAdded} participants and ${result.trialsAdded} trial rows added. Source contains ${result.responses} submitted responses. SQLite source preserved.`);
  } catch (error) {
    console.error('Import failed:', error.message.startsWith('Conflicting') || error.message.startsWith('Set ') ? error.message : error.code || error.name);
    process.exitCode = 1;
  } finally { if (database) await database.close(); }
}
