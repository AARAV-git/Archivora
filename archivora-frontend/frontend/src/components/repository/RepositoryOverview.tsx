'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Folder, FolderPlus, FolderTree, Search, Tag } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { useRepositoryTree, useTaxonomyMutations } from '@/lib/hooks/useRepository';
import { ROUTES } from '@/lib/utils/constants';

export function RepositoryOverview() {
  const [filterText, setFilterText] = useState('');
  const [includeEmpty, setIncludeEmpty] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [domainName, setDomainName] = useState('');
  const [domainDesc, setDomainDesc] = useState('');

  const treeQuery = useRepositoryTree(includeEmpty);
  const { createDomain, isCreatingDomain } = useTaxonomyMutations();

  const filteredDomains = useMemo(() => {
    const domains = treeQuery.data?.tree ?? [];
    const q = filterText.trim().toLowerCase();
    if (!q) return domains;
    return domains.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description?.toLowerCase().includes(q) ||
        d.topics.some((t) => t.name.toLowerCase().includes(q)),
    );
  }, [treeQuery.data?.tree, filterText]);

  const handleCreateDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainName.trim()) return;
    await createDomain({
      name: domainName.trim(),
      description: domainDesc.trim() || undefined,
    });
    setDomainName('');
    setDomainDesc('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Input
            placeholder="Filter domains or topics…"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            leftAdornment={<Search className="h-4 w-4" />}
            aria-label="Filter domains and topics"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeEmpty}
              onChange={(e) => setIncludeEmpty(e.target.checked)}
              className="accent-[#00A67E]"
            />
            Show empty folders
          </label>
          <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
            <FolderPlus className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
            New Domain
          </Button>
        </div>
      </div>

      {treeQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : treeQuery.isError ? (
        <ErrorState
          title="Could not load knowledge repository"
          error={treeQuery.error}
          onRetry={() => void treeQuery.refetch()}
        />
      ) : filteredDomains.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="h-5 w-5" />}
          title={
            filterText.trim()
              ? 'No matching domains or topics'
              : 'Your knowledge repository is empty'
          }
          description={
            filterText.trim()
              ? 'Try clearing your filter or search across all saved content.'
              : 'Save a LinkedIn post or screenshot and Archivora will automatically organize it into domains and topics.'
          }
          action={
            filterText.trim() ? (
              <Button variant="outline" size="sm" onClick={() => setFilterText('')}>
                Clear filter
              </Button>
            ) : (
              <Link href={ROUTES.submitLink}>
                <Button variant="primary" size="sm">
                  Save your first post
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredDomains.map((domain) => (
            <Card key={domain.id} className="flex flex-col justify-between hover:border-slate-300 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/repository/${encodeURIComponent(domain.slug)}`}
                    className="group flex items-center gap-2.5 min-w-0"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#001D35] text-white">
                      <Folder className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
                    </div>
                    <CardTitle className="truncate group-hover:text-[#008E6B]">
                      {domain.name}
                    </CardTitle>
                  </Link>
                  <Badge variant="navy">{domain.post_count} posts</Badge>
                </div>
                {domain.description && (
                  <CardDescription className="mt-2 line-clamp-2">
                    {domain.description}
                  </CardDescription>
                )}
              </CardHeader>

              <CardContent className="space-y-3">
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Topics ({domain.topics.length})
                  </p>
                  {domain.topics.length === 0 ? (
                    <p className="text-xs text-slate-400">No topics inside this domain yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {domain.topics.map((topic) => (
                        <Link
                          key={topic.id}
                          href={`/repository/${encodeURIComponent(domain.slug)}/${encodeURIComponent(topic.slug)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-[#001D35] hover:border-[#00A67E] hover:bg-[#ECFDF8] transition-colors"
                        >
                          <Tag className="h-3 w-3 text-[#00A67E]" aria-hidden="true" />
                          <span>{topic.name}</span>
                          <span className="text-slate-400">({topic.post_count})</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <Link
                    href={`/repository/${encodeURIComponent(domain.slug)}`}
                    className="text-xs font-semibold text-[#008E6B] hover:text-[#007358]"
                  >
                    Open domain folder →
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Knowledge Domain"
        description="Add a top-level category to organize saved posts."
      >
        <form onSubmit={handleCreateDomain} className="space-y-4">
          <Input
            label="Domain name"
            placeholder="e.g. Product Strategy"
            value={domainName}
            onChange={(e) => setDomainName(e.target.value)}
            required
          />
          <Textarea
            label="Description (optional)"
            placeholder="What kind of posts belong in this domain?"
            rows={3}
            value={domainDesc}
            onChange={(e) => setDomainDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isCreatingDomain}
              disabled={domainName.trim().length < 2}
            >
              Create Domain
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
