'use client';

import { use } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { PostDetailView } from '@/components/content/PostDetailView';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { usePostDetail } from '@/lib/hooks/useRepository';
import { ROUTES } from '@/lib/utils/constants';

export default function ContentDetailPage({
  params,
}: {
  params: Promise<{ contentId: string }>;
}) {
  const { contentId } = use(params);
  const query = usePostDetail(contentId);
  const post = query.data;

  const breadcrumbs = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Repository', href: '/repository' },
    ...(post?.domain
      ? [{ label: post.domain.name, href: `/repository/${encodeURIComponent(post.domain.slug)}` }]
      : []),
    { label: post?.post_number || 'Saved Post' },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Saved Knowledge Detail"
        breadcrumbs={breadcrumbs}
        actions={
          <Link href={ROUTES.repository}>
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Repository
            </Button>
          </Link>
        }
      />

      {query.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      ) : query.isError || !post ? (
        <ErrorState
          title="Could not load saved post"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <PostDetailView post={post} />
      )}
    </AppShell>
  );
}
