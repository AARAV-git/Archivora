'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { cn } from '@/lib/utils/cn';
import { useUiStore } from '@/stores/uiStore';
import { isNavItemActive, PRIMARY_NAV_ITEMS } from './navConfig';

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed, toggleSidebar } = useUiStore();

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        'hidden lg:flex lg:flex-col lg:shrink-0 bg-[#001D35] text-white border-r border-[#0A2D4B]',
        'transition-[width] duration-200 ease-out',
        sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[252px]',
      )}
    >
      <div
        className={cn(
          'flex h-16 items-center border-b border-white/10 px-4',
          sidebarCollapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <BrandLogo theme="dark" compact={sidebarCollapsed} size="md" />
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {PRIMARY_NAV_ITEMS.map((item) => {
          const active = isNavItemActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              title={sidebarCollapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                sidebarCollapsed && 'justify-center px-2',
                active
                  ? 'bg-[#00A67E] text-white shadow-xs'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  active ? 'text-white' : 'text-slate-300 group-hover:text-white',
                )}
                aria-hidden="true"
              />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!sidebarCollapsed}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer',
            sidebarCollapsed && 'justify-center px-2',
          )}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Collapse sidebar</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
