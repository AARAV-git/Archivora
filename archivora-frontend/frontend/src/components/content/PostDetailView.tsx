'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FolderTree,
  Image as ImageIcon,
  Lightbulb,
  Paperclip,
  RefreshCw,
  Sparkles,
  Tag as TagIcon,
  Trash2,
  User,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Tabs, type TabOption } from '@/components/ui/Tabs';
import { usePostMutations, useTaxonomyDomains } from '@/lib/hooks/useRepository';
import { ROUTES } from '@/lib/utils/constants';
import {
  formatAbsoluteDateTime,
  formatBytes,
  formatConfidence,
  formatRelativeTime,
} from '@/lib/utils/formatters';
import type { PostDetail } from '@/types';

type DetailTab = 'overview' | 'original' | 'attachments' | 'actions';

export function PostDetailView({ post }: { post: PostDetail }) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [classifyOpen, setClassifyOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedDomainId, setSelectedDomainId] = useState(post.domain?.id ?? '');
  const [selectedTopicId, setSelectedTopicId] = useState(post.topic?.id ?? '');
  const [specificTopic, setSpecificTopic] = useState(post.specific_topic ?? '');

  const domainsQuery = useTaxonomyDomains();
  const {
    classifyPost,
    isClassifying,
    reprocessPost,
    isReprocessing,
    deletePost,
    isDeleting,
    downloadAttachment,
  } = usePostMutations(post.id);

  const selectedDomain = (domainsQuery.data ?? []).find((d) => d.id === selectedDomainId);

  const tabs: ReadonlyArray<TabOption<DetailTab>> = [
    { id: 'overview', label: 'Summary & Insights', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'original', label: 'Original Text', icon: <FileText className="h-3.5 w-3.5" /> },
    {
      id: 'attachments',
      label: 'Attachments',
      badge: post.attachments.length,
      icon: <Paperclip className="h-3.5 w-3.5" />,
    },
    { id: 'actions', label: 'Manage & Export', icon: <Edit3 className="h-3.5 w-3.5" /> },
  ];

  const handleSaveClassification = async (e: React.FormEvent) => {
    e.preventDefault();
    await classifyPost({
      domain_id: selectedDomainId || undefined,
      topic_id: selectedTopicId || undefined,
      specific_topic: specificTopic.trim() || undefined,
      classification_needs_review: false,
    });
    setClassifyOpen(false);
  };

  const handleExportMarkdown = () => {
    const lines = [
      `# ${post.title || post.post_number}`,
      '',
      `- **Post ID:** ${post.post_number}`,
      post.author_name ? `- **Author:** ${post.author_name}` : '',
      post.source_url ? `- **Original URL:** ${post.source_url}` : '',
      post.domain
        ? `- **Classification:** ${post.domain.name}${post.topic ? ` > ${post.topic.name}` : ''}`
        : '',
      '',
      '## AI Summary',
      post.post_summary || '_No summary available._',
      '',
      '## Key Takeaways',
      ...(post.key_insights.length > 0
        ? post.key_insights.map((k) => `- ${k}`)
        : ['_None listed._']),
      '',
      post.conclusion ? `## Conclusion\n${post.conclusion}\n` : '',
      post.audience_takeaway ? `## Audience Takeaway\n${post.audience_takeaway}\n` : '',
      post.original_text ? `## Original Text\n${post.original_text}\n` : '',
    ]
      .filter((l) => l !== '')
      .join('\n');

    const blob = new Blob([lines], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${post.post_number || 'archivora-post'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Summary Banner */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-slate-500">
                  {post.post_number}
                </span>
                <StatusBadge status={post.processing_status} />
                <Badge variant="outline" className="capitalize">
                  {post.ingestion_method.replace('_', ' ')}
                </Badge>
                {post.latest_analysis && (
                  <Badge variant="default">v{post.latest_analysis.analysis_version}</Badge>
                )}
              </div>

              <h2 className="text-xl font-bold tracking-tight text-[#001D35] sm:text-2xl">
                {post.title || post.source_url || 'Saved LinkedIn Knowledge'}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                {post.author_name && (
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {post.author_profile_url ? (
                      <a
                        href={post.author_profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#001D35] hover:underline"
                      >
                        {post.author_name}
                      </a>
                    ) : (
                      <span>{post.author_name}</span>
                    )}
                  </span>
                )}
                {post.publication_date && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Published {post.publication_date}
                  </span>
                )}
                <span title={formatAbsoluteDateTime(post.created_at)}>
                  Saved {formatRelativeTime(post.created_at)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {post.source_url && (
                <a href={post.source_url} target="_blank" rel="noopener noreferrer">
                  <Button variant="navy" size="sm">
                    Open LinkedIn Post
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </a>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedDomainId(post.domain?.id ?? '');
                  setSelectedTopicId(post.topic?.id ?? '');
                  setSpecificTopic(post.specific_topic ?? '');
                  setClassifyOpen(true);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Category
              </Button>
            </div>
          </div>

          {post.classification_needs_review && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>
                  This post was flagged for classification review (confidence{' '}
                  {formatConfidence(post.classification_confidence)}). Confirm or adjust its
                  domain and topic.
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={() => setClassifyOpen(true)}>
                Review Classification
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Reading Column */}
        <div className="space-y-5 lg:col-span-8">
          <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

          {activeTab === 'overview' && (
            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle>AI Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-slate-700">
                    {post.post_summary || 'Summary is not available yet for this post.'}
                  </p>

                  {post.key_insights && post.key_insights.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#001D35]">
                        <Lightbulb className="h-3.5 w-3.5 text-[#00A67E]" aria-hidden="true" />
                        Key Takeaways
                      </h4>
                      <ul className="mt-2.5 space-y-2">
                        {post.key_insights.map((insight, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                          >
                            <span
                              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00A67E]"
                              aria-hidden="true"
                            />
                            <span>{insight}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(post.conclusion || post.audience_takeaway || post.authors_message) && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {post.conclusion && (
                        <div className="rounded-xl border border-slate-200 p-4">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Conclusion
                          </h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                            {post.conclusion}
                          </p>
                        </div>
                      )}
                      {post.audience_takeaway && (
                        <div className="rounded-xl border border-slate-200 p-4">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Audience Takeaway
                          </h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                            {post.audience_takeaway}
                          </p>
                        </div>
                      )}
                      {post.authors_message && (
                        <div className="rounded-xl border border-slate-200 p-4 sm:col-span-2">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Author&apos;s Core Message
                          </h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                            {post.authors_message}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {post.related_posts && post.related_posts.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Related Knowledge</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y divide-slate-100">
                      {post.related_posts.map((rel) => (
                        <li key={rel.id} className="py-2.5 first:pt-0 last:pb-0">
                          <Link
                            href={ROUTES.contentDetail(rel.id)}
                            className="flex items-center justify-between gap-3 rounded-lg p-1.5 -mx-1.5 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#001D35] truncate">
                                {rel.title || rel.post_number}
                              </p>
                              {rel.domain && (
                                <p className="text-xs text-slate-500">
                                  {rel.domain.name}
                                  {rel.topic ? ` › ${rel.topic.name}` : ''}
                                </p>
                              )}
                            </div>
                            <span className="text-xs font-semibold text-[#008E6B] shrink-0">
                              Open →
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {activeTab === 'original' && (
            <Card>
              <CardHeader>
                <CardTitle>Original Extracted Text</CardTitle>
              </CardHeader>
              <CardContent>
                {post.original_text ? (
                  <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                    {post.original_text}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No raw post text was returned for this entry.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {activeTab === 'attachments' && (
            <Card>
              <CardHeader>
                <CardTitle>Attached Documents &amp; Screenshots</CardTitle>
              </CardHeader>
              <CardContent>
                {post.attachments.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No attachments or screenshots are attached to this post.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {post.attachments.map((att) => {
                      const isImage = att.mime_type.startsWith('image/');
                      return (
                        <li
                          key={att.id}
                          className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#001D35]">
                                {isImage ? (
                                  <ImageIcon className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
                                ) : (
                                  <FileText className="h-4 w-4" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#001D35]">
                                  {att.original_filename}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {att.attachment_number} • {formatBytes(att.file_size_bytes)}
                                  {att.page_count ? ` • ${att.page_count} pages` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={att.analysis_status} />
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void downloadAttachment(att.id, att.original_filename)
                                }
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                Download
                              </Button>
                            </div>
                          </div>

                          {(att.analysis_summary || att.ai_description) && (
                            <p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                              {att.analysis_summary || att.ai_description}
                            </p>
                          )}

                          {att.error_message && (
                            <p className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">
                              {att.error_message}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          {activeTab === 'actions' && (
            <Card>
              <CardHeader>
                <CardTitle>Content Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#001D35]">
                      Override Domain &amp; Topic Classification
                    </p>
                    <p className="text-xs text-slate-500">
                      Move this post into a different domain or topic in your repository.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setClassifyOpen(true)}>
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Change Classification
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#001D35]">Reprocess Content</p>
                    <p className="text-xs text-slate-500">
                      Re-run AI summarization, classification, and embedding generation.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void reprocessPost({ force: true })}
                    isLoading={isReprocessing}
                    loadingText="Starting…"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reprocess
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#001D35]">
                      Export Markdown Summary
                    </p>
                    <p className="text-xs text-slate-500">
                      Download a clean `.md` summary file containing key insights and source links.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleExportMarkdown}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download .md
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/40 p-4">
                  <div>
                    <p className="text-sm font-semibold text-red-900">Delete Saved Content</p>
                    <p className="text-xs text-red-700">
                      Permanently remove this post, AI summaries, embeddings, and stored files.
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete Post
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Side Metadata Panel */}
        <aside className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Organization &amp; Metadata</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div>
                <p className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                  Domain &amp; Topic
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {post.domain ? (
                    <Link href={`/repository/${encodeURIComponent(post.domain.slug)}`}>
                      <Badge variant="navy" className="hover:opacity-90">
                        <FolderTree className="h-3 w-3" aria-hidden="true" />
                        {post.domain.name}
                      </Badge>
                    </Link>
                  ) : (
                    <span className="text-slate-500">Unassigned</span>
                  )}
                  {post.topic && post.domain && (
                    <Link
                      href={`/repository/${encodeURIComponent(post.domain.slug)}/${encodeURIComponent(post.topic.slug)}`}
                    >
                      <Badge variant="emerald">{post.topic.name}</Badge>
                    </Link>
                  )}
                </div>
                {post.specific_topic && (
                  <p className="mt-1.5 text-slate-600">Specific focus: {post.specific_topic}</p>
                )}
                {post.classification_confidence !== null &&
                  post.classification_confidence !== undefined && (
                    <p className="mt-1 text-slate-500">
                      Confidence: {formatConfidence(post.classification_confidence)}
                    </p>
                  )}
              </div>

              {post.tags && post.tags.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                    Tags
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {post.tags.map((t) => (
                      <Badge key={t.id} variant="outline">
                        <TagIcon className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {t.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {post.latest_analysis && (
                <div className="border-t border-slate-100 pt-3 space-y-1">
                  <p className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                    Analysis Provenance
                  </p>
                  <p className="text-slate-700">Model: {post.latest_analysis.model_used}</p>
                  <p className="text-slate-500">
                    Version {post.latest_analysis.analysis_version} •{' '}
                    {formatAbsoluteDateTime(post.latest_analysis.created_at)}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Classification Edit Modal */}
      <Dialog
        open={classifyOpen}
        onClose={() => setClassifyOpen(false)}
        title="Edit Classification"
        description="Assign this post to the most relevant domain and topic."
      >
        <form onSubmit={handleSaveClassification} className="space-y-4">
          <Select
            label="Domain"
            value={selectedDomainId}
            onChange={(e) => {
              setSelectedDomainId(e.target.value);
              setSelectedTopicId('');
            }}
          >
            <option value="">Select domain…</option>
            {(domainsQuery.data ?? []).map((dom) => (
              <option key={dom.id} value={dom.id}>
                {dom.name}
              </option>
            ))}
          </Select>

          <Select
            label="Topic"
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            disabled={!selectedDomain}
          >
            <option value="">Select topic…</option>
            {(selectedDomain?.topics ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>

          <Input
            label="Specific topic label (optional)"
            value={specificTopic}
            onChange={(e) => setSpecificTopic(e.target.value)}
            placeholder="e.g. AI ROI measurement"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setClassifyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isClassifying}>
              Save Classification
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await deletePost();
          setDeleteOpen(false);
        }}
        title="Delete saved post?"
        description={`Are you sure you want to delete ${post.post_number}? All AI summaries, attachments, and search vectors for this entry will be removed.`}
        confirmLabel="Delete permanently"
        destructive
        isLoading={isDeleting}
      />
    </div>
  );
}
