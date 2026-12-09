import {
  Activity,
  FolderKanban,
  LayoutDashboard,
  PlusCircle,
  Search,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { ROUTES } from '@/lib/utils/constants';

export interface PrimaryNavItem {
  id: string;
  label: string;
  href: string;
  matchPrefixes: string[];
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: ROUTES.dashboard,
    matchPrefixes: ['/dashboard'],
    icon: LayoutDashboard,
  },
  {
    id: 'repository',
    label: 'Repository',
    href: ROUTES.repository,
    matchPrefixes: ['/repository', '/content'],
    icon: FolderKanban,
  },
  {
    id: 'submit',
    label: 'Add Content',
    href: ROUTES.submitLink,
    matchPrefixes: ['/submit'],
    icon: PlusCircle,
  },
  {
    id: 'search',
    label: 'Search',
    href: ROUTES.search,
    matchPrefixes: ['/search'],
    icon: Search,
  },
  {
    id: 'processing',
    label: 'Processing History',
    href: ROUTES.processing,
    matchPrefixes: ['/processing'],
    icon: Activity,
  },
  {
    id: 'settings',
    label: 'Settings',
    href: ROUTES.settings,
    matchPrefixes: ['/settings'],
    icon: Settings,
  },
];

export function isNavItemActive(pathname: string, item: PrimaryNavItem): boolean {
  return item.matchPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
