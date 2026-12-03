import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const rawDir = process.env.RAW_CURRICULUM_DIR || '/tmp/opencode/raw-curriculum';
const hanziDataDir = path.join(rootDir, 'node_modules', 'hanzi-writer-data');
const outPath = path.join(rootDir, 'server', 'seed', 'curriculum.json');

const volumes = JSON.parse(fs.readFileSync(path.join(rawDir, 'volumes.json'), 'utf8'));
const charsMap = JSON.parse(fs.readFileSync(path.join(rawDir, 'chars.json'), 'utf8'));
const textbooks = JSON.parse(fs.readFileSync(path.join(rawDir, 'textbooks.json'), 'utf8'));

// Index example sentences by character from textbooks.json
const sentenceByChar = new Map();
for (const book of textbooks.books || []) {
  for (const entry of book.chars || []) {
    if (entry.text && entry.sentence && !sentenceByChar.has(entry.text)) {
      sentenceByChar.set(entry.text, entry.sentence);
    }
  }
}

const books = [];
const units = [];
const lessons = [];
const lessonCharacters = [];
const lessonToBook = new Map();

let unitOrder = 0;
let lessonOrder = 0;

for (let bIdx = 0; bIdx < volumes.length; bIdx += 1) {
  const vol = volumes[bIdx];
  books.push({
    id: vol.id,
    name: vol.name,
    short: vol.short,
    grade: vol.grade,
    term: vol.term,
    sortOrder: bIdx,
  });

  const lessonUnitMap = new Map();
  for (const unit of vol.units || []) {
    const unitId = `${vol.id}-u${unit.no}`;
    units.push({
      id: unitId,
      bookId: vol.id,
      unitNo: unit.no,
      title: unit.title,
      theme: unit.theme,
      sortOrder: unitOrder++,
    });
    for (const lid of unit.lessons || []) {
      lessonUnitMap.set(lid, unitId);
    }
  }

  for (const lessonId of vol.order || []) {
    const lesson = vol.lessons?.[lessonId];
    if (!lesson) continue;
    lessonToBook.set(lessonId, vol.id);

    const xieziList = Array.isArray(lesson.xiezi) ? lesson.xiezi : [];
    const shiziList = Array.isArray(lesson.shizi) ? lesson.shizi : [];
    if (xieziList.length === 0 && shiziList.length === 0) {
      continue;
    }

    lessons.push({
      id: lesson.id,
      bookId: vol.id,
      unitId: lessonUnitMap.get(lesson.id) || `${vol.id}-u${lesson.unit}`,
      kind: lesson.kind,
      lessonNo: lesson.num,
      title: lesson.title,
      hasXiezi: xieziList.length > 0,
      hasShizi: shiziList.length > 0,
      sortOrder: lessonOrder++,
    });

    xieziList.forEach((char, idx) => {
      lessonCharacters.push({
        lessonId: lesson.id,
        bookId: vol.id,
        char,
        listType: 'xiezi',
        sortOrder: idx,
      });
    });

    shiziList.forEach((char, idx) => {
      lessonCharacters.push({
        lessonId: lesson.id,
        bookId: vol.id,
        char,
        listType: 'shizi',
        sortOrder: idx,
      });
    });
  }
}

const xieziSet = new Set(
  lessonCharacters.filter((lc) => lc.listType === 'xiezi').map((lc) => lc.char)
);
const shiziSet = new Set(
  lessonCharacters.filter((lc) => lc.listType === 'shizi').map((lc) => lc.char)
);

const allCharKeys = new Set([
  ...Object.keys(charsMap),
  ...lessonCharacters.map((lc) => lc.char),
]);

const characters = [];
const missingStrokeData = [];

for (const char of allCharKeys) {
  const strokeFile = path.join(hanziDataDir, `${char}.json`);
  if (!fs.existsSync(strokeFile)) {
    missingStrokeData.push(char);
    continue;
  }
  const strokeJson = JSON.parse(fs.readFileSync(strokeFile, 'utf8'));
  const strokeCount = Array.isArray(strokeJson.strokes) ? strokeJson.strokes.length : 0;

  const meta = charsMap[char] || {};
  const firstLessonId = meta.first || meta.write || null;
  const writeLessonId = meta.write || null;

  characters.push({
    char,
    pinyin: meta.py || '',
    readings: Array.isArray(meta.readings) ? meta.readings : [],
    words: Array.isArray(meta.words) ? meta.words : [],
    sentence: sentenceByChar.get(char) || '',
    strokeCount,
    firstBookId: meta.book || (firstLessonId ? lessonToBook.get(firstLessonId) : null) || '1a',
    firstLessonId,
    writeBookId: writeLessonId ? lessonToBook.get(writeLessonId) || null : null,
    writeLessonId,
    isXiezi: xieziSet.has(char),
    isShizi: shiziSet.has(char),
  });
}

if (missingStrokeData.length > 0) {
  console.warn('Characters missing hanzi-writer-data:', missingStrokeData);
}

const output = {
  meta: {
    source: '统编版（部编版）小学语文 1–6 年级',
    booksCount: books.length,
    unitsCount: units.length,
    lessonsCount: lessons.length,
    charactersCount: characters.length,
    xieziCount: characters.filter((c) => c.isXiezi).length,
    shiziCount: characters.filter((c) => c.isShizi).length,
  },
  books,
  units,
  lessons,
  characters,
  lessonCharacters,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(output));

console.log('Generated curriculum seed:', output.meta);
console.log('Output size:', (fs.statSync(outPath).size / 1024).toFixed(1), 'KB');
