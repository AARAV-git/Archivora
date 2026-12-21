'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  User as UserIcon,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/hooks/useAuth';
import { ROUTES } from '@/lib/utils/constants';
import { useUiStore } from '@/stores/uiStore';
import { isNavItemActive, PRIMARY_NAV_ITEMS } from './navConfig';

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, devPreviewEnabled, exitDevPreview } = useAuth();
  const { setMobileDrawerOpen } = useUiStore();
  const [quickQuery, setQuickQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const currentNav = PRIMARY_NAV_ITEMS.find((item) => isNavItemActive(pathname, item));
  const contextLabel = currentNav?.label ?? 'Workspace';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    if (trimmed) {
      router.push(`${ROUTES.search}?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push(ROUTES.search);
    }
  };

  const initials = (user?.full_name || 'A')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-xs sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="lg:hidden">
          <BrandLogo compact size="sm" />
        </div>

        <span className="hidden lg:inline-flex items-center text-sm font-semibold text-[#001D35] truncate">
          {contextLabel}
        </span>
      </div>

      <form
        onSubmit={handleQuickSearch}
        role="search"
        className="hidden sm:flex flex-1 max-w-md items-center"
      >
        <div className="relative w-full">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Search saved posts by keyword or meaning…"
            aria-label="Quick search saved knowledge"
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 md:pr-14 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00A67E] focus:bg-white transition-colors"
          />
          <kbd className="hidden md:inline-block pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
            Ctrl K
          </kbd>
        </div>
      </form>

      <div className="flex items-center gap-2.5">
        <Link href={ROUTES.search} className="sm:hidden">
          <Button variant="outline" size="icon" aria-label="Search">
            <Search className="h-4 w-4" />
          </Button>
        </Link>

        <Link href={ROUTES.submitLink}>
          <Button variant="primary" size="sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Add Content</span>
          </Button>
        </Link>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#001D35] text-xs font-semibold text-white">
              {initials}
            </span>
            <span className="hidden md:block max-w-[140px] truncate text-xs font-medium text-[#001D35]">
              {user?.full_name ?? 'Account'}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
            >
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="text-sm font-semibold text-[#001D35] truncate">
                  {user?.full_name ?? 'User'}
                </p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
              </div>

              <div className="py-1">
                <Link
                  href={ROUTES.settings}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-[#001D35]"
                >
                  <UserIcon className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Profile &amp; Account</span>
                </Link>
                <Link
                  href={ROUTES.settings}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-[#001D35]"
                >
                  <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
              </div>

              <div className="border-t border-slate-100 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    if (devPreviewEnabled) {
                      exitDevPreview();
                    } else {
                      logout();
                    }
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{devPreviewEnabled ? 'Exit Preview Mode' : 'Sign out'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
