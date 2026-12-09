import type { Tag, TaxonomyRef } from './post';

export type SearchMode = 'hybrid' | 'keyword' | 'semantic';

export interface SearchQuery {
  q: string;
  mode?: SearchMode;
  domain_id?: string;
  topic_id?: string;
  date_from?: string;
  date_to?: string;
  has_attachments?: boolean;
  content_type?: string;
  sort_by?: 'relevance' | 'created_at' | 'publication_date';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface SearchHighlight {
  field: string;
  snippet: string;
}

export interface SearchResultItem {
  id: string;
  post_number: string;
  title: string;
  author_name: string | null;
  publication_date: string | null;
  post_summary: string | null;
  relevance_score: number;
  highlights: SearchHighlight[];
  domain: TaxonomyRef | null;
  topic: TaxonomyRef | null;
  tags?: Tag[];
  attachments_count: number;
  content_type?: string | null;
  source_url?: string | null;
  created_at: string;
}

export interface SearchResponseData {
  query: string;
  results: SearchResultItem[];
}
