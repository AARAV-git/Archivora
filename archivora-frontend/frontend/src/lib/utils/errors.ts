import axios from 'axios';
import type { DuplicatePostInfo } from '@/types';

export interface NormalizedApiError {
  status: number;
  code: string;
  message: string;
  details?: Array<{ field?: string; message: string }>;
  isNetworkError: boolean;
  isUnauthorized: boolean;
  isConflict: boolean;
  duplicateInfo?: DuplicatePostInfo;
  retryAfterSeconds?: number;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    const isNetworkError = !error.response;
    const data = error.response?.data as Record<string, unknown> | undefined;

    const retryAfterRaw = error.response?.headers?.['retry-after'];
    const retryAfterSeconds = retryAfterRaw ? Number(retryAfterRaw) : undefined;

    // Duplicate 409 contract (supports both Blueprint §9.3 envelope and §10.4 flat duplicate payload)
    let duplicateInfo: DuplicatePostInfo | undefined;
    if (status === 409 && data) {
      const errObj = typeof data.error === 'object' && data.error ? (data.error as Record<string, unknown>) : undefined;
      const existingId =
        (data.existing_post_id as string | undefined) ??
        (errObj?.existing_post_id as string | undefined);
      const existingNum =
        (data.existing_post_number as string | undefined) ??
        (errObj?.existing_post_number as string | undefined);
      const postUrl =
        (data.post_url as string | undefined) ??
        (errObj?.post_url as string | undefined);
      if (existingId || existingNum || data.error === 'duplicate_post') {
        duplicateInfo = {
          message:
            (data.message as string) ||
            (errObj?.message as string) ||
            'This post has already been saved in your library.',
          existing_post_id: existingId,
          existing_post_number: existingNum,
          post_url: postUrl,
        };
      }
    }

    // Standard Archivora error envelope: { error: { code, message, details } }
    if (data && typeof data.error === 'object' && data.error !== null) {
      const err = data.error as Record<string, unknown>;
      const rawDetails = err.details;
      const details: Array<{ field?: string; message: string }> = [];

      if (Array.isArray(rawDetails)) {
        for (const item of rawDetails) {
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            details.push({
              field: typeof obj.field === 'string' ? obj.field : undefined,
              message: typeof obj.message === 'string' ? obj.message : String(obj),
            });
          }
        }
      } else if (rawDetails && typeof rawDetails === 'object') {
        const obj = rawDetails as Record<string, unknown>;
        if (typeof obj.message === 'string' || typeof obj.constraint === 'string') {
          details.push({
            field: typeof obj.field === 'string' ? obj.field : undefined,
            message: String(obj.message ?? obj.constraint),
          });
        }
      }

      return {
        status,
        code: typeof err.code === 'string' ? err.code : `HTTP_${status}`,
        message:
          typeof err.message === 'string'
            ? err.message
            : error.message || 'An unexpected error occurred.',
        details: details.length > 0 ? details : undefined,
        isNetworkError,
        isUnauthorized: status === 401,
        isConflict: status === 409,
        duplicateInfo,
        retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
      };
    }

    // FastAPI default detail format: { detail: string | ValidationError[] }
    if (data && data.detail !== undefined) {
      if (typeof data.detail === 'string') {
        return {
          status,
          code: status === 401 ? 'UNAUTHORIZED' : `HTTP_${status}`,
          message: data.detail,
          isNetworkError,
          isUnauthorized: status === 401,
          isConflict: status === 409,
          duplicateInfo,
        };
      }
      if (Array.isArray(data.detail)) {
        const details = data.detail.map((item: unknown) => {
          if (item && typeof item === 'object') {
            const d = item as Record<string, unknown>;
            const loc = Array.isArray(d.loc) ? d.loc.map(String).join('.') : undefined;
            return {
              field: loc,
              message: typeof d.msg === 'string' ? d.msg : 'Invalid value',
            };
          }
          return { message: String(item) };
        });
        return {
          status,
          code: 'VALIDATION_ERROR',
          message: details[0]?.message || 'Validation failed.',
          details,
          isNetworkError,
          isUnauthorized: status === 401,
          isConflict: status === 409,
          duplicateInfo,
        };
      }
    }

    return {
      status,
      code: isNetworkError ? 'NETWORK_ERROR' : `HTTP_${status}`,
      message: isNetworkError
        ? 'Cannot reach the Archivora backend API. Verify that the server is running and NEXT_PUBLIC_API_URL is configured.'
        : duplicateInfo?.message ||
          (typeof data?.message === 'string' ? data.message : error.message) ||
          'Request failed.',
      isNetworkError,
      isUnauthorized: status === 401,
      isConflict: status === 409,
      duplicateInfo,
      retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    };
  }

  if (error instanceof Error) {
    return {
      status: 0,
      code: 'CLIENT_ERROR',
      message: error.message,
      isNetworkError: false,
      isUnauthorized: false,
      isConflict: false,
    };
  }

  return {
    status: 0,
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred.',
    isNetworkError: false,
    isUnauthorized: false,
    isConflict: false,
  };
}
