'use client';

import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import {
  DashboardQuickActions,
  DashboardStatsGrid,
} from '@/components/dashboard/DashboardStats';
import { RecentActivityPanel } from '@/components/dashboard/RecentActivityPanel';
import { RecentPostsList } from '@/components/dashboard/RecentPostsList';
import { Button } from '@/components/ui/Button';
import { useProcessingJobs } from '@/lib/hooks/useProcessing';
import {
  useDashboardStats,
  usePostsList,
  useRepositoryTree,
} from '@/lib/hooks/useRepository';
import { ROUTES } from '@/lib/utils/constants';

export default function DashboardPage() {
  const statsQuery = useDashboardStats();
  const treeQuery = useRepositoryTree(false);
  const postsQuery = usePostsList({ per_page: 5, sort_by: 'created_at', sort_order: 'desc' });
  const jobsQuery = useProcessingJobs({ per_page: 5, sort_by: 'created_at', sort_order: 'desc' });

  const refreshAll = () => {
    void statsQuery.refetch();
    void treeQuery.refetch();
    void postsQuery.refetch();
    void jobsQuery.refetch();
  };

  const hasFatalError =
    statsQuery.isError && postsQuery.isError && jobsQuery.isError;

  return (
    <AppShell>
      <PageHeader
        title="Knowledge Dashboard"
        description="Overview of your saved LinkedIn knowledge, organized domains, and processing pipeline."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={statsQuery.isFetching || postsQuery.isFetching}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  statsQuery.isFetching ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Link href={ROUTES.submitScreenshot}>
              <Button variant="outline" size="sm">
                Upload Screenshot
              </Button>
            </Link>
            <Link href={ROUTES.submitLink}>
              <Button variant="primary" size="sm">
                Save LinkedIn URL
              </Button>
            </Link>
          </>
        }
      />

      <div className="space-y-6">
        {hasFatalError ? (
          <ErrorState
            title="Could not load dashboard metrics"
            error={statsQuery.error || postsQuery.error}
            onRetry={refreshAll}
          />
        ) : null}

        <section aria-label="Key metrics">
          <DashboardStatsGrid
            stats={statsQuery.data}
            tree={treeQuery.data}
            isLoading={statsQuery.isLoading && !statsQuery.data}
          />
        </section>

        <section aria-label="Quick actions" className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#001D35]">Quick Actions</h2>
          <DashboardQuickActions />
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {postsQuery.isError && !postsQuery.data ? (
              <ErrorState
                title="Unable to load recent saved posts"
                error={postsQuery.error}
                onRetry={() => void postsQuery.refetch()}
              />
            ) : (
              <RecentPostsList
                posts={postsQuery.data?.data ?? []}
                isLoading={postsQuery.isLoading}
              />
            )}
          </div>
          <div className="lg:col-span-5">
            {jobsQuery.isError && !jobsQuery.data ? (
              <ErrorState
                title="Unable to load recent processing jobs"
                error={jobsQuery.error}
                onRetry={() => void jobsQuery.refetch()}
              />
            ) : (
              <RecentActivityPanel
                jobs={jobsQuery.data?.data ?? []}
                isLoading={jobsQuery.isLoading}
              />
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
