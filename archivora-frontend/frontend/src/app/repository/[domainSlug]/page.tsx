'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { FolderPlus, FolderTree, Tag } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { PostCard } from '@/components/repository/PostCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import {
  useDomainPosts,
  useRepositoryTree,
  useTaxonomyMutations,
} from '@/lib/hooks/useRepository';
import { ROUTES } from '@/lib/utils/constants';

export default function DomainDetailPage({
  params,
}: {
  params: Promise<{ domainSlug: string }>;
}) {
  const { domainSlug } = use(params);
  const decodedSlug = decodeURIComponent(domainSlug);
  const [page, setPage] = useState(1);
  const [topicDialogOpen, setTopicDialogOpen] = useState(false);
  const [topicName, setTopicName] = useState('');
  const [topicDesc, setTopicDesc] = useState('');

  const treeQuery = useRepositoryTree(true);
  const postsQuery = useDomainPosts(decodedSlug, page);
  const { createTopic, isCreatingTopic } = useTaxonomyMutations();

  const domainFromTree = treeQuery.data?.tree.find((d) => d.slug === decodedSlug);
  const domain = postsQuery.data?.data.domain;
  const domainTitle = domain?.name ?? domainFromTree?.name ?? decodedSlug;
  const topics = domainFromTree?.topics ?? [];
  const posts = postsQuery.data?.data.posts ?? [];
  const pagination = postsQuery.data?.pagination;

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const domainId = domain?.id ?? domainFromTree?.id;
    if (!domainId || !topicName.trim()) return;
    await createTopic({
      domainId,
      name: topicName.trim(),
      description: topicDesc.trim() || undefined,
    });
    setTopicName('');
    setTopicDesc('');
    setTopicDialogOpen(false);
  };

  return (
    <AppShell>
      <PageHeader
        title={domainTitle}
        description={
          domain?.description ??
          domainFromTree?.description ??
          'Browse topics and saved LinkedIn posts inside this domain.'
        }
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Repository', href: '/repository' },
          { label: domainTitle },
        ]}
        actions={
          <>
            {(domain?.id ?? domainFromTree?.id) && (
              <Button variant="outline" size="sm" onClick={() => setTopicDialogOpen(true)}>
                <FolderPlus className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
                New Topic
              </Button>
            )}
            <Link href={ROUTES.submitLink}>
              <Button variant="primary" size="sm">
                Add Content
              </Button>
            </Link>
          </>
        }
      />

      <div className="space-y-6">
        {/* Topics inside domain */}
        <section aria-label="Topics in this domain" className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[#001D35]">Topics ({topics.length})</h2>
          {topics.length === 0 ? (
            <p className="text-xs text-slate-500">
              No topics created under this domain yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {topics.map((topic) => (
                <Link
                  key={topic.id}
                  href={`/repository/${encodeURIComponent(decodedSlug)}/${encodeURIComponent(topic.slug)}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-[#001D35] hover:border-[#00A67E] hover:bg-[#ECFDF8] transition-colors shadow-2xs"
                >
                  <Tag className="h-3.5 w-3.5 text-[#00A67E]" aria-hidden="true" />
                  <span>{topic.name}</span>
                  <Badge variant="outline">{topic.post_count}</Badge>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Posts inside domain */}
        <section aria-label="Saved posts in domain" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#001D35]">
              Saved Posts ({pagination?.total_items ?? posts.length})
            </h2>
          </div>

          {postsQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          ) : postsQuery.isError ? (
            <ErrorState
              title={`Could not load posts for ${domainTitle}`}
              error={postsQuery.error}
              onRetry={() => void postsQuery.refetch()}
            />
          ) : posts.length === 0 ? (
            <EmptyState
              icon={<FolderTree className="h-5 w-5" />}
              title={`No posts in ${domainTitle} yet`}
              description="Submit a new LinkedIn post or reclassify an existing one into this domain."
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
              <div className="grid gap-4 md:grid-cols-2">
                {posts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>

              {pagination && pagination.total_pages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <p className="text-xs text-slate-500">
                    Page {pagination.page} of {pagination.total_pages}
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
        </section>
      </div>

      <Dialog
        open={topicDialogOpen}
        onClose={() => setTopicDialogOpen(false)}
        title={`Add Topic to ${domainTitle}`}
      >
        <form onSubmit={handleCreateTopic} className="space-y-4">
          <Input
            label="Topic name"
            placeholder="e.g. AI Agents & Tooling"
            value={topicName}
            onChange={(e) => setTopicName(e.target.value)}
            required
          />
          <Textarea
            label="Description (optional)"
            rows={3}
            value={topicDesc}
            onChange={(e) => setTopicDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTopicDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isCreatingTopic}
              disabled={topicName.trim().length < 2}
            >
              Create Topic
            </Button>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
