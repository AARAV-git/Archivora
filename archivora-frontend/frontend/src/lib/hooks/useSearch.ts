'use client';

import { useQuery } from '@tanstack/react-query';
import { searchApi } from '@/lib/api/search';
import { searchPreviewPosts } from '@/lib/adapters/devPreviewAdapter';
import { useUiStore } from '@/stores/uiStore';
import { useDebounce } from './useDebounce';
import type { SearchQuery } from '@/types';

export function useSearch(query: SearchQuery) {
  const { devPreviewEnabled } = useUiStore();
  const debouncedTerm = useDebounce(query.q.trim(), 350);
  const canSearch = debouncedTerm.length >= 2;

  const effectiveQuery: SearchQuery = {
    ...query,
    q: debouncedTerm,
  };

  return useQuery({
    queryKey: ['search', effectiveQuery, devPreviewEnabled],
    queryFn: async ({ signal }) => {
      if (devPreviewEnabled) {
        return searchPreviewPosts(effectiveQuery);
      }
      return searchApi.search(effectiveQuery, signal);
    },
    enabled: canSearch,
    placeholderData: (prev) => prev,
  });
}
