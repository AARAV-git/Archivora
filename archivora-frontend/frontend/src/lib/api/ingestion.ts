import { apiClient, getApiBaseUrl } from './client';
import type {
  IngestionMethod,
  ProcessingStatus,
  SubmitLinkPayload,
  SubmitPostResponse,
  SubmitScreenshotPayload,
} from '@/types';

interface BackendIngestionResponse {
  job_id: string;
  content_id: string;
  kind: string;
  status: ProcessingStatus;
  events_url: string;
  status_url: string;
  reused?: boolean;
}

const SCREENSHOT_ENDPOINT =
  process.env.NEXT_PUBLIC_SCREENSHOT_SUBMIT_ENDPOINT?.trim() || '/ingestions/screenshots';

function mapIngestionResponse(
  raw: BackendIngestionResponse | SubmitPostResponse,
  meta: {
    ingestion_method: IngestionMethod;
    source_url?: string | null;
    attachments_count?: number;
  },
): SubmitPostResponse {
  if ('data' in raw && 'job' in raw) {
    return raw;
  }

  const origin = getApiBaseUrl().replace(/\/api\/v1$/, '');
  const streamUrl = raw.events_url.startsWith('http')
    ? raw.events_url
    : `${origin}${raw.events_url}`;

  return {
    data: {
      id: raw.content_id,
      post_number: raw.content_id.slice(0, 8).toUpperCase(),
      processing_status: raw.status,
      ingestion_method: meta.ingestion_method,
      source_url: meta.source_url ?? null,
      attachments_count: meta.attachments_count ?? 0,
      created_at: new Date().toISOString(),
    },
    job: {
      id: raw.job_id,
      status: raw.status,
      stream_url: streamUrl,
    },
  };
}

export const ingestionApi = {
  async submitLink(payload: SubmitLinkPayload): Promise<SubmitPostResponse> {
    const rawText = payload.original_text?.trim() || payload.notes?.trim() || '';
    const text = rawText.length >= 20 ? rawText : undefined;

    const { data } = await apiClient.post<BackendIngestionResponse | SubmitPostResponse>(
      '/ingestions/link',
      {
        url: payload.source_url?.trim(),
        ...(text ? { text } : {}),
        ...(payload.author_name?.trim() ? { author_name: payload.author_name.trim() } : {}),
      },
    );

    const mapped = mapIngestionResponse(data, {
      ingestion_method: payload.ingestion_method,
      source_url: payload.source_url,
      attachments_count: payload.attachments?.length ?? 0,
    });

    if (payload.attachments && payload.attachments.length > 0 && mapped.data.id) {
      for (const file of payload.attachments) {
        const formData = new FormData();
        formData.append('file', file);
        await apiClient.post(`/content/${mapped.data.id}/attachments`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 60_000,
        });
      }
    }

    return mapped;
  },

  async submitScreenshot(
    payload: SubmitScreenshotPayload,
    onUploadProgress?: (percent: number) => void,
  ): Promise<SubmitPostResponse> {
    const formData = new FormData();
    formData.append('file', payload.file);

    const { data } = await apiClient.post<BackendIngestionResponse | SubmitPostResponse>(
      SCREENSHOT_ENDPOINT,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60_000,
        onUploadProgress: (event) => {
          if (!onUploadProgress || !event.total) return;
          const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
          onUploadProgress(pct);
        },
      },
    );

    return mapIngestionResponse(data, {
      ingestion_method: 'screenshot',
      source_url: payload.source_url ?? null,
      attachments_count: 1,
    });
  },
};
