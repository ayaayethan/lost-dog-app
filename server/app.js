import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { summarize, summarizeCategories } from './traits.js';
import { createDatabase, PostgresRateLimitStore } from './database.js';
import { StartupError, markStartupStage } from './startup-errors.js';

const root = path.resolve(import.meta.dirname, '..');
export async function createApp({
  connectionString = process.env.DATABASE_URL,
  database,
  password = process.env.ADMIN_PASSWORD,
  production = process.env.NODE_ENV === 'production',
  now = Date.now,
} = {}) {
  if (!password) throw new StartupError('ADMIN_PASSWORD_MISSING');
  if (password.length < 12) throw new StartupError('ADMIN_PASSWORD_TOO_SHORT');
  const db = database || createDatabase({ connectionString });
  try { await db.initialize(); }
  catch (error) { if (!database) await db.close(); throw markStartupStage(error, 'database_schema'); }
  let filenames;
  try { filenames = readdirSync(path.join(root, 'lost dog photos')); }
  catch (error) { if (!database) await db.close(); throw markStartupStage(error, 'photo_catalog'); }
  const photos = filenames
    .filter(f => /\.(png|jpe?g|webp)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((filename, index) => ({ id: filename, label: `Dog ${String(index + 1).padStart(2, '0')}`, url: `/photos/${encodeURIComponent(filename)}` }));
  if (photos.length < 3) {
    if (!database) await db.close();
    throw new StartupError('PHOTO_CATALOG_TOO_SMALL');
  }
  const app = express();
  if (production) app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:'], 'style-src': ["'self'", "'unsafe-inline'"] } } }));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.headers.origin) {
      let origin;
      try { origin = new URL(req.headers.origin); }
      catch { return res.status(403).json({ error: 'Invalid origin.' }); }
      if (origin.host !== req.get('host')) return res.status(403).json({ error: 'Cross-origin request rejected.' });
    }
    next();
  });
  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')));
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: production, path: '/' };
  const session = async req => (await db.query('SELECT * FROM participants WHERE id = $1', [cookies(req).participant || ''])).rows[0];
  async function state(participant, queryable = db) {
    const { rows: [trial] } = await queryable.query(
      'SELECT * FROM trials WHERE participant_id = $1 AND description IS NULL ORDER BY round LIMIT 1', [participant.id]);
    if (!trial) return { stage: 'complete', round: 3, total: 3 };
    const photo = photos.find(photo => photo.id === participant.photos[trial.round - 1]);
    const remaining = trial.viewed_at === null ? 5000 : Math.max(0, 5000 - (now() - Number(trial.viewed_at)));
    return {
      stage: remaining ? 'viewing' : 'describing', round: trial.round, total: 3, remaining,
      photo: { id: photo.id, label: photo.label, ...(remaining ? { url: photo.url } : {}) },
    };
  }
  const participantRequired = async (req, res, next) => {
    req.participant = await session(req);
    if (!req.participant) return res.status(401).json({ error: 'Please start a new session.' });
    next();
  };
  const adminRequired = async (req, res, next) => {
    const { rows: [auth] } = await db.query('SELECT id FROM admin_sessions WHERE id = $1 AND expires > $2', [cookies(req).admin || '', now()]);
    if (!auth) return res.status(401).json({ error: 'Please sign in to continue.' });
    next();
  };
  app.get('/api/health', async (_req, res) => { await db.query('SELECT 1'); res.json({ ok: true }); });
  app.get('/api/session', async (req, res) => {
    const participant = await session(req);
    res.json(participant ? await state(participant) : { stage: 'welcome' });
  });
  app.post('/api/session/reset', (_req, res) => {
    res.clearCookie('participant', cookieOptions).json({ stage: 'welcome' });
  });
  app.post('/api/session', rateLimit({
    windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false,
    store: new PostgresRateLimitStore(db, 'participant:'),
    message: { error: 'Too many sessions. Please try again later.' },
  }), async (req, res) => {
    const existing = await session(req);
    if (existing) {
      const current = await state(existing);
      if (current.stage !== 'complete') return res.json(current);
    }
    const shuffled = [...photos];
    for (let i = shuffled.length - 1; i > 0; i--) { const j = randomInt(i + 1); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
    const participant = { id: randomBytes(32).toString('hex'), photos: shuffled.slice(0, 3).map(photo => photo.id) };
    await db.transaction(async client => {
      await client.query('INSERT INTO participants (id, photos, created_at) VALUES ($1, $2, $3)', [participant.id, JSON.stringify(participant.photos), now()]);
      for (let round = 1; round <= 3; round++) await client.query('INSERT INTO trials (participant_id, round) VALUES ($1, $2)', [participant.id, round]);
    });
    res.cookie('participant', participant.id, { ...cookieOptions, maxAge: 7 * 86400000 });
    res.json(await state(participant));
  });
  app.post('/api/view', participantRequired, async (req, res) => {
    const result = await db.transaction(async client => {
      // Lock the participant so simultaneous view/submit requests stay ordered.
      await client.query('SELECT id FROM participants WHERE id = $1 FOR UPDATE', [req.participant.id]);
      const current = await state(req.participant, client);
      if (current.stage === 'complete' || current.round !== req.body.round) return null;
      await client.query('UPDATE trials SET viewed_at = COALESCE(viewed_at, $1) WHERE participant_id = $2 AND round = $3', [now(), req.participant.id, current.round]);
      return state(req.participant, client);
    });
    if (!result) return res.status(409).json({ error: 'This round has changed. Please reload.' });
    res.json(result);
  });
  app.post('/api/responses', participantRequired, async (req, res) => {
    const { round, description } = req.body;
    if (!Number.isInteger(round) || typeof description !== 'string' || !description.trim() || description.trim().length > 3000) {
      return res.status(400).json({ error: 'Enter a description between 1 and 3,000 characters.' });
    }
    const result = await db.transaction(async client => {
      await client.query('SELECT id FROM participants WHERE id = $1 FOR UPDATE', [req.participant.id]);
      const { rows: [trial] } = await client.query('SELECT * FROM trials WHERE participant_id = $1 AND round = $2', [req.participant.id, round]);
      if (!trial) return { status: 400, error: 'Invalid round.' };
      // Retried or concurrent submissions keep the first saved description.
      if (trial.description !== null) return { data: await state(req.participant, client) };
      const current = await state(req.participant, client);
      if (current.round !== round || trial.viewed_at === null || now() - Number(trial.viewed_at) < 5000) {
        return { status: 409, error: 'Please view the photo for five seconds first.' };
      }
      await client.query('UPDATE trials SET description = $1, submitted_at = $2 WHERE participant_id = $3 AND round = $4', [description.trim(), now(), req.participant.id, round]);
      return { data: await state(req.participant, client) };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result.data);
  });
  const passwordHash = scryptSync(password, 'good-look-admin', 64);
  app.post('/api/admin/login', rateLimit({
    windowMs: 15 * 60000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
    store: new PostgresRateLimitStore(db, 'login:'),
    message: { error: 'Too many attempts. Try again in 15 minutes.' },
  }), async (req, res) => {
    if (typeof req.body.password !== 'string' || req.body.password.length > 1000 || !timingSafeEqual(passwordHash, scryptSync(req.body.password, 'good-look-admin', 64))) {
      return res.status(401).json({ error: 'That password is incorrect.' });
    }
    await db.query('DELETE FROM admin_sessions WHERE expires <= $1', [now()]);
    await db.query('DELETE FROM rate_limits WHERE reset_at <= $1', [Date.now()]);
    const id = randomBytes(32).toString('hex');
    await db.query('INSERT INTO admin_sessions (id, expires) VALUES ($1, $2)', [id, now() + 8 * 3600000]);
    res.cookie('admin', id, { ...cookieOptions, maxAge: 8 * 3600000 }).json({ ok: true });
  });
  app.post('/api/admin/logout', async (req, res) => {
    await db.query('DELETE FROM admin_sessions WHERE id = $1', [cookies(req).admin || '']);
    res.clearCookie('admin', cookieOptions).json({ ok: true });
  });
  app.post('/api/admin/responses/clear', adminRequired, async (req, res) => {
    if (req.body?.confirmation !== 'clear-all-responses') {
      return res.status(400).json({ error: 'Confirm that you want to clear all responses.' });
    }
    const deletedResponses = await db.transaction(async client => {
      // Serialize against study writes so submissions cannot restore an old
      // session after its responses have been cleared. Admin sessions stay valid.
      await client.query('LOCK TABLE participants, trials IN EXCLUSIVE MODE');
      const { rows: [{ count }] } = await client.query(`WITH deleted AS (
        DELETE FROM trials RETURNING description
      ) SELECT COUNT(*)::int AS count FROM deleted WHERE description IS NOT NULL`);
      await client.query('DELETE FROM participants');
      return count;
    });
    res.json({ ok: true, deletedResponses });
  });
  app.get('/api/admin/results', adminRequired, async (req, res) => {
    const { rows } = await db.query(`SELECT t.participant_id, t.round, t.description, t.submitted_at, p.photos
      FROM trials t JOIN participants p ON p.id = t.participant_id
      WHERE t.description IS NOT NULL ORDER BY t.submitted_at DESC`);
    const all = rows.map(row => ({
      participantId: createHash('sha256').update(row.participant_id).digest('hex').slice(0, 16),
      round: row.round, description: row.description, submittedAt: Number(row.submitted_at), photoId: row.photos[row.round - 1],
    }));
    const responses = req.query.photo ? all.filter(response => response.photoId === req.query.photo) : all;
    const { rows: [{ count: completed }] } = await db.query(`SELECT COUNT(*)::int AS count FROM (
      SELECT participant_id FROM trials WHERE description IS NOT NULL GROUP BY participant_id HAVING COUNT(*) = 3
    ) completed_studies`);
    res.json({
      responses, summary: summarize(responses), categoryBreakdown: summarizeCategories(all), photos,
      totals: { responses: all.length, participants: new Set(all.map(row => row.participantId)).size, completed },
      filteredCount: responses.length,
    });
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use('/photos', express.static(path.join(root, 'lost dog photos'), { maxAge: '1d', dotfiles: 'deny' }));
  app.use(express.static(path.join(root, 'dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(root, 'dist/index.html')));
  app.use((error, _req, res, _next) => {
    console.error('Request failed:', error.code || error.name);
    res.status(error.status || 500).json({ error: error.status === 400 ? 'Invalid request.' : 'Something went wrong. Please try again.' });
  });
  return { app, db };
}
