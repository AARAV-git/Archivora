import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchView } from '@/components/search/SearchView';
import { Skeleton } from '@/components/ui/Skeleton';

export const metadata: Metadata = {
  title: 'Search',
};

export default function SearchPage() {
  return (
    <AppShell>
      <PageHeader
        title="Smart Search"
        description="Search saved LinkedIn knowledge by keyword, semantic meaning, domain, and attachments."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Search' },
        ]}
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <SearchView />
      </Suspense>
    </AppShell>
  );
}
