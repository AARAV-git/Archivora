'use client';

import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  FolderTree,
  ImagePlus,
  Link2,
  Search,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import type { DashboardStats, RepositoryTreeData } from '@/types';

interface DashboardStatsGridProps {
  stats?: DashboardStats;
  tree?: RepositoryTreeData;
  isLoading: boolean;
}

export function DashboardStatsGrid({ stats, tree, isLoading }: DashboardStatsGridProps) {
  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  const totalPosts = stats?.posts.total ?? tree?.total_posts ?? 0;
  const totalDomains = stats?.domains.total ?? tree?.total_domains ?? 0;
  const totalTopics = stats?.domains.total_topics ?? tree?.total_topics ?? 0;
  const activeJobs = stats?.posts.processing ?? 0;
  const attentionCount = (stats?.posts.failed ?? 0) + (stats?.posts.review_required ?? 0);

  const metrics = [
    {
      label: 'Total Saved Posts',
      value: totalPosts.toLocaleString(),
      sublabel:
        stats !== undefined
          ? `${stats.posts.completed} completed • ${stats.posts.submitted_this_week} this week`
          : 'Connect backend for live counts',
      icon: BookmarkCheck,
      href: '/repository',
      accent: 'bg-[#ECFDF8] text-[#007358]',
    },
    {
      label: 'Domains & Topics',
      value: `${totalDomains} / ${totalTopics}`,
      sublabel: `${totalDomains} domains across ${totalTopics} organized topics`,
      icon: FolderTree,
      href: '/repository',
      accent: 'bg-slate-100 text-[#001D35]',
    },
    {
      label: 'Processing Activity',
      value: activeJobs.toLocaleString(),
      sublabel:
        stats?.processing.average_duration_seconds
          ? `Avg duration ${stats.processing.average_duration_seconds.toFixed(1)}s`
          : 'Active jobs currently running',
      icon: Activity,
      href: '/processing',
      accent: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Needs Attention',
      value: attentionCount.toLocaleString(),
      sublabel:
        attentionCount > 0
          ? `${stats?.posts.review_required ?? 0} review required • ${stats?.posts.failed ?? 0} failed`
          : 'No failed or blocked jobs',
      icon: AlertTriangle,
      href: '/processing',
      accent: attentionCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600',
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {metrics.map((metric) => {
        const Icon = metric.icon;
        return (
          <Link key={metric.label} href={metric.href} className="group block">
            <Card className="h-full transition-colors group-hover:border-slate-300">
              <CardContent className="pt-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">{metric.label}</p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#001D35]">
                      {metric.value}
                    </p>
                  </div>
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${metric.accent}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-slate-500 truncate">{metric.sublabel}</p>
              </CardContent>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}

export function DashboardQuickActions() {
  const actions = [
    {
      title: 'Save LinkedIn URL',
      description: 'Paste a LinkedIn post link or text with optional attachments.',
      href: '/submit/link',
      icon: Link2,
      highlight: true,
    },
    {
      title: 'Upload Screenshot',
      description: 'Upload a screenshot or infographic for OCR & AI analysis.',
      href: '/submit/screenshot',
      icon: ImagePlus,
      highlight: false,
    },
    {
      title: 'Browse Repository',
      description: 'Navigate posts organized automatically by domain and topic.',
      href: '/repository',
      icon: FolderTree,
      highlight: false,
    },
    {
      title: 'Smart Search',
      description: 'Search saved knowledge by exact keyword or semantic meaning.',
      href: '/search',
      icon: Search,
      highlight: false,
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <Link
            key={action.href}
            href={action.href}
            className={`group flex items-start justify-between gap-3 rounded-xl border p-4 transition-all ${
              action.highlight
                ? 'border-[#00A67E]/40 bg-[#ECFDF8]/60 hover:border-[#00A67E] hover:bg-[#ECFDF8]'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    action.highlight ? 'text-[#008E6B]' : 'text-[#001D35]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#001D35]">{action.title}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{action.description}</p>
            </div>
            <ArrowRight
              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#001D35]"
              aria-hidden="true"
            />
          </Link>
        );
      })}
    </div>
  );
}
