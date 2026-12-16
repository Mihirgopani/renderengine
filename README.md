# Reel Render Engine

A high-performance, deterministic Node.js service that turns **scene-graph JSON** (with images and audio) into high-quality **1080x1920 MP4 reels** using [Remotion](https://www.remotion.dev/), Fastify, and BullMQ on Redis.

Built to replace hosted renderers (Shotstack, JSON2Video). The JSON is written by an LLM (such as Claude); this engine strictly **validates and renders**. It never executes arbitrary code.

---

## Features

- **Generic & Strict:** Driven by versioned Zod scene-graph schema with typed validation.
- **Complex Script Support:** Full shaping and rendering for **Gujarati**, **Hindi (Devanagari)**, and **English** with bundled fonts (`Noto Sans Gujarati`, `Noto Sans Devanagari`, `Poppins`, `Rozha One`).
- **Comprehensive Component Library:**
  - Core: `text`, `shape`, `image`, `cutoutPhoto` (with outline, glow, drop shadow, bottom edge fade), `chip`, `card`, `group`, `gradientBackground`, `video`, `audio`.
  - Festive & Decorative Effects: `fireworks`, `confetti`, `sparkles`, `mandala`, `diyaRow` (flickering flame), `lantern` (swinging kandil), `toran` (marigold garland), `flagWave`, `diagonalPanel`, `ribbon`, `particles`.
- **Purely Deterministic:** Particle effects and animations use seeded pseudo-random number generation (PRNG) and Remotion frame counters. The same JSON renders identical frames every time.
- **Security & SSRF Hardening:**
  - Strict HTTPS only; DNS lookup rejects loopback, link-local, private (RFC 1918), and cloud metadata IP ranges (`169.254.169.254`, `metadata.google.internal`).
  - Max file limits (Image 15MB, Audio 25MB, Font 5MB), 20s timeout, chunk limits, and magic-byte signature validation.
  - Image decompression bomb protection via `sharp`.
- **Audio Synchronization & Silence Detection:**
  - Automated pause detection (`silencedetect` at -30 dB) and timing alignment (`startFromAudioPause`).
- **Fast Previews & Pre-flight:**
  - Single-frame preview still rendered in under 2 seconds.
  - Pre-flight warnings for safe zone violations (top/bottom platform UI), text overflow, text collision, and low contrast.
- **Background Processing & Webhooks:**
  - BullMQ queue on Redis with progress tracking and HMAC-SHA256 signed callback webhooks.

---

## Repository Layout

```
reel-engine/
  package.json
  tsconfig.json
  Dockerfile
  docker-compose.yml          # api + worker + redis
  .env.example
  README.md
  LICENSING.md
  fonts/                      # Bundled TTF fonts
  src/
    schema/
      reel.ts                 # Zod schema, limits & TS types
      examples/               # Sample reel JSON specs & assets
    remotion/
      index.ts                # registerRoot
      Root.tsx                # Composition definition & metadata calculation
      Reel.tsx                # Scene layout & global audio/layers
      Scene.tsx               # Per-scene timeline & transitions
      Element.tsx             # Element dispatcher & coordinate positioning
      components/             # Text, Shape, CutoutPhoto, Chip, Card, Image, etc.
      effects/                # Fireworks, Confetti, Sparkles, Mandala, Diya, etc.
      animation/              # Easings, presets (scaleIn, pop, slideIn, typewriter)
      fonts.ts                # Remotion font registration
      coords.ts               # Percentage and pixel coordinate resolver
    server/
      app.ts                  # Fastify server
      routes/jobs.ts          # Job queue & status endpoints
      routes/preview.ts       # Preview, validation, fonts, components endpoints
      auth.ts                 # API key constant-time verification
      queue.ts                # BullMQ queue & state store
      worker.ts               # Background render pipeline
      render.ts               # Remotion bundler & media renderer
      assets.ts               # Asset download, SSRF, magic-bytes & cache
      ssrf.ts                 # IP & DNS security validation
      audio.ts                # Audio duration & silence pause detection
      preflight.ts            # Text fit, overlap & safe zone pre-flight
      storage.ts              # Local disk & S3 storage driver
      config.ts               # Configuration loader
    cli/
      render.ts               # CLI video renderer
      preview.ts              # CLI still preview generator
  test/
    schema.test.ts            # Zod validation & error formatting tests
    ssrf.test.ts              # SSRF & magic byte security tests
    render.test.ts            # Complex script rendering & determinism tests
    api.test.ts               # API endpoints & auth tests
```

---

## Documentation Guides

- 📘 **[Laravel Integration Guide](file:///Users/mihirgopani/Desktop/Git/Handover/coreProducts/render-engine/docs/LARAVEL_INTEGRATION.md)**: Full PHP service client, queue jobs, webhook controller with HMAC-SHA256 signature verification, and async workflow for Laravel.
- 🎨 **[Complete Component & Schema Reference](file:///Users/mihirgopani/Desktop/Git/Handover/coreProducts/render-engine/docs/COMPONENTS_REFERENCE.md)**: Complete catalogue of all 19 components (`text`, `shape`, `cutoutPhoto`, `chip`, `card`, `fireworks`, etc.), props, animations, coordinates, and full sample reel JSON.

---

## Postman Collection

A ready-to-import Postman Collection is included in the root of the repository:
- **File:** [`postman_collection.json`](file:///Users/mihirgopani/Desktop/Git/Handover/coreProducts/render-engine/postman_collection.json)
- **Import:** Open Postman -> click **Import** -> select `postman_collection.json`.
- **Pre-configured variables:**
  - `baseUrl`: `http://localhost:8085`
  - `apiKey`: `test-key-123`
  - `jobId`: (populate with the ID returned by `POST /v1/jobs` to poll `GET /v1/jobs/{{jobId}}`)

---

## Quick Start (Local CLI)

### 1. Install Dependencies
```bash
npm install
```

### 2. Render Reference Gujarati Labh Pancham Reel
```bash
npm run render -- src/schema/examples/labh-pancham-gu.json --out output.mp4
```

### 3. Generate Still Preview Frame
```bash
npm run preview -- src/schema/examples/labh-pancham-gu.json --frame 30 --out preview.png
```

### 4. Run Test Suite
```bash
npm test
```

---

## Running with Docker Compose

To start the API, background worker, and Redis queue together:

```bash
docker compose up --build
```

The API will be available at `http://localhost:8080`.

---

## HTTP API Reference

All `/v1/*` requests (except `/v1/health` and `/files/*`) require the `x-api-key` header.
Default development API key: `test-key-123`.

### 1. Submit Render Job
`POST /v1/jobs`

**Request:**
```bash
curl -X POST http://localhost:8080/v1/jobs \
  -H "x-api-key: test-key-123" \
  -H "Content-Type: application/json" \
  -d @src/schema/examples/labh-pancham-gu.json
```

**Response (202 Accepted):**
```json
{
  "jobId": "job_1794966523559_2d22a156",
  "status": "queued",
  "warnings": []
}
```

If validation fails, returns `422 Unprocessable Entity` with a detailed list of `{ path, message }` errors for the LLM to fix.

### 2. Poll Job Status
`GET /v1/jobs/:id`

**Response:**
```json
{
  "id": "job_1794966523559_2d22a156",
  "status": "done",
  "progress": 1.0,
  "warnings": [],
  "result": {
    "videoUrl": "http://localhost:8080/files/reels/job_1794966523559_2d22a156/video.mp4",
    "posterUrl": "http://localhost:8080/files/reels/job_1794966523559_2d22a156/poster.png",
    "durationSeconds": 3.5,
    "sizeBytes": 524288
  }
}
```

### 3. Single Frame Preview Still
`POST /v1/preview`

Returns an `image/png` binary within ~1.8 seconds.
```bash
curl -X POST http://localhost:8080/v1/preview \
  -H "x-api-key: test-key-123" \
  -H "Content-Type: application/json" \
  -d '{"frame": 30, "json": { ... }}' \
  --output preview.png
```

### 4. Validate Specification (No Render)
`POST /v1/validate`

```bash
curl -X POST http://localhost:8080/v1/validate \
  -H "x-api-key: test-key-123" \
  -H "Content-Type: application/json" \
  -d @src/schema/examples/labh-pancham-gu.json
```

**Response:**
```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

### 5. Registered Fonts
`GET /v1/fonts`

Returns supported fonts with weights, styles, and supported scripts.

### 6. Component Catalogue
`GET /v1/components`

Returns machine-readable descriptions, supported properties, and examples for prompt construction.

### 7. JSON Schema
`GET /v1/schema`

Returns the JSON Schema representing `ReelSpec` for LLM structured output / function calling.

### 8. Health Check
`GET /v1/health`

Returns service health, uptime, and active/queued job counts.

---

## Configuration (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port |
| `API_KEYS_HASHED` | `...` | Comma-separated SHA-256 hashes of valid API keys |
| `REDIS_URL` | `redis://127.0.0.1:6379` | BullMQ Redis connection URL |
| `WORKER_CONCURRENCY` | `1` | Simultaneous jobs processed per worker container |
| `RENDER_CONCURRENCY` | `2` | Remotion browser tab concurrency per render |
| `STORAGE_DRIVER` | `local` | `local` or `s3` |
| `STORAGE_DIR` | `./data` | Local directory for outputs |
| `PUBLIC_BASE_URL` | `http://localhost:8080` | Base URL prepended to result links |
| `MAX_JOB_SECONDS` | `300` | Job timeout |
| `RETENTION_DAYS` | `7` | Retention period for old rendered files |
| `WEBHOOK_SECRET` | `...` | Secret used to compute `x-signature` HMAC-SHA256 |

---

## Licensing Notice

Please see [LICENSING.md](file:///Users/mihirgopani/Desktop/Git/Handover/coreProducts/render-engine/LICENSING.md) for Remotion licensing requirements based on team size.
