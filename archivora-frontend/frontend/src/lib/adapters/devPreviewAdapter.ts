import type {
  DashboardStats,
  DomainNode,
  DomainPostsData,
  PaginationMeta,
  PostDetail,
  PostSummary,
  ProcessingJob,
  RepositoryTreeData,
  SearchQuery,
  SearchResponseData,
  TopicPostsData,
  User,
} from '@/types';

/**
 * Isolated Development Preview Adapter.
 *
 * Used ONLY when the user explicitly turns on Development Preview Mode
 * (or sets NEXT_PUBLIC_ENABLE_DEV_PREVIEW=true) to inspect the frontend
 * interface before the FastAPI backend is running.
 *
 * Never called silently during normal API operations and never claims
 * backend persistence or live AI execution.
 */

export const DEV_PREVIEW_USER: User = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'preview@archivora.local',
  full_name: 'Development Preview User',
  is_active: true,
  is_admin: false,
  created_at: '2026-11-10T09:00:00Z',
};

export const DEV_PREVIEW_DOMAINS: DomainNode[] = [
  {
    id: 'dom-ai',
    name: 'Artificial Intelligence',
    slug: 'artificial-intelligence',
    description: 'Enterprise AI adoption, governance, and practical LLM engineering.',
    post_count: 3,
    topics_count: 2,
    topics: [
      {
        id: 'top-enterprise-ai',
        name: 'Enterprise AI',
        slug: 'enterprise-ai',
        description: 'Production AI workflows, ROI measurement, and operational patterns.',
        domain_id: 'dom-ai',
        post_count: 2,
      },
      {
        id: 'top-ai-governance',
        name: 'AI Governance',
        slug: 'ai-governance',
        description: 'Compliance frameworks, accountability, and model evaluation.',
        domain_id: 'dom-ai',
        post_count: 1,
      },
    ],
  },
  {
    id: 'dom-cloud',
    name: 'Cloud & Architecture',
    slug: 'cloud-architecture',
    description: 'Distributed systems, FinOps cost optimization, and database engineering.',
    post_count: 2,
    topics_count: 1,
    topics: [
      {
        id: 'top-finops',
        name: 'Cloud FinOps',
        slug: 'cloud-finops',
        description: 'Infrastructure cost reduction and workload sizing strategies.',
        domain_id: 'dom-cloud',
        post_count: 2,
      },
    ],
  },
];

export const DEV_PREVIEW_POSTS: PostDetail[] = [
  {
    id: 'post-preview-001',
    post_number: 'POST-0001',
    title: 'Sample Preview: Measuring Enterprise AI Adoption Beyond Pilots',
    author_name: 'Sample Author (Dev Preview)',
    author_profile_url: 'https://www.linkedin.com/in/example',
    publication_date: '2026-11-20',
    processing_status: 'completed',
    ingestion_method: 'manual',
    source_url: 'https://www.linkedin.com/posts/example_enterprise-ai-activity-7123456789012345678-AbCd',
    domain: {
      id: 'dom-ai',
      name: 'Artificial Intelligence',
      slug: 'artificial-intelligence',
    },
    topic: {
      id: 'top-enterprise-ai',
      name: 'Enterprise AI',
      slug: 'enterprise-ai',
    },
    specific_topic: 'AI governance and measurable workflow ROI',
    classification_confidence: 0.94,
    classification_needs_review: false,
    attachments_count: 1,
    tags: [
      { id: 'tag-1', name: 'Enterprise AI', slug: 'enterprise-ai' },
      { id: 'tag-2', name: 'ROI', slug: 'roi' },
    ],
    post_summary:
      'Sample preview entry demonstrating how Archivora summarizes a LinkedIn post, highlights measurable outcomes, and organizes attached reports.',
    conclusion:
      'Teams that anchor AI pilots to baseline operational cycle times see materially higher production retention.',
    audience_takeaway:
      'Instrument workflow cycle times and error rates before introducing LLM steps.',
    key_insights: [
      'Sample insight: Separate deterministic validation steps from LLM synthesis calls.',
      'Sample insight: Preserve original source attachments independently from generated markdown.',
      'Sample insight: Flag low-confidence classifications for quick human confirmation.',
    ],
    authors_message:
      'Focus on durable operational telemetry rather than isolated proof-of-concept demos.',
    original_text:
      'Sample original LinkedIn post content shown in Development Preview Mode. Connect the live FastAPI backend via NEXT_PUBLIC_API_URL to view real ingested posts.',
    content_type: 'thought_leadership',
    attachments: [
      {
        id: 'att-preview-001',
        attachment_number: 'ATT-001',
        original_filename: 'sample-architecture-brief.pdf',
        file_type: 'pdf',
        mime_type: 'application/pdf',
        file_size_bytes: 1_245_184,
        page_count: 8,
        extraction_method: 'docling',
        extraction_success: true,
        analysis_status: 'completed',
        analysis_summary: 'Sample preview attachment summary (not from live Gemini backend).',
      },
    ],
    documents: [
      {
        id: 'doc-preview-001',
        document_type: 'post_analysis',
        file_format: 'md',
        version: 1,
        generated_at: '2026-11-20T10:34:00Z',
      },
    ],
    latest_analysis: {
      id: 'ana-preview-001',
      analysis_type: 'post',
      analysis_version: 1,
      model_used: 'gemini-2.0-flash (preview fixture)',
      input_token_count: 1420,
      output_token_count: 680,
      estimated_cost_usd: 0.0008,
      processing_duration_seconds: 3.4,
      created_at: '2026-11-20T10:34:00Z',
    },
    created_at: '2026-11-20T10:30:00Z',
    published_at: '2026-11-20T10:35:00Z',
  },
  {
    id: 'post-preview-002',
    post_number: 'POST-0002',
    title: 'Sample Preview: Cutting Cloud Database Costs with Half-Precision Vectors',
    author_name: 'Sample Cloud Architect (Dev Preview)',
    publication_date: '2026-11-18',
    processing_status: 'review_required',
    ingestion_method: 'screenshot',
    source_url: null,
    domain: {
      id: 'dom-cloud',
      name: 'Cloud & Architecture',
      slug: 'cloud-architecture',
    },
    topic: {
      id: 'top-finops',
      name: 'Cloud FinOps',
      slug: 'cloud-finops',
    },
    specific_topic: 'pgvector halfvec memory tuning',
    classification_confidence: 0.61,
    classification_needs_review: true,
    attachments_count: 1,
    tags: [
      { id: 'tag-3', name: 'pgvector', slug: 'pgvector' },
      { id: 'tag-4', name: 'FinOps', slug: 'finops' },
    ],
    post_summary:
      'Sample preview showing how a saved LinkedIn screenshot with lower classification confidence is surfaced for human review.',
    conclusion:
      'Switching HNSW vector columns to halfvec reduces RAM footprint by ~50% while preserving recall.',
    audience_takeaway:
      'Benchmark recall after switching embedding storage precision.',
    key_insights: [
      'Sample insight: halfvec cuts vector index memory in half.',
      'Sample insight: Hybrid RRF combines lexical precision with semantic recall.',
    ],
    authors_message: 'Optimize storage layout before scaling instance tiers.',
    original_text:
      'Sample OCR text extracted from a LinkedIn screenshot in Development Preview Mode.',
    content_type: 'technical_guide',
    attachments: [],
    documents: [],
    created_at: '2026-11-18T14:20:00Z',
    published_at: null,
  },
  {
    id: 'post-preview-003',
    post_number: 'POST-0003',
    title: 'Sample Preview: Human-in-the-Loop AI Accountability Checklist',
    author_name: 'Sample Policy Lead (Dev Preview)',
    publication_date: '2026-11-14',
    processing_status: 'completed',
    ingestion_method: 'manual',
    source_url: 'https://www.linkedin.com/posts/example_ai-governance-activity-7111111111111111111-XyZw',
    domain: {
      id: 'dom-ai',
      name: 'Artificial Intelligence',
      slug: 'artificial-intelligence',
    },
    topic: {
      id: 'top-ai-governance',
      name: 'AI Governance',
      slug: 'ai-governance',
    },
    specific_topic: 'Auditability and confidence thresholds',
    classification_confidence: 0.89,
    classification_needs_review: false,
    attachments_count: 0,
    tags: [{ id: 'tag-5', name: 'Governance', slug: 'governance' }],
    post_summary:
      'Sample preview entry outlining confidence gating and audit logging requirements for production AI assistants.',
    conclusion: 'Audit trails and explicit uncertainty bounds prevent silent failure.',
    audience_takeaway: 'Log provenance and allow human overrides on automated classification.',
    key_insights: [
      'Sample insight: Preserve original source inputs separately from AI summaries.',
    ],
    authors_message: 'Transparency builds durable trust in knowledge tools.',
    original_text:
      'Sample post text for AI Governance in Development Preview Mode.',
    content_type: 'framework',
    attachments: [],
    documents: [],
    created_at: '2026-11-14T08:15:00Z',
    published_at: '2026-11-14T08:16:00Z',
  },
];

export const DEV_PREVIEW_JOBS: ProcessingJob[] = [
  {
    id: 'job-preview-001',
    post_id: 'post-preview-001',
    post_number: 'POST-0001',
    status: 'completed',
    current_step: null,
    steps_completed: [
      { step: 'validating', duration_seconds: 0.4, completed_at: '2026-11-20T10:30:01Z' },
      { step: 'extracting', duration_seconds: 2.1, completed_at: '2026-11-20T10:30:03Z' },
      { step: 'analyzing', duration_seconds: 3.8, completed_at: '2026-11-20T10:30:07Z' },
      { step: 'documenting', duration_seconds: 2.3, completed_at: '2026-11-20T10:30:09Z' },
      { step: 'classifying', duration_seconds: 1.5, completed_at: '2026-11-20T10:30:11Z' },
      { step: 'storing', duration_seconds: 1.1, completed_at: '2026-11-20T10:30:12Z' },
    ],
    steps_failed: [],
    retry_count: 0,
    max_retries: 3,
    total_duration_seconds: 11.2,
    total_llm_cost_usd: 0.0008,
    started_at: '2026-11-20T10:30:00Z',
    completed_at: '2026-11-20T10:30:12Z',
    created_at: '2026-11-20T10:30:00Z',
    ingestion_method: 'manual',
  },
  {
    id: 'job-preview-002',
    post_id: 'post-preview-002',
    post_number: 'POST-0002',
    status: 'review_required',
    current_step: 'classifying',
    steps_completed: [
      { step: 'validating', duration_seconds: 0.3, completed_at: '2026-11-18T14:20:01Z' },
      { step: 'extracting', duration_seconds: 2.7, completed_at: '2026-11-18T14:20:04Z' },
      { step: 'analyzing', duration_seconds: 3.1, completed_at: '2026-11-18T14:20:07Z' },
      { step: 'documenting', duration_seconds: 1.9, completed_at: '2026-11-18T14:20:09Z' },
    ],
    steps_failed: [],
    retry_count: 0,
    max_retries: 3,
    started_at: '2026-11-18T14:20:00Z',
    completed_at: null,
    created_at: '2026-11-18T14:20:00Z',
    ingestion_method: 'screenshot',
  },
  {
    id: 'job-preview-003',
    post_id: 'post-preview-003',
    post_number: 'POST-0003',
    status: 'failed',
    current_step: 'extracting',
    steps_completed: [
      { step: 'validating', duration_seconds: 0.3, completed_at: '2026-11-14T08:10:01Z' },
    ],
    steps_failed: [
      {
        step: 'extracting',
        error: 'Sample preview failure: password-protected PDF attachment could not be parsed.',
        completed_at: '2026-11-14T08:10:05Z',
      },
    ],
    error_message: 'Sample preview failure: attachment extraction failed after 3 attempts.',
    retry_count: 1,
    max_retries: 3,
    started_at: '2026-11-14T08:10:00Z',
    completed_at: null,
    created_at: '2026-11-14T08:10:00Z',
    ingestion_method: 'manual',
  },
];

export const DEV_PREVIEW_STATS: DashboardStats = {
  posts: {
    total: 3,
    completed: 2,
    processing: 0,
    failed: 0,
    review_required: 1,
    submitted_this_week: 2,
    submitted_this_month: 3,
  },
  domains: {
    total: 2,
    total_topics: 3,
    top_domains: [
      { name: 'Artificial Intelligence', slug: 'artificial-intelligence', post_count: 2 },
      { name: 'Cloud & Architecture', slug: 'cloud-architecture', post_count: 1 },
    ],
  },
  attachments: {
    total: 1,
    total_size_bytes: 1_245_184,
    by_type: { pdf: 1 },
  },
  processing: {
    average_duration_seconds: 11.2,
    total_llm_cost_usd: 0.0008,
    total_analyses: 2,
    models_used: ['gemini-2.0-flash'],
  },
  storage: {
    total_objects: 2,
    total_size_bytes: 1_245_184,
    total_documents_generated: 2,
  },
  activity: {
    last_submission_at: '2026-11-20T10:30:00Z',
    posts_per_week_avg: 1.5,
    streak_days: 3,
  },
};

export function getPreviewRepositoryTree(): RepositoryTreeData {
  return {
    total_posts: DEV_PREVIEW_POSTS.length,
    total_domains: DEV_PREVIEW_DOMAINS.length,
    total_topics: DEV_PREVIEW_DOMAINS.reduce((acc, d) => acc + d.topics.length, 0),
    tree: DEV_PREVIEW_DOMAINS,
  };
}

export function getPreviewDomainPosts(slug: string): { data: DomainPostsData; pagination: PaginationMeta } | null {
  const domain = DEV_PREVIEW_DOMAINS.find((d) => d.slug === slug);
  if (!domain) return null;
  const posts: PostSummary[] = DEV_PREVIEW_POSTS.filter((p) => p.domain?.slug === slug);
  return {
    data: {
      domain: {
        id: domain.id,
        name: domain.name,
        slug: domain.slug,
        description: domain.description,
        post_count: posts.length,
      },
      posts,
    },
    pagination: {
      page: 1,
      per_page: 20,
      total_items: posts.length,
      total_pages: 1,
      has_next: false,
      has_prev: false,
    },
  };
}

export function getPreviewTopicPosts(
  domainSlug: string,
  topicSlug: string,
): { data: TopicPostsData; pagination: PaginationMeta } | null {
  const domain = DEV_PREVIEW_DOMAINS.find((d) => d.slug === domainSlug);
  const topic = domain?.topics.find((t) => t.slug === topicSlug);
  if (!domain || !topic) return null;
  const posts: PostSummary[] = DEV_PREVIEW_POSTS.filter(
    (p) => p.domain?.slug === domainSlug && p.topic?.slug === topicSlug,
  );
  return {
    data: {
      domain: { id: domain.id, name: domain.name, slug: domain.slug },
      topic: {
        id: topic.id,
        name: topic.name,
        slug: topic.slug,
        description: topic.description,
        post_count: posts.length,
      },
      posts,
    },
    pagination: {
      page: 1,
      per_page: 20,
      total_items: posts.length,
      total_pages: 1,
      has_next: false,
      has_prev: false,
    },
  };
}

export function searchPreviewPosts(
  query: SearchQuery,
): { data: SearchResponseData; pagination: PaginationMeta } {
  const q = query.q.trim().toLowerCase();
  const filtered = DEV_PREVIEW_POSTS.filter((post) => {
    if (query.domain_id && post.domain?.id !== query.domain_id) return false;
    if (query.topic_id && post.topic?.id !== query.topic_id) return false;
    if (query.has_attachments !== undefined) {
      const has = post.attachments_count > 0;
      if (has !== query.has_attachments) return false;
    }
    const haystack = [
      post.title,
      post.post_summary,
      post.original_text,
      post.author_name,
      post.domain?.name,
      post.topic?.name,
      ...post.tags.map((t) => t.name),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return {
    data: {
      query: query.q,
      results: filtered.map((post, idx) => ({
        id: post.id,
        post_number: post.post_number,
        title: post.title ?? post.post_number,
        author_name: post.author_name,
        publication_date: post.publication_date,
        post_summary: post.post_summary,
        relevance_score: Math.max(0.75, 0.96 - idx * 0.08),
        highlights: [
          {
            field: 'post_summary',
            snippet: post.post_summary ?? '',
          },
        ],
        domain: post.domain,
        topic: post.topic,
        tags: post.tags,
        attachments_count: post.attachments_count,
        content_type: post.content_type,
        source_url: post.source_url,
        created_at: post.created_at,
      })),
    },
    pagination: {
      page: 1,
      per_page: 20,
      total_items: filtered.length,
      total_pages: 1,
      has_next: false,
      has_prev: false,
    },
  };
}
