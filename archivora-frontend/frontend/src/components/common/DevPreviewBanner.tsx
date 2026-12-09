'use client';

import { FlaskConical, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/hooks/useAuth';

export function DevPreviewBanner() {
  const { devPreviewEnabled, isAuthenticated, exitDevPreview } = useAuth();

  if (!devPreviewEnabled || isAuthenticated) return null;

  return (
    <div
      role="region"
      aria-label="Development preview notice"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            <strong>Development Preview Mode:</strong> Displaying isolated sample fixtures.
            Actions are not persisted to a live FastAPI backend.
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={exitDevPreview}>
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          Sign in to live backend
        </Button>
      </div>
    </div>
  );
}
