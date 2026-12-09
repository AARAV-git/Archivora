'use client';

import Link from 'next/link';
import { ImagePlus, Link2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { ROUTES } from '@/lib/utils/constants';

export function SubmissionModeTabs({ active }: { active: 'link' | 'screenshot' }) {
  return (
    <div
      role="tablist"
      aria-label="Content submission method"
      className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1"
    >
      <Link
        href={ROUTES.submitLink}
        role="tab"
        aria-selected={active === 'link'}
        className={cn(
          'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all',
          active === 'link'
            ? 'bg-white text-[#001D35] shadow-2xs border border-slate-200'
            : 'text-slate-600 hover:text-[#001D35]',
        )}
      >
        <Link2 className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
        <span>LinkedIn URL / Text</span>
      </Link>
      <Link
        href={ROUTES.submitScreenshot}
        role="tab"
        aria-selected={active === 'screenshot'}
        className={cn(
          'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all',
          active === 'screenshot'
            ? 'bg-white text-[#001D35] shadow-2xs border border-slate-200'
            : 'text-slate-600 hover:text-[#001D35]',
        )}
      >
        <ImagePlus className="h-4 w-4 text-[#00A67E]" aria-hidden="true" />
        <span>Screenshot Upload</span>
      </Link>
    </div>
  );
}
