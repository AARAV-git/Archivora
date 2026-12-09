'use client';

import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { normalizeApiError } from '@/lib/utils/errors';

interface ErrorStateProps {
  title?: string;
  error?: unknown;
  message?: string;
  onRetry?: () => void;
  action?: React.ReactNode;
}

export function ErrorState({
  title = 'Unable to load data',
  error,
  message,
  onRetry,
  action,
}: ErrorStateProps) {
  const normalized = error ? normalizeApiError(error) : null;
  const displayMessage =
    message ?? normalized?.message ?? 'An unexpected error occurred while contacting the API.';

  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50/70 p-5 text-red-950"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-red-900">{title}</h3>
          <p className="mt-1 text-sm text-red-800/90 break-words">{displayMessage}</p>
          {(onRetry || action) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try again
                </Button>
              )}
              {action}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
