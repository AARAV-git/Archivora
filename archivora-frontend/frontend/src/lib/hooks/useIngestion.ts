'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { ingestionApi } from '@/lib/api/ingestion';
import { normalizeApiError } from '@/lib/utils/errors';
import { ROUTES } from '@/lib/utils/constants';
import { useUiStore } from '@/stores/uiStore';
import { useSubmissionStore } from '@/stores/submissionStore';
import type { DuplicatePostInfo, SubmitLinkPayload, SubmitScreenshotPayload } from '@/types';

export function useIngestion() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addToast, devPreviewEnabled } = useUiStore();
  const { clearLinkDraft, clearScreenshotDraft } = useSubmissionStore();
  const [duplicateInfo, setDuplicateInfo] = useState<DuplicatePostInfo | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const submitLinkMutation = useMutation({
    mutationFn: async (payload: SubmitLinkPayload) => {
      if (devPreviewEnabled) {
        throw new Error(
          'Submission is disabled in Development Preview Mode. Sign in against your live FastAPI backend to ingest new posts.',
        );
      }
      setDuplicateInfo(null);
      return ingestionApi.submitLink(payload);
    },
    onSuccess: (res) => {
      clearLinkDraft();
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['stats'] });
      addToast({
        variant: 'info',
        title: 'Submission received',
        description: `${res.data.post_number} queued for AI processing.`,
      });
      router.push(ROUTES.processingJob(res.job.id));
    },
    onError: (err) => {
      const normalized = normalizeApiError(err);
      if (normalized.isConflict && normalized.duplicateInfo) {
        setDuplicateInfo(normalized.duplicateInfo);
        addToast({
          variant: 'warning',
          title: 'Duplicate post detected',
          description: normalized.duplicateInfo.existing_post_number
            ? `Already saved as ${normalized.duplicateInfo.existing_post_number}.`
            : normalized.duplicateInfo.message,
        });
      } else {
        addToast({
          variant: 'error',
          title: 'Submission failed',
          description: normalized.message,
        });
      }
    },
  });

  const submitScreenshotMutation = useMutation({
    mutationFn: async (payload: SubmitScreenshotPayload) => {
      if (devPreviewEnabled) {
        throw new Error(
          'Screenshot upload is disabled in Development Preview Mode. Sign in against your live FastAPI backend to upload screenshots.',
        );
      }
      setDuplicateInfo(null);
      setUploadProgress(0);
      return ingestionApi.submitScreenshot(payload, (pct) => setUploadProgress(pct));
    },
    onSuccess: (res) => {
      setUploadProgress(100);
      clearScreenshotDraft();
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['stats'] });
      addToast({
        variant: 'info',
        title: 'Screenshot uploaded',
        description: `${res.data.post_number} queued for OCR & AI analysis.`,
      });
      router.push(ROUTES.processingJob(res.job.id));
    },
    onError: (err) => {
      setUploadProgress(null);
      const normalized = normalizeApiError(err);
      if (normalized.isConflict && normalized.duplicateInfo) {
        setDuplicateInfo(normalized.duplicateInfo);
        addToast({
          variant: 'warning',
          title: 'Duplicate screenshot detected',
          description: normalized.duplicateInfo.message,
        });
      } else {
        addToast({
          variant: 'error',
          title: 'Screenshot upload failed',
          description: normalized.message,
        });
      }
    },
  });

  return {
    duplicateInfo,
    clearDuplicateInfo: () => setDuplicateInfo(null),
    uploadProgress,
    submitLink: submitLinkMutation.mutateAsync,
    isSubmittingLink: submitLinkMutation.isPending,
    linkError: submitLinkMutation.error ? normalizeApiError(submitLinkMutation.error) : null,
    submitScreenshot: submitScreenshotMutation.mutateAsync,
    isSubmittingScreenshot: submitScreenshotMutation.isPending,
    screenshotError: submitScreenshotMutation.error
      ? normalizeApiError(submitScreenshotMutation.error)
      : null,
  };
}
