# Panda Strokes 🐼

A playful Vite + React + Tailwind CSS app that helps young children learn Chinese character stroke order.

## Local Development

```bash
npm install
npm run dev
```

## Self-Hosting with Docker

### Using Docker Compose (recommended)

```bash
docker compose up -d --build
```

The app will be available at `http://localhost:8080`. To use a different host port:

```bash
PORT=3000 docker compose up -d --build
```

### Using Docker CLI directly

```bash
docker build -t panda-strokes .
docker run -d --name panda-strokes -p 8080:80 --restart unless-stopped panda-strokes
```

### Health Check

Nginx serves a lightweight health endpoint at `/healthz` (returning HTTP `200 ok`), wired into the container `HEALTHCHECK`.

> **Note:** Stroke order data is fetched in the browser from jsDelivr (`hanzi-writer-data`), and fonts load from Google Fonts, so client browsers need internet access unless proxied/cached.
