import { apiClient, toBackendPaging, toPaginationMeta } from './client';
import type { BackendContentSummary } from './content';
import type {
  PaginationMeta,
  SearchQuery,
  SearchResponseData,
  SearchResultItem,
} from '@/types';

interface BackendSearchHit {
  content: BackendContentSummary;
  score: number;
  matched_by: Array<'keyword' | 'semantic'>;
  snippet?: string | null;
  keyword_rank?: number | null;
  semantic_rank?: number | null;
  similarity?: number | null;
}

interface BackendSearchResponse {
  query: string;
  mode: 'hybrid' | 'keyword' | 'semantic';
  items: BackendSearchHit[];
  total: number;
  limit: number;
  offset: number;
  warnings?: string[];
}

export const searchApi = {
  async search(
    query: SearchQuery,
    signal?: AbortSignal,
  ): Promise<{ data: SearchResponseData; pagination: PaginationMeta }> {
    const paging = toBackendPaging(query.page, query.per_page);
    const params = {
      q: query.q,
      ...(query.mode ? { mode: query.mode } : {}),
      ...(query.domain_id ? { domain_id: query.domain_id } : {}),
      ...(query.topic_id ? { topic_id: query.topic_id } : {}),
      limit: paging.limit,
      offset: paging.offset,
    };

    const { data } = await apiClient.get<BackendSearchResponse>('/search', {
      params,
      signal,
    });

    const results: SearchResultItem[] = (data.items ?? []).map((hit) => {
      const c = hit.content;
      return {
        id: c.id,
        post_number: c.id.slice(0, 8).toUpperCase(),
        title: c.title ?? 'Untitled LinkedIn Post',
        author_name: c.author_name,
        publication_date: c.posted_at ?? null,
        post_summary: c.summary ?? null,
        relevance_score: hit.score,
        highlights: hit.snippet ? [{ field: 'summary', snippet: hit.snippet }] : [],
        domain: c.domain ?? null,
        topic: c.topic ?? null,
        tags: (c.tags ?? []).map((t) => ({
          id: t,
          name: t,
          slug: t.toLowerCase().replace(/\s+/g, '-'),
        })),
        attachments_count: 0,
        source_url: c.source_url ?? null,
        created_at: c.created_at,
      };
    });

    return {
      data: {
        query: data.query ?? query.q,
        results,
      },
      pagination: toPaginationMeta(
        data.total ?? 0,
        data.limit ?? paging.limit,
        data.offset ?? paging.offset,
      ),
    };
  },
};
