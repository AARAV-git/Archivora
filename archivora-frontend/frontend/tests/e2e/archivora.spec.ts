import { test, expect } from '@playwright/test';

const MOCK_USER = {
  id: 'user-e2e-1',
  email: 'e2e@archivora.ai',
  full_name: 'E2E Reviewer',
  is_active: true,
};

const MOCK_TOKENS = {
  access_token: 'e2e-access-token',
  refresh_token: 'e2e-refresh-token',
  token_type: 'Bearer',
  expires_in: 3600,
};

const MOCK_POST = {
  id: 'post-e2e-1',
  post_number: 'POST-0101',
  title: 'Production RAG & Hybrid Search Patterns',
  author_name: 'Dana Kim',
  publication_date: '2026-11-21',
  processing_status: 'completed',
  ingestion_method: 'manual',
  source_url: 'https://www.linkedin.com/posts/danakim_rag-activity-7123456789012345678-AbCd',
  domain: { id: 'dom-1', name: 'Artificial Intelligence', slug: 'artificial-intelligence' },
  subdomain: { id: 'top-1', name: 'Enterprise AI', slug: 'enterprise-ai' },
  classification_confidence: 0.93,
  classification_needs_review: false,
  attachments_count: 1,
  tags: [{ id: 'tag-1', name: 'Search', slug: 'search' }],
  post_summary:
    'Combining pgvector HNSW embeddings with PostgreSQL full-text search improves recall.',
  conclusion: 'Hybrid RRF consistently outperforms single-mode retrieval.',
  audience_takeaway:
    'Keep embeddings and metadata in one transactional store when starting out.',
  key_insights: ['Use RRF to merge lexical and vector scores cleanly.'],
  authors_message: 'Measure retrieval recall before adding dedicated vector clusters.',
  original_text: 'Full LinkedIn post text captured during E2E test.',
  attachments: [
    {
      id: 'att-e2e-1',
      attachment_number: 'ATT-001',
      original_filename: 'rag-checklist.pdf',
      file_type: 'pdf',
      mime_type: 'application/pdf',
      file_size_bytes: 512000,
      page_count: 4,
      analysis_status: 'completed',
    },
  ],
  documents: [],
  created_at: '2026-11-21T10:00:00Z',
};

test.describe('Archivora E2E User Journeys', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const method = route.request().method();

      if (path.endsWith('/auth/login') && method === 'POST') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: MOCK_USER, token: MOCK_TOKENS }),
        });
      }

      if (path.endsWith('/stats')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              posts: {
                total: 1,
                completed: 1,
                processing: 0,
                failed: 0,
                review_required: 0,
                submitted_this_week: 1,
                submitted_this_month: 1,
              },
              domains: {
                total: 1,
                total_topics: 1,
                top_domains: [
                  {
                    name: 'Artificial Intelligence',
                    slug: 'artificial-intelligence',
                    post_count: 1,
                  },
                ],
              },
              attachments: { total: 1, total_size_bytes: 512000, by_type: { pdf: 1 } },
              processing: {
                average_duration_seconds: 8.2,
                total_llm_cost_usd: 0.001,
                total_analyses: 1,
                models_used: ['gemini-2.0-flash'],
              },
              storage: {
                total_objects: 1,
                total_size_bytes: 512000,
                total_documents_generated: 1,
              },
              activity: {
                last_submission_at: '2026-11-21T10:00:00Z',
                posts_per_week_avg: 1,
                streak_days: 1,
              },
            },
          }),
        });
      }

      if (path.endsWith('/repository/tree')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              total_posts: 1,
              total_domains: 1,
              total_subdomains: 1,
              tree: [
                {
                  id: 'dom-1',
                  name: 'Artificial Intelligence',
                  slug: 'artificial-intelligence',
                  post_count: 1,
                  subdomains: [
                    {
                      id: 'top-1',
                      name: 'Enterprise AI',
                      slug: 'enterprise-ai',
                      post_count: 1,
                    },
                  ],
                },
              ],
            },
          }),
        });
      }

      if (path.endsWith('/repository/domains/artificial-intelligence/posts')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              domain: {
                id: 'dom-1',
                name: 'Artificial Intelligence',
                slug: 'artificial-intelligence',
                post_count: 1,
              },
              posts: [MOCK_POST],
            },
            pagination: {
              page: 1,
              per_page: 20,
              total_items: 1,
              total_pages: 1,
              has_next: false,
              has_prev: false,
            },
          }),
        });
      }

      if (path.endsWith('/repository/domains/artificial-intelligence/enterprise-ai/posts')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              domain: {
                id: 'dom-1',
                name: 'Artificial Intelligence',
                slug: 'artificial-intelligence',
              },
              subdomain: {
                id: 'top-1',
                name: 'Enterprise AI',
                slug: 'enterprise-ai',
                post_count: 1,
              },
              posts: [MOCK_POST],
            },
            pagination: {
              page: 1,
              per_page: 20,
              total_items: 1,
              total_pages: 1,
              has_next: false,
              has_prev: false,
            },
          }),
        });
      }

      if (path.endsWith('/taxonomy/domains')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [
              {
                id: 'dom-1',
                name: 'Artificial Intelligence',
                slug: 'artificial-intelligence',
                post_count: 1,
                subdomains: [
                  { id: 'top-1', name: 'Enterprise AI', slug: 'enterprise-ai', post_count: 1 },
                ],
              },
            ],
          }),
        });
      }

      if (path.endsWith('/posts/submit') && method === 'POST') {
        return route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              id: MOCK_POST.id,
              post_number: MOCK_POST.post_number,
              processing_status: 'submitted',
              ingestion_method: 'manual',
              attachments_count: 0,
              created_at: new Date().toISOString(),
            },
            job: {
              id: 'job-e2e-1',
              status: 'running',
              stream_url: '/api/v1/processing/jobs/job-e2e-1/stream',
            },
          }),
        });
      }

      if (path.endsWith('/posts') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [MOCK_POST],
            pagination: {
              page: 1,
              per_page: 20,
              total_items: 1,
              total_pages: 1,
              has_next: false,
              has_prev: false,
            },
          }),
        });
      }

      if (path.endsWith(`/posts/${MOCK_POST.id}`) && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: MOCK_POST }),
        });
      }

      if (path.endsWith('/processing/jobs') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [
              {
                id: 'job-e2e-1',
                post_id: MOCK_POST.id,
                post_number: MOCK_POST.post_number,
                status: 'completed',
                current_step: null,
                steps_completed: [{ step: 'validating', duration_seconds: 0.4 }],
                steps_failed: [],
                retry_count: 0,
                total_duration_seconds: 8.2,
                created_at: '2026-11-21T10:00:00Z',
              },
            ],
            pagination: {
              page: 1,
              per_page: 20,
              total_items: 1,
              total_pages: 1,
              has_next: false,
              has_prev: false,
            },
          }),
        });
      }

      if (path.endsWith('/processing/jobs/job-e2e-1')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              id: 'job-e2e-1',
              post_id: MOCK_POST.id,
              post_number: MOCK_POST.post_number,
              status: 'completed',
              current_step: null,
              steps_completed: [
                { step: 'validating', duration_seconds: 0.4 },
                { step: 'extracting', duration_seconds: 1.5 },
                { step: 'analyzing', duration_seconds: 2.3 },
                { step: 'documenting', duration_seconds: 1.7 },
                { step: 'classifying', duration_seconds: 1.1 },
                { step: 'storing', duration_seconds: 1.2 },
              ],
              steps_failed: [],
              retry_count: 0,
              total_duration_seconds: 8.2,
              created_at: '2026-11-21T10:00:00Z',
            },
          }),
        });
      }

      if (path.endsWith('/search')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              query: url.searchParams.get('q') ?? '',
              results: [
                {
                  id: MOCK_POST.id,
                  post_number: MOCK_POST.post_number,
                  title: MOCK_POST.title,
                  author_name: MOCK_POST.author_name,
                  publication_date: MOCK_POST.publication_date,
                  post_summary: MOCK_POST.post_summary,
                  relevance_score: 0.95,
                  highlights: [
                    {
                      field: 'post_summary',
                      snippet: 'Combining <mark>pgvector</mark> embeddings improves recall.',
                    },
                  ],
                  domain: MOCK_POST.domain,
                  subdomain: MOCK_POST.subdomain,
                  attachments_count: 1,
                  created_at: MOCK_POST.created_at,
                },
              ],
            },
            pagination: {
              page: 1,
              per_page: 20,
              total_items: 1,
              total_pages: 1,
              has_next: false,
              has_prev: false,
            },
          }),
        });
      }

      return route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not mocked' } }),
      });
    });
  });

  test('protects routes and completes login, URL submit, processing, repository, search, history, and logout', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel(/email address/i).fill('e2e@archivora.ai');
    await page.getByLabel(/^password$/i).fill('StrongPass1!');
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Knowledge Dashboard')).toBeVisible();
    await expect(page.getByText(MOCK_POST.title)).toBeVisible();

    if (isMobile) {
      await page.getByRole('button', { name: /open navigation menu/i }).click();
      await expect(page.getByRole('dialog', { name: /mobile navigation/i })).toBeVisible();
      await page.getByRole('button', { name: /close navigation menu/i }).click();
    }

    // URL submission -> Processing tracker
    await page.goto('/submit/link');
    await page
      .getByLabel(/linkedin post url/i)
      .fill('https://www.linkedin.com/posts/danakim_rag-activity-7123456789012345678-AbCd');
    await page.getByRole('button', { name: /submit post for analysis/i }).click();

    await expect(page).toHaveURL(/\/processing\/job-e2e-1/);
    await expect(page.getByText(/7\. Processing completed/i)).toBeVisible();

    // Open saved post detail
    await page.getByRole('button', { name: /view saved knowledge/i }).click();
    await expect(page).toHaveURL(/\/content\/post-e2e-1/);
    await expect(page.getByText(MOCK_POST.post_summary)).toBeVisible();

    // Repository drill-down: Domain -> Topic -> Post
    await page.goto('/repository');
    await expect(page.getByText('Artificial Intelligence')).toBeVisible();
    await page.getByRole('link', { name: /open domain folder/i }).first().click();
    await expect(page).toHaveURL(/\/repository\/artificial-intelligence/);
    await page.getByRole('link', { name: /enterprise ai/i }).first().click();
    await expect(page).toHaveURL(/\/repository\/artificial-intelligence\/enterprise-ai/);
    await expect(page.getByText(MOCK_POST.title)).toBeVisible();

    // Processing History
    await page.goto('/processing');
    await expect(page.getByText(MOCK_POST.post_number)).toBeVisible();

    // Search flow
    await page.goto('/search');
    await page.getByLabel(/^search saved knowledge$/i).fill('pgvector');
    await expect(page.getByText(MOCK_POST.title)).toBeVisible();

    // Settings & Logout
    await page.goto('/settings');
    await expect(page.locator('#main-content').getByText('E2E Reviewer')).toBeVisible();
    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('validates screenshot upload preview and submits cleanly', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email address/i).fill('e2e@archivora.ai');
    await page.getByLabel(/^password$/i).fill('StrongPass1!');
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/submit/screenshot');
    const fileInput = page.getByLabel(/select screenshot image/i);
    await fileInput.setInputFiles({
      name: 'linkedin-capture.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });

    await expect(page.getByText('linkedin-capture.png')).toBeVisible();
    await expect(page.getByAltText(/preview of linkedin-capture\.png/i)).toBeVisible();
    await page.getByRole('button', { name: /upload & process screenshot/i }).click();
    await expect(page).toHaveURL(/\/processing\/job-e2e-1/);
  });
});
