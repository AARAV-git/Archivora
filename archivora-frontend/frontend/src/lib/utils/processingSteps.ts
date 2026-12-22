import type {
  ProcessingJob,
  SSEEventPayload,
  TrackerStepKey,
  TrackerStepState,
  TrackerStepView,
} from '@/types';

export interface StepDefinition {
  key: TrackerStepKey;
  order: number;
  label: string;
  description: string;
}

export const PIPELINE_STEPS: readonly StepDefinition[] = [
  {
    key: 'received',
    order: 1,
    label: 'Submission received',
    description: 'Validating input payload, checking URL format, and verifying duplicates.',
  },
  {
    key: 'extraction',
    order: 2,
    label: 'Content extraction',
    description: 'Retrieving post text, performing OCR on screenshots, and parsing attachments.',
  },
  {
    key: 'analysis',
    order: 3,
    label: 'Text and document analysis',
    description: 'Analyzing claims, entities, structure, and visual diagrams.',
  },
  {
    key: 'summarization',
    order: 4,
    label: 'AI summarization',
    description: 'Generating concise summary, key insights, and structured knowledge record.',
  },
  {
    key: 'classification',
    order: 5,
    label: 'Domain and topic classification',
    description: 'Assigning primary domain, topic, subtopic, and semantic tags.',
  },
  {
    key: 'embedding',
    order: 6,
    label: 'Semantic embedding generation',
    description: 'Indexing full-text search vectors and pgvector semantic embeddings.',
  },
  {
    key: 'completed',
    order: 7,
    label: 'Processing completed',
    description: 'Finalizing storage integrity and publishing to your knowledge repository.',
  },
] as const;

const BACKEND_STEP_ALIAS_MAP: Record<string, TrackerStepKey> = {
  submitted: 'received',
  pending: 'received',
  queued: 'received',
  validate: 'received',
  validating: 'received',
  received: 'received',
  extract: 'extraction',
  extracting: 'extraction',
  extraction: 'extraction',
  ocr: 'extraction',
  analyze: 'analysis',
  analyzing: 'analysis',
  analyzing_post: 'analysis',
  analysis: 'analysis',
  attachments: 'analysis',
  processing_attachments: 'analysis',
  summarize: 'summarization',
  summarizing: 'summarization',
  summarization: 'summarization',
  document: 'summarization',
  documenting: 'summarization',
  classify: 'classification',
  classifying: 'classification',
  classification: 'classification',
  review_required: 'classification',
  embed: 'embedding',
  embedding: 'embedding',
  indexing: 'embedding',
  store: 'embedding',
  storing: 'embedding',
  validate_final: 'completed',
  complete: 'completed',
  completed: 'completed',
  partially_completed: 'completed',
};

export function mapBackendStepToTrackerKey(rawStep?: string | null): TrackerStepKey | null {
  if (!rawStep) return null;
  const normalized = rawStep.trim().toLowerCase();
  return BACKEND_STEP_ALIAS_MAP[normalized] ?? null;
}

export function buildTrackerSteps(
  job?: ProcessingJob | null,
  liveEvents: Array<{ type: string; payload: SSEEventPayload }> = [],
): TrackerStepView[] {
  const completedMap = new Map<
    TrackerStepKey,
    { durationSeconds?: number; timestamp?: string; message?: string }
  >();
  const failedMap = new Map<TrackerStepKey, { error?: string; timestamp?: string }>();
  const startedSet = new Set<TrackerStepKey>();
  const liveMessageMap = new Map<TrackerStepKey, string>();

  if (job) {
    for (const item of job.steps_completed ?? []) {
      const key = mapBackendStepToTrackerKey(item.step);
      if (key) {
        completedMap.set(key, {
          durationSeconds: item.duration_seconds,
          timestamp: item.completed_at,
          message: item.message,
        });
      }
    }
    for (const item of job.steps_failed ?? []) {
      const key = mapBackendStepToTrackerKey(item.step);
      if (key) {
        failedMap.set(key, {
          error: item.error ?? item.message,
          timestamp: item.completed_at,
        });
      }
    }
  }

  for (const evt of liveEvents) {
    const key = mapBackendStepToTrackerKey(evt.payload.step);
    const dur =
      evt.payload.duration_seconds ??
      (evt.payload.duration_ms !== undefined ? evt.payload.duration_ms / 1000 : undefined);

    if (evt.type === 'step_started' && key) {
      startedSet.add(key);
      if (evt.payload.message) liveMessageMap.set(key, evt.payload.message);
    } else if (evt.type === 'step_completed' && key) {
      completedMap.set(key, {
        durationSeconds: dur,
        timestamp: evt.payload.timestamp,
        message: evt.payload.message,
      });
    } else if (evt.type === 'step_update' && key) {
      if (evt.payload.message) liveMessageMap.set(key, evt.payload.message);
      if (evt.payload.status === 'completed') {
        completedMap.set(key, {
          durationSeconds: dur,
          timestamp: evt.payload.timestamp,
          message: evt.payload.message,
        });
      } else if (evt.payload.status === 'failed') {
        failedMap.set(key, {
          error: evt.payload.error ?? evt.payload.message,
          timestamp: evt.payload.timestamp,
        });
      } else {
        startedSet.add(key);
      }
    } else if ((evt.type === 'step_failed' || evt.type === 'job_failed') && key) {
      failedMap.set(key, {
        error: evt.payload.error ?? evt.payload.message,
        timestamp: evt.payload.timestamp,
      });
    } else if (evt.type === 'review_required') {
      startedSet.add('classification');
      if (evt.payload.reason || evt.payload.message) {
        liveMessageMap.set('classification', evt.payload.reason ?? evt.payload.message ?? '');
      }
    } else if (evt.type === 'job_completed') {
      completedMap.set('completed', {
        durationSeconds: evt.payload.total_duration_seconds,
        timestamp: evt.payload.timestamp,
      });
    }
  }

  const currentKey = mapBackendStepToTrackerKey(job?.current_step);
  const jobStatus = job?.status;

  if (jobStatus === 'completed' || jobStatus === 'partially_completed') {
    if (!completedMap.has('completed')) {
      completedMap.set('completed', {
        durationSeconds: job?.total_duration_seconds ?? undefined,
        timestamp: job?.completed_at ?? undefined,
      });
    }
    // Any step before completed that wasn't explicitly failed is considered done when job reached completed
    for (const step of PIPELINE_STEPS) {
      if (!failedMap.has(step.key) && !completedMap.has(step.key)) {
        completedMap.set(step.key, {});
      }
    }
  }

  // If job is queued/pending/running and we're past step 1, submission received is done
  if (jobStatus && ['running', 'retrying', 'review_required'].includes(jobStatus)) {
    if (!completedMap.has('received') && !failedMap.has('received') && currentKey !== 'received') {
      completedMap.set('received', { timestamp: job?.started_at ?? job?.created_at });
    }
  }

  return PIPELINE_STEPS.map((def): TrackerStepView => {
    const failed = failedMap.get(def.key);
    if (failed) {
      return {
        ...def,
        state: 'failed',
        error: failed.error,
        timestamp: failed.timestamp,
      };
    }

    const isContentRestricted =
      jobStatus === 'review_required' &&
      Boolean(
        job?.error_message?.toLowerCase().includes('retrieved') ||
          job?.error_message?.toLowerCase().includes('paste'),
      );
    const reviewTargetStep: TrackerStepKey = isContentRestricted ? 'extraction' : 'classification';

    if (jobStatus === 'review_required' && def.key === reviewTargetStep) {
      return {
        ...def,
        state: 'review_required',
        message:
          liveMessageMap.get(def.key) ??
          (isContentRestricted
            ? job?.error_message || 'LinkedIn blocked automated access — paste text or upload a screenshot.'
            : 'Low classification confidence — human review requested.'),
      };
    }

    const done = completedMap.get(def.key);
    if (done) {
      return {
        ...def,
        state: 'completed',
        durationSeconds: done.durationSeconds,
        timestamp: done.timestamp,
        message: done.message ?? liveMessageMap.get(def.key),
      };
    }

    let state: TrackerStepState = 'pending';
    if (
      (currentKey === def.key && jobStatus !== 'failed' && jobStatus !== 'cancelled') ||
      startedSet.has(def.key) ||
      (def.key === 'received' && (jobStatus === 'pending' || jobStatus === 'queued'))
    ) {
      state = 'running';
    }

    if (jobStatus === 'failed' && currentKey === def.key) {
      state = 'failed';
      return {
        ...def,
        state,
        error: job?.error_message ?? 'Processing failed during this step.',
      };
    }

    return {
      ...def,
      state,
      message: liveMessageMap.get(def.key),
    };
  });
}
