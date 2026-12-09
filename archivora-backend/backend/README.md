# Archivora backend

FastAPI + Celery + Neon PostgreSQL (pgvector) + Cloudflare R2 + Google Gemini.
Turns saved LinkedIn posts (a link or a screenshot) into an organised, searchable library.

## Quick start (local)
```bash
cp .env.example .env                      # AI_PROVIDER=fake works with no API key
docker compose up --build                 # Postgres+pgvector, Redis, MinIO (R2 stand-in), API, worker
python -m scripts.smoke_test --base http://localhost:8000     # end-to-end check, prints live progress
open http://localhost:8000/docs           # interactive API docs (disabled in production)
```
Without Docker: Postgres 16 + pgvector, Redis, then
`pip install -r requirements-dev.txt && alembic upgrade head && python -m scripts.seed_domains`,
`uvicorn app.main:app --reload` and `celery -A app.tasks.celery_app.celery_app worker -Q archivora -l INFO`.

## How a post flows
```
POST /ingestions/link | /ingestions/screenshots   -> 202 {job_id, content_id, events_url}
   queue (Celery/Redis): fetch -> extract/OCR -> analyse (Gemini) -> embed -> finalize
GET  /jobs/{id}/events   (SSE live progress, resumable with Last-Event-ID)   GET /jobs/{id} (authoritative status)
GET  /content, /content/{id}, /repository/tree, /search?q=...&mode=hybrid|keyword|semantic
```
Final statuses: `completed`, `partially_completed` (saved + keyword searchable, an AI step failed; `POST /jobs/{id}/retry`
re-runs only the failed step), `review_required` (low-confidence category, unreadable screenshot, or LinkedIn refused the
text -> `POST /content/{id}/provide-text`), `failed`.

## Design decisions worth knowing
* **Table name**: the main table is `posts` (blueprint); the module is `models/content.py`, class `Post`, API path `/content`.
* **PostgreSQL is the source of truth** for job state. Redis only wakes SSE streams; a dropped stream loses nothing
  (events are stored in `processing_events` and replayed from `Last-Event-ID`).
* **Neon + R2 consistency**: storage rows are written as `uploading`, then `available`; `scripts/reconcile_storage.py`
  (also a nightly Celery beat task) repairs crashes between the two systems.
* **Neon URLs**: `DATABASE_URL` = pooled (API/worker), `DATABASE_URL_DIRECT` = unpooled (Alembic).
* **Browsers & SSE**: `EventSource` cannot send headers, so `POST /jobs/{id}/events-ticket` returns a 60-second, single-job
  ticket for `?ticket=`. Bearer headers also work (fetch-based SSE).
* **LinkedIn**: only public, unauthenticated page data is read, from `linkedin.com` over https (SSRF-checked, no auth-wall
  bypass). When LinkedIn refuses (common), the user pastes the text (`provide-text`) and processing resumes.
* **Search**: keyword = Postgres FTS (weighted title > summary/tags > body); semantic = pgvector HNSW cosine on chunk
  embeddings; hybrid = Reciprocal Rank Fusion. Snippets are HTML-escaped and contain only `<mark>` tags.
* **Duplicates** never block saving: exact URL / image hash -> 409 with the existing id; same wording or near-identical
  embedding -> flagged via `duplicate_of_id` + `duplicate_score`.
* **Multi-tenancy**: every query filters by `user_id`; other users' resources return 404 (never 403).
* **Not built (per the blueprint)**: Phase 3 "Universal Screenshot Memory" tables (devices, screenshots, ...).

## Operations
| Task | Command |
|---|---|
| Migrate | `alembic upgrade head` |
| Seed shared categories | `python -m scripts.seed_domains` (idempotent) |
| First admin | `ADMIN_EMAIL=.. ADMIN_PASSWORD=.. python -m scripts.create_initial_admin` |
| Repair R2/DB drift | `python -m scripts.reconcile_storage --dry-run` |
| Export API contract | `python -m scripts.export_openapi > openapi.json` |
| Tests (needs local Postgres+pgvector and Redis) | `pytest` |

Deploy: `deployment/render/render.yaml` (web + worker + optional beat + Redis). Run API and worker from the same image.
