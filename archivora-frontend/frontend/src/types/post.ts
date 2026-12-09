export type ProcessingStatus =
  | 'submitted'
  | 'pending'
  | 'validating'
  | 'extracting'
  | 'analyzing'
  | 'classifying'
  | 'documenting'
  | 'storing'
  | 'processing'
  | 'completed'
  | 'partially_completed'
  | 'review_required'
  | 'failed';

export type IngestionMethod = 'manual' | 'api' | 'browser_extension' | 'screenshot';

export interface TaxonomyRef {
  id: string;
  name: string;
  slug: string;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
}

export interface Attachment {
  id: string;
  attachment_number: string;
  original_filename: string;
  file_type: string;
  mime_type: string;
  file_size_bytes: number;
  page_count?: number | null;
  extraction_method?: string | null;
  extraction_success?: boolean | null;
  extracted_text?: string | null;
  extracted_text_length?: number | null;
  ai_description?: string | null;
  analysis_summary?: string | null;
  analysis_status: string;
  error_message?: string | null;
  processing_duration_seconds?: number | null;
  created_at?: string;
}

export interface GeneratedDocument {
  id: string;
  document_type: string;
  file_format: string;
  version: number;
  generated_at: string;
  content?: string;
}

export interface PostAnalysisMeta {
  id: string;
  analysis_type: string;
  analysis_version: number;
  model_used: string;
  input_token_count: number;
  output_token_count: number;
  estimated_cost_usd: number;
  processing_duration_seconds: number;
  created_at: string;
}

export interface PostSummary {
  id: string;
  post_number: string;
  title: string | null;
  author_name: string | null;
  publication_date: string | null;
  processing_status: ProcessingStatus;
  ingestion_method: IngestionMethod;
  source_url?: string | null;
  domain: TaxonomyRef | null;
  topic: TaxonomyRef | null;
  specific_topic?: string | null;
  classification_confidence?: number | null;
  classification_needs_review?: boolean;
  attachments_count: number;
  tags: Tag[];
  post_summary: string | null;
  content_type?: string | null;
  created_at: string;
  published_at?: string | null;
}

export interface PostDetail extends PostSummary {
  normalized_url?: string | null;
  author_profile_url?: string | null;
  original_text: string | null;
  content_hash?: string | null;
  conclusion: string | null;
  audience_takeaway: string | null;
  key_insights: string[];
  authors_message: string | null;
  attachments: Attachment[];
  documents: GeneratedDocument[];
  latest_analysis?: PostAnalysisMeta | null;
  related_posts?: PostSummary[];
  updated_at?: string | null;
  processed_at?: string | null;
}

export interface ListPostsParams {
  page?: number;
  per_page?: number;
  status?: ProcessingStatus;
  domain_id?: string;
  topic_id?: string;
  subdomain_id?: string;
  ingestion_method?: IngestionMethod;
  has_attachments?: boolean;
  date_from?: string;
  date_to?: string;
  sort_by?: 'created_at' | 'publication_date' | 'title';
  sort_order?: 'asc' | 'desc';
}

export interface SubmitLinkPayload {
  source_url?: string;
  original_text?: string;
  author_name?: string;
  author_profile_url?: string;
  publication_date?: string;
  notes?: string;
  ingestion_method: IngestionMethod;
  attachments?: File[];
}

export interface SubmitScreenshotPayload {
  file: File;
  source_url?: string;
  author_name?: string;
  notes?: string;
}

export interface SubmitPostResponse {
  data: {
    id: string;
    post_number: string;
    processing_status: ProcessingStatus;
    ingestion_method: IngestionMethod;
    source_url?: string | null;
    attachments_count: number;
    created_at: string;
  };
  job: {
    id: string;
    status: string;
    stream_url: string;
  };
}

export interface DuplicatePostInfo {
  message: string;
  existing_post_id?: string;
  existing_post_number?: string;
  post_url?: string;
}

export interface ClassifyPostRequest {
  domain_id?: string;
  topic_id?: string;
  subdomain_id?: string;
  specific_topic?: string;
  classification_needs_review?: boolean;
}

export interface ReprocessPostRequest {
  steps?: Array<'extracting' | 'analyzing' | 'classifying' | 'documenting'>;
  force?: boolean;
}

export interface DownloadUrlResponse {
  id: string;
  attachment_number: string;
  original_filename: string;
  download_url: string;
  expires_at: string;
  content_type: string;
  file_size_bytes: number;
}
