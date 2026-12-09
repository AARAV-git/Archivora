# Archivora

> **An AI-Powered Personal Knowledge Platform to Save, Understand, and Search LinkedIn Content**

Archivora turns scattered LinkedIn posts, screenshots, and attached documents into a structured, private, and semantically searchable knowledge library.

---

## ✨ Key Capabilities

- **Multi-Modal Ingestion**: Submit LinkedIn post URLs (with optional fallback text) or upload screenshots and document attachments (`PDF`, `DOCX`, `PPTX`, images).
- **AI Understanding & Extraction**: Extracts text from posts, attached documents, and screenshots via OCR + Google Gemini.
- **Structured Summarization**: Generates concise summaries, key takeaways, entities, and tags automatically.
- **Self-Organizing Repository**: Classifies each post into **Domains** and **Topics** with confidence scoring and optional user review/override.
- **Hybrid & Semantic Search**: Combines PostgreSQL full-text search with `pgvector` embeddings using Reciprocal Rank Fusion (RRF) so you can search by keyword or meaning.
- **Duplicate Detection**: Detects identical or semantically similar posts to keep your library clean.
- **Live Processing Progress**: Streams real-time background pipeline updates from Celery workers to the UI over Server-Sent Events (SSE).
- **Private & Secure Storage**: Stores media and attachments in private Cloudflare R2 buckets accessed only through short-lived signed URLs.

---

## 🏗️ Architecture

```text
Browser (Next.js on Vercel)
   │
   │  HTTPS + JWT + SSE
   ▼
Backend API (FastAPI on Render)
   ├──► PostgreSQL + pgvector (Neon)
   ├──► Redis (Render Key Value: Celery broker, SSE pub/sub, rate limits)
   ├──► Cloudflare R2 (Private object storage)
   └──► Celery Workers
           ├──► Text & OCR Extraction (pypdf, python-docx, python-pptx, Pillow)
           ├──► Google Gemini (Analysis, classification, embeddings)
           └──► Neon PostgreSQL + Cloudflare R2
```

### Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, TanStack Query, Zustand, Axios |
| **Backend API** | FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| **Background Jobs** | Celery + Redis |
| **Database** | Neon PostgreSQL + `pgvector` + `pg_trgm` |
| **AI / Embeddings** | Google Gemini (`gemini-2.5-flash`, `gemini-embedding-001`) |
| **Object Storage** | Cloudflare R2 (S3-compatible) |
| **Hosting** | Vercel (Frontend), Render (API, Worker, Beat, Key Value) |
| **CI/CD** | GitHub Actions |

---

## 📁 Repository Structure

```text
Archivora/
├── .github/workflows/          # CI/CD pipelines (Backend CI, Frontend CI, Deploy)
├── archivora-backend/
│   ├── backend/
│   │   ├── app/
│   │   │   ├── api/v1/         # FastAPI routers (auth, ingestions, content, jobs, repository, search, files, settings)
│   │   │   ├── core/           # Security, rate limiting, logging, middleware, exceptions
│   │   │   ├── db/             # SQLAlchemy session & base
│   │   │   ├── integrations/   # Gemini, Cloudflare R2, Redis clients
│   │   │   ├── models/         # ORM models
│   │   │   ├── repositories/   # Database access layer
│   │   │   ├── schemas/        # Pydantic request/response schemas
│   │   │   ├── services/       # Ingestion, extraction, intelligence, search, repository logic
│   │   │   └── tasks/          # Celery app, orchestrator, pipeline tasks & callbacks
│   │   ├── alembic/            # Database migrations
│   │   ├── scripts/            # Domain seeding, admin creation, storage reconciliation
│   │   ├── tests/              # Unit, integration, and API tests
│   │   ├── Dockerfile
│   │   └── docker-compose.yml
│   └── deployment/render/      # Render Blueprint (render.yaml)
└── archivora-frontend/
    └── frontend/
        ├── public/             # Static assets & icons
        ├── src/
        │   ├── app/            # Next.js App Router pages
        │   ├── components/     # Feature UI components
        │   ├── lib/            # API clients, React hooks, validators, utils
        │   ├── stores/         # Zustand stores (auth, ui, submission, processing)
        │   ├── styles/         # Global Tailwind styles
        │   └── types/          # TypeScript domain & API types
        └── tests/              # Vitest component tests & Playwright E2E specs
```

---

## 🚀 Local Development

### 1. Backend (Docker Compose)

```bash
cd archivora-backend/backend
cp .env.example .env
docker compose up --build
```

Run initial domain seeding in another terminal:

```bash
docker compose exec api python -m scripts.seed_domains
```

The API will be available at `http://localhost:8000` (Swagger docs at `http://localhost:8000/docs`).

### 2. Frontend (Next.js)

```bash
cd archivora-frontend/frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 🧪 Running Tests & Checks

### Frontend

```bash
cd archivora-frontend/frontend
npm run lint
npm run typecheck
npm test
npm run build
```

### Backend

Requires PostgreSQL (with `pgvector`) and Redis running:

```bash
cd archivora-backend/backend
pip install -r requirements-dev.txt
alembic upgrade head
pytest -q
```

---

## 🔄 CI/CD & Deployment

GitHub Actions workflows are configured in `.github/workflows/`:

- **`ci-backend.yml`**: Spins up `pgvector/pgvector:pg16` and `redis:7-alpine`, runs `alembic upgrade head`, executes `pytest -q`, and verifies the Docker image build.
- **`ci-frontend.yml`**: Runs ESLint, TypeScript type checking, Vitest unit tests, and `next build`.
- **`deploy.yml`**: On push to `main`, triggers Render deploy hooks for the API/Worker/Beat services, polls `/health`, and deploys the Next.js frontend to Vercel.

### Required GitHub Repository Secrets (for `deploy.yml`)

| Secret | Target | Purpose |
| :--- | :--- | :--- |
| `RENDER_API_DEPLOY_HOOK_URL` | Render | Trigger API Web Service deploy |
| `RENDER_WORKER_DEPLOY_HOOK_URL` | Render | Trigger Celery Worker deploy |
| `RENDER_BEAT_DEPLOY_HOOK_URL` | Render | Optional: Trigger Celery Beat deploy |
| `BACKEND_HEALTH_URL` | Render | Health check URL (e.g. `https://archivora-api.onrender.com/health`) |
| `VERCEL_TOKEN` | Vercel | Vercel API token |
| `VERCEL_ORG_ID` | Vercel | Vercel organization/user ID |
| `VERCEL_PROJECT_ID` | Vercel | Vercel project ID |

---

## 📄 License

Private repository — all rights reserved.
