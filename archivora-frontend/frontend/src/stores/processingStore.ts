'use client';

import { create } from 'zustand';
import type { ProcessingJob, SSEEventPayload } from '@/types';

export interface LiveJobEvent {
  id: string;
  type: string;
  payload: SSEEventPayload;
  receivedAt: string;
}

interface TrackedJobEntry {
  job?: ProcessingJob;
  events: LiveJobEvent[];
  streamConnected: boolean;
  reviewPrompt?: SSEEventPayload | null;
}

interface ProcessingState {
  trackedJobs: Record<string, TrackedJobEntry>;
  upsertJob: (job: ProcessingJob) => void;
  pushEvent: (jobId: string, type: string, payload: SSEEventPayload) => void;
  setStreamConnected: (jobId: string, connected: boolean) => void;
  clearJobEvents: (jobId: string) => void;
}

export const useProcessingStore = create<ProcessingState>((set) => ({
  trackedJobs: {},

  upsertJob: (job) =>
    set((state) => ({
      trackedJobs: {
        ...state.trackedJobs,
        [job.id]: {
          events: state.trackedJobs[job.id]?.events ?? [],
          streamConnected: state.trackedJobs[job.id]?.streamConnected ?? false,
          reviewPrompt: state.trackedJobs[job.id]?.reviewPrompt ?? null,
          job,
        },
      },
    })),

  pushEvent: (jobId, type, payload) =>
    set((state) => {
      const existing = state.trackedJobs[jobId] ?? {
        events: [],
        streamConnected: true,
        reviewPrompt: null,
      };
      const entry: LiveJobEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        payload,
        receivedAt: payload.timestamp ?? new Date().toISOString(),
      };
      return {
        trackedJobs: {
          ...state.trackedJobs,
          [jobId]: {
            ...existing,
            events: [...existing.events, entry].slice(-50),
            reviewPrompt: type === 'review_required' ? payload : existing.reviewPrompt,
          },
        },
      };
    }),

  setStreamConnected: (jobId, connected) =>
    set((state) => {
      const existing = state.trackedJobs[jobId] ?? {
        events: [],
        streamConnected: connected,
        reviewPrompt: null,
      };
      return {
        trackedJobs: {
          ...state.trackedJobs,
          [jobId]: {
            ...existing,
            streamConnected: connected,
          },
        },
      };
    }),

  clearJobEvents: (jobId) =>
    set((state) => {
      const existing = state.trackedJobs[jobId];
      if (!existing) return state;
      return {
        trackedJobs: {
          ...state.trackedJobs,
          [jobId]: { ...existing, events: [], reviewPrompt: null },
        },
      };
    }),
}));
