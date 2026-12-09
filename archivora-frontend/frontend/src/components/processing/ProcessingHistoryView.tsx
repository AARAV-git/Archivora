'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowRight, RefreshCw } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabOption } from '@/components/ui/Tabs';
import { processingApi } from '@/lib/api/processing';
import { useProcessingJobs } from '@/lib/hooks/useProcessing';
import { normalizeApiError } from '@/lib/utils/errors';
import {
  formatAbsoluteDateTime,
  formatDuration,
  formatRelativeTime,
} from '@/lib/utils/formatters';
import { ROUTES } from '@/lib/utils/constants';
import { useUiStore } from '@/stores/uiStore';
import type { JobStatus } from '@/types';

type FilterTab = 'all' | 'pending' | 'running' | 'completed' | 'failed' | 'review_required';

const FILTER_TABS: ReadonlyArray<TabOption<FilterTab>> = [
  { id: 'all', label: 'All Jobs' },
  { id: 'pending', label: 'Queued' },
  { id: 'running', label: 'Running' },
  { id: 'completed', label: 'Completed' },
  { id: 'review_required', label: 'Review Needed' },
  { id: 'failed', label: 'Failed' },
];

export function ProcessingHistoryView() {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [page, setPage] = useState(1);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const { addToast, devPreviewEnabled } = useUiStore();

  const statusParam: JobStatus | undefined =
    filter === 'all' ? undefined : (filter as JobStatus);

  const jobsQuery = useProcessingJobs({
    page,
    per_page: 20,
    status: statusParam,
    sort_by: 'created_at',
    sort_order: 'desc',
  });

  const handleRetry = async (jobId: string) => {
    if (devPreviewEnabled) {
      addToast({
        variant: 'info',
        title: 'Preview fixture only',
        description: 'Retry requires a connected FastAPI backend.',
      });
      return;
    }
    setRetryingId(jobId);
    try {
      await processingApi.retryJob(jobId);
      addToast({ variant: 'info', title: 'Job retry started' });
      void jobsQuery.refetch();
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not retry job',
        description: normalizeApiError(err).message,
      });
    } finally {
      setRetryingId(null);
    }
  };

  const jobs = jobsQuery.data?.data ?? [];
  const pagination = jobsQuery.data?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={FILTER_TABS}
          activeTab={filter}
          onChange={(next) => {
            setFilter(next);
            setPage(1);
          }}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => void jobsQuery.refetch()}
          disabled={jobsQuery.isFetching}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${jobsQuery.isFetching ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {jobsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : jobsQuery.isError ? (
        <ErrorState
          title="Unable to load processing jobs"
          error={jobsQuery.error}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title={
            filter === 'all'
              ? 'No processing jobs yet'
              : `No ${filter.replace('_', ' ')} jobs`
          }
          description="Submit a LinkedIn post URL or screenshot to track its extraction, summarization, and classification jobs here."
          action={
            <Link href={ROUTES.submitLink}>
              <Button variant="primary" size="sm">
                Add Content
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {jobs.map((job) => (
              <Card key={job.id} className="transition-colors hover:border-slate-300">
                <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={ROUTES.processingJob(job.id)}
                        className="font-mono text-sm font-bold text-[#001D35] hover:text-[#008E6B]"
                      >
                        {job.post_number || `Job ${job.id.slice(0, 8)}`}
                      </Link>
                      <StatusBadge status={job.status} />
                      {job.current_step && (
                        <span className="text-xs font-medium text-slate-500 capitalize">
                          Step: {job.current_step}
                        </span>
                      )}
                      {job.ingestion_method && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
                          {job.ingestion_method.replace('_', ' ')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span title={formatAbsoluteDateTime(job.created_at)}>
                        Submitted {formatRelativeTime(job.created_at)}
                      </span>
                      {job.completed_at && (
                        <span title={formatAbsoluteDateTime(job.completed_at)}>
                          Completed {formatRelativeTime(job.completed_at)}
                        </span>
                      )}
                      {job.total_duration_seconds !== null &&
                        job.total_duration_seconds !== undefined && (
                          <span>Duration: {formatDuration(job.total_duration_seconds)}</span>
                        )}
                      {job.retry_count > 0 && <span>Retries: {job.retry_count}</span>}
                    </div>

                    {job.error_message && (
                      <p className="text-xs text-red-700 line-clamp-2">{job.error_message}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {job.status === 'failed' &&
                      (job.max_retries === undefined || job.retry_count < job.max_retries) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleRetry(job.id)}
                          isLoading={retryingId === job.id}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Retry
                        </Button>
                      )}

                    {job.status === 'completed' && job.post_id && (
                      <Link href={ROUTES.contentDetail(job.post_id)}>
                        <Button variant="outline" size="sm">
                          View Post
                        </Button>
                      </Link>
                    )}

                    <Link href={ROUTES.processingJob(job.id)}>
                      <Button variant="navy" size="sm">
                        Inspect
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500">
                Page {pagination.page} of {pagination.total_pages} ({pagination.total_items} jobs)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!pagination.has_prev}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!pagination.has_next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
