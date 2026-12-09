import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/common/PageHeader';
import { RepositoryOverview } from '@/components/repository/RepositoryOverview';
import { Button } from '@/components/ui/Button';
import { ROUTES } from '@/lib/utils/constants';

export const metadata: Metadata = {
  title: 'Knowledge Repository',
};

export default function RepositoryPage() {
  return (
    <AppShell>
      <PageHeader
        title="Knowledge Repository"
        description="Browse saved LinkedIn posts organized automatically into domains and topics."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Repository' },
        ]}
        actions={
          <>
            <Link href={ROUTES.search}>
              <Button variant="outline" size="sm">
                Search Library
              </Button>
            </Link>
            <Link href={ROUTES.submitLink}>
              <Button variant="primary" size="sm">
                Add Content
              </Button>
            </Link>
          </>
        }
      />
      <RepositoryOverview />
    </AppShell>
  );
}
