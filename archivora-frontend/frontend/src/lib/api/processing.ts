import { apiClient, getApiBaseUrl, toBackendPaging, toPaginationMeta } from './client';
import type {
  JobStatus,
  JobStepRecord,
  ListJobsParams,
  PaginatedResponse,
  ProcessingJob,
} from '@/types';

interface BackendJobOut {
  id: string;
  post_id: string;
  kind: string;
  status: JobStatus;
  current_stage: string | null;
  progress: number;
  step_states?: Record<string, { status?: string; error?: string; message?: string; duration_seconds?: number }>;
  error_code?: string | null;
  error_message?: string | null;
  attempts: number;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
}

interface BackendPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface RetryJobResponse {
  new_job_id?: string;
  id?: string;
  job?: { id: string; status: string };
  status: string;
}

function mapBackendJob(raw: BackendJobOut): ProcessingJob {
  const stepsCompleted: JobStepRecord[] = [];
  const stepsFailed: JobStepRecord[] = [];
  if (raw.step_states) {
    for (const [step, state] of Object.entries(raw.step_states)) {
      if (state?.status === 'completed') {
        stepsCompleted.push({ step, duration_seconds: state.duration_seconds, message: state.message });
      } else if (state?.status === 'failed') {
        stepsFailed.push({ step, error: state.error, message: state.message });
      }
    }
  }

  return {
    id: raw.id,
    post_id: raw.post_id,
    post_number: raw.post_id.slice(0, 8).toUpperCase(),
    status: raw.status,
    current_step: raw.current_stage,
    steps_completed: stepsCompleted,
    steps_failed: stepsFailed,
    error_message: raw.error_message ?? null,
    retry_count: raw.attempts ?? 0,
    started_at: raw.started_at ?? null,
    completed_at: raw.finished_at ?? null,
    created_at: raw.created_at,
    ingestion_method: raw.kind,
  };
}

export const processingApi = {
  async listJobs(params?: ListJobsParams): Promise<PaginatedResponse<ProcessingJob>> {
    const paging = toBackendPaging(params?.page, params?.per_page);
    const { data } = await apiClient.get<BackendPage<BackendJobOut>>('/jobs', {
      params: {
        limit: paging.limit,
        offset: paging.offset,
        ...(params?.status ? { status: params.status } : {}),
      },
    });
    return {
      data: (data.items ?? []).map(mapBackendJob),
      pagination: toPaginationMeta(data.total ?? 0, data.limit ?? paging.limit, data.offset ?? paging.offset),
    };
  },

  async getJob(jobId: string): Promise<ProcessingJob> {
    const { data } = await apiClient.get<BackendJobOut>(`/jobs/${jobId}`);
    return mapBackendJob(data);
  },

  async retryJob(jobId: string): Promise<RetryJobResponse> {
    const { data } = await apiClient.post<{ job_id: string; status: string }>(
      `/jobs/${jobId}/retry`,
    );
    return {
      new_job_id: data.job_id,
      id: data.job_id,
      status: data.status,
    };
  },

  getJobStreamUrl(jobId: string): string {
    return `${getApiBaseUrl()}/jobs/${jobId}/events`;
  },
};
