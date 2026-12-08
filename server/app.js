import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readdirSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { summarize } from './traits.js';
const root = path.resolve(import.meta.dirname, '..');
export function createApp({ databasePath = process.env.DATABASE_PATH || './data/responses.sqlite', password = process.env.ADMIN_PASSWORD, production = process.env.NODE_ENV === 'production', now = Date.now } = {}) {
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD to a unique password of at least 12 characters in .env.');
  if (databasePath !== ':memory:') mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS participants (id TEXT PRIMARY KEY, photos TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS trials (participant_id TEXT NOT NULL REFERENCES participants(id), round INTEGER NOT NULL, viewed_at INTEGER, description TEXT, submitted_at INTEGER, PRIMARY KEY(participant_id, round));
    CREATE TABLE IF NOT EXISTS admin_sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);`);
  const photos = readdirSync(path.join(root, 'lost dog photos')).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).sort((a,b) => a.localeCompare(b, undefined, { numeric: true })).map((filename, index) => ({ id: filename, label: `Dog ${String(index + 1).padStart(2, '0')}`, url: `/photos/${encodeURIComponent(filename)}` }));
  if (photos.length < 3) throw new Error('At least three dog photos are required.');
  const app = express();
  if (production) app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:'], 'style-src': ["'self'", "'unsafe-inline'"] } } }));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // All browser mutations are same-origin; requests without Origin support CLI/tests.
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.headers.origin) {
      let origin;
      try { origin = new URL(req.headers.origin); } catch { return res.status(403).json({ error: 'Invalid origin.' }); }
      if (origin.host !== req.get('host')) return res.status(403).json({ error: 'Cross-origin request rejected.' });
    }
    next();
  });
  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')));
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: production, path: '/' };
  const session = req => db.prepare('SELECT * FROM participants WHERE id = ?').get(cookies(req).participant || '');
  function state(p) {
    const trial = db.prepare('SELECT * FROM trials WHERE participant_id = ? AND description IS NULL ORDER BY round LIMIT 1').get(p.id);
    if (!trial) return { stage: 'complete', round: 3, total: 3 };
    const photo = photos.find(photo => photo.id === JSON.parse(p.photos)[trial.round - 1]);
    const remaining = trial.viewed_at === null ? 5000 : Math.max(0, 5000 - (now() - trial.viewed_at));
    return { stage: remaining ? 'viewing' : 'describing', round: trial.round, total: 3, remaining, photo: { id: photo.id, label: photo.label, ...(remaining ? { url: photo.url } : {}) } };
  }
  const participantRequired = (req, res, next) => { req.participant = session(req); if (!req.participant) return res.status(401).json({ error: 'Please start a new session.' }); next(); };
  const adminRequired = (req, res, next) => {
    const auth = db.prepare('SELECT id FROM admin_sessions WHERE id = ? AND expires > ?').get(cookies(req).admin || '', now());
    if (!auth) return res.status(401).json({ error: 'Please sign in to continue.' }); next();
  };
  app.get('/api/health', (_req,res) => res.json({ ok: true }));
  app.get('/api/session', (req,res) => { const p = session(req); res.json(p ? state(p) : { stage: 'welcome' }); });
  app.post('/api/session/reset', (_req, res) => {
    // End this browser's session without deleting submitted research responses.
    // Starting again creates a fresh participant with three new trial slots.
    res.clearCookie('participant', cookieOptions).json({ stage: 'welcome' });
  });
  app.post('/api/session', rateLimit({ windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many sessions. Please try again later.' } }), (req,res) => {
    const existing = session(req);
    if (existing && state(existing).stage !== 'complete') return res.json(state(existing));
    const shuffled = [...photos];
    for (let i = shuffled.length - 1; i > 0; i--) { const j = randomInt(i + 1); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
    const id = randomBytes(32).toString('hex');
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO participants VALUES (?, ?, ?)').run(id, JSON.stringify(shuffled.slice(0,3).map(p => p.id)), now());
      for (let round = 1; round <= 3; round++) db.prepare('INSERT INTO trials (participant_id, round) VALUES (?, ?)').run(id, round);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    res.cookie('participant', id, { ...cookieOptions, maxAge: 7 * 86400000 });
    res.json(state(db.prepare('SELECT * FROM participants WHERE id = ?').get(id)));
  });
  app.post('/api/view', participantRequired, (req,res) => {
    const current = state(req.participant);
    if (current.stage === 'complete' || current.round !== req.body.round) return res.status(409).json({ error: 'This round has changed. Please reload.' });
    db.prepare('UPDATE trials SET viewed_at = COALESCE(viewed_at, ?) WHERE participant_id = ? AND round = ?').run(now(), req.participant.id, current.round);
    res.json(state(req.participant));
  });
  app.post('/api/responses', participantRequired, (req,res) => {
    const { round, description } = req.body;
    if (!Number.isInteger(round) || typeof description !== 'string' || !description.trim() || description.trim().length > 3000) return res.status(400).json({ error: 'Enter a description between 1 and 3,000 characters.' });
    const trial = db.prepare('SELECT * FROM trials WHERE participant_id = ? AND round = ?').get(req.participant.id, round);
    if (!trial) return res.status(400).json({ error: 'Invalid round.' });
    if (trial.description !== null) return res.json(state(req.participant)); // Safe retry after a lost response.
    if (state(req.participant).round !== round || trial.viewed_at === null || now() - trial.viewed_at < 5000) return res.status(409).json({ error: 'Please view the photo for five seconds first.' });
    db.prepare('UPDATE trials SET description = ?, submitted_at = ? WHERE participant_id = ? AND round = ?').run(description.trim(), now(), req.participant.id, round);
    res.json(state(req.participant));
  });
  const passwordHash = scryptSync(password, 'good-look-admin', 64);
  app.post('/api/admin/login', rateLimit({ windowMs: 15 * 60000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many attempts. Try again in 15 minutes.' } }), (req,res) => {
    if (typeof req.body.password !== 'string' || req.body.password.length > 1000 || !timingSafeEqual(passwordHash, scryptSync(req.body.password, 'good-look-admin', 64))) return res.status(401).json({ error: 'That password is incorrect.' });
    db.prepare('DELETE FROM admin_sessions WHERE expires <= ?').run(now());
    const id = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO admin_sessions VALUES (?, ?)').run(id, now() + 8 * 3600000);
    res.cookie('admin', id, { ...cookieOptions, maxAge: 8 * 3600000 }).json({ ok: true });
  });
  app.post('/api/admin/logout', (req,res) => { db.prepare('DELETE FROM admin_sessions WHERE id = ?').run(cookies(req).admin || ''); res.clearCookie('admin', cookieOptions).json({ ok: true }); });
  app.get('/api/admin/results', adminRequired, (req,res) => {
    const all = db.prepare('SELECT t.participant_id AS participantId, t.round, t.description, t.submitted_at AS submittedAt, p.photos FROM trials t JOIN participants p ON p.id = t.participant_id WHERE t.description IS NOT NULL ORDER BY t.submitted_at DESC').all().map(({photos: selected, ...r}) => ({ ...r, participantId: createHash('sha256').update(r.participantId).digest('hex').slice(0, 16), photoId: JSON.parse(selected)[r.round - 1] }));
    const responses = req.query.photo ? all.filter(r => r.photoId === req.query.photo) : all;
    const completed = db.prepare('SELECT COUNT(*) AS count FROM (SELECT participant_id FROM trials WHERE description IS NOT NULL GROUP BY participant_id HAVING COUNT(*) = 3)').get().count;
    res.json({ responses, summary: summarize(responses), photos, totals: { responses: all.length, participants: new Set(all.map(r => r.participantId)).size, completed }, filteredCount: responses.length });
  });
  app.use('/api', (_req,res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use('/photos', express.static(path.join(root, 'lost dog photos'), { maxAge: '1d', dotfiles: 'deny' }));
  app.use(express.static(path.join(root, 'dist')));
  app.get('/{*path}', (_req,res) => res.sendFile(path.join(root, 'dist/index.html')));
  app.use((error, _req, res, _next) => { console.error(error.message); res.status(error.status || 500).json({ error: error.status === 400 ? 'Invalid request.' : 'Something went wrong. Please try again.' }); });
  return { app, db };
}
