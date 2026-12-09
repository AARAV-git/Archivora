<div align="center">

<img src="archivora-frontend/frontend/public/images/archivora-logo.png" alt="Archivora Logo" width="140" />

# Archivora

**An AI-Powered Personal Knowledge Platform to Save, Understand, and Search LinkedIn Content**

[![Frontend CI](https://github.com/AARAV-git/Archivora/actions/workflows/ci-frontend.yml/badge.svg)](https://github.com/AARAV-git/Archivora/actions/workflows/ci-frontend.yml)
[![Backend CI](https://github.com/AARAV-git/Archivora/actions/workflows/ci-backend.yml/badge.svg)](https://github.com/AARAV-git/Archivora/actions/workflows/ci-backend.yml)
[![Deploy](https://github.com/AARAV-git/Archivora/actions/workflows/deploy.yml/badge.svg)](https://github.com/AARAV-git/Archivora/actions/workflows/deploy.yml)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Celery](https://img.shields.io/badge/Celery-Redis-37814A?style=flat-square&logo=celery&logoColor=white)
![Gemini](https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=flat-square&logo=google&logoColor=white)

[How It Works](#-how-it-works) • [Architecture](#-architecture) • [Quick Start](#-quick-start) • [API Overview](#-api-overview) • [CI/CD & Deployment](#-cicd--deployment)

</div>

---

LinkedIn is full of high-signal posts, technical diagrams, research summaries, and expert insights—but great posts quickly get buried in the feed. **Archivora** turns scattered LinkedIn posts, screenshots, and attachments into a private, self-organizing, and semantically searchable knowledge library.

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **🔗 Multi-Modal Ingestion** | Submit LinkedIn post URLs (with optional fallback text) or upload screenshots and documents (`PDF`, `DOCX`, `PPTX`, images). |
| **🧠 AI Understanding & OCR** | Extracts text from posts, attached files, and screenshots using OCR and Google Gemini. |
| **📝 Structured Summarization** | Automatically generates concise summaries, key takeaways, entities, and tags. |
| **🗂️ Self-Organizing Library** | Classifies posts into **Domains** and **Topics** with confidence scores and user review/override controls. |
| **🔍 Hybrid & Semantic Search** | Combines PostgreSQL full-text search with `pgvector` embeddings via Reciprocal Rank Fusion (RRF)—search by exact words or meaning. |
| **♻️ Duplicate Detection** | Identifies identical or semantically similar posts so your knowledge stays consolidated. |
| **⚡ Live SSE Progress** | Streams real-time background job updates from Celery workers to the browser via Server-Sent Events. |
| **🔒 Private Cloud Storage** | Stores screenshots and documents in private Cloudflare R2 buckets accessed only via short-lived signed URLs. |

---

## 🔄 How It Works

```text
1. Submit   ──► Paste a LinkedIn URL or upload a screenshot / attachment
2. Extract  ──► Pull post text, run OCR on images, and parse attached PDFs/slides
3. Analyze  ──► Google Gemini summarizes key points, extracts tags, and classifies Domain/Topic
4. Embed    ──► Generate 768-dim vector embeddings in PostgreSQL (pgvector)
5. Search   ──► Retrieve by keyword, semantic meaning, or browse the Domain/Topic library
```

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>(Next.js on Vercel)"] -->|HTTPS + JWT + SSE| API["FastAPI Backend<br/>(Render Web Service)"]
    API --> DB[("Neon PostgreSQL<br/>+ pgvector")]
    API --> Redis[("Render Key Value<br/>Redis")]
    API --> R2[("Cloudflare R2<br/>Private Bucket")]
    Redis --> Worker["Celery Workers<br/>(Render Background Worker)"]
    Worker --> Gemini["Google Gemini API<br/>(Analysis & Embeddings)"]
    Worker --> DB
    Worker --> R2
```

### Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), TypeScript, Tailwind CSS, TanStack Query, Zustand, Axios |
| **Backend API** | FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| **Background Jobs** | Celery + Redis (broker, cache, SSE pub/sub, rate limiting) |
| **Database** | Neon PostgreSQL + `pgvector` + `pg_trgm` |
| **AI / Embeddings** | Google Gemini (`gemini-2.5-flash`, `gemini-embedding-001`) |
| **Object Storage** | Cloudflare R2 (S3-compatible, private signed URLs) |
| **Hosting** | Vercel (Frontend), Render (API, Worker, Beat, Key Value) |
| **CI/CD** | GitHub Actions |

---

## 📁 Repository Structure

<details>
<summary><strong>Click to expand folder tree</strong></summary>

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

</details>

---

## 🚀 Quick Start

### 1. Backend (Docker Compose)

Starts PostgreSQL (`pgvector`), Redis, MinIO (local S3/R2 stand-in), FastAPI, and the Celery worker:

```bash
cd archivora-backend/backend
cp .env.example .env
docker compose up --build
```

Seed the initial domains and topics in a new terminal:

```bash
docker compose exec api python -m scripts.seed_domains
```

- **API Base**: `http://localhost:8000/api/v1`
- **Interactive Docs**: `http://localhost:8000/docs`
- **Health Check**: `http://localhost:8000/health`

### 2. Frontend (Next.js)

```bash
cd archivora-frontend/frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 🔌 API Overview

All application endpoints are mounted under `/api/v1` (with `/health` and `/ready` at the root):

| Group | Endpoints | Purpose |
| :--- | :--- | :--- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | JWT authentication & session management |
| **Ingestion** | `POST /ingestions/link`, `POST /ingestions/screenshots` | Submit LinkedIn URLs or screenshots |
| **Content** | `GET /content`, `GET/PATCH/DELETE /content/{id}`, `POST /content/{id}/reprocess`, `POST /content/{id}/attachments` | Manage saved posts, classifications & attachments |
| **Jobs & SSE** | `GET /jobs`, `GET /jobs/{id}`, `POST /jobs/{id}/retry`, `GET /jobs/{id}/events` | Job tracking & live SSE progress |
| **Repository** | `GET /repository/tree`, `GET/POST /repository/domains`, `GET/POST /repository/domains/{id}/topics` | Domain & topic library hierarchy |
| **Search** | `GET /search?q=...&mode=hybrid\|keyword\|semantic` | Hybrid keyword + `pgvector` semantic search |
| **Files** | `GET /files/{id}/link`, `GET /files/{id}/download` | Short-lived signed URLs for R2 files |
| **Settings** | `GET/PATCH /settings/profile`, `POST /settings/password`, `GET /settings/usage`, `DELETE /settings/account` | Profile, preferences & usage quotas |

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

GitHub Actions workflows in `.github/workflows/` automate testing and production releases:

- **[ci-backend.yml](.github/workflows/ci-backend.yml)**: Runs on PRs/pushes to `archivora-backend/**` with `pgvector/pgvector:pg16` + `redis:7-alpine`, verifies `alembic upgrade head`, runs `pytest -q`, and builds the Docker image.
- **[ci-frontend.yml](.github/workflows/ci-frontend.yml)**: Runs on PRs/pushes to `archivora-frontend/**`, executing `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
- **[deploy.yml](.github/workflows/deploy.yml)**: On push to `main`, triggers Render deploy hooks, polls `/health`, and deploys the Next.js frontend to Vercel.

<details>
<summary><strong>Required GitHub Repository Secrets for Automated Deployment</strong></summary>

| Secret | Target | Purpose |
| :--- | :--- | :--- |
| `RENDER_API_DEPLOY_HOOK_URL` | Render | Trigger API Web Service deploy |
| `RENDER_WORKER_DEPLOY_HOOK_URL` | Render | Trigger Celery Worker deploy |
| `RENDER_BEAT_DEPLOY_HOOK_URL` | Render | Optional: Trigger Celery Beat deploy |
| `BACKEND_HEALTH_URL` | Render | Health check URL (e.g. `https://archivora-api.onrender.com/health`) |
| `VERCEL_TOKEN` | Vercel | Vercel API token |
| `VERCEL_ORG_ID` | Vercel | Vercel organization/user ID |
| `VERCEL_PROJECT_ID` | Vercel | Vercel project ID |

</details>

---

<div align="center">
<sub>Built with FastAPI, Next.js, Neon PostgreSQL (pgvector), Cloudflare R2, and Google Gemini.</sub>
</div>
