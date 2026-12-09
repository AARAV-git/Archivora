'use client';

import { create } from 'zustand';

interface SubmissionState {
  draftUrl: string;
  draftText: string;
  draftAuthorName: string;
  draftNotes: string;
  isManualMode: boolean;
  draftAttachments: File[];
  screenshotFile: File | null;
  screenshotNotes: string;
  setDraftUrl: (url: string) => void;
  setDraftText: (text: string) => void;
  setDraftAuthorName: (author: string) => void;
  setDraftNotes: (notes: string) => void;
  setIsManualMode: (manual: boolean) => void;
  setDraftAttachments: (files: File[]) => void;
  setScreenshotFile: (file: File | null) => void;
  setScreenshotNotes: (notes: string) => void;
  clearLinkDraft: () => void;
  clearScreenshotDraft: () => void;
}

export const useSubmissionStore = create<SubmissionState>((set) => ({
  draftUrl: '',
  draftText: '',
  draftAuthorName: '',
  draftNotes: '',
  isManualMode: false,
  draftAttachments: [],
  screenshotFile: null,
  screenshotNotes: '',

  setDraftUrl: (draftUrl) => set({ draftUrl }),
  setDraftText: (draftText) => set({ draftText }),
  setDraftAuthorName: (draftAuthorName) => set({ draftAuthorName }),
  setDraftNotes: (draftNotes) => set({ draftNotes }),
  setIsManualMode: (isManualMode) => set({ isManualMode }),
  setDraftAttachments: (draftAttachments) => set({ draftAttachments }),
  setScreenshotFile: (screenshotFile) => set({ screenshotFile }),
  setScreenshotNotes: (screenshotNotes) => set({ screenshotNotes }),

  clearLinkDraft: () =>
    set({
      draftUrl: '',
      draftText: '',
      draftAuthorName: '',
      draftNotes: '',
      draftAttachments: [],
    }),

  clearScreenshotDraft: () =>
    set({
      screenshotFile: null,
      screenshotNotes: '',
    }),
}));
