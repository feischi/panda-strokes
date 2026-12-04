import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SEED_PATH = path.resolve(__dirname, 'seed/curriculum.json');

export const DEFAULT_PROFILE_ID = 'default';
export const DEFAULT_BOOK_ID = '1a';
export const CUSTOM_BOOK_ID = 'custom';
export const DEFAULT_CHAR = '一';
export const DEFAULT_AVATARS = ['🐼', '🐯', '🐰', '🦊', '🐻', '🐸', '🦁', '🐨', '🐙', '🦄'];

const VALID_MODES = new Set(['trace', 'memory']);

let cachedCurriculum = null;

export function loadCurriculumSeed(seedPath = DEFAULT_SEED_PATH) {
  if (cachedCurriculum && seedPath === DEFAULT_SEED_PATH) {
    return cachedCurriculum;
  }
  const parsed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  if (seedPath === DEFAULT_SEED_PATH) {
    cachedCurriculum = parsed;
  }
  return parsed;
}

const seedForValidation = loadCurriculumSeed();
const VALID_CHARS = new Set(seedForValidation.characters.map((c) => c.char));
const VALID_BOOK_IDS = new Set(seedForValidation.books.map((b) => b.id));

function normalizeAsciiPinyin(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü/g, 'v')
    .toLowerCase();
}

const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_schema',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS profiles (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          avatar TEXT NOT NULL DEFAULT '🐼',
          is_muted INTEGER NOT NULL DEFAULT 0 CHECK (is_muted IN (0, 1)),
          active_pack_id TEXT NOT NULL DEFAULT '1a',
          active_char TEXT NOT NULL DEFAULT '一',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS character_progress (
          profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
          char TEXT NOT NULL,
          unlocked INTEGER NOT NULL DEFAULT 0 CHECK (unlocked IN (0, 1)),
          stars INTEGER NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),
          best_mistakes INTEGER CHECK (best_mistakes IS NULL OR best_mistakes >= 0),
          attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
          last_mode TEXT CHECK (last_mode IS NULL OR last_mode IN ('trace', 'memory')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (profile_id, char)
        );

        CREATE TABLE IF NOT EXISTS practice_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
          char TEXT NOT NULL,
          mode TEXT NOT NULL CHECK (mode IN ('trace', 'memory')),
          stars_awarded INTEGER NOT NULL CHECK (stars_awarded BETWEEN 0 AND 3),
          total_mistakes INTEGER NOT NULL DEFAULT 0 CHECK (total_mistakes >= 0),
          completed_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_practice_sessions_profile_completed
          ON practice_sessions (profile_id, completed_at DESC, id DESC);

        CREATE INDEX IF NOT EXISTS idx_practice_sessions_profile_char
          ON practice_sessions (profile_id, char);
      `);
    },
  },
  {
    version: 2,
    name: 'curriculum_tables',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS curriculum_books (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          short TEXT NOT NULL,
          grade INTEGER NOT NULL,
          term INTEGER NOT NULL,
          sort_order INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS curriculum_units (
          id TEXT PRIMARY KEY,
          book_id TEXT NOT NULL REFERENCES curriculum_books(id) ON DELETE CASCADE,
          unit_no INTEGER NOT NULL,
          title TEXT NOT NULL,
          theme TEXT NOT NULL,
          sort_order INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS curriculum_lessons (
          id TEXT PRIMARY KEY,
          book_id TEXT NOT NULL REFERENCES curriculum_books(id) ON DELETE CASCADE,
          unit_id TEXT NOT NULL REFERENCES curriculum_units(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          lesson_no INTEGER NOT NULL,
          title TEXT NOT NULL,
          has_xiezi INTEGER NOT NULL DEFAULT 0 CHECK (has_xiezi IN (0, 1)),
          has_shizi INTEGER NOT NULL DEFAULT 0 CHECK (has_shizi IN (0, 1)),
          sort_order INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS curriculum_characters (
          char TEXT PRIMARY KEY,
          pinyin TEXT NOT NULL DEFAULT '',
          pinyin_ascii TEXT NOT NULL DEFAULT '',
          readings_json TEXT NOT NULL DEFAULT '[]',
          words_json TEXT NOT NULL DEFAULT '[]',
          sentence TEXT NOT NULL DEFAULT '',
          stroke_count INTEGER NOT NULL DEFAULT 0,
          first_book_id TEXT NOT NULL,
          first_lesson_id TEXT,
          write_book_id TEXT,
          write_lesson_id TEXT,
          is_xiezi INTEGER NOT NULL DEFAULT 0 CHECK (is_xiezi IN (0, 1)),
          is_shizi INTEGER NOT NULL DEFAULT 0 CHECK (is_shizi IN (0, 1))
        );

        CREATE TABLE IF NOT EXISTS curriculum_lesson_characters (
          lesson_id TEXT NOT NULL REFERENCES curriculum_lessons(id) ON DELETE CASCADE,
          book_id TEXT NOT NULL REFERENCES curriculum_books(id) ON DELETE CASCADE,
          char TEXT NOT NULL REFERENCES curriculum_characters(char) ON DELETE CASCADE,
          list_type TEXT NOT NULL CHECK (list_type IN ('xiezi', 'shizi')),
          sort_order INTEGER NOT NULL,
          PRIMARY KEY (lesson_id, list_type, char)
        );

        CREATE INDEX IF NOT EXISTS idx_curriculum_lc_book_type
          ON curriculum_lesson_characters (book_id, list_type, lesson_id, sort_order);

        CREATE INDEX IF NOT EXISTS idx_curriculum_chars_flags
          ON curriculum_characters (is_xiezi, is_shizi);

        CREATE INDEX IF NOT EXISTS idx_curriculum_chars_pinyin_ascii
          ON curriculum_characters (pinyin_ascii);
      `);
    },
  },
  {
    version: 3,
    name: 'custom_units_tables',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS custom_units (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS custom_unit_characters (
          unit_id TEXT NOT NULL REFERENCES custom_units(id) ON DELETE CASCADE,
          char TEXT NOT NULL REFERENCES curriculum_characters(char) ON DELETE CASCADE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (unit_id, char)
        );

        CREATE INDEX IF NOT EXISTS idx_custom_unit_chars_order
          ON custom_unit_characters (unit_id, sort_order);
      `);
    },
  },
];

function formatProfile(row) {
  if (!row) return null;
  const activePackId =
    row.active_pack_id === CUSTOM_BOOK_ID || VALID_BOOK_IDS.has(row.active_pack_id)
      ? row.active_pack_id
      : DEFAULT_BOOK_ID;
  return {
    id: row.id,
    name: row.name,
    avatar: row.avatar,
    isMuted: Boolean(row.is_muted),
    activePackId,
    activeChar: VALID_CHARS.has(row.active_char) ? row.active_char : DEFAULT_CHAR,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.unlocked_count !== undefined
      ? {
          unlockedCount: Number(row.unlocked_count) || 0,
          totalStars: Number(row.total_stars) || 0,
          totalPractices: Number(row.total_practices) || 0,
        }
      : {}),
  };
}

export function isValidCharacter(char) {
  return typeof char === 'string' && VALID_CHARS.has(char);
}

export function isValidPackId(packId) {
  return typeof packId === 'string' && (packId === CUSTOM_BOOK_ID || VALID_BOOK_IDS.has(packId));
}

export function isValidMode(mode) {
  return typeof mode === 'string' && VALID_MODES.has(mode);
}

export function createDatabase(dbPath = './data/panda-strokes.db') {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new Database(dbPath);
  if (dbPath !== ':memory:') {
    sqlite.pragma('journal_mode = WAL');
  }
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  // Run migrations
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = sqlite.prepare('SELECT version FROM schema_migrations').all();
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  const insertMigration = sqlite.prepare(
    'INSERT INTO schema_migrations (version, name) VALUES (?, ?)'
  );

  for (const migration of MIGRATIONS) {
    if (appliedVersions.has(migration.version)) continue;
    const runMigration = sqlite.transaction(() => {
      migration.up(sqlite);
      insertMigration.run(migration.version, migration.name);
    });
    runMigration();
  }

  // Seed official primary school curriculum into SQLite if not yet populated
  const seedCurriculum = () => {
    const existingBooks = sqlite.prepare('SELECT COUNT(*) AS count FROM curriculum_books').get().count;
    if (existingBooks > 0) return;

    const seed = loadCurriculumSeed();
    const insertBook = sqlite.prepare(`
      INSERT INTO curriculum_books (id, name, short, grade, term, sort_order)
      VALUES (@id, @name, @short, @grade, @term, @sortOrder)
    `);
    const insertUnit = sqlite.prepare(`
      INSERT INTO curriculum_units (id, book_id, unit_no, title, theme, sort_order)
      VALUES (@id, @bookId, @unitNo, @title, @theme, @sortOrder)
    `);
    const insertLesson = sqlite.prepare(`
      INSERT INTO curriculum_lessons (id, book_id, unit_id, kind, lesson_no, title, has_xiezi, has_shizi, sort_order)
      VALUES (@id, @bookId, @unitId, @kind, @lessonNo, @title, @hasXiezi, @hasShizi, @sortOrder)
    `);
    const insertChar = sqlite.prepare(`
      INSERT INTO curriculum_characters (
        char, pinyin, pinyin_ascii, readings_json, words_json, sentence, stroke_count,
        first_book_id, first_lesson_id, write_book_id, write_lesson_id, is_xiezi, is_shizi
      ) VALUES (
        @char, @pinyin, @pinyinAscii, @readingsJson, @wordsJson, @sentence, @strokeCount,
        @firstBookId, @firstLessonId, @writeBookId, @writeLessonId, @isXiezi, @isShizi
      )
    `);
    const insertLessonChar = sqlite.prepare(`
      INSERT OR IGNORE INTO curriculum_lesson_characters (lesson_id, book_id, char, list_type, sort_order)
      VALUES (@lessonId, @bookId, @char, @listType, @sortOrder)
    `);

    const seedTx = sqlite.transaction(() => {
      for (const book of seed.books) insertBook.run(book);
      for (const unit of seed.units) insertUnit.run(unit);
      for (const lesson of seed.lessons) {
        insertLesson.run({
          ...lesson,
          hasXiezi: lesson.hasXiezi ? 1 : 0,
          hasShizi: lesson.hasShizi ? 1 : 0,
        });
      }
      for (const ch of seed.characters) {
        insertChar.run({
          char: ch.char,
          pinyin: ch.pinyin || '',
          pinyinAscii: normalizeAsciiPinyin(ch.pinyin || ''),
          readingsJson: JSON.stringify(ch.readings || []),
          wordsJson: JSON.stringify(ch.words || []),
          sentence: ch.sentence || '',
          strokeCount: ch.strokeCount || 0,
          firstBookId: ch.firstBookId || DEFAULT_BOOK_ID,
          firstLessonId: ch.firstLessonId || null,
          writeBookId: ch.writeBookId || null,
          writeLessonId: ch.writeLessonId || null,
          isXiezi: ch.isXiezi ? 1 : 0,
          isShizi: ch.isShizi ? 1 : 0,
        });
      }
      for (const lc of seed.lessonCharacters) {
        insertLessonChar.run(lc);
      }
    });

    seedTx();
  };
  seedCurriculum();

  // Ensure at least one default profile exists
  const ensureDefaultProfile = () => {
    const count = sqlite.prepare('SELECT COUNT(*) AS count FROM profiles').get().count;
    if (count === 0) {
      sqlite
        .prepare(
          `INSERT INTO profiles (id, name, avatar, is_muted, active_pack_id, active_char)
           VALUES (?, ?, ?, 0, ?, ?)`
        )
        .run(DEFAULT_PROFILE_ID, 'Little Panda', '🐼', DEFAULT_BOOK_ID, DEFAULT_CHAR);
    }
  };
  ensureDefaultProfile();

  const stmts = {
    ping: sqlite.prepare('SELECT 1 AS ok'),
    listProfiles: sqlite.prepare(`
      SELECT
        p.*,
        COALESCE(cp.unlocked_count, 0) AS unlocked_count,
        COALESCE(cp.total_stars, 0) AS total_stars,
        COALESCE(ps.total_practices, 0) AS total_practices
      FROM profiles p
      LEFT JOIN (
        SELECT
          profile_id,
          SUM(CASE WHEN unlocked = 1 THEN 1 ELSE 0 END) AS unlocked_count,
          SUM(stars) AS total_stars
        FROM character_progress
        GROUP BY profile_id
      ) cp ON cp.profile_id = p.id
      LEFT JOIN (
        SELECT
          profile_id,
          COUNT(*) AS total_practices
        FROM practice_sessions
        GROUP BY profile_id
      ) ps ON ps.profile_id = p.id
      ORDER BY CASE WHEN p.id = ? THEN 0 ELSE 1 END, p.created_at ASC, p.name ASC
    `),
    getProfile: sqlite.prepare('SELECT * FROM profiles WHERE id = ?'),
    countProfiles: sqlite.prepare('SELECT COUNT(*) AS count FROM profiles'),
    insertProfile: sqlite.prepare(`
      INSERT INTO profiles (id, name, avatar, is_muted, active_pack_id, active_char)
      VALUES (?, ?, ?, 0, ?, ?)
    `),
    updateProfile: sqlite.prepare(`
      UPDATE profiles
      SET
        name = @name,
        avatar = @avatar,
        is_muted = @is_muted,
        active_pack_id = @active_pack_id,
        active_char = @active_char,
        updated_at = datetime('now')
      WHERE id = @id
    `),
    deleteProfile: sqlite.prepare('DELETE FROM profiles WHERE id = ?'),
    getProgressForProfile: sqlite.prepare(`
      SELECT char, unlocked, stars, best_mistakes, attempts, last_mode, updated_at
      FROM character_progress
      WHERE profile_id = ?
    `),
    getRecentSessions: sqlite.prepare(`
      SELECT id, char, mode, stars_awarded, total_mistakes, completed_at
      FROM practice_sessions
      WHERE profile_id = ?
      ORDER BY completed_at DESC, id DESC
      LIMIT ?
    `),
    countPracticeSessions: sqlite.prepare(`
      SELECT COUNT(*) AS count FROM practice_sessions WHERE profile_id = ?
    `),
    insertPracticeSession: sqlite.prepare(`
      INSERT INTO practice_sessions (profile_id, char, mode, stars_awarded, total_mistakes)
      VALUES (?, ?, ?, ?, ?)
    `),
    upsertCharacterProgress: sqlite.prepare(`
      INSERT INTO character_progress (profile_id, char, unlocked, stars, best_mistakes, attempts, last_mode, updated_at)
      VALUES (@profileId, @char, 1, @starsAwarded, @totalMistakes, 1, @mode, datetime('now'))
      ON CONFLICT(profile_id, char) DO UPDATE SET
        unlocked = 1,
        stars = MAX(character_progress.stars, excluded.stars),
        best_mistakes = CASE
          WHEN character_progress.best_mistakes IS NULL THEN excluded.best_mistakes
          WHEN excluded.best_mistakes IS NULL THEN character_progress.best_mistakes
          ELSE MIN(character_progress.best_mistakes, excluded.best_mistakes)
        END,
        attempts = character_progress.attempts + 1,
        last_mode = excluded.last_mode,
        updated_at = datetime('now')
    `),
    importCharacterProgress: sqlite.prepare(`
      INSERT INTO character_progress (profile_id, char, unlocked, stars, attempts, updated_at)
      VALUES (@profileId, @char, @unlocked, @stars, @attempts, datetime('now'))
      ON CONFLICT(profile_id, char) DO UPDATE SET
        unlocked = MAX(character_progress.unlocked, excluded.unlocked),
        stars = MAX(character_progress.stars, excluded.stars),
        attempts = MAX(character_progress.attempts, excluded.attempts),
        updated_at = datetime('now')
    `),
    getCharacterProgress: sqlite.prepare(`
      SELECT char, unlocked, stars, best_mistakes, attempts, last_mode, updated_at
      FROM character_progress
      WHERE profile_id = ? AND char = ?
    `),
    deleteProgressForProfile: sqlite.prepare('DELETE FROM character_progress WHERE profile_id = ?'),
    deleteSessionsForProfile: sqlite.prepare('DELETE FROM practice_sessions WHERE profile_id = ?'),

    // Curriculum queries
    getCurriculumCounts: sqlite.prepare(`
      SELECT
        COUNT(*) AS total_characters,
        SUM(CASE WHEN is_xiezi = 1 THEN 1 ELSE 0 END) AS xiezi_characters
      FROM curriculum_characters
    `),
    listBooks: sqlite.prepare(`
      SELECT id, name, short, grade, term, sort_order
      FROM curriculum_books
      ORDER BY sort_order ASC
    `),
    listBooksWithStatsXiezi: sqlite.prepare(`
      SELECT
        b.id,
        b.name,
        b.short,
        b.grade,
        b.term,
        b.sort_order,
        COUNT(DISTINCT lc.char) AS total_chars,
        COUNT(DISTINCT CASE WHEN cp.unlocked = 1 THEN lc.char END) AS unlocked_count,
        COALESCE(SUM(CASE WHEN cp.stars IS NOT NULL THEN cp.stars ELSE 0 END), 0) AS total_stars
      FROM curriculum_books b
      LEFT JOIN (
        SELECT DISTINCT book_id, char
        FROM curriculum_lesson_characters
        WHERE list_type = 'xiezi'
      ) lc ON lc.book_id = b.id
      LEFT JOIN character_progress cp
        ON cp.char = lc.char AND cp.profile_id = ?
      GROUP BY b.id
      ORDER BY b.sort_order ASC
    `),
    listBooksWithStatsAll: sqlite.prepare(`
      SELECT
        b.id,
        b.name,
        b.short,
        b.grade,
        b.term,
        b.sort_order,
        COUNT(DISTINCT lc.char) AS total_chars,
        COUNT(DISTINCT CASE WHEN cp.unlocked = 1 THEN lc.char END) AS unlocked_count,
        COALESCE(SUM(CASE WHEN cp.stars IS NOT NULL THEN cp.stars ELSE 0 END), 0) AS total_stars
      FROM curriculum_books b
      LEFT JOIN (
        SELECT DISTINCT book_id, char
        FROM curriculum_lesson_characters
      ) lc ON lc.book_id = b.id
      LEFT JOIN character_progress cp
        ON cp.char = lc.char AND cp.profile_id = ?
      GROUP BY b.id
      ORDER BY b.sort_order ASC
    `),
    getBook: sqlite.prepare(`
      SELECT id, name, short, grade, term, sort_order
      FROM curriculum_books
      WHERE id = ?
    `),
    getBookUnits: sqlite.prepare(`
      SELECT id, book_id AS bookId, unit_no AS unitNo, title, theme, sort_order AS sortOrder
      FROM curriculum_units
      WHERE book_id = ?
      ORDER BY sort_order ASC
    `),
    getBookLessonsXiezi: sqlite.prepare(`
      SELECT id, book_id AS bookId, unit_id AS unitId, kind, lesson_no AS lessonNo, title, sort_order AS sortOrder
      FROM curriculum_lessons
      WHERE book_id = ? AND has_xiezi = 1
      ORDER BY sort_order ASC
    `),
    getBookLessonsAll: sqlite.prepare(`
      SELECT id, book_id AS bookId, unit_id AS unitId, kind, lesson_no AS lessonNo, title, sort_order AS sortOrder
      FROM curriculum_lessons
      WHERE book_id = ?
      ORDER BY sort_order ASC
    `),
    getBookLessonCharsXiezi: sqlite.prepare(`
      SELECT
        lc.lesson_id AS lessonId,
        lc.list_type AS listType,
        lc.sort_order AS sortOrder,
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM curriculum_lesson_characters lc
      JOIN curriculum_lessons cl ON cl.id = lc.lesson_id
      JOIN curriculum_characters cc ON cc.char = lc.char
      WHERE lc.book_id = ? AND lc.list_type = 'xiezi'
      ORDER BY cl.sort_order ASC, lc.sort_order ASC
    `),
    getBookLessonCharsAll: sqlite.prepare(`
      SELECT
        lc.lesson_id AS lessonId,
        lc.list_type AS listType,
        lc.sort_order AS sortOrder,
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM curriculum_lesson_characters lc
      JOIN curriculum_lessons cl ON cl.id = lc.lesson_id
      JOIN curriculum_characters cc ON cc.char = lc.char
      WHERE lc.book_id = ?
      ORDER BY cl.sort_order ASC, CASE WHEN lc.list_type = 'xiezi' THEN 0 ELSE 1 END, lc.sort_order ASC
    `),
    searchCharsXiezi: sqlite.prepare(`
      SELECT
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM curriculum_characters cc
      WHERE cc.is_xiezi = 1
        AND (cc.char = @exact OR cc.pinyin_ascii LIKE @prefix OR cc.words_json LIKE @like)
      ORDER BY
        CASE WHEN cc.char = @exact THEN 0 WHEN cc.pinyin_ascii = @exactAscii THEN 1 ELSE 2 END,
        cc.write_book_id ASC,
        cc.stroke_count ASC
      LIMIT @limit
    `),
    searchCharsAll: sqlite.prepare(`
      SELECT
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM curriculum_characters cc
      WHERE cc.char = @exact OR cc.pinyin_ascii LIKE @prefix OR cc.words_json LIKE @like
      ORDER BY
        CASE WHEN cc.char = @exact THEN 0 WHEN cc.pinyin_ascii = @exactAscii THEN 1 ELSE 2 END,
        cc.first_book_id ASC,
        cc.stroke_count ASC
      LIMIT @limit
    `),
    getCurriculumCharByChar: sqlite.prepare(`
      SELECT
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM curriculum_characters cc
      WHERE cc.char = ?
    `),

    // Custom unit queries
    listCustomUnits: sqlite.prepare(`
      SELECT id, title, description, sort_order AS sortOrder, created_at AS createdAt, updated_at AS updatedAt
      FROM custom_units
      ORDER BY sort_order ASC, created_at ASC, id ASC
    `),
    getCustomUnit: sqlite.prepare(`
      SELECT id, title, description, sort_order AS sortOrder, created_at AS createdAt, updated_at AS updatedAt
      FROM custom_units
      WHERE id = ?
    `),
    getNextCustomUnitSortOrder: sqlite.prepare(`
      SELECT COALESCE(MAX(sort_order), -1) + 1 AS nextOrder FROM custom_units
    `),
    insertCustomUnit: sqlite.prepare(`
      INSERT INTO custom_units (id, title, description, sort_order)
      VALUES (@id, @title, @description, @sortOrder)
    `),
    updateCustomUnit: sqlite.prepare(`
      UPDATE custom_units
      SET
        title = @title,
        description = @description,
        updated_at = datetime('now')
      WHERE id = @id
    `),
    touchCustomUnit: sqlite.prepare(`
      UPDATE custom_units SET updated_at = datetime('now') WHERE id = ?
    `),
    deleteCustomUnit: sqlite.prepare(`
      DELETE FROM custom_units WHERE id = ?
    `),
    getCustomUnitChars: sqlite.prepare(`
      SELECT
        cuc.unit_id AS lessonId,
        'custom' AS listType,
        cuc.sort_order AS sortOrder,
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM custom_unit_characters cuc
      JOIN curriculum_characters cc ON cc.char = cuc.char
      WHERE cuc.unit_id = ?
      ORDER BY cuc.sort_order ASC
    `),
    getAllCustomUnitsChars: sqlite.prepare(`
      SELECT
        cuc.unit_id AS lessonId,
        'custom' AS listType,
        cuc.sort_order AS sortOrder,
        cc.char,
        cc.pinyin,
        cc.readings_json AS readingsJson,
        cc.words_json AS wordsJson,
        cc.sentence,
        cc.stroke_count AS strokeCount,
        cc.first_book_id AS firstBookId,
        cc.first_lesson_id AS firstLessonId,
        cc.write_book_id AS writeBookId,
        cc.write_lesson_id AS writeLessonId,
        cc.is_xiezi AS isXiezi,
        cc.is_shizi AS isShizi
      FROM custom_unit_characters cuc
      JOIN custom_units cu ON cu.id = cuc.unit_id
      JOIN curriculum_characters cc ON cc.char = cuc.char
      ORDER BY cu.sort_order ASC, cu.created_at ASC, cu.id ASC, cuc.sort_order ASC
    `),
    getCustomBookStats: sqlite.prepare(`
      SELECT
        COUNT(DISTINCT cuc.char) AS total_chars,
        COUNT(DISTINCT CASE WHEN cp.unlocked = 1 THEN cuc.char END) AS unlocked_count,
        COALESCE(SUM(CASE WHEN cp.stars IS NOT NULL THEN cp.stars ELSE 0 END), 0) AS total_stars
      FROM (
        SELECT DISTINCT char FROM custom_unit_characters
      ) cuc
      LEFT JOIN character_progress cp
        ON cp.char = cuc.char AND cp.profile_id = ?
    `),
    deleteCustomUnitChars: sqlite.prepare(`
      DELETE FROM custom_unit_characters WHERE unit_id = ?
    `),
    insertCustomUnitChar: sqlite.prepare(`
      INSERT OR IGNORE INTO custom_unit_characters (unit_id, char, sort_order)
      VALUES (?, ?, ?)
    `),
    getNextCustomUnitCharSortOrder: sqlite.prepare(`
      SELECT COALESCE(MAX(sort_order), -1) + 1 AS nextOrder
      FROM custom_unit_characters
      WHERE unit_id = ?
    `),
    deleteSingleCustomUnitChar: sqlite.prepare(`
      DELETE FROM custom_unit_characters WHERE unit_id = ? AND char = ?
    `),
  };

  const recordAttemptTx = sqlite.transaction(
    (profileId, { char, mode, starsAwarded, totalMistakes }) => {
      const insertInfo = stmts.insertPracticeSession.run(
        profileId,
        char,
        mode,
        starsAwarded,
        totalMistakes
      );
      stmts.upsertCharacterProgress.run({
        profileId,
        char,
        starsAwarded,
        totalMistakes,
        mode,
      });
      return insertInfo.lastInsertRowid;
    }
  );

  const importProgressTx = sqlite.transaction((profileId, entries) => {
    let importedCount = 0;
    for (const entry of entries) {
      stmts.importCharacterProgress.run({
        profileId,
        char: entry.char,
        unlocked: entry.unlocked ? 1 : 0,
        stars: entry.stars,
        attempts: entry.unlocked || entry.stars > 0 ? 1 : 0,
      });
      importedCount += 1;
    }
    return importedCount;
  });

  const resetProgressTx = sqlite.transaction((profileId) => {
    stmts.deleteProgressForProfile.run(profileId);
    stmts.deleteSessionsForProfile.run(profileId);
  });

  const createCustomUnitTx = sqlite.transaction(({ id, title, description, characters }) => {
    const sortOrder = Number(stmts.getNextCustomUnitSortOrder.get().nextOrder) || 0;
    stmts.insertCustomUnit.run({ id, title, description, sortOrder });
    const seen = new Set();
    let idx = 0;
    for (const ch of characters) {
      if (!VALID_CHARS.has(ch) || seen.has(ch)) continue;
      seen.add(ch);
      stmts.insertCustomUnitChar.run(id, ch, idx++);
    }
  });

  const updateCustomUnitTx = sqlite.transaction(({ id, title, description, characters }) => {
    stmts.updateCustomUnit.run({ id, title, description });
    if (characters !== undefined) {
      stmts.deleteCustomUnitChars.run(id);
      const seen = new Set();
      let idx = 0;
      for (const ch of characters) {
        if (!VALID_CHARS.has(ch) || seen.has(ch)) continue;
        seen.add(ch);
        stmts.insertCustomUnitChar.run(id, ch, idx++);
      }
    }
  });

  const addCharToCustomUnitTx = sqlite.transaction((unitId, char) => {
    const nextOrder = Number(stmts.getNextCustomUnitCharSortOrder.get(unitId).nextOrder) || 0;
    stmts.insertCustomUnitChar.run(unitId, char, nextOrder);
    stmts.touchCustomUnit.run(unitId);
  });

  const removeCharFromCustomUnitTx = sqlite.transaction((unitId, char) => {
    stmts.deleteSingleCustomUnitChar.run(unitId, char);
    stmts.touchCustomUnit.run(unitId);
  });

  function formatProgressRow(row) {
    return {
      unlocked: Boolean(row.unlocked),
      stars: Number(row.stars) || 0,
      bestMistakes: row.best_mistakes === null ? null : Number(row.best_mistakes),
      attempts: Number(row.attempts) || 0,
      lastMode: row.last_mode || null,
      updatedAt: row.updated_at,
    };
  }

  function formatCurriculumChar(row) {
    return {
      char: row.char,
      pinyin: row.pinyin,
      readings: JSON.parse(row.readingsJson || '[]'),
      words: JSON.parse(row.wordsJson || '[]'),
      sentence: row.sentence || '',
      strokeCount: Number(row.strokeCount) || 0,
      firstBookId: row.firstBookId,
      firstLessonId: row.firstLessonId,
      writeBookId: row.writeBookId,
      writeLessonId: row.writeLessonId,
      isXiezi: Boolean(row.isXiezi),
      isShizi: Boolean(row.isShizi),
      ...(row.lessonId ? { lessonId: row.lessonId, listType: row.listType } : {}),
      ...(row.sortOrder !== undefined ? { sortOrder: Number(row.sortOrder) } : {}),
    };
  }

  function formatCustomUnit(unitRow, charRows) {
    if (!unitRow) return null;
    return {
      id: unitRow.id,
      title: unitRow.title,
      description: unitRow.description || '',
      sortOrder: Number(unitRow.sortOrder) || 0,
      createdAt: unitRow.createdAt,
      updatedAt: unitRow.updatedAt,
      characters: (charRows || []).map(formatCurriculumChar),
    };
  }

  const curriculumCounts = stmts.getCurriculumCounts.get();

  return {
    sqlite,

    healthCheck() {
      const row = stmts.ping.get();
      return { ok: row?.ok === 1 };
    },

    getCurriculumBooks(profileId = DEFAULT_PROFILE_ID, { scope = 'xiezi' } = {}) {
      const rows =
        scope === 'all'
          ? stmts.listBooksWithStatsAll.all(profileId)
          : stmts.listBooksWithStatsXiezi.all(profileId);

      const books = rows.map((r) => ({
        id: r.id,
        name: r.name,
        short: r.short,
        grade: Number(r.grade),
        term: Number(r.term),
        totalChars: Number(r.total_chars) || 0,
        unlockedCount: Number(r.unlocked_count) || 0,
        totalStars: Number(r.total_stars) || 0,
        maxStars: (Number(r.total_chars) || 0) * 3,
      }));

      const customStats = stmts.getCustomBookStats.get(profileId);
      const customTotalChars = Number(customStats?.total_chars) || 0;
      if (customTotalChars > 0) {
        books.unshift({
          id: CUSTOM_BOOK_ID,
          name: '自定义单元',
          short: '自定义',
          grade: 0,
          term: 0,
          isCustom: true,
          totalChars: customTotalChars,
          unlockedCount: Number(customStats?.unlocked_count) || 0,
          totalStars: Number(customStats?.total_stars) || 0,
          maxStars: customTotalChars * 3,
        });
      }

      return books;
    },

    getCurriculumBook(bookId, { scope = 'xiezi' } = {}) {
      if (bookId === CUSTOM_BOOK_ID) {
        const customUnits = stmts.listCustomUnits.all();
        const allChars = stmts.getAllCustomUnitsChars.all();
        const charsByUnit = new Map();
        for (const row of allChars) {
          if (!charsByUnit.has(row.lessonId)) {
            charsByUnit.set(row.lessonId, []);
          }
          charsByUnit.get(row.lessonId).push(formatCurriculumChar(row));
        }

        const populatedUnits = customUnits.filter((u) => (charsByUnit.get(u.id)?.length || 0) > 0);
        if (populatedUnits.length === 0) return null;

        const book = {
          id: CUSTOM_BOOK_ID,
          name: '自定义单元',
          short: '自定义',
          grade: 0,
          term: 0,
          isCustom: true,
        };
        const units = [
          {
            id: 'custom-u1',
            bookId: CUSTOM_BOOK_ID,
            unitNo: 1,
            title: '自定义单元',
            theme: '家长自选生字',
            sortOrder: 0,
          },
        ];
        const lessons = populatedUnits.map((u, idx) => ({
          id: u.id,
          bookId: CUSTOM_BOOK_ID,
          unitId: 'custom-u1',
          kind: '自定义',
          lessonNo: idx + 1,
          title: u.title,
          description: u.description || '',
          sortOrder: idx,
        }));
        const characters = populatedUnits.flatMap((u) => charsByUnit.get(u.id) || []);

        return {
          book,
          units,
          lessons,
          characters,
        };
      }

      const book = stmts.getBook.get(bookId);
      if (!book) return null;

      const units = stmts.getBookUnits.all(bookId);
      const lessons =
        scope === 'all'
          ? stmts.getBookLessonsAll.all(bookId)
          : stmts.getBookLessonsXiezi.all(bookId);
      const rawChars =
        scope === 'all'
          ? stmts.getBookLessonCharsAll.all(bookId)
          : stmts.getBookLessonCharsXiezi.all(bookId);

      // Deduplicate within the same lesson when scope === 'all' (preferring 'xiezi' badge if in both)
      const seenPerLesson = new Set();
      const characters = [];
      for (const row of rawChars) {
        const key = `${row.lessonId}:${row.char}`;
        if (seenPerLesson.has(key)) continue;
        seenPerLesson.add(key);
        characters.push(formatCurriculumChar(row));
      }

      return {
        book,
        units,
        lessons,
        characters,
      };
    },

    searchCurriculum(query, { scope = 'all', limit = 30 } = {}) {
      const trimmed = typeof query === 'string' ? query.trim() : '';
      if (!trimmed) return [];

      const exactAscii = normalizeAsciiPinyin(trimmed);
      const params = {
        exact: trimmed,
        exactAscii,
        prefix: `${exactAscii}%`,
        like: `%${trimmed}%`,
        limit,
      };

      const rows =
        scope === 'xiezi'
          ? stmts.searchCharsXiezi.all(params)
          : stmts.searchCharsAll.all(params);

      const results = [];
      const seen = new Set();

      // If user typed/pasted multiple Chinese characters (e.g. "天地人" or a poem line),
      // include each matching curriculum character in the order it appears.
      const hanziChars = [...trimmed].filter((ch) => /[\u4e00-\u9fff]/.test(ch));
      if (hanziChars.length > 1) {
        for (const ch of hanziChars) {
          if (seen.has(ch) || results.length >= limit) continue;
          const row = stmts.getCurriculumCharByChar.get(ch);
          if (!row) continue;
          if (scope === 'xiezi' && !row.isXiezi) continue;
          seen.add(ch);
          results.push(formatCurriculumChar(row));
        }
      }

      for (const row of rows) {
        if (seen.has(row.char) || results.length >= limit) continue;
        seen.add(row.char);
        results.push(formatCurriculumChar(row));
      }

      return results;
    },

    listCustomUnits() {
      const units = stmts.listCustomUnits.all();
      const allChars = stmts.getAllCustomUnitsChars.all();
      const charsByUnit = new Map();
      for (const row of allChars) {
        if (!charsByUnit.has(row.lessonId)) {
          charsByUnit.set(row.lessonId, []);
        }
        charsByUnit.get(row.lessonId).push(row);
      }
      return units.map((u) => formatCustomUnit(u, charsByUnit.get(u.id) || []));
    },

    getCustomUnit(id) {
      const unit = stmts.getCustomUnit.get(id);
      if (!unit) return null;
      const chars = stmts.getCustomUnitChars.all(id);
      return formatCustomUnit(unit, chars);
    },

    createCustomUnit({ title, description = '', characters = [] }) {
      const id = `cu-${crypto.randomUUID().slice(0, 8)}`;
      createCustomUnitTx({ id, title, description, characters });
      return this.getCustomUnit(id);
    },

    updateCustomUnit(id, patch) {
      const existing = stmts.getCustomUnit.get(id);
      if (!existing) return null;

      updateCustomUnitTx({
        id,
        title: patch.title !== undefined ? patch.title : existing.title,
        description: patch.description !== undefined ? patch.description : existing.description,
        characters: patch.characters,
      });
      return this.getCustomUnit(id);
    },

    addCharacterToCustomUnit(unitId, char) {
      const existing = stmts.getCustomUnit.get(unitId);
      if (!existing) return null;
      addCharToCustomUnitTx(unitId, char);
      return this.getCustomUnit(unitId);
    },

    removeCharacterFromCustomUnit(unitId, char) {
      const existing = stmts.getCustomUnit.get(unitId);
      if (!existing) return null;
      removeCharFromCustomUnitTx(unitId, char);
      return this.getCustomUnit(unitId);
    },

    deleteCustomUnit(id) {
      const existing = stmts.getCustomUnit.get(id);
      if (!existing) return false;
      const result = stmts.deleteCustomUnit.run(id);
      return result.changes > 0;
    },

    listProfiles() {
      ensureDefaultProfile();
      return stmts.listProfiles.all(DEFAULT_PROFILE_ID).map(formatProfile);
    },

    getProfile(id) {
      return formatProfile(stmts.getProfile.get(id));
    },

    createProfile({ name, avatar = '🐼' }) {
      const id = crypto.randomUUID();
      stmts.insertProfile.run(id, name, avatar, DEFAULT_BOOK_ID, DEFAULT_CHAR);
      return formatProfile(stmts.getProfile.get(id));
    },

    updateProfile(id, patch) {
      const existing = stmts.getProfile.get(id);
      if (!existing) return null;

      stmts.updateProfile.run({
        id,
        name: patch.name !== undefined ? patch.name : existing.name,
        avatar: patch.avatar !== undefined ? patch.avatar : existing.avatar,
        is_muted: patch.isMuted !== undefined ? (patch.isMuted ? 1 : 0) : existing.is_muted,
        active_pack_id:
          patch.activePackId !== undefined ? patch.activePackId : existing.active_pack_id,
        active_char: patch.activeChar !== undefined ? patch.activeChar : existing.active_char,
      });

      return formatProfile(stmts.getProfile.get(id));
    },

    deleteProfile(id) {
      const existing = stmts.getProfile.get(id);
      if (!existing) return false;

      const total = stmts.countProfiles.get().count;
      if (total <= 1) {
        const err = new Error('Cannot delete the last remaining profile');
        err.code = 'LAST_PROFILE';
        throw err;
      }

      const result = stmts.deleteProfile.run(id);
      return result.changes > 0;
    },

    getProfileProgress(profileId, { recentLimit = 10 } = {}) {
      const profile = formatProfile(stmts.getProfile.get(profileId));
      if (!profile) return null;

      const rows = stmts.getProgressForProfile.all(profileId);
      const progress = {};
      let unlockedCount = 0;
      let totalStars = 0;

      for (const row of rows) {
        if (!VALID_CHARS.has(row.char)) continue;
        const formatted = formatProgressRow(row);
        progress[row.char] = formatted;
        if (formatted.unlocked) unlockedCount += 1;
        totalStars += formatted.stars;
      }

      const totalCharacters = Number(curriculumCounts.total_characters) || 0;
      const xieziCharacters = Number(curriculumCounts.xiezi_characters) || 0;
      const totalPractices = Number(stmts.countPracticeSessions.get(profileId).count) || 0;
      const recentSessions = stmts.getRecentSessions.all(profileId, recentLimit).map((s) => ({
        id: s.id,
        char: s.char,
        mode: s.mode,
        starsAwarded: Number(s.stars_awarded),
        totalMistakes: Number(s.total_mistakes),
        completedAt: s.completed_at,
      }));

      return {
        profile,
        progress,
        stats: {
          unlockedCount,
          totalCharacters,
          xieziCharacters,
          totalStars,
          maxStars: totalCharacters * 3,
          totalPractices,
        },
        recentSessions,
      };
    },

    recordAttempt(profileId, { char, mode, starsAwarded, totalMistakes = 0 }) {
      const existing = stmts.getProfile.get(profileId);
      if (!existing) return null;

      const sessionId = recordAttemptTx(profileId, {
        char,
        mode,
        starsAwarded,
        totalMistakes,
      });

      const updatedCharRow = stmts.getCharacterProgress.get(profileId, char);
      const full = this.getProfileProgress(profileId);

      return {
        sessionId: Number(sessionId),
        characterProgress: formatProgressRow(updatedCharRow),
        ...full,
      };
    },

    importProgress(profileId, progressMap) {
      const existing = stmts.getProfile.get(profileId);
      if (!existing) return null;

      const entries = [];
      for (const [char, value] of Object.entries(progressMap)) {
        if (!VALID_CHARS.has(char) || !value || typeof value !== 'object') continue;
        const rawStars = Number(value.stars);
        const stars = Number.isFinite(rawStars)
          ? Math.max(0, Math.min(3, Math.trunc(rawStars)))
          : 0;
        const unlocked = Boolean(value.unlocked) || stars > 0;
        if (!unlocked && stars === 0) continue;
        entries.push({ char, unlocked, stars });
      }

      const importedCount = importProgressTx(profileId, entries);
      return {
        importedCount,
        ...this.getProfileProgress(profileId),
      };
    },

    resetProgress(profileId) {
      const existing = stmts.getProfile.get(profileId);
      if (!existing) return null;

      resetProgressTx(profileId);
      return this.getProfileProgress(profileId);
    },

    close() {
      sqlite.close();
    },
  };
}
