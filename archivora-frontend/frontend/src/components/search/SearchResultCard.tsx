import React from 'react';
import Link from 'next/link';
import { ExternalLink, Paperclip } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { ROUTES } from '@/lib/utils/constants';
import { formatRelativeTime } from '@/lib/utils/formatters';
import type { SearchResultItem } from '@/types';

/**
 * Safely renders backend-returned <mark>...</mark> highlight snippets
 * without using dangerouslySetInnerHTML.
 */
function HighlightedSnippet({ snippet }: { snippet: string }) {
  const parts = snippet.split(/(<mark>.*?<\/mark>)/gi);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.toLowerCase().startsWith('<mark>') && part.toLowerCase().endsWith('</mark>')) {
          const inner = part.slice(6, -7);
          return (
            <mark key={idx} className="archivora-highlight">
              {inner}
            </mark>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

export function SearchResultCard({ item }: { item: SearchResultItem }) {
  const relevancePct = Math.max(0, Math.min(100, Math.round(item.relevance_score * 100)));

  return (
    <Card className="transition-colors hover:border-slate-300">
      <CardContent className="pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-semibold text-slate-500">
              {item.post_number}
            </span>
            {item.domain && <Badge variant="outline">{item.domain.name}</Badge>}
            {item.topic && <Badge variant="emerald">{item.topic.name}</Badge>}
            {item.content_type && (
              <Badge variant="default" className="capitalize">
                {item.content_type.replace('_', ' ')}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Relevance {relevancePct}%</span>
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-[#00A67E]"
                style={{ width: `${relevancePct}%` }}
              />
            </div>
          </div>
        </div>

        <div>
          <Link
            href={ROUTES.contentDetail(item.id)}
            className="text-base font-semibold text-[#001D35] hover:text-[#008E6B] transition-colors"
          >
            {item.title}
          </Link>
          {item.post_summary && (
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.post_summary}</p>
          )}
        </div>

        {item.highlights && item.highlights.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/80 p-3 text-xs text-slate-700">
            {item.highlights.slice(0, 2).map((hl, idx) => (
              <p key={idx} className="leading-relaxed">
                <span className="mr-1.5 font-semibold text-slate-500 capitalize">
                  {hl.field.replace('_', ' ')}:
                </span>
                <HighlightedSnippet snippet={hl.snippet} />
              </p>
            ))}
          </div>
        )}

        {item.tags && item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <Badge key={tag.id} variant="default">
                #{tag.name}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            {item.author_name && <span>By {item.author_name}</span>}
            <span>{formatRelativeTime(item.created_at)}</span>
            {item.attachments_count > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                {item.attachments_count} attachment
                {item.attachments_count > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {item.source_url && (
              <a
                href={item.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-[#001D35]"
              >
                Original post
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            <Link
              href={ROUTES.contentDetail(item.id)}
              className="font-semibold text-[#008E6B] hover:text-[#007358]"
            >
              Open detail →
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
