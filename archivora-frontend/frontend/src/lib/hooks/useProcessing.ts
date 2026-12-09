'use client';

import { useCallback, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { processingApi } from '@/lib/api/processing';
import { DEV_PREVIEW_JOBS } from '@/lib/adapters/devPreviewAdapter';
import { normalizeApiError } from '@/lib/utils/errors';
import { ROUTES } from '@/lib/utils/constants';
import { useProcessingStore } from '@/stores/processingStore';
import { useUiStore } from '@/stores/uiStore';
import { useSSE, type SSEMessage } from './useSSE';
import type { ListJobsParams, ProcessingJob, SSEEventPayload } from '@/types';

const TERMINAL_JOB_STATUSES = new Set(['completed', 'partially_completed', 'failed', 'cancelled']);

export function useProcessingJobs(params?: ListJobsParams) {
  const { devPreviewEnabled } = useUiStore();

  return useQuery({
    queryKey: ['jobs', 'list', params, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) {
        const filtered = params?.status
          ? DEV_PREVIEW_JOBS.filter((j) => j.status === params.status)
          : DEV_PREVIEW_JOBS;
        return {
          data: filtered,
          pagination: {
            page: 1,
            per_page: 20,
            total_items: filtered.length,
            total_pages: 1,
            has_next: false,
            has_prev: false,
          },
        };
      }
      return processingApi.listJobs(params);
    },
    refetchInterval: (query) => {
      if (devPreviewEnabled) return false;
      const items = query.state.data?.data ?? [];
      const hasActive = items.some((job) => !TERMINAL_JOB_STATUSES.has(job.status));
      return hasActive ? 10_000 : false;
    },
  });
}

export function useProcessingJob(jobId: string) {
  const { devPreviewEnabled } = useUiStore();
  const upsertJob = useProcessingStore((s) => s.upsertJob);

  const query = useQuery<ProcessingJob>({
    queryKey: ['jobs', 'detail', jobId, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) {
        const match = DEV_PREVIEW_JOBS.find((j) => j.id === jobId);
        if (!match) {
          throw new Error(`Preview processing job "${jobId}" not found.`);
        }
        return match;
      }
      return processingApi.getJob(jobId);
    },
    enabled: Boolean(jobId),
  });

  useEffect(() => {
    if (query.data) {
      upsertJob(query.data);
    }
  }, [query.data, upsertJob]);

  return query;
}

export function useJobLiveTracker(jobId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { addToast, devPreviewEnabled } = useUiStore();
  const { trackedJobs, pushEvent, setStreamConnected } = useProcessingStore();

  const jobQuery = useProcessingJob(jobId);
  const job = jobQuery.data;
  const entry = trackedJobs[jobId];
  const isTerminal = job ? TERMINAL_JOB_STATUSES.has(job.status) : false;

  const shouldConnectSSE = Boolean(
    jobId && !devPreviewEnabled && job && !isTerminal && job.status !== 'review_required',
  );

  const handleSseMessage = useCallback(
    (msg: SSEMessage<SSEEventPayload>) => {
      if (msg.event === 'heartbeat') return;
      pushEvent(jobId, msg.event, msg.data);

      if (msg.event === 'job_completed' || (msg.event === 'done' && msg.data.status === 'completed')) {
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'list'] });
        void queryClient.invalidateQueries({ queryKey: ['posts'] });
        void queryClient.invalidateQueries({ queryKey: ['repository'] });
        void queryClient.invalidateQueries({ queryKey: ['stats'] });
        addToast({
          variant: 'success',
          title: 'Processing completed',
          description: msg.data.post_number
            ? `${msg.data.post_number} is now organized in your repository.`
            : 'Your content is ready to view.',
        });
      } else if (msg.event === 'job_failed' || (msg.event === 'done' && msg.data.status === 'failed')) {
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'list'] });
        addToast({
          variant: 'error',
          title: 'Processing failed',
          description: msg.data.error ?? 'A processing step encountered an error.',
        });
      } else if (msg.event === 'review_required' || (msg.event === 'done' && msg.data.status === 'review_required')) {
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
        addToast({
          variant: 'info',
          title: 'Classification review needed',
          description: msg.data.reason ?? 'Please confirm the suggested domain and topic.',
        });
      } else if (msg.event === 'step_completed' || msg.event === 'step_failed' || msg.event === 'progress') {
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
      }
    },
    [addToast, jobId, pushEvent, queryClient],
  );

  const sse = useSSE<SSEEventPayload>({
    url: shouldConnectSSE ? processingApi.getJobStreamUrl(jobId) : null,
    enabled: shouldConnectSSE,
    reconnect: true,
    terminalEvents: ['job_completed', 'job_failed', 'review_required', 'done'],
    onOpen: () => {
      setStreamConnected(jobId, true);
      void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
    },
    onMessage: handleSseMessage,
    onError: () => {
      setStreamConnected(jobId, false);
    },
  });

  useEffect(() => {
    setStreamConnected(jobId, sse.isConnected);
  }, [jobId, sse.isConnected, setStreamConnected]);

  const retryMutation = useMutation({
    mutationFn: async () => {
      if (devPreviewEnabled) {
        throw new Error('Retry requires a connected FastAPI backend.');
      }
      return processingApi.retryJob(jobId);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      const nextJobId = res.new_job_id ?? res.job?.id ?? res.id;
      addToast({
        variant: 'info',
        title: 'Retry scheduled',
        description: 'Starting a fresh processing attempt.',
      });
      if (nextJobId && nextJobId !== jobId) {
        router.push(ROUTES.processingJob(nextJobId));
      } else {
        void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
      }
    },
    onError: (err) => {
      addToast({
        variant: 'error',
        title: 'Retry failed',
        description: normalizeApiError(err).message,
      });
    },
  });

  return {
    jobQuery,
    job,
    liveEvents: entry?.events ?? [],
    reviewPrompt: entry?.reviewPrompt ?? null,
    streamConnected: sse.isConnected,
    streamConnecting: sse.isConnecting,
    streamError: sse.error,
    reconnectAttempt: sse.reconnectAttempt,
    retryJob: retryMutation.mutateAsync,
    isRetrying: retryMutation.isPending,
  };
}
