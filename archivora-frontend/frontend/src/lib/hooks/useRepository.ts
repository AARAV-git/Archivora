'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { contentApi } from '@/lib/api/content';
import { filesApi } from '@/lib/api/files';
import { repositoryApi } from '@/lib/api/repository';
import {
  DEV_PREVIEW_DOMAINS,
  DEV_PREVIEW_POSTS,
  DEV_PREVIEW_STATS,
  getPreviewDomainPosts,
  getPreviewRepositoryTree,
  getPreviewTopicPosts,
} from '@/lib/adapters/devPreviewAdapter';
import { normalizeApiError } from '@/lib/utils/errors';
import { ROUTES } from '@/lib/utils/constants';
import { useUiStore } from '@/stores/uiStore';
import type {
  ClassifyPostRequest,
  CreateDomainRequest,
  CreateTopicRequest,
  ListPostsParams,
  ReprocessPostRequest,
} from '@/types';

export function useDashboardStats() {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['stats', devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) return DEV_PREVIEW_STATS;
      return contentApi.getStats();
    },
  });
}

export function usePostsList(params?: ListPostsParams) {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['posts', 'list', params, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) {
        const filtered = params?.status
          ? DEV_PREVIEW_POSTS.filter((p) => p.processing_status === params.status)
          : DEV_PREVIEW_POSTS;
        return {
          data: filtered,
          pagination: {
            page: 1,
            per_page: params?.per_page ?? 20,
            total_items: filtered.length,
            total_pages: 1,
            has_next: false,
            has_prev: false,
          },
        };
      }
      return contentApi.listPosts(params);
    },
  });
}

export function usePostDetail(postId: string) {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['posts', 'detail', postId, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) {
        const post = DEV_PREVIEW_POSTS.find((p) => p.id === postId);
        if (!post) throw new Error(`Preview post "${postId}" not found.`);
        return post;
      }
      return contentApi.getPost(postId);
    },
    enabled: Boolean(postId),
  });
}

export function usePostMutations(postId: string) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addToast, devPreviewEnabled } = useUiStore();

  const classifyMutation = useMutation({
    mutationFn: async (payload: ClassifyPostRequest) => {
      if (devPreviewEnabled) {
        throw new Error('Classification updates require a connected FastAPI backend.');
      }
      return contentApi.classifyPost(postId, payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['posts', 'detail', postId] });
      void queryClient.invalidateQueries({ queryKey: ['posts', 'list'] });
      void queryClient.invalidateQueries({ queryKey: ['repository'] });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      addToast({
        variant: 'success',
        title: 'Classification updated',
        description: 'Post domain and topic classification saved.',
      });
    },
    onError: (err) => {
      addToast({
        variant: 'error',
        title: 'Classification update failed',
        description: normalizeApiError(err).message,
      });
    },
  });

  const reprocessMutation = useMutation({
    mutationFn: async (payload?: ReprocessPostRequest) => {
      if (devPreviewEnabled) {
        throw new Error('Reprocessing requires a connected FastAPI backend.');
      }
      return contentApi.reprocessPost(postId, payload);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['posts', 'detail', postId] });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      addToast({
        variant: 'info',
        title: 'Reprocessing started',
        description: 'Opening live processing tracker.',
      });
      if (res.job?.id) {
        router.push(ROUTES.processingJob(res.job.id));
      }
    },
    onError: (err) => {
      addToast({
        variant: 'error',
        title: 'Reprocess failed',
        description: normalizeApiError(err).message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (devPreviewEnabled) {
        throw new Error('Deletion requires a connected FastAPI backend.');
      }
      return contentApi.deletePost(postId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      void queryClient.invalidateQueries({ queryKey: ['repository'] });
      void queryClient.invalidateQueries({ queryKey: ['stats'] });
      addToast({
        variant: 'success',
        title: 'Content deleted',
        description: 'The saved post and associated derivatives were deleted.',
      });
      router.replace(ROUTES.repository);
    },
    onError: (err) => {
      addToast({
        variant: 'error',
        title: 'Delete failed',
        description: normalizeApiError(err).message,
      });
    },
  });

  const downloadAttachment = async (attachmentId: string, filename: string) => {
    if (devPreviewEnabled) {
      addToast({
        variant: 'info',
        title: 'Preview fixture only',
        description: `Attachment "${filename}" is a preview placeholder. Connect Cloudflare R2 via the backend to download real files.`,
      });
      return;
    }
    try {
      const res = await filesApi.getAttachmentDownloadUrl(attachmentId);
      window.open(res.download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Download failed',
        description: normalizeApiError(err).message,
      });
    }
  };

  return {
    classifyPost: classifyMutation.mutateAsync,
    isClassifying: classifyMutation.isPending,
    reprocessPost: reprocessMutation.mutateAsync,
    isReprocessing: reprocessMutation.isPending,
    deletePost: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    downloadAttachment,
  };
}

export function useRepositoryTree(includeEmpty = false) {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['repository', 'tree', includeEmpty, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) return getPreviewRepositoryTree();
      return repositoryApi.getTree(includeEmpty);
    },
    staleTime: 3 * 60_000,
  });
}

export function useDomainPosts(slug: string, page = 1) {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['repository', 'domain', slug, page, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) {
        const preview = getPreviewDomainPosts(slug);
        if (!preview) throw new Error(`Preview domain "${slug}" not found.`);
        return preview;
      }
      return repositoryApi.getDomainPosts(slug, { page, per_page: 20 });
    },
    enabled: Boolean(slug),
  });
}

export function useTopicPosts(domainSlug: string, topicSlug: string, page = 1) {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['repository', 'topic', domainSlug, topicSlug, page, devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) {
        const preview = getPreviewTopicPosts(domainSlug, topicSlug);
        if (!preview) throw new Error(`Preview topic "${topicSlug}" not found.`);
        return preview;
      }
      return repositoryApi.getTopicPosts(domainSlug, topicSlug, { page, per_page: 20 });
    },
    enabled: Boolean(domainSlug && topicSlug),
  });
}

export function useTaxonomyDomains() {
  const { devPreviewEnabled } = useUiStore();
  return useQuery({
    queryKey: ['taxonomy', 'domains', devPreviewEnabled],
    queryFn: async () => {
      if (devPreviewEnabled) return DEV_PREVIEW_DOMAINS;
      return repositoryApi.listTaxonomyDomains();
    },
  });
}

export function useTaxonomyMutations() {
  const queryClient = useQueryClient();
  const { addToast, devPreviewEnabled } = useUiStore();

  const createDomainMutation = useMutation({
    mutationFn: async (payload: CreateDomainRequest) => {
      if (devPreviewEnabled) {
        throw new Error('Creating domains requires a connected FastAPI backend.');
      }
      return repositoryApi.createDomain(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repository'] });
      void queryClient.invalidateQueries({ queryKey: ['taxonomy'] });
      addToast({ variant: 'success', title: 'Domain created' });
    },
    onError: (err) => {
      addToast({
        variant: 'error',
        title: 'Could not create domain',
        description: normalizeApiError(err).message,
      });
    },
  });

  const createTopicMutation = useMutation({
    mutationFn: async ({ domainId, ...payload }: CreateTopicRequest & { domainId: string }) => {
      if (devPreviewEnabled) {
        throw new Error('Creating topics requires a connected FastAPI backend.');
      }
      return repositoryApi.createTopic(domainId, payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repository'] });
      void queryClient.invalidateQueries({ queryKey: ['taxonomy'] });
      addToast({ variant: 'success', title: 'Topic created' });
    },
    onError: (err) => {
      addToast({
        variant: 'error',
        title: 'Could not create topic',
        description: normalizeApiError(err).message,
      });
    },
  });

  return {
    createDomain: createDomainMutation.mutateAsync,
    isCreatingDomain: createDomainMutation.isPending,
    createTopic: createTopicMutation.mutateAsync,
    isCreatingTopic: createTopicMutation.isPending,
  };
}
