'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/lib/api/auth';
import { normalizeApiError, type NormalizedApiError } from '@/lib/utils/errors';
import { ROUTES } from '@/lib/utils/constants';
import { DEV_PREVIEW_USER } from '@/lib/adapters/devPreviewAdapter';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import type { LoginRequest, RegisterRequest } from '@/types';

export function useAuth() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, tokens, isAuthenticated, hydrated, setSession, clearSession } = useAuthStore();
  const { addToast, devPreviewEnabled, setDevPreviewEnabled } = useUiStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<NormalizedApiError | null>(null);

  const login = useCallback(
    async (credentials: LoginRequest, redirectTo: string = ROUTES.dashboard) => {
      setIsSubmitting(true);
      setAuthError(null);
      try {
        const res = await authApi.login(credentials);
        setDevPreviewEnabled(false);
        setSession(res.data, res.token);
        addToast({
          variant: 'success',
          title: 'Welcome back',
          description: `Signed in as ${res.data.full_name}.`,
        });
        router.replace(redirectTo);
        return true;
      } catch (err) {
        const normalized = normalizeApiError(err);
        setAuthError(normalized);
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [addToast, router, setDevPreviewEnabled, setSession],
  );

  const register = useCallback(
    async (payload: RegisterRequest, redirectTo: string = ROUTES.dashboard) => {
      setIsSubmitting(true);
      setAuthError(null);
      try {
        const res = await authApi.register(payload);
        setDevPreviewEnabled(false);
        setSession(res.data, res.token);
        addToast({
          variant: 'success',
          title: 'Account created',
          description: 'Your Archivora knowledge workspace is ready.',
        });
        router.replace(redirectTo);
        return true;
      } catch (err) {
        const normalized = normalizeApiError(err);
        setAuthError(normalized);
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [addToast, router, setDevPreviewEnabled, setSession],
  );

  const logout = useCallback(() => {
    clearSession();
    setDevPreviewEnabled(false);
    queryClient.clear();
    addToast({
      variant: 'info',
      title: 'Signed out',
      description: 'Your session has been cleared.',
    });
    router.replace(ROUTES.login);
  }, [addToast, clearSession, queryClient, router, setDevPreviewEnabled]);

  const enterDevPreview = useCallback(
    (redirectTo: string = ROUTES.dashboard) => {
      setDevPreviewEnabled(true);
      queryClient.clear();
      addToast({
        variant: 'info',
        title: 'Development Preview Enabled',
        description: 'Viewing isolated sample data (not connected to live backend).',
      });
      router.replace(redirectTo);
    },
    [addToast, queryClient, router, setDevPreviewEnabled],
  );

  const exitDevPreview = useCallback(() => {
    setDevPreviewEnabled(false);
    queryClient.clear();
    router.replace(ROUTES.login);
  }, [queryClient, router, setDevPreviewEnabled]);

  const effectiveUser = isAuthenticated ? user : devPreviewEnabled ? DEV_PREVIEW_USER : null;

  return {
    user: effectiveUser,
    tokens,
    isAuthenticated,
    hydrated,
    devPreviewEnabled,
    canAccessApp: isAuthenticated || devPreviewEnabled,
    isSubmitting,
    authError,
    setAuthError,
    login,
    register,
    logout,
    enterDevPreview,
    exitDevPreview,
  };
}
