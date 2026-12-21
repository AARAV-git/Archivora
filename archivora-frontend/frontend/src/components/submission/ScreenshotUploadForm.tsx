'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CopyCheck,
  ImagePlus,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useIngestion } from '@/lib/hooks/useIngestion';
import { cn } from '@/lib/utils/cn';
import { ALLOWED_SCREENSHOT_ACCEPT, ROUTES } from '@/lib/utils/constants';
import { formatBytes } from '@/lib/utils/formatters';
import { validateScreenshotFile } from '@/lib/validators/submission';
import { useSubmissionStore } from '@/stores/submissionStore';

export function ScreenshotUploadForm() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const {
    screenshotFile,
    screenshotNotes,
    setScreenshotFile,
    setScreenshotNotes,
  } = useSubmissionStore();
  const {
    submitScreenshot,
    isSubmittingScreenshot,
    uploadProgress,
    duplicateInfo,
    clearDuplicateInfo,
    screenshotError,
  } = useIngestion();

  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(() =>
    screenshotFile ? URL.createObjectURL(screenshotFile) : null,
  );
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [authorName, setAuthorName] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const activePreviewUrl = screenshotFile ? previewUrl : null;

  const handleSelectedFile = (file: File | null | undefined) => {
    clearDuplicateInfo();
    if (!file) return;
    const error = validateScreenshotFile(file);
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError(null);
    setDimensions(null);
    setPreviewUrl(URL.createObjectURL(file));
    setScreenshotFile(file);
    if (inputRef.current) inputRef.current.value = '';
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const pasted = item.getAsFile();
          if (pasted) {
            e.preventDefault();
            handleSelectedFile(pasted);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handleRemove = () => {
    setValidationError(null);
    clearDuplicateInfo();
    setPreviewUrl(null);
    setDimensions(null);
    setScreenshotFile(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const pasted = item.getAsFile();
          if (pasted) {
            e.preventDefault();
            handleSelectedFile(pasted);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenshotFile) {
      setValidationError('Please select a screenshot image to upload.');
      return;
    }
    const check = validateScreenshotFile(screenshotFile);
    if (check) {
      setValidationError(check);
      return;
    }

    try {
      await submitScreenshot({
        file: screenshotFile,
        source_url: sourceUrl.trim() || undefined,
        author_name: authorName.trim() || undefined,
        notes: screenshotNotes.trim() || undefined,
      });
    } catch {
      // Handled via hook error state + toast
    }
  };

  return (
    <Card className="border-slate-200">
      <CardHeader className="border-b border-slate-100">
        <CardTitle>Upload a LinkedIn Screenshot</CardTitle>
        <CardDescription>
          Upload a screenshot or infographic image. Archivora extracts text via OCR, analyzes
          visuals, summarizes key points, and organizes it automatically.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-5">
        <form onSubmit={handleSubmit} className="space-y-5">
          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_SCREENSHOT_ACCEPT}
            aria-label="Select screenshot image"
            className="sr-only"
            onChange={(e) => handleSelectedFile(e.target.files?.[0])}
            disabled={isSubmittingScreenshot}
          />

          {!screenshotFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isSubmittingScreenshot) setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (!isSubmittingScreenshot) {
                  handleSelectedFile(e.dataTransfer.files?.[0]);
                }
              }}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors',
                dragActive
                  ? 'border-[#00A67E] bg-[#ECFDF8]'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-400',
              )}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#001D35] text-white">
                <UploadCloud className="h-6 w-6 text-[#00A67E]" aria-hidden="true" />
              </div>
              <p className="mt-4 text-sm font-semibold text-[#001D35]">
                Drag and drop a screenshot image here
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supported formats: PNG, JPG, JPEG, WEBP, GIF • Maximum size: 25 MB
              </p>
              <Button
                type="button"
                variant="outline"
                size="md"
                className="mt-4"
                onClick={() => inputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
                Browse image files
              </Button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00A67E]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#001D35]">
                      {screenshotFile.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatBytes(screenshotFile.size)}
                      {dimensions ? ` • ${dimensions.width} × ${dimensions.height} px` : ''} •
                      Ready to submit
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => inputRef.current?.click()}
                    disabled={isSubmittingScreenshot}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Replace
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRemove}
                    disabled={isSubmittingScreenshot}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                </div>
              </div>

              {activePreviewUrl && (
                <div className="flex max-h-[420px] items-center justify-center bg-slate-900/5 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePreviewUrl}
                    alt={`Preview of ${screenshotFile.name}`}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
                    }}
                    className="max-h-[380px] w-auto rounded-lg border border-slate-200 object-contain shadow-xs"
                  />
                </div>
              )}
            </div>
          )}

          {validationError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          )}

          {duplicateInfo && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <CopyCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-amber-950">
                    Duplicate screenshot detected
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900">{duplicateInfo.message}</p>
                </div>
              </div>
              {duplicateInfo.existing_post_id && (
                <Link href={ROUTES.contentDetail(duplicateInfo.existing_post_id)}>
                  <Button variant="navy" size="sm">
                    View existing record
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Original LinkedIn URL (optional)"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://www.linkedin.com/posts/..."
              disabled={isSubmittingScreenshot}
            />
            <Input
              label="Author name (optional)"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="e.g. Alex Rivera"
              disabled={isSubmittingScreenshot}
            />
          </div>

          <Textarea
            label="Context or notes (optional)"
            rows={3}
            value={screenshotNotes}
            onChange={(e) => setScreenshotNotes(e.target.value)}
            placeholder="Optional description or context to store alongside OCR output…"
            disabled={isSubmittingScreenshot}
          />

          {isSubmittingScreenshot && uploadProgress !== null && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-xs font-medium text-[#001D35]">
                <span>Uploading screenshot…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-[#00A67E] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {screenshotError && !duplicateInfo && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{screenshotError.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              Your original image is preserved privately and analyzed for searchable text.
            </p>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={!screenshotFile || isSubmittingScreenshot}
              isLoading={isSubmittingScreenshot}
              loadingText="Uploading screenshot…"
            >
              Upload &amp; Process Screenshot
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
