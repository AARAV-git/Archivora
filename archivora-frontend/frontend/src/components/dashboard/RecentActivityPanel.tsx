'use client';

import Link from 'next/link';
import { Activity, AlertTriangle, ArrowRight } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDuration, formatRelativeTime } from '@/lib/utils/formatters';
import { ROUTES } from '@/lib/utils/constants';
import type { ProcessingJob } from '@/types';

interface RecentActivityPanelProps {
  jobs: ProcessingJob[];
  isLoading: boolean;
}

export function RecentActivityPanel({ jobs, isLoading }: RecentActivityPanelProps) {
  const attentionJobs = jobs.filter(
    (j) => j.status === 'failed' || j.status === 'review_required',
  );

  return (
    <div className="space-y-5">
      {/* Jobs requiring attention */}
      <Card
        className={
          attentionJobs.length > 0 ? 'border-amber-200 bg-amber-50/20' : undefined
        }
      >
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`h-4 w-4 ${
                attentionJobs.length > 0 ? 'text-amber-600' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <CardTitle>Jobs Requiring Attention</CardTitle>
          </div>
          <Link
            href={ROUTES.processing}
            className="text-xs font-semibold text-[#008E6B] hover:text-[#007358]"
          >
            All jobs
          </Link>
        </CardHeader>

        <CardContent className="pt-4">
          {isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : attentionJobs.length === 0 ? (
            <p className="text-xs text-slate-500">
              All recent processing jobs are healthy. Failed or low-confidence classification jobs
              will appear here.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {attentionJobs.map((job) => (
                <li key={job.id}>
                  <Link
                    href={ROUTES.processingJob(job.id)}
                    className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white p-3 hover:border-amber-300 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#001D35]">
                          {job.post_number || job.id.slice(0, 8)}
                        </span>
                        <StatusBadge status={job.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600 truncate">
                        {job.error_message ||
                          (job.status === 'review_required'
                            ? 'Classification review requested before publishing.'
                            : 'Click to inspect failure details or retry.')}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recent Processing Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <CardTitle>Recent Processing Activity</CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Live status of recent ingestion and AI jobs
            </p>
          </div>
          <Link
            href={ROUTES.processing}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#008E6B] hover:text-[#007358]"
          >
            History
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>

        <CardContent className="pt-4">
          {isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No processing jobs yet"
              description="Submitted links and screenshots will appear here with real-time pipeline status."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {jobs.map((job) => (
                <li key={job.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    href={ROUTES.processingJob(job.id)}
                    className="flex items-center justify-between gap-2 rounded-lg p-1.5 -mx-1.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-medium text-[#001D35]">
                          {job.post_number || job.id.slice(0, 8)}
                        </span>
                        {job.current_step && (
                          <span className="text-[11px] text-slate-500 capitalize">
                            • {job.current_step}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatRelativeTime(job.created_at)}
                        {job.total_duration_seconds
                          ? ` • ${formatDuration(job.total_duration_seconds)}`
                          : ''}
                      </p>
                    </div>
                    <StatusBadge status={job.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
