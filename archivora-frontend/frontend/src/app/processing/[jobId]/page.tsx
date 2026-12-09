'use client';

import { use } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { ProcessingTimeline } from '@/components/processing/ProcessingTimeline';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useJobLiveTracker } from '@/lib/hooks/useProcessing';
import { ROUTES } from '@/lib/utils/constants';

export default function ProcessingJobPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = use(params);
  const {
    jobQuery,
    job,
    liveEvents,
    reviewPrompt,
    streamConnected,
    streamConnecting,
    reconnectAttempt,
    retryJob,
    isRetrying,
  } = useJobLiveTracker(jobId);

  return (
    <AppShell>
      <PageHeader
        title="Processing Status"
        description="Live step-by-step progress powered by Server-Sent Events and PostgreSQL job state."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Processing History', href: '/processing' },
          { label: job?.post_number || `Job ${jobId.slice(0, 8)}` },
        ]}
        actions={
          <Link href={ROUTES.processing}>
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All jobs
            </Button>
          </Link>
        }
      />

      {jobQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      ) : jobQuery.isError || !job ? (
        <ErrorState
          title="Could not load processing job"
          error={jobQuery.error}
          onRetry={() => void jobQuery.refetch()}
        />
      ) : (
        <ProcessingTimeline
          job={job}
          liveEvents={liveEvents}
          streamConnected={streamConnected}
          streamConnecting={streamConnecting}
          reconnectAttempt={reconnectAttempt}
          reviewPrompt={reviewPrompt}
          onRetry={retryJob}
          isRetrying={isRetrying}
          onRefresh={() => void jobQuery.refetch()}
        />
      )}
    </AppShell>
  );
}
