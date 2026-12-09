import Link from 'next/link';
import { ExternalLink, Paperclip } from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { ROUTES } from '@/lib/utils/constants';
import { formatRelativeTime, truncateText } from '@/lib/utils/formatters';
import type { PostSummary } from '@/types';

export function PostCard({ post }: { post: PostSummary }) {
  return (
    <Card className="flex flex-col justify-between transition-colors hover:border-slate-300">
      <CardContent className="pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-semibold text-slate-500">
              {post.post_number}
            </span>
            {post.domain && <Badge variant="outline">{post.domain.name}</Badge>}
            {post.topic && <Badge variant="emerald">{post.topic.name}</Badge>}
          </div>
          <StatusBadge status={post.processing_status} />
        </div>

        <div>
          <Link
            href={ROUTES.contentDetail(post.id)}
            className="text-base font-semibold text-[#001D35] hover:text-[#008E6B] transition-colors line-clamp-2"
          >
            {post.title || post.source_url || 'Untitled LinkedIn Post'}
          </Link>
          {post.post_summary && (
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 line-clamp-3">
              {truncateText(post.post_summary, 200)}
            </p>
          )}
        </div>

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {post.tags.slice(0, 4).map((tag) => (
              <Badge key={tag.id} variant="default">
                #{tag.name}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            {post.author_name && <span>By {post.author_name}</span>}
            <span>{formatRelativeTime(post.created_at)}</span>
            {post.attachments_count > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                {post.attachments_count}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {post.source_url && (
              <a
                href={post.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-[#001D35]"
              >
                Original
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            <Link
              href={ROUTES.contentDetail(post.id)}
              className="font-semibold text-[#008E6B] hover:text-[#007358]"
            >
              Read summary →
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
