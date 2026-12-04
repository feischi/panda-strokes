import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import { DEFAULT_PROFILE_ID, isValidCharacter, isValidMode, isValidPackId } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_HANZI_DATA_DIR = path.resolve(__dirname, '../node_modules/hanzi-writer-data');

const MAX_NAME_LENGTH = 40;
const MAX_AVATAR_LENGTH = 16;
const MAX_UNIT_TITLE_LENGTH = 60;
const MAX_UNIT_DESC_LENGTH = 200;
const MAX_UNIT_CHARACTERS = 200;

function sanitizeString(value, maxLen) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

function sanitizeOptionalString(value, maxLen) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length > maxLen) return null;
  return trimmed;
}

function validateCharacterList(characters) {
  if (!Array.isArray(characters)) {
    return { error: 'characters must be an array of valid curriculum characters' };
  }
  if (characters.length > MAX_UNIT_CHARACTERS) {
    return { error: `A custom unit can contain at most ${MAX_UNIT_CHARACTERS} characters` };
  }
  const seen = new Set();
  const valid = [];
  for (const ch of characters) {
    if (!isValidCharacter(ch)) {
      return { error: `Invalid character: ${String(ch)}` };
    }
    if (!seen.has(ch)) {
      seen.add(ch);
      valid.push(ch);
    }
  }
  return { characters: valid };
}

function parseScope(value) {
  if (value === 'all') return 'all';
  return 'xiezi';
}

export function createApp({
  db,
  distDir = null,
  serveStatic = false,
  hanziDataDir = DEFAULT_HANZI_DATA_DIR,
} = {}) {
  if (!db) {
    throw new Error('createApp requires a db instance');
  }

  const resolvedHanziDataDir = path.resolve(hanziDataDir);

  const app = express();
  app.disable('x-powered-by');

  app.use(compression());
  app.use(express.json({ limit: '64kb' }));

  // Security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health check endpoint verifying database readiness
  app.get('/healthz', (req, res) => {
    try {
      const { ok } = db.healthCheck();
      if (!ok) {
        return res.status(503).json({ status: 'error', database: 'unavailable' });
      }
      return res.status(200).json({ status: 'ok', database: 'ok' });
    } catch {
      return res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  // Local HanziWriter stroke order JSON files (100% offline-capable)
  app.get('/strokes/:filename', (req, res) => {
    const filename = req.params.filename;
    if (
      typeof filename !== 'string' ||
      !filename.endsWith('.json') ||
      filename.includes('/') ||
      filename.includes('\\') ||
      filename.includes('..')
    ) {
      return res.status(404).json({ error: 'Stroke data not found' });
    }

    const charName = filename.slice(0, -5);
    if ([...charName].length !== 1) {
      return res.status(404).json({ error: 'Stroke data not found' });
    }

    const filePath = path.resolve(resolvedHanziDataDir, filename);
    if (!filePath.startsWith(resolvedHanziDataDir + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Stroke data not found' });
    }

    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    return res.sendFile(filePath);
  });

  // Curriculum summary endpoint
  app.get('/api/curriculum', (req, res) => {
    const profileId =
      typeof req.query.profileId === 'string' && req.query.profileId.trim()
        ? req.query.profileId.trim()
        : DEFAULT_PROFILE_ID;
    const scope = parseScope(req.query.scope);
    const books = db.getCurriculumBooks(profileId, { scope });
    res.json({ books, scope });
  });

  // List all 12 primary school books with per-profile progress stats
  app.get('/api/curriculum/books', (req, res) => {
    const profileId =
      typeof req.query.profileId === 'string' && req.query.profileId.trim()
        ? req.query.profileId.trim()
        : DEFAULT_PROFILE_ID;
    const scope = parseScope(req.query.scope);
    const books = db.getCurriculumBooks(profileId, { scope });
    res.json({ books, scope });
  });

  // Get units, lessons, and characters for a single textbook volume
  app.get('/api/curriculum/books/:bookId', (req, res) => {
    const scope = parseScope(req.query.scope);
    const data = db.getCurriculumBook(req.params.bookId, { scope });
    if (!data) {
      return res.status(404).json({ error: 'Book not found' });
    }
    return res.json({ ...data, scope });
  });

  // Search characters across all grades by hanzi, pinyin, or example words
  app.get('/api/curriculum/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const scope = req.query.scope === 'xiezi' ? 'xiezi' : 'all';
    const rawLimit = req.query.limit;
    let limit = 30;
    if (rawLimit !== undefined) {
      const parsed = Number(rawLimit);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
        return res.status(400).json({ error: 'limit must be an integer between 1 and 100' });
      }
      limit = parsed;
    }

    const results = db.searchCurriculum(q, { scope, limit });
    return res.json({ results, scope });
  });

  // --- Custom Units (Internal Parent Admin API, no auth required) ---

  app.get('/api/custom-units', (req, res) => {
    const units = db.listCustomUnits();
    return res.json({ units });
  });

  app.get('/api/custom-units/:id', (req, res) => {
    const unit = db.getCustomUnit(req.params.id);
    if (!unit) {
      return res.status(404).json({ error: 'Custom unit not found' });
    }
    return res.json({ unit });
  });

  app.post('/api/custom-units', (req, res) => {
    const title = sanitizeString(req.body?.title, MAX_UNIT_TITLE_LENGTH);
    if (!title) {
      return res
        .status(400)
        .json({ error: `Unit title is required (1-${MAX_UNIT_TITLE_LENGTH} characters)` });
    }

    const description = sanitizeOptionalString(req.body?.description, MAX_UNIT_DESC_LENGTH);
    if (description === null) {
      return res
        .status(400)
        .json({ error: `Description must be at most ${MAX_UNIT_DESC_LENGTH} characters` });
    }

    let characters = [];
    if (req.body?.characters !== undefined) {
      const checked = validateCharacterList(req.body.characters);
      if (checked.error) {
        return res.status(400).json({ error: checked.error });
      }
      characters = checked.characters;
    }

    const unit = db.createCustomUnit({ title, description, characters });
    return res.status(201).json({ unit });
  });

  app.patch('/api/custom-units/:id', (req, res) => {
    const patch = {};

    if (req.body?.title !== undefined) {
      const title = sanitizeString(req.body.title, MAX_UNIT_TITLE_LENGTH);
      if (!title) {
        return res
          .status(400)
          .json({ error: `Unit title must be 1-${MAX_UNIT_TITLE_LENGTH} characters` });
      }
      patch.title = title;
    }

    if (req.body?.description !== undefined) {
      const description = sanitizeOptionalString(req.body.description, MAX_UNIT_DESC_LENGTH);
      if (description === null) {
        return res
          .status(400)
          .json({ error: `Description must be at most ${MAX_UNIT_DESC_LENGTH} characters` });
      }
      patch.description = description;
    }

    if (req.body?.characters !== undefined) {
      const checked = validateCharacterList(req.body.characters);
      if (checked.error) {
        return res.status(400).json({ error: checked.error });
      }
      patch.characters = checked.characters;
    }

    const unit = db.updateCustomUnit(req.params.id, patch);
    if (!unit) {
      return res.status(404).json({ error: 'Custom unit not found' });
    }
    return res.json({ unit });
  });

  app.post('/api/custom-units/:id/characters', (req, res) => {
    const char = req.body?.char;
    if (!isValidCharacter(char)) {
      return res.status(400).json({ error: 'Invalid character' });
    }

    const existing = db.getCustomUnit(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Custom unit not found' });
    }

    const alreadyPresent = existing.characters.some((c) => c.char === char);
    if (!alreadyPresent && existing.characters.length >= MAX_UNIT_CHARACTERS) {
      return res
        .status(400)
        .json({ error: `A custom unit can contain at most ${MAX_UNIT_CHARACTERS} characters` });
    }

    const unit = db.addCharacterToCustomUnit(req.params.id, char);
    return res.status(201).json({ unit });
  });

  app.delete('/api/custom-units/:id/characters/:char', (req, res) => {
    const char = req.params.char;
    if (!isValidCharacter(char)) {
      return res.status(400).json({ error: 'Invalid character' });
    }

    const unit = db.removeCharacterFromCustomUnit(req.params.id, char);
    if (!unit) {
      return res.status(404).json({ error: 'Custom unit not found' });
    }
    return res.json({ unit });
  });

  app.delete('/api/custom-units/:id', (req, res) => {
    const deleted = db.deleteCustomUnit(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Custom unit not found' });
    }
    return res.json({ deleted: true });
  });

  // List all profiles
  app.get('/api/profiles', (req, res) => {
    const profiles = db.listProfiles();
    res.json({ profiles });
  });

  // Create a new learner profile
  app.post('/api/profiles', (req, res) => {
    const name = sanitizeString(req.body?.name, MAX_NAME_LENGTH);
    if (!name) {
      return res
        .status(400)
        .json({ error: `Profile name is required (1-${MAX_NAME_LENGTH} characters)` });
    }

    let avatar = '🐼';
    if (req.body?.avatar !== undefined) {
      const parsedAvatar = sanitizeString(req.body.avatar, MAX_AVATAR_LENGTH);
      if (!parsedAvatar) {
        return res.status(400).json({ error: 'Invalid avatar value' });
      }
      avatar = parsedAvatar;
    }

    const profile = db.createProfile({ name, avatar });
    return res.status(201).json({ profile });
  });

  // Update profile preferences or details
  app.patch('/api/profiles/:id', (req, res) => {
    const { id } = req.params;
    const patch = {};

    if (req.body?.name !== undefined) {
      const name = sanitizeString(req.body.name, MAX_NAME_LENGTH);
      if (!name) {
        return res
          .status(400)
          .json({ error: `Profile name must be 1-${MAX_NAME_LENGTH} characters` });
      }
      patch.name = name;
    }

    if (req.body?.avatar !== undefined) {
      const avatar = sanitizeString(req.body.avatar, MAX_AVATAR_LENGTH);
      if (!avatar) {
        return res.status(400).json({ error: 'Invalid avatar value' });
      }
      patch.avatar = avatar;
    }

    if (req.body?.isMuted !== undefined) {
      if (typeof req.body.isMuted !== 'boolean') {
        return res.status(400).json({ error: 'isMuted must be a boolean' });
      }
      patch.isMuted = req.body.isMuted;
    }

    if (req.body?.activePackId !== undefined) {
      if (!isValidPackId(req.body.activePackId)) {
        return res.status(400).json({ error: 'Invalid activePackId' });
      }
      patch.activePackId = req.body.activePackId;
    }

    if (req.body?.activeChar !== undefined) {
      if (!isValidCharacter(req.body.activeChar)) {
        return res.status(400).json({ error: 'Invalid activeChar' });
      }
      patch.activeChar = req.body.activeChar;
    }

    const profile = db.updateProfile(id, patch);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json({ profile });
  });

  // Delete a learner profile
  app.delete('/api/profiles/:id', (req, res) => {
    try {
      const deleted = db.deleteProfile(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: 'Profile not found' });
      }
      return res.json({ deleted: true, profiles: db.listProfiles() });
    } catch (err) {
      if (err.code === 'LAST_PROFILE') {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
  });

  // Get progress and stats for a profile
  app.get('/api/profiles/:id/progress', (req, res) => {
    const rawLimit = req.query.recentLimit;
    let recentLimit = 10;
    if (rawLimit !== undefined) {
      const parsed = Number(rawLimit);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
        return res.status(400).json({ error: 'recentLimit must be an integer between 1 and 100' });
      }
      recentLimit = parsed;
    }

    const data = db.getProfileProgress(req.params.id, { recentLimit });
    if (!data) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json(data);
  });

  // Record a completed trace/memory practice attempt
  app.post('/api/profiles/:id/attempts', (req, res) => {
    const { char, mode, starsAwarded, totalMistakes = 0 } = req.body || {};

    if (!isValidCharacter(char)) {
      return res.status(400).json({ error: 'Invalid character' });
    }

    if (!isValidMode(mode)) {
      return res.status(400).json({ error: 'mode must be "trace" or "memory"' });
    }

    if (!Number.isInteger(starsAwarded) || starsAwarded < 0 || starsAwarded > 3) {
      return res.status(400).json({ error: 'starsAwarded must be an integer between 0 and 3' });
    }

    if (!Number.isInteger(totalMistakes) || totalMistakes < 0) {
      return res.status(400).json({ error: 'totalMistakes must be a non-negative integer' });
    }

    const result = db.recordAttempt(req.params.id, {
      char,
      mode,
      starsAwarded,
      totalMistakes,
    });

    if (!result) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.status(201).json(result);
  });

  // Merge existing localStorage progress into a profile
  app.post('/api/profiles/:id/progress/import', (req, res) => {
    const progressMap = req.body?.progress;
    if (!progressMap || typeof progressMap !== 'object' || Array.isArray(progressMap)) {
      return res.status(400).json({ error: 'progress must be an object map' });
    }

    const result = db.importProgress(req.params.id, progressMap);
    if (!result) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json(result);
  });

  // Reset all progress for a profile
  app.delete('/api/profiles/:id/progress', (req, res) => {
    const result = db.resetProgress(req.params.id);
    if (!result) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json(result);
  });

  // Return JSON 404 for unknown API routes
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Serve built frontend in production
  if (serveStatic && distDir && fs.existsSync(distDir)) {
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use(
        '/assets',
        express.static(assetsDir, {
          immutable: true,
          maxAge: '1y',
          fallthrough: false,
        })
      );
    }

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    const indexPath = path.join(distDir, 'index.html');
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(indexPath);
    });
  }

  // Error handler (malformed JSON, static 404s, unexpected failures)
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON request body' });
    }

    if (err.status === 404 || err.statusCode === 404) {
      return res.status(404).json({ error: 'Not found' });
    }

    console.error('[server error]', err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
