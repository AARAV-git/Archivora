'use client';

import { DevPreviewBanner } from '@/components/common/DevPreviewBanner';
import { ProtectedRoute } from '@/components/common/ProtectedRoute';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <div className="flex min-h-dvh overflow-x-hidden bg-[#F8FAFC] text-slate-900">
        <Sidebar />
        <MobileNav />
        <div className="flex min-w-0 flex-1 flex-col">
          <DevPreviewBanner />
          <Header />
          <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">{children}</div>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
