import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
  Ban,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';

interface StatusMeta {
  label: string;
  variant: BadgeVariant;
  icon: typeof CheckCircle2;
  spin?: boolean;
}

const STATUS_MAP: Record<string, StatusMeta> = {
  completed: {
    label: 'Completed',
    variant: 'emerald',
    icon: CheckCircle2,
  },
  partially_completed: {
    label: 'Partially Completed',
    variant: 'amber',
    icon: AlertTriangle,
  },
  review_required: {
    label: 'Review Required',
    variant: 'amber',
    icon: AlertTriangle,
  },
  failed: {
    label: 'Failed',
    variant: 'red',
    icon: XCircle,
  },
  cancelled: {
    label: 'Cancelled',
    variant: 'default',
    icon: Ban,
  },
  pending: {
    label: 'Queued',
    variant: 'outline',
    icon: Clock,
  },
  queued: {
    label: 'Queued',
    variant: 'outline',
    icon: Clock,
  },
  submitted: {
    label: 'Submitted',
    variant: 'blue',
    icon: Clock,
  },
  running: {
    label: 'Running',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  retrying: {
    label: 'Retrying',
    variant: 'amber',
    icon: Loader2,
    spin: true,
  },
  processing: {
    label: 'Processing',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  validating: {
    label: 'Validating',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  extracting: {
    label: 'Extracting',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  analyzing: {
    label: 'Analyzing',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  classifying: {
    label: 'Classifying',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  documenting: {
    label: 'Summarizing',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
  storing: {
    label: 'Indexing',
    variant: 'blue',
    icon: Loader2,
    spin: true,
  },
};

export function StatusBadge({ status }: { status?: string | null }) {
  const key = (status ?? 'pending').toLowerCase();
  const meta = STATUS_MAP[key] ?? {
    label: status ?? 'Unknown',
    variant: 'default' as BadgeVariant,
    icon: Clock,
  };
  const Icon = meta.icon;

  return (
    <Badge variant={meta.variant}>
      <Icon
        className={meta.spin ? 'h-3 w-3 animate-spin' : 'h-3 w-3'}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </Badge>
  );
}
