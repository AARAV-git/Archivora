'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/Toaster';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';

function StoreHydrator() {
  const router = useRouter();
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateUi = useUiStore((s) => s.hydrate);

  React.useEffect(() => {
    hydrateAuth();
    hydrateUi();
  }, [hydrateAuth, hydrateUi]);

  React.useEffect(() => {
    const handleExpired = (evt: Event) => {
      const custom = evt as CustomEvent<{ next?: string }>;
      const next = custom.detail?.next;
      router.replace(next ? `/login?expired=1&next=${next}` : '/login?expired=1');
    };
    window.addEventListener('archivora:session-expired', handleExpired);
    return () => window.removeEventListener('archivora:session-expired', handleExpired);
  }, [router]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 2 * 60_000,
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <StoreHydrator />
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
