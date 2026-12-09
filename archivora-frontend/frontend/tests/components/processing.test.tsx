import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProcessingTimeline } from '@/components/processing/ProcessingTimeline';
import { useSSE } from '@/lib/hooks/useSSE';
import { buildTrackerSteps } from '@/lib/utils/processingSteps';
import { useAuthStore } from '@/stores/authStore';
import type { ProcessingJob } from '@/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const BASE_JOB: ProcessingJob = {
  id: 'job-123',
  post_id: 'post-123',
  post_number: 'POST-0042',
  status: 'running',
  current_step: 'analyzing',
  steps_completed: [
    { step: 'validating', duration_seconds: 0.4 },
    { step: 'extracting', duration_seconds: 2.1 },
  ],
  steps_failed: [],
  retry_count: 0,
  max_retries: 3,
  created_at: '2026-11-22T10:30:00Z',
};

describe('Processing Tracker & SSE Hook', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
  });

  it('maps backend steps accurately into the 7 visual processing steps', () => {
    const steps = buildTrackerSteps(BASE_JOB, [
      { type: 'step_completed', payload: { step: 'analyzing', duration_seconds: 3.1 } },
      { type: 'step_started', payload: { step: 'classifying', message: 'Assigning taxonomy' } },
    ]);

    expect(steps).toHaveLength(7);
    expect(steps[0].label).toBe('Submission received');
    expect(steps[0].state).toBe('completed');
    expect(steps[1].state).toBe('completed');
    expect(steps[2].state).toBe('completed');
    expect(steps[4].label).toBe('Domain and topic classification');
    expect(steps[4].state).toBe('running');
    expect(steps[6].label).toBe('Processing completed');
    expect(steps[6].state).toBe('pending');
  });

  it('renders failed job error details and triggers retry action', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn().mockResolvedValue(undefined);
    const failedJob: ProcessingJob = {
      ...BASE_JOB,
      status: 'failed',
      current_step: 'extracting',
      error_message: 'PDF file is password protected.',
      steps_failed: [{ step: 'extracting', error: 'Encrypted PDF' }],
    };

    renderWithQuery(
      <ProcessingTimeline
        job={failedJob}
        liveEvents={[]}
        streamConnected={false}
        streamConnecting={false}
        reconnectAttempt={0}
        onRetry={onRetry}
        isRetrying={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.getByText(/processing stopped due to an error/i)).toBeInTheDocument();
    expect(screen.getByText(/PDF file is password protected/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry failed job/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('streams SSE events using Bearer Authorization header and aborts on unmount', async () => {
    useAuthStore.getState().setSession(
      { id: 'u1', email: 'u@test.com', full_name: 'Tester', is_active: true },
      { access_token: 'bearer-xyz', refresh_token: 'ref', token_type: 'Bearer', expires_in: 3600 },
    );

    const onMessage = vi.fn();
    let capturedSignal: AbortSignal | undefined;

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'event: step_completed\ndata: {"step":"validating","message":"OK"}\n\n',
          ),
        );
      },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer bearer-xyz');
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    });

    function Probe() {
      const sse = useSSE({
        url: 'http://localhost:8000/api/v1/processing/jobs/job-1/stream',
        enabled: true,
        reconnect: false,
        onMessage,
      });
      return <div>{sse.isConnected ? 'connected' : 'idle'}</div>;
    }

    const { unmount } = render(<Probe />);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(onMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'step_completed',
          data: expect.objectContaining({ step: 'validating' }),
        }),
      );
    });

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
