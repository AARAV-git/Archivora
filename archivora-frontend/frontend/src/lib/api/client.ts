import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/authStore';
import type { AuthTokens, PaginationMeta, RefreshTokenResponse } from '@/types';

const DEFAULT_API_URL = 'http://localhost:8000/api/v1';

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return '/api/v1';
  }
  return DEFAULT_API_URL;
}

export function getBackendOriginUrl(): string {
  return getApiBaseUrl().replace(/\/api\/v1$/, '');
}

export function toBackendPaging(page = 1, perPage = 20): { limit: number; offset: number } {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, Math.min(100, perPage));
  return {
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
}

export function toPaginationMeta(total: number, limit: number, offset: number): PaginationMeta {
  const safeLimit = Math.max(1, limit);
  const page = Math.floor(Math.max(0, offset) / safeLimit) + 1;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  return {
    page,
    per_page: safeLimit,
    total_items: total,
    total_pages: totalPages,
    has_next: offset + safeLimit < total,
    has_prev: page > 1,
  };
}

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 30_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshInFlight: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const { tokens, setTokens, clearSession } = useAuthStore.getState();
  if (!tokens?.refresh_token) {
    clearSession();
    return null;
  }

  try {
    const response = await axios.post<RefreshTokenResponse | AuthTokens>(
      `${getApiBaseUrl()}/auth/refresh`,
      { refresh_token: tokens.refresh_token },
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': generateRequestId(),
        },
        timeout: 15_000,
      },
    );

    const payload = response.data as Partial<RefreshTokenResponse & AuthTokens> | undefined;
    const newTokens: AuthTokens | undefined = payload?.token
      ? payload.token
      : payload?.access_token
        ? {
            access_token: payload.access_token,
            refresh_token: payload.refresh_token ?? tokens.refresh_token,
            token_type: payload.token_type ?? 'bearer',
            expires_in: payload.expires_in ?? 900,
          }
        : undefined;

    if (!newTokens?.access_token) {
      clearSession();
      return null;
    }

    setTokens(newTokens);
    return newTokens.access_token;
  } catch {
    clearSession();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.dispatchEvent(
        new CustomEvent('archivora:session-expired', { detail: { next } }),
      );
    }
    return null;
  }
}

export async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = attemptTokenRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().tokens?.access_token;
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (!config.headers['X-Request-ID']) {
    config.headers['X-Request-ID'] = generateRequestId();
  }
  return config;
});

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableConfig | undefined;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url ?? '';

    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      const newToken = await refreshAccessTokenSingleFlight();
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);
