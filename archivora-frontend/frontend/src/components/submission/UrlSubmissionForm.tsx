'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  FileText,
  Link2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useIngestion } from '@/lib/hooks/useIngestion';
import { ROUTES } from '@/lib/utils/constants';
import {
  linkSubmissionSchema,
  type LinkSubmissionFormValues,
} from '@/lib/validators/submission';
import { useSubmissionStore } from '@/stores/submissionStore';
import { AttachmentDropzone } from './AttachmentDropzone';

export function UrlSubmissionForm() {
  const {
    draftUrl,
    draftText,
    draftAuthorName,
    draftNotes,
    isManualMode,
    draftAttachments,
    setDraftUrl,
    setDraftText,
    setDraftAuthorName,
    setDraftNotes,
    setIsManualMode,
    setDraftAttachments,
  } = useSubmissionStore();

  const { submitLink, isSubmittingLink, duplicateInfo, clearDuplicateInfo, linkError } =
    useIngestion();

  const [showOptionalMeta, setShowOptionalMeta] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LinkSubmissionFormValues>({
    resolver: zodResolver(linkSubmissionSchema),
    defaultValues: {
      isManualMode,
      source_url: draftUrl,
      original_text: draftText,
      author_name: draftAuthorName,
      author_profile_url: '',
      publication_date: '',
      notes: draftNotes,
    },
  });

  const toggleMode = (manual: boolean) => {
    setIsManualMode(manual);
    setValue('isManualMode', manual, { shouldValidate: false });
    clearDuplicateInfo();
  };

  const onSubmit = async (values: LinkSubmissionFormValues) => {
    try {
      await submitLink({
        source_url: values.source_url?.trim() || undefined,
        original_text: values.isManualMode ? values.original_text?.trim() : undefined,
        author_name: values.author_name?.trim() || undefined,
        author_profile_url: values.author_profile_url?.trim() || undefined,
        publication_date: values.publication_date?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
        ingestion_method: 'manual',
        attachments: draftAttachments,
      });
    } catch {
      // Handled by useIngestion toast & error state
    }
  };

  return (
    <Card className="border-slate-200">
      <CardHeader className="border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Save a LinkedIn Post</CardTitle>
            <CardDescription>
              Paste a LinkedIn post URL—or switch to manual text if the post requires copy-paste.
            </CardDescription>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => toggleMode(false)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                !isManualMode
                  ? 'bg-[#001D35] text-white'
                  : 'text-slate-600 hover:text-[#001D35]'
              }`}
            >
              Post URL
            </button>
            <button
              type="button"
              onClick={() => toggleMode(true)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                isManualMode
                  ? 'bg-[#001D35] text-white'
                  : 'text-slate-600 hover:text-[#001D35]'
              }`}
            >
              Paste Post Text
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <Input
            label={isManualMode ? 'LinkedIn Post URL (optional)' : 'LinkedIn Post URL'}
            type="url"
            placeholder="https://www.linkedin.com/posts/username_topic-activity-..."
            hint="Supports linkedin.com/posts/, linkedin.com/feed/update/, linkedin.com/pulse/, and lnkd.in links."
            leftAdornment={<Link2 className="h-4 w-4" />}
            error={errors.source_url?.message}
            {...register('source_url', {
              onChange: (e) => {
                setDraftUrl(e.target.value);
                if (duplicateInfo) clearDuplicateInfo();
              },
            })}
          />

          {duplicateInfo && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <CopyCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-amber-950">
                    Duplicate post detected
                    {duplicateInfo.existing_post_number
                      ? ` (${duplicateInfo.existing_post_number})`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900">{duplicateInfo.message}</p>
                </div>
              </div>
              {duplicateInfo.existing_post_id && (
                <Link
                  href={ROUTES.contentDetail(duplicateInfo.existing_post_id)}
                  className="shrink-0"
                >
                  <Button variant="navy" size="sm">
                    View existing record
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              )}
            </div>
          )}

          {isManualMode && (
            <Textarea
              label="LinkedIn Post Text"
              placeholder="Paste the full text of the LinkedIn post here (minimum 50 characters)…"
              hint="Useful when a post is behind login or when you want to preserve exact text."
              rows={7}
              error={errors.original_text?.message}
              {...register('original_text', {
                onChange: (e) => setDraftText(e.target.value),
              })}
            />
          )}

          <AttachmentDropzone
            files={draftAttachments}
            onChange={setDraftAttachments}
            disabled={isSubmittingLink}
          />

          <div className="rounded-xl border border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowOptionalMeta((prev) => !prev)}
              aria-expanded={showOptionalMeta}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#001D35] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                Optional source details &amp; notes
              </span>
              {showOptionalMeta ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {showOptionalMeta && (
              <div className="grid gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
                <Input
                  label="Author name"
                  placeholder="e.g. Sarah Chen"
                  error={errors.author_name?.message}
                  {...register('author_name', {
                    onChange: (e) => setDraftAuthorName(e.target.value),
                  })}
                />
                <Input
                  label="Publication date"
                  type="date"
                  error={errors.publication_date?.message}
                  {...register('publication_date')}
                />
                <div className="sm:col-span-2">
                  <Input
                    label="Author LinkedIn profile URL"
                    type="url"
                    placeholder="https://www.linkedin.com/in/username"
                    error={errors.author_profile_url?.message}
                    {...register('author_profile_url')}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Textarea
                    label="Personal notes"
                    rows={3}
                    placeholder="Why are you saving this post?"
                    error={errors.notes?.message}
                    {...register('notes', {
                      onChange: (e) => setDraftNotes(e.target.value),
                    })}
                  />
                </div>
              </div>
            )}
          </div>

          {linkError && !duplicateInfo && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{linkError.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              After submitting, you&apos;ll follow live extraction, AI summarization, and
              classification progress.
            </p>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSubmittingLink}
              loadingText="Submitting…"
            >
              Submit Post for Analysis
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
