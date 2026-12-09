import type { Metadata } from 'next';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/common/PageHeader';
import { ScreenshotUploadForm } from '@/components/submission/ScreenshotUploadForm';
import { SubmissionModeTabs } from '@/components/submission/SubmissionModeTabs';

export const metadata: Metadata = {
  title: 'Upload Screenshot',
};

export default function SubmitScreenshotPage() {
  return (
    <AppShell>
      <PageHeader
        title="Add Content"
        description="Upload a LinkedIn post screenshot or infographic image for OCR, AI summarization, and indexing."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Add Content' },
          { label: 'Screenshot Upload' },
        ]}
        actions={<SubmissionModeTabs active="screenshot" />}
      />
      <div className="mx-auto max-w-3xl">
        <ScreenshotUploadForm />
      </div>
    </AppShell>
  );
}
