# Archivora Frontend

AI-powered personal knowledge library built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **TanStack Query**, and **Zustand**.

This application serves as the independent presentation and client integration layer for Archivora, communicating with the FastAPI backend over `/api/v1` REST endpoints and authenticated Server-Sent Events (SSE).

---

## Key Capabilities

- **Authentication:** Login, registration, schema validation, password visibility toggle, protected routes via Next.js `proxy.ts` + `ProtectedRoute`, and automatic single-flight JWT refresh on `401`.
- **Dashboard:** Saved posts total, domains & topics summary, recent posts, recent processing activity, jobs needing attention, and quick ingestion actions.
- **Content Submission:**
  - LinkedIn URL / manual post text submission with multi-file attachment support (`PDF`, `DOC`, `DOCX`, `PPTX`, `XLSX`, images) and `409 Conflict` duplicate detection linking directly to existing records.
  - Dedicated screenshot upload with drag-and-drop, instant image preview, replace/remove controls, format/size validation (25 MB limit), and upload progress tracking.
- **Live AI Processing Tracker (SSE):** 7-step visual pipeline tracker connected via `fetch`-based SSE (`Authorization: Bearer` header—never leaking tokens in URL query strings), reconnect backoff, `review_required` manual classification override, and failed-job retry.
- **Knowledge Repository:** Folder-style Domain → Topic → Post browsing with breadcrumbs, post counts, quick filtering, and domain/topic creation.
- **Saved Post Detail:** AI summary, key takeaways, conclusion, audience takeaway, original extracted text, attachments with pre-signed download links, Markdown export, classification editing, reprocessing, and confirmation-guarded deletion.
- **Smart Search:** Debounced hybrid keyword + semantic search with mode switching, domain/date/attachment filters, safe `<mark>` highlight rendering, and empty/no-results guidance.
- **Processing History & Settings:** Filterable job history list and modular settings view isolating browser-local UI preferences from unconfirmed backend `/settings` or `/users/me` endpoints.

---

## Local Setup

1. **Install dependencies:**

   ```bash
   cd frontend
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

   Update `NEXT_PUBLIC_API_URL` to point to your running FastAPI backend (for example `http://localhost:8000/api/v1`).

   > If you want to explore the UI locally before the FastAPI backend is running, you may enable the isolated **Development Preview Mode** on the `/login` page (or set `NEXT_PUBLIC_ENABLE_DEV_PREVIEW=true`). Preview mode uses clearly badged sample fixtures and never claims backend persistence.

3. **Run the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

---

## Running Frontend & Backend Together in VS Code Terminal

Open two terminals in VS Code (**Terminal → New Terminal** from the `Archivora_v8` workspace root):

### Terminal 1 — Backend (FastAPI Auth API on port `8000`)

1. Navigate to the backend folder:

   ```powershell
   cd backend
   ```

2. *(Optional)* Install Python dependencies if running in a fresh environment:

   ```powershell
   pip install -r requirements.txt
   ```

3. Start the FastAPI server:

   ```powershell
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```

4. *(Optional)* Run the targeted backend authentication tests:

   ```powershell
   python -m unittest -v tests/test_auth.py
   ```

Once running:
- Interactive API docs: `http://127.0.0.1:8000/docs`
- Register: `POST http://127.0.0.1:8000/api/v1/auth/register`
- Login: `POST http://127.0.0.1:8000/api/v1/auth/login`
- Refresh: `POST http://127.0.0.1:8000/api/v1/auth/refresh`

### Terminal 2 — Frontend (Next.js on port `3000`)

```powershell
cd frontend
npm run dev
```

Then open [http://localhost:3000/register](http://localhost:3000/register) or [http://localhost:3000/login](http://localhost:3000/login) in your browser.

---

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Run built production server |
| `npm run lint` | Run ESLint checks |
| `npm run typecheck` | Run TypeScript `tsc --noEmit` |
| `npm run test` | Run Vitest component & unit tests |
| `npm run test:e2e` | Run Playwright end-to-end tests |

---

## Backend Integration Notes

- Centralized Axios client: `src/lib/api/client.ts`
- SSE stream hook: `src/lib/hooks/useSSE.ts` (uses `fetch` `ReadableStream` with `Authorization: Bearer <token>`)
- **Configurable endpoint boundaries:**
  - **Screenshot submission:** Defaults to `POST /api/v1/posts/submit` (multipart `attachments`). Override via `NEXT_PUBLIC_SCREENSHOT_SUBMIT_ENDPOINT` in `.env.local` if the backend exposes a separate route such as `/ingestions/screenshots`.
  - **Settings API gap:** `src/lib/api/settings.ts` isolates server-persisted profile/notification preferences until `GET/PATCH /api/v1/users/me` or `/api/v1/settings` is confirmed in the backend OpenAPI spec.

---

## Vercel Deployment

1. Import the repository into Vercel and set the **Root Directory** to `frontend`.
2. Framework Preset is automatically detected as **Next.js**.
3. Configure Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com/api/v1`
   - `NEXT_PUBLIC_ENABLE_DEV_PREVIEW=false`
4. Deploy. Ensure your production Vercel URL is added to the backend `CORS_ORIGINS` allowlist on Render.
