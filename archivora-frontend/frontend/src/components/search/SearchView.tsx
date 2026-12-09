'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Filter, Search, Sparkles, X } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTaxonomyDomains } from '@/lib/hooks/useRepository';
import { useSearch } from '@/lib/hooks/useSearch';
import { useUiStore } from '@/stores/uiStore';
import type { SearchMode } from '@/types';
import { SearchResultCard } from './SearchResultCard';

const EXAMPLE_QUERIES = [
  'ways to reduce cloud vector database costs',
  'enterprise AI governance and ROI',
  'human-in-the-loop accountability checklist',
];

function SearchInner({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const defaultMode = useUiStore((s) => s.preferences.defaultSearchMode);

  const [queryText, setQueryText] = useState(initialQuery);
  const [mode, setMode] = useState<SearchMode>(defaultMode);
  const [domainId, setDomainId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [hasAttachments, setHasAttachments] = useState<'all' | 'yes' | 'no'>('all');
  const [sortBy, setSortBy] = useState<'relevance' | 'created_at' | 'publication_date'>('relevance');
  const [page, setPage] = useState(1);

  const domainsQuery = useTaxonomyDomains();

  const searchQuery = useSearch({
    q: queryText,
    mode,
    domain_id: domainId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    has_attachments:
      hasAttachments === 'yes' ? true : hasAttachments === 'no' ? false : undefined,
    sort_by: sortBy,
    page,
    per_page: 20,
  });

  const hasActiveFilters = Boolean(
    domainId || dateFrom || dateTo || hasAttachments !== 'all' || sortBy !== 'relevance',
  );

  const clearFilters = () => {
    setDomainId('');
    setDateFrom('');
    setDateTo('');
    setHasAttachments('all');
    setSortBy('relevance');
    setPage(1);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryText.trim();
    router.replace(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  const results = searchQuery.data?.data.results ?? [];
  const pagination = searchQuery.data?.pagination;
  const isReadyToSearch = queryText.trim().length >= 2;

  return (
    <div className="space-y-6">
      {/* Search Bar & Semantic Explanation */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF8]/70 px-3.5 py-2.5 text-xs text-[#007358]">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#00A67E]" aria-hidden="true" />
            <span>
              <strong>Search by meaning or exact keywords:</strong> Ask natural questions like{' '}
              <em>&ldquo;ways to cut cloud costs&rdquo;</em> to find relevant posts even when exact
              words differ.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                type="search"
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by topic, takeaway, author, or semantic question…"
                leftAdornment={<Search className="h-4 w-4" />}
                aria-label="Search saved knowledge"
              />
            </div>
            <Select
              aria-label="Search mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as SearchMode)}
              className="sm:w-44"
            >
              <option value="hybrid">Hybrid (Keyword + Meaning)</option>
              <option value="semantic">Semantic (By Meaning)</option>
              <option value="keyword">Keyword (Exact Match)</option>
            </Select>
          </form>

          {/* Filters Row */}
          <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              label="Domain"
              value={domainId}
              onChange={(e) => {
                setDomainId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All domains</option>
              {(domainsQuery.data ?? []).map((dom) => (
                <option key={dom.id} value={dom.id}>
                  {dom.name}
                </option>
              ))}
            </Select>

            <Select
              label="Attachments"
              value={hasAttachments}
              onChange={(e) => {
                setHasAttachments(e.target.value as 'all' | 'yes' | 'no');
                setPage(1);
              }}
            >
              <option value="all">Any</option>
              <option value="yes">Has attachments</option>
              <option value="no">No attachments</option>
            </Select>

            <Input
              label="From date"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />

            <Input
              label="To date"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />

            <Select
              label="Sort by"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'relevance' | 'created_at' | 'publication_date')
              }
            >
              <option value="relevance">Relevance</option>
              <option value="created_at">Date saved</option>
              <option value="publication_date">Publication date</option>
            </Select>
          </div>

          {hasActiveFilters && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear active filters
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Results Area */}
      {!isReadyToSearch ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="Search your personal knowledge library"
          description="Enter at least 2 characters to search across post summaries, extracted attachment text, and semantic embeddings."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {EXAMPLE_QUERIES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    setQueryText(example);
                    router.replace(`/search?q=${encodeURIComponent(example)}`);
                  }}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#001D35] hover:border-[#00A67E] hover:bg-[#ECFDF8] transition-colors cursor-pointer"
                >
                  &ldquo;{example}&rdquo;
                </button>
              ))}
            </div>
          }
        />
      ) : searchQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : searchQuery.isError ? (
        <ErrorState
          title="Search request failed"
          error={searchQuery.error}
          onRetry={() => void searchQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Filter className="h-5 w-5" />}
          title={`No results found for "${queryText.trim()}"`}
          description="Try broadening your search phrasing, switching to Semantic mode, or clearing active domain and date filters."
          action={
            hasActiveFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Found <strong>{pagination?.total_items ?? results.length}</strong> matching result
              {(pagination?.total_items ?? results.length) === 1 ? '' : 's'}
            </span>
            {searchQuery.isFetching && <span className="text-[#008E6B]">Updating…</span>}
          </div>

          <div className="space-y-3">
            {results.map((item) => (
              <SearchResultCard key={item.id} item={item} />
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
        </div>
      )}
    </div>
  );
}

export function SearchView() {
  const searchParams = useSearchParams();
  const paramQ = searchParams.get('q') ?? '';
  return <SearchInner key={paramQ} initialQuery={paramQ} />;
}
