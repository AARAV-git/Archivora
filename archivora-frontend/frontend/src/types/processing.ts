export type JobStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'completed'
  | 'partially_completed'
  | 'review_required'
  | 'failed'
  | 'cancelled'
  | 'retrying';

export interface JobStepRecord {
  step: string;
  duration_seconds?: number;
  completed_at?: string;
  error?: string;
  message?: string;
}

export interface ProcessingJob {
  id: string;
  post_id: string;
  post_number?: string;
  celery_task_id?: string | null;
  status: JobStatus;
  current_step: string | null;
  steps_completed: JobStepRecord[];
  steps_failed: JobStepRecord[];
  error_message?: string | null;
  retry_count: number;
  max_retries?: number;
  total_duration_seconds?: number | null;
  total_llm_cost_usd?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at?: string | null;
  source_url?: string | null;
  ingestion_method?: string | null;
}

export interface ListJobsParams {
  page?: number;
  per_page?: number;
  status?: JobStatus;
  post_id?: string;
  sort_by?: 'created_at' | 'started_at' | 'completed_at';
  sort_order?: 'asc' | 'desc';
}

export type SSEEventType =
  | 'step_started'
  | 'step_completed'
  | 'step_failed'
  | 'step_update'
  | 'job_completed'
  | 'job_failed'
  | 'review_required'
  | 'attachment_processing_failed'
  | 'heartbeat'
  | 'message';

export interface SSEEventPayload {
  job_id?: string;
  post_id?: string;
  post_number?: string;
  step?: string;
  status?: string;
  message?: string;
  error?: string;
  reason?: string;
  timestamp?: string;
  duration_seconds?: number;
  duration_ms?: number;
  total_duration_seconds?: number;
  total_duration_ms?: number;
  total_llm_cost_usd?: number;
  retry_count?: number;
  max_retries?: number;
  retryable?: boolean;
  domain?: string;
  subdomain?: string;
  topic?: string;
  domain_suggested?: string;
  subdomain_suggested?: string;
  suggested_domain?: string;
  suggested_subdomain?: string;
  confidence?: number;
  domain_confidence?: number;
  reasoning?: string;
}

export type TrackerStepKey =
  | 'received'
  | 'extraction'
  | 'analysis'
  | 'summarization'
  | 'classification'
  | 'embedding'
  | 'completed';

export type TrackerStepState = 'pending' | 'running' | 'completed' | 'failed' | 'review_required';

export interface TrackerStepView {
  key: TrackerStepKey;
  order: number;
  label: string;
  description: string;
  state: TrackerStepState;
  message?: string;
  timestamp?: string;
  durationSeconds?: number;
  error?: string;
}
