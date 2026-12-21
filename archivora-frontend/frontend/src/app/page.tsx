'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, FolderTree, Search, Sparkles, Upload } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/hooks/useAuth';
import { ROUTES } from '@/lib/utils/constants';

const PILLARS = [
  {
    icon: Upload,
    title: 'Save URLs or Screenshots',
    description:
      'Capture LinkedIn posts via URL, pasted text, attachments, or direct screenshot uploads.',
  },
  {
    icon: Sparkles,
    title: 'AI Summaries & Insights',
    description:
      'Read concise summaries, key takeaways, and extracted document insights without re-reading raw posts.',
  },
  {
    icon: FolderTree,
    title: 'Auto-Organized Repository',
    description:
      'Posts are classified automatically into domains and topics with manual override controls.',
  },
  {
    icon: Search,
    title: 'Keyword & Semantic Search',
    description:
      'Find saved knowledge by exact keywords or by meaning — even when exact terms differ.',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { hydrated, canAccessApp } = useAuth();

  useEffect(() => {
    if (hydrated && canAccessApp) {
      router.replace(ROUTES.dashboard);
    }
  }, [hydrated, canAccessApp, router]);

  return (
    <div className="min-h-dvh overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <BrandLogo href="/" size="md" />
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link href={ROUTES.login}>
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href={ROUTES.register}>
              <Button variant="primary" size="sm">
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full border border-[#A7F3D0] bg-[#ECFDF8] px-3 py-1 text-xs font-semibold text-[#007358]">
              Personal LinkedIn Knowledge Library
            </span>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[#001D35] sm:text-5xl">
              Turn scattered LinkedIn posts into an organized, searchable knowledge library.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Save LinkedIn posts through URLs or screenshots, review structured AI summaries and
              document takeaways, browse automatically organized domains and topics, and search
              later by keyword or meaning.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
              <Link href={ROUTES.register} className="w-full sm:w-auto">
                <Button variant="primary" size="lg" className="w-full sm:w-auto">
                  Create your library
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href={ROUTES.login} className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Sign in to workspace
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
                >
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#001D35] text-white">
                    <Icon className="h-5 w-5 text-[#00A67E]" aria-hidden="true" />
                  </div>
                  <h2 className="text-sm font-semibold text-[#001D35]">{item.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:px-6">
          <span>Archivora — Private Knowledge Management</span>
          <span>User-assisted collection • No LinkedIn account automation</span>
        </div>
      </footer>
    </div>
  );
}
