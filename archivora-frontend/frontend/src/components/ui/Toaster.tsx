'use client';

import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useUiStore, type ToastVariant } from '@/stores/uiStore';

const VARIANT_META: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; container: string; iconColor: string }
> = {
  success: {
    icon: CheckCircle2,
    container: 'border-[#A7F3D0] bg-white text-slate-900',
    iconColor: 'text-[#00A67E]',
  },
  error: {
    icon: AlertCircle,
    container: 'border-red-200 bg-white text-slate-900',
    iconColor: 'text-red-600',
  },
  info: {
    icon: Info,
    container: 'border-slate-200 bg-white text-slate-900',
    iconColor: 'text-[#001D35]',
  },
  warning: {
    icon: AlertTriangle,
    container: 'border-amber-200 bg-white text-slate-900',
    iconColor: 'text-amber-600',
  },
};

export function Toaster() {
  const { toasts, dismissToast } = useUiStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const meta = VARIANT_META[toast.variant];
        const Icon = meta.icon;
        return (
          <div
            key={toast.id}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={cn(
              'flex items-start gap-3 rounded-xl border p-3.5 shadow-lg',
              meta.container,
            )}
          >
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', meta.iconColor)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#001D35]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-slate-600 break-words">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
