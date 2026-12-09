import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export type BadgeVariant = 'default' | 'navy' | 'emerald' | 'amber' | 'red' | 'blue' | 'outline';

const BADGE_STYLES: Record<BadgeVariant, string> = {
  default: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-[#001D35] text-white border-[#001D35]',
  emerald: 'bg-[#ECFDF8] text-[#007358] border-[#A7F3D0]',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  blue: 'bg-sky-50 text-sky-800 border-sky-200',
  outline: 'bg-white text-slate-700 border-slate-300',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        BADGE_STYLES[variant],
        className,
      )}
      {...props}
    />
  );
}
