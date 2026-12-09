import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/common/PageHeader';
import { ProcessingHistoryView } from '@/components/processing/ProcessingHistoryView';
import { Button } from '@/components/ui/Button';
import { ROUTES } from '@/lib/utils/constants';

export const metadata: Metadata = {
  title: 'Processing History',
};

export default function ProcessingHistoryPage() {
  return (
    <AppShell>
      <PageHeader
        title="Processing History"
        description="Monitor queued, running, completed, and failed content ingestion jobs."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Processing History' },
        ]}
        actions={
          <Link href={ROUTES.submitLink}>
            <Button variant="primary" size="sm">
              Add Content
            </Button>
          </Link>
        }
      />
      <ProcessingHistoryView />
    </AppShell>
  );
}
