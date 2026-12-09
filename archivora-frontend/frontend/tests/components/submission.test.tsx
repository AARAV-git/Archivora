import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { UrlSubmissionForm } from '@/components/submission/UrlSubmissionForm';
import { ScreenshotUploadForm } from '@/components/submission/ScreenshotUploadForm';
import { ingestionApi } from '@/lib/api/ingestion';
import { useSubmissionStore } from '@/stores/submissionStore';
import { useUiStore } from '@/stores/uiStore';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Ingestion & Submission Forms', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUiStore.getState().setDevPreviewEnabled(false);
    useSubmissionStore.getState().clearLinkDraft();
    useSubmissionStore.getState().clearScreenshotDraft();
    useSubmissionStore.getState().setIsManualMode(false);
  });

  it('validates LinkedIn URL format and toggles to manual text mode', async () => {
    const user = userEvent.setup();
    renderWithQuery(<UrlSubmissionForm />);

    const urlInput = screen.getByLabelText(/linkedin post url/i);
    await user.type(urlInput, 'https://example.com/not-linkedin');
    await user.click(screen.getByRole('button', { name: /submit post for analysis/i }));

    expect(await screen.findByText(/enter a valid linkedin post url/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /paste post text/i }));
    expect(screen.getByLabelText(/linkedin post text/i)).toBeInTheDocument();
  });

  it('displays duplicate detection banner with link when backend returns 409', async () => {
    const user = userEvent.setup();
    const conflictErr = new AxiosError(
      'Conflict',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          error: 'duplicate_post',
          message: 'This LinkedIn post was already saved.',
          existing_post_id: 'post-existing-1',
          existing_post_number: 'POST-0023',
        },
      },
    );

    vi.spyOn(ingestionApi, 'submitLink').mockRejectedValueOnce(conflictErr);

    renderWithQuery(<UrlSubmissionForm />);
    await user.type(
      screen.getByLabelText(/linkedin post url/i),
      'https://www.linkedin.com/posts/jane_ai-activity-7123456789012345678-AbCd',
    );
    await user.click(screen.getByRole('button', { name: /submit post for analysis/i }));

    expect(await screen.findByText(/duplicate post detected \(POST-0023\)/i)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /view existing record/i });
    expect(link).toHaveAttribute('href', '/content/post-existing-1');
  });

  it('validates screenshot file type, renders preview, and supports remove/replace', async () => {
    const user = userEvent.setup();
    renderWithQuery(<ScreenshotUploadForm />);

    const fileInput = screen.getByLabelText(/select screenshot image/i) as HTMLInputElement;

    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByText(/unsupported image format/i)).toBeInTheDocument();

    const goodFile = new File([new Uint8Array([137, 80, 78, 71])], 'linkedin-post.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });

    expect(await screen.findByText('linkedin-post.png')).toBeInTheDocument();
    expect(screen.getByAltText(/preview of linkedin-post\.png/i)).toBeInTheDocument();

    // Remove flow before submission
    await user.click(screen.getByRole('button', { name: /remove/i }));
    expect(screen.queryByText('linkedin-post.png')).not.toBeInTheDocument();

    // Re-select and submit
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    expect(await screen.findByText('linkedin-post.png')).toBeInTheDocument();

    const submitSpy = vi.spyOn(ingestionApi, 'submitScreenshot').mockResolvedValueOnce({
      data: {
        id: 'post-99',
        post_number: 'POST-0099',
        processing_status: 'submitted',
        ingestion_method: 'manual',
        attachments_count: 1,
        created_at: new Date().toISOString(),
      },
      job: {
        id: 'job-99',
        status: 'pending',
        stream_url: '/api/v1/processing/jobs/job-99/stream',
      },
    });

    await user.click(screen.getByRole('button', { name: /upload & process screenshot/i }));
    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith('/processing/job-99');
    });
  });
});
