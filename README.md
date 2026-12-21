<div align="center">

<img src="archivora-frontend/frontend/public/images/archivora-logo.png" alt="Archivora Logo" width="140" />

# Archivora

**An AI-Powered Personal Knowledge Platform to Save, Understand, and Search LinkedIn Content**

[![Archivora CI/CD Pipeline](https://github.com/AARAV-git/Archivora/actions/workflows/deploy.yml/badge.svg)](https://github.com/AARAV-git/Archivora/actions/workflows/deploy.yml)
[![Backend CI](https://github.com/AARAV-git/Archivora/actions/workflows/ci-backend.yml/badge.svg)](https://github.com/AARAV-git/Archivora/actions/workflows/ci-backend.yml)
[![Frontend CI](https://github.com/AARAV-git/Archivora/actions/workflows/ci-frontend.yml/badge.svg)](https://github.com/AARAV-git/Archivora/actions/workflows/ci-frontend.yml)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![AWS ECS](https://img.shields.io/badge/AWS-ECS_Fargate-FF9900?style=flat-square&logo=amazonaws&logoColor=white)
![Terraform](https://img.shields.io/badge/IaC-Terraform-7B42BC?style=flat-square&logo=terraform&logoColor=white)
![Gemini](https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=flat-square&logo=google&logoColor=white)

[Live App](https://dl4vof84g9htv.cloudfront.net) • [How It Works](#-how-it-works) • [Architecture](#-architecture) • [Quick Start](#-quick-start) • [API Overview](#-api-overview) • [CI/CD & AWS Deployment](#-cicd--aws-deployment)

</div>

---

LinkedIn is full of high-signal posts, technical diagrams, research summaries, and expert insights—but great posts quickly get buried in the feed. **Archivora** turns scattered LinkedIn posts, screenshots, and attachments into a private, self-organizing, and semantically searchable knowledge library.

---

## 🌐 Live Deployment

- **Frontend App (HTTPS)**: https://dl4vof84g9htv.cloudfront.net
- **API Health Check**: https://dl4vof84g9htv.cloudfront.net/api/v1/health

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **🔗 Multi-Modal Ingestion** | Submit LinkedIn post URLs (with optional fallback text) or upload screenshots and documents (`PDF`, `DOCX`, `PPTX`, images). |
| **🧠 AI Understanding & OCR** | Extracts text from posts, attached files, and screenshots using OCR and Google Gemini (`gemini-2.5-flash`). |
| **📝 Structured Summarization** | Automatically generates concise summaries, key takeaways, entities, and tags. |
| **🗂️ Self-Organizing Library** | Classifies posts into **Domains** and **Topics** with confidence scores and user review/override controls. |
| **🔍 Hybrid & Semantic Search** | Combines PostgreSQL full-text search with `pgvector` embeddings (`gemini-embedding-001`) via Reciprocal Rank Fusion (RRF)—search by exact words or meaning. |
| **♻️ Duplicate Detection** | Identifies identical or semantically similar posts so your knowledge stays consolidated. |
| **⚡ Live SSE Progress** | Streams real-time background job updates from Celery workers to the browser via Server-Sent Events. |
| **🔒 Private Cloud Storage** | Stores screenshots and documents in a private Amazon S3 bucket accessed via IAM Task Roles and short-lived presigned URLs. |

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
    User(["👤 User Browser<br/>HTTPS / SSE"]) --> CF["🛡️ Amazon CloudFront<br/>(HTTPS / TLS Edge)"]
    CF --> ALB["⚖️ Application Load Balancer<br/>(archivora-alb)"]

    subgraph VPC["☁️ AWS VPC (ap-south-1)"]
        direction LR
        subgraph Compute["⚙️ ECS Fargate (Private Subnets)"]
            direction TB
            Web["🖥️ Next.js Web<br/>(Standalone :3000)"]
            API["⚡ FastAPI API<br/>(Uvicorn :8000)"]
            Worker["🔄 Celery Worker<br/>(OCR · AI · Embed)"]
        end

        subgraph Data["🗄️ Managed Data & Private Storage"]
            direction TB
            DB[("🐘 Amazon RDS<br/>PostgreSQL 16 + pgvector")]
            Redis[("⚡ ElastiCache Redis<br/>Queue · Cache · SSE")]
            S3[("📦 Amazon S3<br/>Private Bucket (IAM Role)")]
        end
    end

    Gemini["✨ Google Gemini API<br/>(gemini-2.5-flash · embeddings)"]

    ALB -->|"/*"| Web
    ALB -->|"/api/*"| API
    API --> DB
    API --> Redis
    API --> S3
    Redis -->|"Jobs"| Worker
    Worker -->|"Signed URLs / Files"| S3
    Worker -->|"Summaries & Vectors"| DB
    Worker -->|"NAT Gateway"| Gemini

    classDef client fill:#0F172A,stroke:#38BDF8,stroke-width:2px,color:#F8FAFC
    classDef cdn fill:#3B0764,stroke:#C084FC,stroke-width:2px,color:#FAF5FF
    classDef edge fill:#1E293B,stroke:#F59E0B,stroke-width:2px,color:#FEF3C7
    classDef web fill:#111827,stroke:#60A5FA,stroke-width:2px,color:#EFF6FF
    classDef api fill:#064E3B,stroke:#10B981,stroke-width:2px,color:#ECFDF5
    classDef worker fill:#312E81,stroke:#818CF8,stroke-width:2px,color:#EEF2FF
    classDef db fill:#1E3A8A,stroke:#3B82F6,stroke-width:2px,color:#DBEAFE
    classDef redis fill:#7F1D1D,stroke:#F87171,stroke-width:2px,color:#FEE2E2
    classDef s3 fill:#78350F,stroke:#FBBF24,stroke-width:2px,color:#FEF3C7
    classDef ai fill:#4C1D95,stroke:#A78BFA,stroke-width:2px,color:#F5F3FF

    class User client
    class CF cdn
    class ALB edge
    class Web web
    class API api
    class Worker worker
    class DB db
    class Redis redis
    class S3 s3
    class Gemini ai
```

### Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, `standalone`), TypeScript, Tailwind CSS, TanStack Query, Zustand, Axios |
| **Backend API** | FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| **Background Jobs** | Celery + Amazon ElastiCache Redis (broker, cache, SSE pub/sub, rate limiting) |
| **Database** | Amazon RDS for PostgreSQL 16 + `pgvector` + `pg_trgm` |
| **AI / Embeddings** | Google Gemini (`gemini-2.5-flash`, `gemini-embedding-001`) |
| **Object Storage** | Amazon S3 (private bucket, IAM task role, presigned URLs) |
| **Infrastructure & CI/CD** | AWS CloudFront (HTTPS), ECS Fargate, ALB, ECR (immutable tags), Secrets Manager, Terraform, GitHub Actions |

---

## 📁 Repository Structure

<details>
<summary><strong>Click to expand folder tree</strong></summary>

```text
Archivora/
├── .github/workflows/
│   ├── deploy.yml              # 6-stage sequential CI/CD pipeline (Test -> Build -> Migrate -> Deploy)
│   ├── ci-backend.yml          # Path-scoped backend CI (pytest + Docker build)
│   └── ci-frontend.yml         # Path-scoped frontend CI (lint + typecheck + test + Docker build)
├── deployment/aws/
│   ├── terraform/              # VPC, NAT, S3 Gateway Endpoint, ECR, S3, RDS, ElastiCache, ECS, ALB, CloudFront
│   ├── task-definitions/       # ECS Fargate task definitions (api, worker, web, migrate)
│   ├── pipelines/              # AWS CodeBuild PR check spec
│   └── scripts/                # run-migration.sh (one-off ECS Alembic migration runner)
├── archivora-backend/
│   └── backend/
│       ├── app/
│       │   ├── api/v1/         # FastAPI routers (auth, ingestions, content, jobs, repository, search, files, settings)
│       │   ├── core/           # Security, rate limiting, logging, middleware, exceptions
│       │   ├── db/             # SQLAlchemy session & base
│       │   ├── integrations/   # Gemini, S3, Redis clients
│       │   ├── models/         # ORM models
│       │   ├── repositories/   # Database access layer
│       │   ├── schemas/        # Pydantic request/response schemas
│       │   ├── services/       # Ingestion, extraction, intelligence, search, repository logic
│       │   └── tasks/          # Celery app, orchestrator, pipeline tasks & callbacks
│       ├── alembic/            # Database migrations
│       ├── scripts/            # Domain seeding, admin creation, storage reconciliation
│       ├── tests/              # Unit, integration, and API tests
│       ├── Dockerfile
│       └── docker-compose.yml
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
        ├── Dockerfile
        └── tests/              # Vitest component tests & Playwright E2E specs
```

</details>

---

## 🚀 Quick Start (Local Development)

### 1. Backend (Docker Compose)

Starts PostgreSQL (`pgvector`), Redis, MinIO (local S3 stand-in), FastAPI, and the Celery worker:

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
- **Health Check**: `http://localhost:8000/api/v1/health`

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

All application endpoints are mounted under `/api/v1` (with `/health` and `/api/v1/health` for ALB health checks):

| Group | Endpoints | Purpose |
| :--- | :--- | :--- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | JWT authentication & session management |
| **Ingestion** | `POST /ingestions/link`, `POST /ingestions/screenshots` | Submit LinkedIn URLs or screenshots |
| **Content** | `GET /content`, `GET/PATCH/DELETE /content/{id}`, `POST /content/{id}/reprocess`, `POST /content/{id}/attachments` | Manage saved posts, classifications & attachments |
| **Jobs & SSE** | `GET /jobs`, `GET /jobs/{id}`, `POST /jobs/{id}/retry`, `GET /jobs/{id}/events` | Job tracking & live SSE progress |
| **Repository** | `GET /repository/tree`, `GET/POST /repository/domains`, `GET/POST /repository/domains/{id}/topics` | Domain & topic library hierarchy |
| **Search** | `GET /search?q=...&mode=hybrid\|keyword\|semantic` | Hybrid keyword + `pgvector` semantic search |
| **Files** | `GET /files/{id}/link`, `GET /files/{id}/download` | Short-lived presigned URLs for S3 files |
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

## 🔄 CI/CD & AWS Deployment

Every push to `main` runs the sequential 6-stage pipeline in [.github/workflows/deploy.yml](.github/workflows/deploy.yml):

```text
Test Backend ──► Test Frontend ──► Build & Push Backend ──► Build & Push Frontend ──► Migrate Database ──► Deploy
```

<details>
<summary><strong>Required GitHub Secrets & Variables</strong></summary>

| Type | Name | Purpose |
| :--- | :--- | :--- |
| Secret | `AWS_ACCESS_KEY_ID` | IAM deployer access key ID |
| Secret | `AWS_SECRET_ACCESS_KEY` | IAM deployer secret access key |
| Secret | `ECS_NETCONF` | Private subnet IDs + security group for ECS Fargate migration task |
| Variable | `AWS_REGION` | AWS region (`ap-south-1`) |
| Variable | `NEXT_PUBLIC_API_URL` | API base path (`/api/v1`) |

</details>

---

<div align="center">
<sub>Built with FastAPI, Next.js, AWS ECS Fargate, RDS PostgreSQL (pgvector), Amazon S3, and Google Gemini.</sub>
</div>
