'use client';

import Link from 'next/link';
import { ArrowRight, Bookmark, Paperclip } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatRelativeTime, truncateText } from '@/lib/utils/formatters';
import { ROUTES } from '@/lib/utils/constants';
import type { PostSummary } from '@/types';

interface RecentPostsListProps {
  posts: PostSummary[];
  isLoading: boolean;
}

export function RecentPostsList({ posts, isLoading }: RecentPostsListProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div>
          <CardTitle>Recently Saved Content</CardTitle>
          <p className="mt-0.5 text-xs text-slate-500">
            Latest LinkedIn posts and screenshots in your library
          </p>
        </div>
        <Link
          href={ROUTES.repository}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#008E6B] hover:text-[#007358]"
        >
          View repository
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </CardHeader>

      <CardContent className="flex-1 pt-4">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-5 w-5" />}
            title="No saved posts yet"
            description="Submit a LinkedIn post URL or upload a screenshot to start building your personal knowledge library."
            action={
              <Link href={ROUTES.submitLink}>
                <Button variant="primary" size="sm">
                  Save your first post
                </Button>
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {posts.map((post) => (
              <li key={post.id} className="py-3.5 first:pt-0 last:pb-0">
                <Link
                  href={ROUTES.contentDetail(post.id)}
                  className="group block rounded-lg p-2 -mx-2 transition-colors hover:bg-slate-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-medium text-slate-500">
                        {post.post_number}
                      </span>
                      {post.domain && <Badge variant="outline">{post.domain.name}</Badge>}
                      {post.topic && <Badge variant="emerald">{post.topic.name}</Badge>}
                    </div>
                    <StatusBadge status={post.processing_status} />
                  </div>

                  <h4 className="mt-1.5 text-sm font-semibold text-[#001D35] group-hover:text-[#008E6B] line-clamp-1">
                    {post.title || post.source_url || 'Untitled LinkedIn Post'}
                  </h4>

                  {post.post_summary && (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                      {truncateText(post.post_summary, 150)}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    {post.author_name && <span>By {post.author_name}</span>}
                    <span>{formatRelativeTime(post.created_at)}</span>
                    {post.attachments_count > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="h-3 w-3" aria-hidden="true" />
                        {post.attachments_count} attachment
                        {post.attachments_count > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
