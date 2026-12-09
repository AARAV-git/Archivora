'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { Tag } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { PostCard } from '@/components/repository/PostCard';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTopicPosts } from '@/lib/hooks/useRepository';
import { ROUTES } from '@/lib/utils/constants';

export default function TopicDetailPage({
  params,
}: {
  params: Promise<{ domainSlug: string; topicSlug: string }>;
}) {
  const { domainSlug, topicSlug } = use(params);
  const decodedDomain = decodeURIComponent(domainSlug);
  const decodedTopic = decodeURIComponent(topicSlug);
  const [page, setPage] = useState(1);

  const query = useTopicPosts(decodedDomain, decodedTopic, page);
  const domain = query.data?.data.domain;
  const topic = query.data?.data.topic;
  const posts = query.data?.data.posts ?? [];
  const pagination = query.data?.pagination;

  const domainTitle = domain?.name ?? decodedDomain;
  const topicTitle = topic?.name ?? decodedTopic;

  return (
    <AppShell>
      <PageHeader
        title={topicTitle}
        description={
          topic?.description ?? `Saved posts filed under ${domainTitle} › ${topicTitle}.`
        }
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Repository', href: '/repository' },
          { label: domainTitle, href: `/repository/${encodeURIComponent(decodedDomain)}` },
          { label: topicTitle },
        ]}
        actions={
          <Link href={ROUTES.submitLink}>
            <Button variant="primary" size="sm">
              Add Content
            </Button>
          </Link>
        }
      />

      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title={`Unable to load ${topicTitle}`}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<Tag className="h-5 w-5" />}
          title="No posts in this topic yet"
          description="Posts classified under this topic will appear here automatically."
          action={
            <Link href={`/repository/${encodeURIComponent(decodedDomain)}`}>
              <Button variant="outline" size="sm">
                Back to {domainTitle}
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>

          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500">
                Page {pagination.page} of {pagination.total_pages} ({pagination.total_items} posts)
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
        </div>
      )}
    </AppShell>
  );
}
