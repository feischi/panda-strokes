# Panda Strokes 🐼

A playful Vite + React + Tailwind CSS app with an Express + SQLite backend that helps young children learn Chinese character stroke order across the full **统编版（部编版）小学语文 1–6 年级** curriculum (12 semester volumes, 2,486 `写字表` writing characters and 2,999 `全部识字` characters with an instant scope toggle).

## Features

- **Full Primary School Curriculum (Grades 1A–6B):** Opens straight into Grade 1A (`一上`) with unit/lesson navigation, cross-grade character/pinyin/word search, and a toggle between **写字表 (2,486)** and **全部识字 (2,999)**.
- **Chinese-Focused Metadata:** Pinyin, multi-pronunciation readings (`多音字`), stroke counts, clickable example words (`组词`), and example sentences (`例句`) with speech playback.
- **100% Local Stroke Data:** Hanzi stroke order JSON files are bundled via `hanzi-writer-data` and served locally from `/strokes/:filename` — no external CDN dependency for stroke animations.
- **Multi-Profile SQLite Persistence:** Learner profiles, star progress, unlocked character stickers, practice session history, and parent-created custom units stored in SQLite.
- **Internal Parent Admin Page (`/admin`):** Visit `/admin` directly (no login required, intentionally unlinked from the homepage) to create, edit, reorder, and delete persisted custom units by searching existing characters in the curriculum.

## Local Development

```bash
npm install
npm run dev
```

`npm run dev` starts both the SQLite-backed API server (port `3001`) and the Vite dev server (default `http://localhost:5173`, proxying `/api`, `/healthz`, and `/strokes` to the backend).

To run tests or build and start in production mode:

```bash
npm test
npm run build
npm start
```

The SQLite database defaults to `./data/panda-strokes.db` (override with `DATABASE_PATH`).

## Self-Hosting with Docker

### Using Docker Compose (recommended)

```bash
docker compose up -d --build
```

The app will be available at `http://localhost:3000` with SQLite data persisted in the `panda-strokes-data` Docker volume. To use a different host port:

```bash
PORT=8080 docker compose up -d --build
```

### Using Docker CLI directly

```bash
docker build -t panda-strokes .
docker run -d --name panda-strokes -p 3000:3000 -v panda-strokes-data:/app/data --restart unless-stopped panda-strokes
```

### Health Check & API

The Node.js server exposes:
- `GET /healthz` — verifies SQLite database connectivity (`200 {"status":"ok","database":"ok"}`), wired into the container `HEALTHCHECK`.
- `GET /strokes/:filename` — serves local `hanzi-writer-data` stroke order JSON files with long-lived immutable caching.
- `GET /api/curriculum`, `GET /api/curriculum/books` — all 12 textbook volumes with per-profile progress stats (`?profileId=...&scope=xiezi|all`).
- `GET /api/curriculum/books/:bookId` — units, lessons, and character metadata for a single textbook volume (`?scope=xiezi|all`).
- `GET /api/curriculum/search` — search characters across all grades by hanzi, pinyin, or example words (`?q=...&scope=xiezi|all&limit=30`).
- `GET /api/custom-units`, `POST /api/custom-units`, `PATCH /api/custom-units/:id`, `DELETE /api/custom-units/:id`, `POST /api/custom-units/:id/characters`, `DELETE /api/custom-units/:id/characters/:char` — manage persisted parent custom units.
- `GET /api/profiles`, `POST /api/profiles`, `PATCH /api/profiles/:id`, `DELETE /api/profiles/:id` — learner profile management and preferences.
- `GET /api/profiles/:id/progress`, `POST /api/profiles/:id/attempts`, `POST /api/profiles/:id/progress/import`, `DELETE /api/profiles/:id/progress` — character stars, unlocked stickers, and practice attempt history.

> **Note:** Stroke order data is served locally from the container (`hanzi-writer-data`). Only optional Google Fonts (`Fredoka` and `Noto Sans SC`) fall back to system fonts when completely offline.
