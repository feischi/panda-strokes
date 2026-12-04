import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabase, DEFAULT_BOOK_ID, DEFAULT_CHAR, DEFAULT_PROFILE_ID } from '../server/db.js';
import { createApp } from '../server/app.js';

describe('SQLite Database Layer', () => {
  it('seeds the full 12-volume primary school curriculum and defaults straight to Grade 1A', () => {
    const db = createDatabase(':memory:');
    try {
      const profiles = db.listProfiles();
      assert.equal(profiles.length, 1);
      assert.equal(profiles[0].id, DEFAULT_PROFILE_ID);
      assert.equal(profiles[0].activePackId, DEFAULT_BOOK_ID);
      assert.equal(profiles[0].activeChar, DEFAULT_CHAR);

      const xieziBooks = db.getCurriculumBooks(DEFAULT_PROFILE_ID, { scope: 'xiezi' });
      const allBooks = db.getCurriculumBooks(DEFAULT_PROFILE_ID, { scope: 'all' });
      assert.equal(xieziBooks.length, 12);
      assert.equal(allBooks.length, 12);
      assert.equal(xieziBooks[0].id, '1a');
      assert.equal(xieziBooks[0].short, '一上');
      assert.equal(xieziBooks[11].id, '6b');
      assert.equal(xieziBooks[11].short, '六下');
      assert.ok(allBooks[0].totalChars > xieziBooks[0].totalChars);

      const book1aXiezi = db.getCurriculumBook('1a', { scope: 'xiezi' });
      const book1aAll = db.getCurriculumBook('1a', { scope: 'all' });
      assert.equal(book1aXiezi.book.id, '1a');
      assert.ok(book1aXiezi.units.length > 0);
      assert.ok(book1aAll.lessons.length >= book1aXiezi.lessons.length);
      assert.ok(book1aAll.characters.length > book1aXiezi.characters.length);

      // Verify Chinese-focused metadata fields
      const sample = book1aXiezi.characters.find((c) => c.char === '一');
      assert.ok(sample);
      assert.ok(sample.pinyin.length > 0);
      assert.ok(sample.strokeCount >= 1);
      assert.ok(Array.isArray(sample.words));
      assert.ok(Array.isArray(sample.readings));
      assert.equal(sample.isXiezi, true);
    } finally {
      db.close();
    }
  });

  it('persists profiles, progress, and practice sessions across database restarts', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panda-strokes-db-'));
    const dbPath = path.join(tmpDir, 'test.db');

    try {
      const db1 = createDatabase(dbPath);
      const profiles1 = db1.listProfiles();
      assert.equal(profiles1.length, 1);
      assert.equal(profiles1[0].id, DEFAULT_PROFILE_ID);

      const child = db1.createProfile({ name: 'Maya', avatar: '🦊' });
      db1.updateProfile(child.id, { isMuted: true, activePackId: '2a', activeChar: '马' });
      db1.recordAttempt(child.id, {
        char: '山',
        mode: 'trace',
        starsAwarded: 2,
        totalMistakes: 3,
      });
      db1.recordAttempt(child.id, {
        char: '山',
        mode: 'memory',
        starsAwarded: 3,
        totalMistakes: 1,
      });
      // Lower stars on a later trace should not downgrade best stars
      db1.recordAttempt(child.id, {
        char: '山',
        mode: 'trace',
        starsAwarded: 2,
        totalMistakes: 4,
      });
      db1.close();

      // Reopen from disk to prove durable SQLite persistence and idempotent migrations
      const db2 = createDatabase(dbPath);
      const snapshot = db2.getProfileProgress(child.id);
      assert.equal(snapshot.profile.name, 'Maya');
      assert.equal(snapshot.profile.avatar, '🦊');
      assert.equal(snapshot.profile.isMuted, true);
      assert.equal(snapshot.profile.activePackId, '2a');
      assert.equal(snapshot.profile.activeChar, '马');

      assert.equal(snapshot.progress['山'].unlocked, true);
      assert.equal(snapshot.progress['山'].stars, 3);
      assert.equal(snapshot.progress['山'].bestMistakes, 1);
      assert.equal(snapshot.progress['山'].attempts, 3);
      assert.equal(snapshot.stats.totalPractices, 3);
      assert.equal(snapshot.stats.totalCharacters, 2999);
      assert.equal(snapshot.stats.xieziCharacters, 2486);
      assert.equal(snapshot.recentSessions.length, 3);
      assert.equal(snapshot.recentSessions[0].totalMistakes, 4);
      db2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('normalizes legacy pack IDs safely back to Grade 1A', () => {
    const db = createDatabase(':memory:');
    try {
      db.sqlite
        .prepare("UPDATE profiles SET active_pack_id = 'nature' WHERE id = ?")
        .run(DEFAULT_PROFILE_ID);
      const profile = db.getProfile(DEFAULT_PROFILE_ID);
      assert.equal(profile.activePackId, '1a');
    } finally {
      db.close();
    }
  });

  it('merges imported localStorage progress non-destructively and ignores invalid entries', () => {
    const db = createDatabase(':memory:');
    try {
      db.recordAttempt(DEFAULT_PROFILE_ID, {
        char: '山',
        mode: 'memory',
        starsAwarded: 3,
        totalMistakes: 0,
      });

      const res = db.importProgress(DEFAULT_PROFILE_ID, {
        山: { unlocked: true, stars: 1 },
        日: { unlocked: true, stars: 2 },
        INVALID_CHAR: { unlocked: true, stars: 3 },
      });

      assert.equal(res.importedCount, 2);
      assert.equal(res.progress['山'].stars, 3);
      assert.equal(res.progress['日'].stars, 2);
      assert.equal(res.progress['日'].unlocked, true);
      assert.equal(res.progress.INVALID_CHAR, undefined);
    } finally {
      db.close();
    }
  });

  it('prevents deleting the last remaining profile and cascades deletions otherwise', () => {
    const db = createDatabase(':memory:');
    try {
      assert.throws(() => db.deleteProfile(DEFAULT_PROFILE_ID), { code: 'LAST_PROFILE' });

      const second = db.createProfile({ name: 'Leo', avatar: '🦁' });
      db.recordAttempt(second.id, { char: '火', mode: 'trace', starsAwarded: 2, totalMistakes: 0 });
      assert.equal(db.deleteProfile(second.id), true);
      assert.equal(db.getProfile(second.id), null);
      assert.equal(db.getProfileProgress(second.id), null);
    } finally {
      db.close();
    }
  });

  it('persists custom units and ordered characters across database restarts and integrates with curriculum', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panda-strokes-custom-'));
    const dbPath = path.join(tmpDir, 'test.db');

    try {
      const db1 = createDatabase(dbPath);
      assert.equal(db1.listCustomUnits().length, 0);
      assert.equal(db1.getCurriculumBook('custom'), null);

      const unit = db1.createCustomUnit({
        title: '第一周听写',
        description: '周末前复习',
        characters: ['山', '水', '山', '火'],
      });
      assert.equal(unit.title, '第一周听写');
      assert.deepEqual(
        unit.characters.map((c) => c.char),
        ['山', '水', '火']
      );

      db1.addCharacterToCustomUnit(unit.id, '日');
      db1.removeCharacterFromCustomUnit(unit.id, '水');
      db1.close();

      // Reopen from disk to prove custom unit persistence
      const db2 = createDatabase(dbPath);
      const units = db2.listCustomUnits();
      assert.equal(units.length, 1);
      assert.equal(units[0].title, '第一周听写');
      assert.deepEqual(
        units[0].characters.map((c) => c.char),
        ['山', '火', '日']
      );

      // Appears as virtual 'custom' book at the front of curriculum books
      const books = db2.getCurriculumBooks(DEFAULT_PROFILE_ID, { scope: 'xiezi' });
      assert.equal(books.length, 13);
      assert.equal(books[0].id, 'custom');
      assert.equal(books[0].isCustom, true);
      assert.equal(books[0].totalChars, 3);

      const customBook = db2.getCurriculumBook('custom', { scope: 'xiezi' });
      assert.equal(customBook.lessons.length, 1);
      assert.equal(customBook.lessons[0].title, '第一周听写');
      assert.deepEqual(
        customBook.characters.map((c) => c.char),
        ['山', '火', '日']
      );

      // Reorder characters and delete unit
      const reordered = db2.updateCustomUnit(unit.id, { characters: ['日', '山'] });
      assert.deepEqual(
        reordered.characters.map((c) => c.char),
        ['日', '山']
      );

      assert.equal(db2.deleteCustomUnit(unit.id), true);
      assert.equal(db2.listCustomUnits().length, 0);
      assert.equal(db2.getCurriculumBook('custom'), null);
      assert.equal(db2.getCurriculumBooks(DEFAULT_PROFILE_ID).length, 12);
      db2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('HTTP API, Local Stroke Data & Static Server', () => {
  let db;
  let server;
  let baseUrl;
  let tmpDist;

  before(async () => {
    tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'panda-strokes-dist-'));
    fs.mkdirSync(path.join(tmpDist, 'assets'));
    fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><html><body>OK</body></html>');
    fs.writeFileSync(path.join(tmpDist, 'assets', 'app.js'), 'console.log("ok");');

    db = createDatabase(':memory:');
    const app = createApp({ db, distDir: tmpDist, serveStatic: true });
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(tmpDist, { recursive: true, force: true });
  });

  it('serves /healthz with security headers', async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const body = await res.json();
    assert.deepEqual(body, { status: 'ok', database: 'ok' });
  });

  it('serves local hanzi-writer-data stroke JSON and blocks non-character files', async () => {
    const okRes = await fetch(`${baseUrl}/strokes/${encodeURIComponent('一')}.json`);
    assert.equal(okRes.status, 200);
    assert.match(okRes.headers.get('cache-control') || '', /immutable/);
    const strokeJson = await okRes.json();
    assert.ok(Array.isArray(strokeJson.strokes));
    assert.equal(strokeJson.strokes.length, 1);
    assert.ok(Array.isArray(strokeJson.medians));

    const pkgRes = await fetch(`${baseUrl}/strokes/package.json`);
    assert.equal(pkgRes.status, 404);

    const traversalRes = await fetch(`${baseUrl}/strokes/${encodeURIComponent('../package.json')}`);
    assert.equal(traversalRes.status, 404);

    const missingRes = await fetch(`${baseUrl}/strokes/Z.json`);
    assert.equal(missingRes.status, 404);
  });

  it('serves curriculum books, volume lessons, scope toggling, and cross-grade search', async () => {
    const summaryRes = await fetch(`${baseUrl}/api/curriculum?scope=xiezi`);
    assert.equal(summaryRes.status, 200);
    const summary = await summaryRes.json();
    assert.equal(summary.scope, 'xiezi');
    assert.equal(summary.books.length, 12);
    assert.equal(summary.books[0].id, '1a');

    const booksAllRes = await fetch(`${baseUrl}/api/curriculum/books?scope=all`);
    assert.equal(booksAllRes.status, 200);
    const booksAll = await booksAllRes.json();
    assert.equal(booksAll.scope, 'all');
    assert.equal(booksAll.books.length, 12);
    assert.ok(booksAll.books[0].totalChars > summary.books[0].totalChars);

    const book1aRes = await fetch(`${baseUrl}/api/curriculum/books/1a?scope=xiezi`);
    assert.equal(book1aRes.status, 200);
    const book1a = await book1aRes.json();
    assert.equal(book1a.book.id, '1a');
    assert.ok(book1a.lessons.length > 0);
    assert.ok(book1a.characters.length > 0);
    assert.equal(book1a.characters[0].lessonId, book1a.lessons[0].id);
    assert.equal(book1a.characters[0].char, '一');
    assert.ok(book1a.characters.every((c) => c.isXiezi === true));

    const missingBookRes = await fetch(`${baseUrl}/api/curriculum/books/9z`);
    assert.equal(missingBookRes.status, 404);

    const searchByHanzi = await fetch(
      `${baseUrl}/api/curriculum/search?q=${encodeURIComponent('山')}&scope=xiezi`
    );
    assert.equal(searchByHanzi.status, 200);
    const hanziResults = await searchByHanzi.json();
    assert.equal(hanziResults.results[0].char, '山');
    assert.ok(hanziResults.results[0].words.length > 0);

    const searchByPinyin = await fetch(`${baseUrl}/api/curriculum/search?q=shan&scope=all&limit=10`);
    assert.equal(searchByPinyin.status, 200);
    const pinyinResults = await searchByPinyin.json();
    assert.ok(pinyinResults.results.some((r) => r.char === '山'));

    // Multi-character paste search returns each matching existing character in order
    const multiCharSearch = await fetch(
      `${baseUrl}/api/curriculum/search?q=${encodeURIComponent('天地人')}&scope=all&limit=10`
    );
    assert.equal(multiCharSearch.status, 200);
    const multiResults = await multiCharSearch.json();
    assert.deepEqual(
      multiResults.results.slice(0, 3).map((r) => r.char),
      ['天', '地', '人']
    );
  });

  it('supports parent custom units CRUD via REST API and exposes them in curriculum books', async () => {
    // Initially no custom book in curriculum
    const beforeCustom = await fetch(`${baseUrl}/api/curriculum/books/custom`);
    assert.equal(beforeCustom.status, 404);

    // Reject empty title or invalid character
    const badTitle = await fetch(`${baseUrl}/api/custom-units`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(badTitle.status, 400);

    const badChar = await fetch(`${baseUrl}/api/custom-units`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test', characters: ['NOT_VALID'] }),
    });
    assert.equal(badChar.status, 400);

    // Create a custom unit
    const createRes = await fetch(`${baseUrl}/api/custom-units`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '易错字练习',
        description: '家长自选',
        characters: ['山', '水'],
      }),
    });
    assert.equal(createRes.status, 201);
    const { unit } = await createRes.json();
    assert.equal(unit.title, '易错字练习');
    assert.deepEqual(
      unit.characters.map((c) => c.char),
      ['山', '水']
    );

    // Add a character (including a shizi-only char if chosen) via POST /:id/characters
    const addCharRes = await fetch(`${baseUrl}/api/custom-units/${unit.id}/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ char: '木' }),
    });
    assert.equal(addCharRes.status, 201);
    const addedData = await addCharRes.json();
    assert.deepEqual(
      addedData.unit.characters.map((c) => c.char),
      ['山', '水', '木']
    );

    // Update title & reorder characters
    const patchRes = await fetch(`${baseUrl}/api/custom-units/${unit.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '易错字复习', characters: ['木', '山', '水'] }),
    });
    assert.equal(patchRes.status, 200);
    const patchedData = await patchRes.json();
    assert.equal(patchedData.unit.title, '易错字复习');
    assert.deepEqual(
      patchedData.unit.characters.map((c) => c.char),
      ['木', '山', '水']
    );

    // Verify custom book appears in curriculum list & book endpoint
    const booksRes = await fetch(`${baseUrl}/api/curriculum/books?scope=xiezi`);
    assert.equal(booksRes.status, 200);
    const booksData = await booksRes.json();
    assert.equal(booksData.books[0].id, 'custom');
    assert.equal(booksData.books[0].totalChars, 3);

    const customBookRes = await fetch(`${baseUrl}/api/curriculum/books/custom?scope=xiezi`);
    assert.equal(customBookRes.status, 200);
    const customBook = await customBookRes.json();
    assert.equal(customBook.lessons[0].title, '易错字复习');
    assert.deepEqual(
      customBook.characters.map((c) => c.char),
      ['木', '山', '水']
    );

    // Remove a single character
    const removeCharRes = await fetch(
      `${baseUrl}/api/custom-units/${unit.id}/characters/${encodeURIComponent('水')}`,
      { method: 'DELETE' }
    );
    assert.equal(removeCharRes.status, 200);
    const afterRemove = await removeCharRes.json();
    assert.deepEqual(
      afterRemove.unit.characters.map((c) => c.char),
      ['木', '山']
    );

    // Delete the custom unit
    const deleteRes = await fetch(`${baseUrl}/api/custom-units/${unit.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleteRes.status, 200);
    assert.deepEqual(await deleteRes.json(), { deleted: true });

    const afterDeleteCustom = await fetch(`${baseUrl}/api/curriculum/books/custom`);
    assert.equal(afterDeleteCustom.status, 404);
  });

  it('supports full profile and progress lifecycle via REST API', async () => {
    // Create profile
    const createRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Mia', avatar: '🐰' }),
    });
    assert.equal(createRes.status, 201);
    const { profile } = await createRes.json();
    assert.equal(profile.name, 'Mia');
    assert.equal(profile.avatar, '🐰');
    assert.equal(profile.activePackId, '1a');
    assert.equal(profile.activeChar, '一');

    // Update preferences with valid textbook volume ID
    const patchRes = await fetch(`${baseUrl}/api/profiles/${profile.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isMuted: true, activePackId: '1b', activeChar: '三' }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.profile.isMuted, true);
    assert.equal(patched.profile.activePackId, '1b');
    assert.equal(patched.profile.activeChar, '三');

    // Record attempt
    const attemptRes = await fetch(`${baseUrl}/api/profiles/${profile.id}/attempts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ char: '三', mode: 'memory', starsAwarded: 3, totalMistakes: 0 }),
    });
    assert.equal(attemptRes.status, 201);
    const attemptData = await attemptRes.json();
    assert.equal(attemptData.characterProgress.stars, 3);
    assert.equal(attemptData.stats.unlockedCount, 1);
    assert.equal(attemptData.stats.totalStars, 3);

    // Per-profile book progress reflects unlocked count
    const profileBooksRes = await fetch(
      `${baseUrl}/api/curriculum/books?profileId=${encodeURIComponent(profile.id)}&scope=xiezi`
    );
    assert.equal(profileBooksRes.status, 200);
    const profileBooks = await profileBooksRes.json();
    assert.equal(profileBooks.books[0].unlockedCount, 1);

    // Fetch progress
    const progressRes = await fetch(`${baseUrl}/api/profiles/${profile.id}/progress`);
    assert.equal(progressRes.status, 200);
    const progressData = await progressRes.json();
    assert.equal(progressData.progress['三'].stars, 3);
    assert.equal(progressData.recentSessions.length, 1);

    // Reset progress
    const resetRes = await fetch(`${baseUrl}/api/profiles/${profile.id}/progress`, {
      method: 'DELETE',
    });
    assert.equal(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.equal(resetData.stats.totalStars, 0);
    assert.equal(resetData.stats.totalPractices, 0);

    // Delete profile
    const deleteRes = await fetch(`${baseUrl}/api/profiles/${profile.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleteRes.status, 200);
    const deletedData = await deleteRes.json();
    assert.equal(deletedData.deleted, true);
  });

  it('rejects invalid inputs and unknown API endpoints cleanly', async () => {
    const badProfile = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    });
    assert.equal(badProfile.status, 400);

    const badPackPatch = await fetch(`${baseUrl}/api/profiles/${DEFAULT_PROFILE_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activePackId: 'not-a-book' }),
    });
    assert.equal(badPackPatch.status, 400);

    const badAttempt = await fetch(`${baseUrl}/api/profiles/${DEFAULT_PROFILE_ID}/attempts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ char: 'NOT_IN_CURRICULUM', mode: 'trace', starsAwarded: 2 }),
    });
    assert.equal(badAttempt.status, 400);

    const badJson = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(badJson.status, 400);

    const notFoundApi = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundApi.status, 404);
    const notFoundBody = await notFoundApi.json();
    assert.equal(notFoundBody.error, 'Not found');

    const lastProfileDelete = await fetch(`${baseUrl}/api/profiles/${DEFAULT_PROFILE_ID}`, {
      method: 'DELETE',
    });
    assert.equal(lastProfileDelete.status, 400);
  });

  it('serves built frontend assets, SPA fallback, HEAD requests, and 404 for missing assets', async () => {
    const headRes = await fetch(`${baseUrl}/`, { method: 'HEAD' });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('cache-control'), 'no-cache');

    const indexRes = await fetch(`${baseUrl}/`);
    assert.equal(indexRes.status, 200);
    assert.match(await indexRes.text(), /<body>OK<\/body>/);
    assert.equal(indexRes.headers.get('cache-control'), 'no-cache');

    const adminRes = await fetch(`${baseUrl}/admin`);
    assert.equal(adminRes.status, 200);
    assert.match(await adminRes.text(), /<body>OK<\/body>/);
    assert.equal(adminRes.headers.get('cache-control'), 'no-cache');

    const assetRes = await fetch(`${baseUrl}/assets/app.js`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get('cache-control') || '', /immutable/);

    const missingAssetRes = await fetch(`${baseUrl}/assets/missing.js`);
    assert.equal(missingAssetRes.status, 404);
  });
});
