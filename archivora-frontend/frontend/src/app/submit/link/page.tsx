import type { Metadata } from 'next';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/common/PageHeader';
import { SubmissionModeTabs } from '@/components/submission/SubmissionModeTabs';
import { UrlSubmissionForm } from '@/components/submission/UrlSubmissionForm';

export const metadata: Metadata = {
  title: 'Submit LinkedIn URL',
};

export default function SubmitLinkPage() {
  return (
    <AppShell>
      <PageHeader
        title="Add Content"
        description="Save a LinkedIn post URL, pasted post text, or supporting documents to your knowledge library."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Add Content' },
          { label: 'LinkedIn URL' },
        ]}
        actions={<SubmissionModeTabs active="link" />}
      />
      <div className="mx-auto max-w-3xl">
        <UrlSubmissionForm />
      </div>
    </AppShell>
  );
}
