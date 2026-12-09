import axios from 'axios';
import { apiClient, getBackendOriginUrl, toBackendPaging, toPaginationMeta } from './client';
import type {
  Attachment,
  ClassifyPostRequest,
  DashboardStats,
  HealthStatus,
  ListPostsParams,
  PaginatedResponse,
  PostDetail,
  PostSummary,
  ProcessingStatus,
  ReprocessPostRequest,
  SubmitPostResponse,
  Tag,
  TaxonomyRef,
} from '@/types';

export interface BackendContentSummary {
  id: string;
  title: string | null;
  author_name: string | null;
  status: ProcessingStatus;
  summary?: string | null;
  domain: TaxonomyRef | null;
  topic: TaxonomyRef | null;
  tags?: string[];
  source_kind?: 'linkedin_url' | 'screenshot' | null;
  source_url?: string | null;
  needs_review?: boolean;
  review_reason?: string | null;
  duplicate_of_id?: string | null;
  created_at: string;
  posted_at?: string | null;
}

interface BackendAttachmentOut {
  id: string;
  kind: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  page_count?: number | null;
  extraction_status: string;
  extraction_error?: string | null;
  storage_object_id?: string | null;
  created_at?: string;
}

interface BackendAnalysisOut {
  summary: string;
  key_points: string[];
  entities?: string[];
  content_type?: string | null;
  language?: string | null;
  confidence?: number | null;
  model?: string | null;
  created_at: string;
}

interface BackendContentDetail extends BackendContentSummary {
  author_headline?: string | null;
  author_profile_url?: string | null;
  text_content?: string | null;
  visual_description?: string | null;
  language?: string | null;
  classification_confidence?: number | null;
  classification_source?: string | null;
  duplicate_score?: number | null;
  analysis?: BackendAnalysisOut | null;
  source?: {
    kind: 'linkedin_url' | 'screenshot';
    url?: string | null;
    canonical_url?: string | null;
    fetch_status: string;
    storage_object_id?: string | null;
  } | null;
  attachments?: BackendAttachmentOut[];
  latest_job_id?: string | null;
  screenshot_file_id?: string | null;
}

interface BackendPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

function mapTags(tags?: Array<string | Tag>): Tag[] {
  return (tags ?? []).map((t) =>
    typeof t === 'string'
      ? { id: t, name: t, slug: t.toLowerCase().replace(/\s+/g, '-') }
      : t,
  );
}

export function mapAttachment(att: BackendAttachmentOut): Attachment {
  return {
    id: att.storage_object_id ?? att.id,
    attachment_number: att.id.slice(0, 8).toUpperCase(),
    original_filename: att.filename,
    file_type: att.kind,
    mime_type: att.content_type,
    file_size_bytes: att.size_bytes,
    page_count: att.page_count,
    extraction_success: att.extraction_status === 'completed',
    analysis_status: att.extraction_status,
    error_message: att.extraction_error,
    created_at: att.created_at,
  };
}

export function normalizePostSummary(raw: BackendContentSummary): PostSummary {
  return {
    id: raw.id,
    post_number: raw.id.slice(0, 8).toUpperCase(),
    title: raw.title,
    author_name: raw.author_name,
    publication_date: raw.posted_at ?? null,
    processing_status: raw.status,
    ingestion_method: raw.source_kind === 'screenshot' ? 'screenshot' : 'manual',
    source_url: raw.source_url ?? null,
    domain: raw.domain ?? null,
    topic: raw.topic ?? null,
    classification_needs_review: raw.needs_review ?? false,
    attachments_count: 0,
    tags: mapTags(raw.tags),
    post_summary: raw.summary ?? null,
    created_at: raw.created_at,
    published_at: raw.posted_at ?? null,
  };
}

export function normalizePostDetail(raw: BackendContentDetail): PostDetail {
  const summary = normalizePostSummary(raw);
  const attachments = (raw.attachments ?? []).map(mapAttachment);
  return {
    ...summary,
    attachments_count: attachments.length,
    normalized_url: raw.source?.canonical_url ?? null,
    author_profile_url: raw.author_profile_url ?? null,
    original_text: raw.text_content ?? null,
    classification_confidence: raw.classification_confidence ?? raw.analysis?.confidence ?? null,
    content_type: raw.analysis?.content_type ?? null,
    conclusion: null,
    audience_takeaway: null,
    key_insights: raw.analysis?.key_points ?? [],
    authors_message: raw.visual_description ?? null,
    attachments,
    documents: [],
    latest_analysis: raw.analysis
      ? {
          id: raw.id,
          analysis_type: 'full',
          analysis_version: 1,
          model_used: raw.analysis.model ?? 'gemini',
          input_token_count: 0,
          output_token_count: 0,
          estimated_cost_usd: 0,
          processing_duration_seconds: 0,
          created_at: raw.analysis.created_at,
        }
      : null,
  };
}

export const contentApi = {
  async listPosts(params?: ListPostsParams): Promise<PaginatedResponse<PostSummary>> {
    const paging = toBackendPaging(params?.page, params?.per_page);
    const sortMap: Record<string, 'created_at' | 'posted_at' | 'title'> = {
      created_at: 'created_at',
      publication_date: 'posted_at',
      title: 'title',
    };
    const queryParams = {
      limit: paging.limit,
      offset: paging.offset,
      ...(params?.domain_id ? { domain_id: params.domain_id } : {}),
      ...(params?.topic_id || params?.subdomain_id
        ? { topic_id: params.topic_id ?? params.subdomain_id }
        : {}),
      ...(params?.status ? { status: params.status } : {}),
      ...(params?.date_from ? { created_from: params.date_from } : {}),
      ...(params?.date_to ? { created_to: params.date_to } : {}),
      ...(params?.sort_by ? { sort: sortMap[params.sort_by] ?? 'created_at' } : {}),
      ...(params?.sort_order ? { order: params.sort_order } : {}),
    };

    const { data } = await apiClient.get<BackendPage<BackendContentSummary>>('/content', {
      params: queryParams,
    });
    return {
      data: (data.items ?? []).map(normalizePostSummary),
      pagination: toPaginationMeta(data.total ?? 0, data.limit ?? paging.limit, data.offset ?? paging.offset),
    };
  },

  async getPost(postId: string): Promise<PostDetail> {
    const { data } = await apiClient.get<BackendContentDetail>(`/content/${postId}`);
    return normalizePostDetail(data);
  },

  async classifyPost(postId: string, payload: ClassifyPostRequest): Promise<PostDetail> {
    const body = {
      ...(payload.domain_id ? { domain_id: payload.domain_id } : {}),
      ...(payload.topic_id || payload.subdomain_id
        ? { topic_id: payload.topic_id ?? payload.subdomain_id }
        : {}),
      ...(payload.classification_needs_review === false ? { confirm_review: true } : {}),
    };
    const { data } = await apiClient.patch<BackendContentDetail>(`/content/${postId}`, body);
    return normalizePostDetail(data);
  },

  async reprocessPost(
    postId: string,
    payload: ReprocessPostRequest = { force: true },
  ): Promise<SubmitPostResponse> {
    const { data } = await apiClient.post<{
      job_id: string;
      content_id: string;
      status: ProcessingStatus;
      events_url: string;
    }>(`/content/${postId}/reprocess`, { reclassify: payload.force ?? true });

    const origin = getBackendOriginUrl();
    return {
      data: {
        id: data.content_id,
        post_number: data.content_id.slice(0, 8).toUpperCase(),
        processing_status: data.status,
        ingestion_method: 'manual',
        attachments_count: 0,
        created_at: new Date().toISOString(),
      },
      job: {
        id: data.job_id,
        status: data.status,
        stream_url: data.events_url.startsWith('http') ? data.events_url : `${origin}${data.events_url}`,
      },
    };
  },

  async deletePost(postId: string): Promise<{ id: string; deleted: boolean; deleted_at: string }> {
    await apiClient.delete(`/content/${postId}`);
    return {
      id: postId,
      deleted: true,
      deleted_at: new Date().toISOString(),
    };
  },

  async getStats(): Promise<DashboardStats> {
    const [usageRes, treeRes, recentRes] = await Promise.all([
      apiClient.get<{
        posts: number;
        storage_bytes: number;
        domains_used: number;
        daily_ingestions_used: number;
        daily_ingestions_limit: number;
      }>('/settings/usage'),
      apiClient.get<
        Array<{
          id: string;
          name: string;
          slug: string;
          post_count: number;
          topic_count?: number;
          topics?: Array<unknown>;
        }>
      >('/repository/tree'),
      apiClient.get<BackendPage<BackendContentSummary>>('/content', {
        params: { limit: 50, offset: 0 },
      }),
    ]);

    const items = recentRes.data.items ?? [];
    const completed = items.filter((i) => i.status === 'completed').length;
    const processing = items.filter((i) => i.status === 'processing' || i.status === 'pending').length;
    const failed = items.filter((i) => i.status === 'failed').length;
    const reviewRequired = items.filter((i) => i.needs_review).length;
    const tree = treeRes.data ?? [];
    const totalTopics = tree.reduce((acc, d) => acc + (d.topic_count ?? d.topics?.length ?? 0), 0);

    return {
      posts: {
        total: usageRes.data.posts,
        completed,
        processing,
        failed,
        review_required: reviewRequired,
        submitted_this_week: usageRes.data.daily_ingestions_used,
        submitted_this_month: usageRes.data.posts,
      },
      domains: {
        total: usageRes.data.domains_used || tree.length,
        total_topics: totalTopics,
        top_domains: [...tree]
          .sort((a, b) => b.post_count - a.post_count)
          .slice(0, 5)
          .map((d) => ({ name: d.name, slug: d.slug, post_count: d.post_count })),
      },
      attachments: {
        total: 0,
        total_size_bytes: usageRes.data.storage_bytes,
        by_type: {},
      },
      processing: {
        average_duration_seconds: 0,
        total_llm_cost_usd: 0,
        total_analyses: completed,
        models_used: [],
      },
      storage: {
        total_objects: 0,
        total_size_bytes: usageRes.data.storage_bytes,
        total_documents_generated: 0,
      },
      activity: {
        last_submission_at: items[0]?.created_at ?? null,
        posts_per_week_avg: 0,
        streak_days: 0,
      },
    };
  },

  async getHealth(): Promise<HealthStatus> {
    const { data } = await axios.get<{ status: string }>(`${getBackendOriginUrl()}/health`, {
      timeout: 10_000,
    });
    return {
      status: data.status === 'ok' ? 'healthy' : 'degraded',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      services: { api: data.status },
    };
  },
};
