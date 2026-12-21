'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Loader2,
  Radio,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { usePostMutations, useTaxonomyDomains } from '@/lib/hooks/useRepository';
import { buildTrackerSteps } from '@/lib/utils/processingSteps';
import {
  formatAbsoluteDateTime,
  formatConfidence,
  formatDuration,
  formatRelativeTime,
} from '@/lib/utils/formatters';
import { ROUTES } from '@/lib/utils/constants';
import type { LiveJobEvent } from '@/stores/processingStore';
import type { ProcessingJob, SSEEventPayload, TrackerStepView } from '@/types';

interface ProcessingTimelineProps {
  job: ProcessingJob;
  liveEvents: LiveJobEvent[];
  streamConnected: boolean;
  streamConnecting: boolean;
  reconnectAttempt: number;
  reviewPrompt?: SSEEventPayload | null;
  onRetry: () => Promise<unknown>;
  isRetrying: boolean;
  onRefresh: () => void;
}

function StepIcon({ state }: { state: TrackerStepView['state'] }) {
  if (state === 'completed') {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#00A67E] text-white shadow-2xs">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (state === 'running') {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#00A67E] bg-[#ECFDF8] text-[#007358]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      </div>
    );
  }
  if (state === 'failed') {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white">
        <XCircle className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (state === 'review_required') {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-amber-500 bg-amber-50 text-amber-700">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-slate-300 bg-white text-slate-400">
      <Circle className="h-3.5 w-3.5" aria-hidden="true" />
    </div>
  );
}

export function ProcessingTimeline({
  job,
  liveEvents,
  streamConnected,
  streamConnecting,
  reconnectAttempt,
  reviewPrompt,
  onRetry,
  isRetrying,
  onRefresh,
}: ProcessingTimelineProps) {
  const steps = buildTrackerSteps(
    job,
    liveEvents.map((e) => ({ type: e.type, payload: e.payload })),
  );
  const [showLogs, setShowLogs] = useState(false);

  // Manual review override form when classification confidence is low
  const domainsQuery = useTaxonomyDomains();
  const { classifyPost, isClassifying } = usePostMutations(job.post_id);
  const [selectedDomainId, setSelectedDomainId] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [specificTopic, setSpecificTopic] = useState('');

  const selectedDomain = (domainsQuery.data ?? []).find((d) => d.id === selectedDomainId);
  const isDone = job.status === 'completed' || job.status === 'partially_completed';
  const isFailed = job.status === 'failed';
  const isReviewRequired = job.status === 'review_required';
  const canRetry =
    isFailed && (job.max_retries === undefined || job.retry_count < job.max_retries);

  const handleConfirmClassification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDomainId) return;
    await classifyPost({
      domain_id: selectedDomainId,
      topic_id: selectedTopicId || undefined,
      specific_topic: specificTopic.trim() || undefined,
      classification_needs_review: false,
    });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Summary Header Card */}
      <Card>
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-sm font-bold text-[#001D35]">
                  {job.post_number || `Job ${job.id.slice(0, 8)}`}
                </span>
                <StatusBadge status={job.status} />
                {streamConnected ? (
                  <Badge variant="emerald">
                    <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                    Live SSE Connected
                  </Badge>
                ) : streamConnecting ? (
                  <Badge variant="blue">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    {reconnectAttempt > 0
                      ? `Reconnecting (${reconnectAttempt})…`
                      : 'Connecting stream…'}
                  </Badge>
                ) : null}
              </div>
              <CardDescription>
                Started {formatRelativeTime(job.started_at ?? job.created_at)}
                {job.total_duration_seconds
                  ? ` • Total duration ${formatDuration(job.total_duration_seconds)}`
                  : ''}
                {job.retry_count > 0 ? ` • Retry attempt ${job.retry_count}` : ''}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={onRefresh}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh status
              </Button>
              {canRetry && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void onRetry()}
                  isLoading={isRetrying}
                  loadingText="Retrying…"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry failed job
                </Button>
              )}
              {(isDone || isReviewRequired) && job.post_id && (
                <Link href={ROUTES.contentDetail(job.post_id)}>
                  <Button variant="primary" size="sm">
                    View Saved Knowledge
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </CardHeader>

        {/* Completion Callout */}
        {isDone && job.post_id && (
          <CardContent className="border-b border-slate-100 bg-[#ECFDF8]/70 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-[#007358]">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00A67E]" aria-hidden="true" />
                <span>
                  {job.status === 'partially_completed'
                    ? 'Processing finished with partial results (some optional extraction could not complete).'
                    : 'Your post has been analyzed, summarized, classified, and indexed.'}
                </span>
              </div>
              <Link href={ROUTES.contentDetail(job.post_id)}>
                <Button variant="navy" size="sm">
                  Open Saved Post
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          </CardContent>
        )}

        {/* Failure Banner */}
        {isFailed && (
          <CardContent className="border-b border-red-100 bg-red-50/80 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-red-900">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Processing stopped due to an error</p>
                  <p className="mt-0.5 text-xs text-red-800">
                    {job.error_message ||
                      job.steps_failed?.[0]?.error ||
                      'An unexpected error occurred in the processing worker.'}
                  </p>
                </div>
              </div>
              {canRetry && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void onRetry()}
                  isLoading={isRetrying}
                >
                  Retry job
                </Button>
              )}
            </div>
          </CardContent>
        )}

        {/* Review Required Panel */}
        {isReviewRequired && (
          <CardContent className="border-b border-amber-200 bg-amber-50/70 py-5">
            <div className="space-y-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-semibold text-amber-950">
                    Review requested
                  </h3>
                  <p className="mt-0.5 text-xs text-amber-900">
                    {reviewPrompt?.message ||
                      reviewPrompt?.reason ||
                      job.error_message ||
                      'Please review or confirm the domain and topic for this post.'}
                  </p>
                  {(reviewPrompt?.suggested_domain || reviewPrompt?.domain_suggested) && (
                    <p className="mt-1.5 text-xs font-medium text-amber-950">
                      AI suggestion:{' '}
                      {reviewPrompt.suggested_domain ?? reviewPrompt.domain_suggested}
                      {(reviewPrompt.suggested_subdomain ?? reviewPrompt.subdomain_suggested) &&
                        ` › ${
                          reviewPrompt.suggested_subdomain ?? reviewPrompt.subdomain_suggested
                        }`}
                      {(reviewPrompt.confidence ?? reviewPrompt.domain_confidence) !== undefined &&
                        ` (${formatConfidence(
                          reviewPrompt.confidence ?? reviewPrompt.domain_confidence,
                        )} confidence)`}
                    </p>
                  )}
                </div>
              </div>

              {job.error_message?.toLowerCase().includes('retrieved') ||
              job.error_message?.toLowerCase().includes('paste') ? (
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-200 bg-white p-4 text-xs text-slate-700">
                  <span className="flex-1">
                    LinkedIn blocked automated server access to this URL. Paste the post text or
                    upload a screenshot (<kbd className="rounded border px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd>) to run full AI analysis.
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Link href={ROUTES.submitLink}>
                      <Button variant="primary" size="sm">
                        Paste Post Text
                      </Button>
                    </Link>
                    <Link href={ROUTES.submitScreenshot}>
                      <Button variant="outline" size="sm">
                        Upload Screenshot
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
              <form
                onSubmit={handleConfirmClassification}
                className="grid gap-3 rounded-xl border border-amber-200 bg-white p-4 sm:grid-cols-3"
              >
                <Select
                  label="Domain"
                  value={selectedDomainId}
                  onChange={(e) => {
                    setSelectedDomainId(e.target.value);
                    setSelectedTopicId('');
                  }}
                  required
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
                  label="Specific topic (optional)"
                  value={specificTopic}
                  onChange={(e) => setSpecificTopic(e.target.value)}
                  placeholder="e.g. Enterprise AI ROI"
                />

                <div className="sm:col-span-3 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!selectedDomainId}
                    isLoading={isClassifying}
                    loadingText="Saving classification…"
                  >
                    Confirm Classification &amp; Resume
                  </Button>
                </div>
              </form>
              )}
            </div>
          </CardContent>
        )}

        {/* 7-Step Visual Pipeline Tracker */}
        <CardContent className="pt-6">
          <ol aria-label="Processing pipeline steps" className="space-y-0">
            {steps.map((step, index) => {
              const isLast = index === steps.length - 1;
              return (
                <li key={step.key} className="relative flex gap-4 pb-6 last:pb-0">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-4 top-8 -ml-px h-[calc(100%-2rem)] w-0.5 ${
                        step.state === 'completed' ? 'bg-[#00A67E]' : 'bg-slate-200'
                      }`}
                    />
                  )}
                  <div className="relative z-10 shrink-0">
                    <StepIcon state={step.state} />
                  </div>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#001D35]">
                        {step.order}. {step.label}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        {step.durationSeconds !== undefined && (
                          <span className="font-mono">{formatDuration(step.durationSeconds)}</span>
                        )}
                        {step.timestamp && (
                          <span title={formatAbsoluteDateTime(step.timestamp)}>
                            {formatRelativeTime(step.timestamp)}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-0.5 text-xs text-slate-600">
                      {step.message || step.description}
                    </p>

                    {step.error && (
                      <p
                        role="alert"
                        className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                      >
                        {step.error}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>

      {/* Expandable Live SSE Event Stream Inspector */}
      <Card>
        <button
          type="button"
          onClick={() => setShowLogs((prev) => !prev)}
          aria-expanded={showLogs}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left cursor-pointer"
        >
          <div>
            <CardTitle className="text-sm">Live Pipeline Event Log</CardTitle>
            <p className="text-xs text-slate-500">
              {liveEvents.length} live event{liveEvents.length === 1 ? '' : 's'} received from SSE
              stream
            </p>
          </div>
          {showLogs ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showLogs && (
          <CardContent className="border-t border-slate-100 pt-4">
            {liveEvents.length === 0 ? (
              <p className="text-xs text-slate-500">
                No SSE events captured during this page view yet. Status reflects the authoritative
                database record from the backend.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-lg bg-[#001D35] p-3 font-mono text-xs text-slate-100 space-y-1.5">
                {liveEvents.map((evt) => (
                  <div key={evt.id} className="flex items-start gap-2">
                    <span className="shrink-0 text-[#14B88F]">[{evt.type}]</span>
                    <span className="break-all text-slate-200">
                      {evt.payload.message || evt.payload.error || JSON.stringify(evt.payload)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
